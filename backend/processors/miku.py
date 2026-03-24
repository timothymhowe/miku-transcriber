"""miku voice conversion via RVC — stub for now."""


class MikuProcessor:
    def __init__(self):
        self.loaded = False

    def load_model(self, model_path: str):
        # TODO: load RVC model
        self.loaded = True

    def process(self, audio_data, sample_rate: int):
        # TODO: run RVC inference
        # passthrough for now
        return audio_data, sample_rate
