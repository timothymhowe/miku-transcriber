"""pitch shift effect — real implementation using librosa."""

import numpy as np
import librosa


class PitchShiftProcessor:
    def __init__(self, semitones: float = 4):
        self.semitones = semitones

    def process(self, input_path: str) -> tuple[np.ndarray, int]:
        y, sr = librosa.load(input_path, sr=None)
        y_shifted = librosa.effects.pitch_shift(y, sr=sr, n_steps=self.semitones)

        peak = np.abs(y_shifted).max()
        if peak > 0:
            y_shifted = y_shifted / peak * 0.95

        return y_shifted.astype(np.float32), sr
