"""reverb effect — real implementation using convolution with synthetic impulse."""

import numpy as np
from scipy import signal
import librosa


class ReverbProcessor:
    def __init__(self, decay: float = 0.4, room_size: float = 0.6):
        self.decay = decay
        self.room_size = room_size

    def process(self, input_path: str) -> tuple[np.ndarray, int]:
        y, sr = librosa.load(input_path, sr=None)

        # generate synthetic impulse response
        ir = self._make_impulse(sr)

        # convolve
        wet = signal.fftconvolve(y, ir, mode='full')[:len(y)]

        # mix dry + wet
        mixed = y * 0.6 + wet * self.decay

        # normalize
        peak = np.abs(mixed).max()
        if peak > 0:
            mixed = mixed / peak * 0.95

        return mixed.astype(np.float32), sr

    def _make_impulse(self, sr):
        """create a simple exponential decay impulse response."""
        duration = self.room_size  # seconds
        n = int(sr * duration)
        t = np.linspace(0, duration, n, dtype=np.float32)

        # exponential decay with some early reflections
        ir = np.random.randn(n).astype(np.float32) * np.exp(-4 * t / duration)

        # early reflections
        for delay_ms in [20, 35, 50, 70]:
            idx = int(sr * delay_ms / 1000)
            if idx < n:
                ir[idx] += 0.3 * np.exp(-delay_ms / 100)

        # normalize IR
        ir = ir / np.abs(ir).max()
        return ir
