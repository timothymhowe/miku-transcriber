"""reverb effect — stub for now."""


class ReverbProcessor:
    def __init__(self, decay: float = 0.5):
        self.decay = decay

    def process(self, audio_data, sample_rate: int):
        # TODO: apply reverb via convolution
        # passthrough for now
        return audio_data, sample_rate
