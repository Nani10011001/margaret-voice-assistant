import { useCallback, useEffect, useRef, useState } from "react";
import type { AgentResponse, ConversationMessage, FeedbackReport, VoiceStatus } from "../types/simulation";

const defaultUrl = "ws://localhost:8000/ws";

export function useMargaretSocket() {
  const [status, setStatus] = useState<VoiceStatus>("connecting");
  const [connected, setConnected] = useState(false);
  const [messages, setMessages] = useState<ConversationMessage[]>([]);
  const [transcriptPreview, setTranscriptPreview] = useState("");
  const [feedback, setFeedback] = useState<FeedbackReport | null>(null);
  const [turnCount, setTurnCount] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [sessionId, setSessionId] = useState(() => crypto.randomUUID());

  const wsRef = useRef<WebSocket | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const recordingRef = useRef(false);
  const terminalRef = useRef(false);
  const terminalStatusRef = useRef<"feedback" | "completed" | "trainer_redirect" | null>(null);
  const currentTtsChunks = useRef<ArrayBuffer[]>([]);
  const audioQueue = useRef<Blob[]>([]);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioObjectUrlRef = useRef<string | null>(null);
  const playNextRef = useRef<() => void>(() => {});

  const stopTracks = useCallback(() => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
  }, []);

  const clearPlayback = useCallback(() => {
    audioRef.current?.pause();
    audioRef.current = null;
    currentTtsChunks.current = [];
    if (audioObjectUrlRef.current) {
      URL.revokeObjectURL(audioObjectUrlRef.current);
      audioObjectUrlRef.current = null;
    }
    audioQueue.current = [];
  }, []);

  const playNext = useCallback(() => {
    const blob = audioQueue.current.shift();
    if (!blob) {
      setStatus(
        terminalRef.current
          ? terminalStatusRef.current ?? "completed"
          : "ready",
      );
      return;
    }

    const url = URL.createObjectURL(blob);
    audioObjectUrlRef.current = url;
    const audio = new Audio(url);
    audioRef.current = audio;
    setStatus("speaking");
    audio.onended = () => {
      URL.revokeObjectURL(url);
      audioObjectUrlRef.current = null;
      audioRef.current = null;
      playNextRef.current();
    };
    audio.onerror = () => {
      setError("Audio playback was interrupted. You can restart or continue the text conversation.");
      URL.revokeObjectURL(url);
      audioObjectUrlRef.current = null;
      audioRef.current = null;
      playNextRef.current();
    };
    void audio.play().catch(() => {
      setError("Autoplay was blocked by your browser. Restart playback or continue using the text.");
      audioQueue.current = [];
      setStatus(
        terminalRef.current
          ? terminalStatusRef.current ?? "completed"
          : "ready",
      );
    });
  }, []);

  const connect = useCallback((id: string) => {
    const wsUrl = import.meta.env.VITE_WS_URL || defaultUrl;
    const ws = new WebSocket(wsUrl);
    wsRef.current = ws;
    ws.binaryType = "arraybuffer";

    ws.onopen = () => {
      if (wsRef.current !== ws) return;
      setConnected(true);
      setStatus("ready");
      setError(null);
      ws.send(JSON.stringify({ type: "session_start", session_id: id }));
    };

    ws.onclose = () => {
      if (wsRef.current !== ws) return;
      setConnected(false);
      if (!terminalRef.current) {
        setStatus("error");
        setError("The connection closed unexpectedly. Restart the simulation to retry.");
      }
    };

    ws.onerror = () => {
      if (wsRef.current !== ws) return;
      setConnected(false);
      setStatus("error");
      setError("Could not connect to the voice service.");
    };

    ws.onmessage = (event) => {
      if (wsRef.current !== ws) return;
      if (typeof event.data !== "string") {
        const chunk = event.data instanceof ArrayBuffer
          ? event.data
          : (event.data as Blob);
        if (chunk instanceof ArrayBuffer) currentTtsChunks.current.push(chunk);
        return;
      }

      try {
        const message = JSON.parse(event.data) as Record<string, unknown>;

        if (message.type === "transcript") {
          if (message.final === true) {
            setTranscriptPreview("");
            setMessages((previous) => [
              ...previous,
              {
                id: crypto.randomUUID(),
                speaker: "student",
                text: String(message.text || ""),
              },
            ]);
            setStatus("processing");
          } else {
            setTranscriptPreview(String(message.text || ""));
          }
        } else if (message.type === "agent_response") {
          const payload = message as unknown as AgentResponse;
          setMessages((previous) => [
            ...previous,
            {
              id: crypto.randomUUID(),
              speaker: "margaret",
              text: payload.text,
            },
          ]);
          if (typeof payload.turn_count === "number") setTurnCount(payload.turn_count);

          if (payload.trainer_required || payload.stage === "trainer_redirect") {
            terminalRef.current = true;
            terminalStatusRef.current = "trainer_redirect";
            setFeedback(null);
            setStatus("trainer_redirect");
          } else if (payload.stage === "completed" || payload.stage === "feedback") {
            terminalRef.current = true;
            setFeedback(payload.final_feedback);
            terminalStatusRef.current = payload.stage;
            setStatus(payload.stage);
          } else if (payload.stage === "opening") {
            setStatus("ready");
          } else {
            setStatus("ready");
          }
        } else if (message.type === "audio_start") {
          currentTtsChunks.current = [];
        } else if (message.type === "audio_end") {
          if (currentTtsChunks.current.length > 0) {
            audioQueue.current.push(new Blob(currentTtsChunks.current, { type: "audio/mpeg" }));
            currentTtsChunks.current = [];
            if (!audioRef.current) playNext();
          }
        } else if (message.type === "error") {
          setError(String(message.message || "The voice service encountered an error."));
          if (!terminalRef.current) setStatus("error");
        }
      } catch {
        setError("Received an invalid message from the voice service.");
      }
    };
  }, [playNext]);

  useEffect(() => {
    playNextRef.current = playNext;
    terminalRef.current = false;
    terminalStatusRef.current = null;
    connect(sessionId);
    return () => {
      recorderRef.current?.stop();
      recorderRef.current = null;
      stopTracks();
      wsRef.current?.close();
      wsRef.current = null;
      clearPlayback();
    };
  }, [sessionId, connect, stopTracks, clearPlayback, playNext]);

  const startRecording = useCallback(async () => {
    const socket = wsRef.current;
    if (terminalRef.current || recordingRef.current || socket?.readyState !== WebSocket.OPEN) return;
    if (typeof MediaRecorder === "undefined") {
      setError("Audio recording is unavailable in this browser.");
      setStatus("error");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
      if (
        socket !== wsRef.current ||
        terminalRef.current ||
        socket.readyState !== WebSocket.OPEN
      ) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      streamRef.current = stream;

      const candidates = [
        "audio/webm;codecs=opus",
        "audio/webm",
        "audio/ogg;codecs=opus",
      ];
      const mimeType = candidates.find((type) => MediaRecorder.isTypeSupported(type));

      const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      recorderRef.current = recorder;
      recordingRef.current = true;
      setStatus("listening");
      setError(null);

      recorder.ondataavailable = (event) => {
        if (
          event.data.size > 0 &&
          wsRef.current === socket &&
          socket.readyState === WebSocket.OPEN &&
          !terminalRef.current
        ) {
          void event.data.arrayBuffer().then((buffer) => {
            if (wsRef.current === socket && socket.readyState === WebSocket.OPEN) {
              socket.send(buffer);
            }
          });
        }
      };
      recorder.onstop = () => {
        recordingRef.current = false;
        if (recorderRef.current === recorder) recorderRef.current = null;
        stream.getTracks().forEach((track) => track.stop());
        if (streamRef.current === stream) streamRef.current = null;
        if (wsRef.current === socket && !terminalRef.current) setStatus("processing");
        if (wsRef.current === socket && socket.readyState === WebSocket.OPEN) {
          socket.send(JSON.stringify({ type: "stop_recording" }));
        }
      };
      recorder.start(250);
    } catch (caught) {
      if (socket !== wsRef.current) return;
      stopTracks();
      const denied = caught instanceof DOMException && (
        caught.name === "NotAllowedError" || caught.name === "PermissionDeniedError"
      );
      setStatus("error");
      setError(denied
        ? "Microphone permission was denied. Allow microphone access, then retry."
        : "The microphone could not be started. Check your device and retry.");
    }
  }, [stopTracks]);

  const stopRecording = useCallback(() => {
    const recorder = recorderRef.current;
    if (recordingRef.current && recorder && recorder.state !== "inactive") {
      recorder.stop();
    } else {
      wsRef.current?.send(JSON.stringify({ type: "stop_recording" }));
    }
  }, []);

  const restart = useCallback(() => {
    if (recordingRef.current) recorderRef.current?.stop();
    stopTracks();
    clearPlayback();
    const oldSocket = wsRef.current;
    wsRef.current = null;
    if (oldSocket && oldSocket.readyState < WebSocket.CLOSING) oldSocket.close();
    terminalRef.current = false;
    terminalStatusRef.current = null;
    setMessages([]);
    setTranscriptPreview("");
    setFeedback(null);
    setTurnCount(0);
    setError(null);
    setStatus("connecting");
    setConnected(false);
    setSessionId(crypto.randomUUID());
  }, [clearPlayback, stopTracks]);

  return {
    status,
    connected,
    messages,
    transcriptPreview,
    feedback,
    turnCount,
    error,
    sessionId,
    startRecording,
    stopRecording,
    restart,
  };
}
