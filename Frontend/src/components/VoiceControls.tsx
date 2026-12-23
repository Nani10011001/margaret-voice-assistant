import { Mic, MicOff, Square, Volume2 } from "lucide-react";
import type { VoiceStatus } from "../types/simulation";

interface Props {
  status: VoiceStatus;
  connected: boolean;
  onStart: () => void;
  onStop: () => void;
  onRestart: () => void;
}

export function VoiceControls({ status, connected, onStart, onStop, onRestart }: Props) {
  const listening = status === "listening";
  const terminal =
    status === "feedback" ||
    status === "completed" ||
    status === "trainer_redirect";
  const disabled = terminal || status === "connecting" || status === "processing" || status === "speaking" || !connected;

  return (
    <section className="rounded-[28px] border border-[#dbe3dc] bg-[#f9faf6] px-5 py-5 text-center">
      <div className="flex items-center justify-center gap-3">
        {status === "speaking" && (
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#e7efe8] text-[#315e52]" aria-label="Margaret is speaking">
            <Volume2 size={21} />
          </div>
        )}
        <button
          type="button"
          aria-label={listening ? "Stop microphone recording" : "Start microphone recording"}
          onClick={listening ? onStop : onStart}
          disabled={disabled && !listening}
          className="flex h-16 w-16 items-center justify-center rounded-full bg-[#214f46] text-white shadow-[0_10px_24px_rgba(33,79,70,0.24)] transition hover:bg-[#1a433b] disabled:cursor-not-allowed disabled:bg-[#9aa7a1] focus:outline-none focus-visible:ring-4 focus-visible:ring-[#9bc1b1]"
        >
          {disabled || terminal ? <MicOff size={27} /> : <Mic size={27} />}
        </button>
        {listening && (
          <button
            type="button"
            aria-label="Stop recording"
            onClick={onStop}
            className="flex h-12 w-12 items-center justify-center rounded-full border border-[#bfcac3] bg-white text-[#314d44] shadow-sm focus:outline-none focus-visible:ring-4 focus-visible:ring-[#9bc1b1]"
          >
            <Square size={18} fill="currentColor" />
          </button>
        )}
      </div>
      <p className="mt-3 text-xs leading-5 text-[#66776f]">
        Speak naturally, then press stop when you have finished.
      </p>
      {(terminal || status === "error") && (
        <button
          type="button"
          onClick={onRestart}
          className="mt-3 rounded-xl border border-[#b9c9bf] bg-white px-4 py-2 text-sm font-semibold text-[#214f46] focus:outline-none focus-visible:ring-4 focus-visible:ring-[#9bc1b1]"
        >
          Start new simulation
        </button>
      )}
    </section>
  );
}
