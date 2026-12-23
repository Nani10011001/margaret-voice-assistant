import asyncio
import json
import os

from dotenv import load_dotenv
from fastapi import WebSocket, WebSocketDisconnect

from .Agent.agent import client_payload, run_turn
from .Deepgram.STT import DeepgramService
from .Deepgram.TTS import Deepgram_TTS_service
from langsmith import traceable




async def margaret_websocket(websocket: WebSocket):
    await websocket.accept()

    deepgram_key = os.getenv("DEEPGRAM_API_KEY")
    if not deepgram_key:
        await websocket.send_json(
            {"type": "error", "message": "Speech services are not configured."}
        )
        await websocket.close(code=1011)
        return

    stt = DeepgramService(deepgram_key)
    tts = Deepgram_TTS_service(deepgram_key)
    terminal = False
    session_id = "server-session"
    last_sent_transcript = ""
    last_sent_at = 0.0
    stt_task = None

    try:
        await stt.connect_stt()

        async def consume_transcripts():
            nonlocal terminal, session_id, last_sent_transcript, last_sent_at
            while not terminal:
                event_type, transcript, confidence, received_at = (
                    await stt.transcript_queue.get()
                )

                transcript = transcript.strip()
                if event_type == "interim":
                    await websocket.send_json(
                        {"type": "transcript", "text": transcript, "final": False}
                    )
                    continue

                if not transcript:
                    await websocket.send_json(
                        {"type": "error", "message": "No speech was detected. Please try again."}
                    )
                    continue

                normalized = " ".join(transcript.lower().split())
                if (
                    normalized == last_sent_transcript
                    and received_at - last_sent_at < 5
                ):
                    continue

                last_sent_transcript = normalized
                last_sent_at = received_at

                await websocket.send_json(
                    {"type": "transcript", "text": transcript, "final": True}
                )

                speech_metrics = {"word_count": len(transcript.split())}
                if isinstance(confidence, (int, float)):
                    speech_metrics["stt_confidence"] = float(confidence)

                try:
                    state = await run_turn(
                        session_id=session_id,
                        transcript=transcript,
                        speech_metrics=speech_metrics,
                        max_turns=8,
                    )
                    payload = client_payload(state)
                except Exception as exc:
                    await websocket.send_json(
                        {
                            "type": "error",
                            "message": f"Margaret could not process that turn: {exc}",
                        }
                    )
                    continue

                await websocket.send_json(payload)

                if payload["stage"] in {"completed", "trainer_redirect"}:
                    terminal = True
                    await stt.close()

                if payload["text"]:
                    await websocket.send_json(
                        {"type": "audio_start", "mime_type": "audio/mpeg"}
                    )
                    try:
                        async for audio_chunk in tts.stream(payload["text"]):
                            await websocket.send_bytes(audio_chunk)
                    except Exception as exc:
                        await websocket.send_json(
                            {"type": "error", "message": f"Speech playback could not be generated: {exc}"}
                        )
                    await websocket.send_json({"type": "audio_end"})

        stt_task = asyncio.create_task(consume_transcripts())

        await websocket.send_json(
            {
                "type": "agent_response",
                "text": "Hello. I’m Margaret. You can speak naturally, and we’ll take things one step at a time.",
                "stage": "opening",
                "turn_count": 0,
                "trainer_required": False,
                "should_end": False,
                "final_feedback": None,
            }
        )

        while True:
            message = await websocket.receive()

            if message["type"] == "websocket.disconnect":
                break

            if "text" in message:
                data = json.loads(message["text"])
                message_type = data.get("type")

                if message_type == "session_start":
                    session_id = str(data.get("session_id") or "server-session")
                elif message_type == "stop_recording":
                    continue

            elif "bytes" in message:
                if terminal:
                    continue
                await stt.send_audio(message["bytes"])

    except WebSocketDisconnect:
        pass
    except json.JSONDecodeError:
        await websocket.send_json(
            {"type": "error", "message": "Invalid WebSocket message."}
        )
    except Exception as exc:
        try:
            await websocket.send_json(
                {"type": "error", "message": f"Connection error: {exc}"}
            )
        except Exception:
            pass
    finally:
        if stt_task:
            stt_task.cancel()
        await stt.close()
