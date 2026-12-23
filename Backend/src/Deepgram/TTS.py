from collections.abc import AsyncIterator

from deepgram import AsyncDeepgramClient


class Deepgram_TTS_service:
    def __init__(self, api_key: str):
        if not api_key:
            raise ValueError("Deepgram API key is required")
        self.client = AsyncDeepgramClient(api_key=api_key)

    async def stream(self, text: str) -> AsyncIterator[bytes]:
        async for chunk in self.client.speak.v1.audio.generate(
            text=text,
            model="aura-2-athena-en",
            encoding="mp3"
        ):
            if chunk:
                yield chunk