"""pitch shift effect — stub for now."""


class PitchShiftProcessor:
    def __init__(self, semitones: float = 0):
        self.semitones = semitones

    def process(self, audio_data, sample_rate: int):
        # TODO: pitch shift using librosa
        # passthrough for now
        return audio_data, sample_rate
