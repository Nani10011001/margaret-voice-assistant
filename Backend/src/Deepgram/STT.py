import asyncio
import time
from typing import Awaitable, Callable
from deepgram import AsyncDeepgramClient
from deepgram.core.events import EventType
from deepgram.listen.v1.types.listen_v1results import ListenV1Results
from deepgram.listen.v1.types.listen_v1utterance_end import ListenV1UtteranceEnd
from websockets.exceptions import ConnectionClosedError


class DeepgramService:

    def __init__(self, api_key: str):
        if not api_key:
            raise ValueError("Deepgram API key is required")
        self.client = AsyncDeepgramClient(api_key=api_key)
        self.connection = None
        self._listen_task = None
        self._cm = None
        self._keepalive_task = None

        self.transcript_queue = asyncio.Queue()
        self._transcript_lock = asyncio.Lock()
        self._final_segments: list[str] = []
        self._segment_confidences: list[float] = []
        self._last_submitted_transcript = ""
        self._last_submitted_at = 0.0
        self.on_user_speaking: Callable[[], Awaitable[None]] | None = None
        self.user_is_speaking = False

    async def connect_stt(self):
        """Connect to Deepgram Speech-to-Text."""
        self._cm = self.client.listen.v1.connect(
            model="nova-3",
            language="en",
            encoding="opus",
            smart_format=True,
            interim_results=True,
            endpointing=3000,
            utterance_end_ms="3000",
            vad_events=True,
            keyterm=[
                "Margaret",
                "shower",
                "having a shower",
                "going for a shower",
                "wash at the sink",
                "personal care",
            ],
            replace=[
                "martha:Margaret",
                "shava:shower",
                "shiva:shower",
                "shabbat:shower",
                "foshawa:shower",
            ],
        )
        self.connection = await self._cm.__aenter__()

        self.connection.on(EventType.OPEN, self._on_open)
        self.connection.on(EventType.MESSAGE, self._on_message)
        self.connection.on(EventType.ERROR, self._on_error)
        self.connection.on(EventType.CLOSE, self._on_close)

        self._listen_task = asyncio.create_task(self.connection.start_listening())
        self._keepalive_task = asyncio.create_task(self._send_keepalive())
        print("Deepgram Connected")

    async def _send_keepalive(self):
        """Keep the socket alive during silence (e.g. while the agent is speaking)."""
        try:
            while True:
                await asyncio.sleep(5)  # comfortably under Deepgram's 10s timeout
                if self.connection:
                    await self.connection.send_keep_alive()
        except asyncio.CancelledError:
            pass
        except Exception as e:
            print("Keepalive error:", e)

    async def send_audio(self, audio: bytes):
        """Send microphone audio to Deepgram with auto-reconnect on connection loss."""
        if not self.connection:
            print("Connection not available, attempting to reconnect...")
            await self.connect_stt()

        try:
            if self.connection:
                await self.connection.send_media(audio)
        except ConnectionClosedError as e:
            print(f"Deepgram connection lost: {e}. Attempting to reconnect...")
            await self._teardown_connection()
            await asyncio.sleep(0.5)
            await self.connect_stt()

            if self.connection:
                await self.connection.send_media(audio)

    async def _teardown_connection(self):
        """Cancel background tasks and close the underlying connection cleanly."""
        if self._listen_task:
            self._listen_task.cancel()
        if self._keepalive_task:
            self._keepalive_task.cancel()
        if self._cm:
            try:
                await self._cm.__aexit__(None, None, None)
            except Exception:
                pass

        self.connection = None
        self._listen_task = None
        self._keepalive_task = None
        self._cm = None

    async def close(self):
        """Close Deepgram connection."""
        await self._teardown_connection()

    async def _on_open(self, *_):
        print("Deepgram Connected")

    async def _on_error(self, *args, **kwargs):
        error = kwargs.get("error") or (args[0] if args else None)
        print("Deepgram error:", error)

    async def _on_close(self, *args, **kwargs):
        print("Deepgram connection closed")

    async def _on_message(self, *args, **kwargs):
        result = kwargs.get("data") or (args[0] if args else None)

        if isinstance(result, ListenV1UtteranceEnd):
            await self._flush_final_segments()
            return

        if not isinstance(result, ListenV1Results):
            return

        alternative = result.channel.alternatives[0]
        transcript = alternative.transcript.strip()

        if not transcript:
            if result.speech_final:
                await self._flush_final_segments()
            return

        if not result.is_final:
            await self.transcript_queue.put(
                ("interim", transcript, None, time.monotonic())
            )
            if (
                len(transcript.strip()) >= 3
                and not self.user_is_speaking
                and self.on_user_speaking
            ):
                self.user_is_speaking = True

                try:
                    await self.on_user_speaking()
                except asyncio.CancelledError:
                    raise
                except Exception as e:
                    print("Deepgram on_user_speaking callback error:", e)

            if result.speech_final:
                await self._flush_final_segments()
            return

        confidence = getattr(alternative, "confidence", None)
        async with self._transcript_lock:
            self._final_segments.append(transcript)
            if isinstance(confidence, (int, float)):
                self._segment_confidences.append(float(confidence))

            if result.speech_final:
                await self._flush_final_segments_locked()

    async def _flush_final_segments(self):
        async with self._transcript_lock:
            await self._flush_final_segments_locked()

    async def _flush_final_segments_locked(self):
        if not self._final_segments:
            return

        transcript = " ".join(self._final_segments).strip()
        confidence = (
            sum(self._segment_confidences) / len(self._segment_confidences)
            if self._segment_confidences
            else None
        )
        self._final_segments.clear()
        self._segment_confidences.clear()
        self.user_is_speaking = False

        if transcript:
            normalized = " ".join(transcript.lower().split())
            now = time.monotonic()
            if (
                normalized == self._last_submitted_transcript
                and now - self._last_submitted_at < 5
            ):
                return

            self._last_submitted_transcript = normalized
            self._last_submitted_at = now
            print(f"Transcript: '{transcript}'")
            await self.transcript_queue.put(
                ("final", transcript, confidence, now)
            )