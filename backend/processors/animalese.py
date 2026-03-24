"""animalese synthesis — stub for now."""


class AnimaleseProcessor:
    def __init__(self):
        self.samples = {}

    def load_samples(self, samples_dir: str):
        # TODO: load a-z wav samples
        pass

    def process(self, audio_data, sample_rate: int):
        # TODO: transcribe audio → text → animalese synthesis
        # passthrough for now
        return audio_data, sample_rate
