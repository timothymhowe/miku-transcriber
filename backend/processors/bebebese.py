"""bebebese beep synthesis — stub for now."""


class BebebeseProcessor:
    def __init__(self):
        self.base_freq = 440

    def process(self, audio_data, sample_rate: int):
        # TODO: transcribe audio → text → beep synthesis
        # passthrough for now
        return audio_data, sample_rate
