"""bebebese beep synthesis — driven by syllable analysis.

takes user voice → extracts syllables + timing →
plays a beep per syllable with timing from the original speech.
"""

import random
import numpy as np
from backend.utils.transcription import transcribe_words
from backend.utils.analysis import analyze_voice


class BebebeseProcessor:
    def __init__(self):
        self.base_freq = 440
        self.sample_rate = 44100

    def process(self, input_path: str) -> tuple[np.ndarray, int]:
        words = transcribe_words(input_path)
        if not words:
            return np.zeros(4410, dtype=np.float32), self.sample_rate

        syllable_events = analyze_voice(input_path, words)
        if not syllable_events:
            return np.zeros(4410, dtype=np.float32), self.sample_rate

        audio = self._synthesize(syllable_events)
        return audio, self.sample_rate

    def _synthesize(self, events: list[dict]) -> np.ndarray:
        sr = self.sample_rate

        if not events:
            return np.zeros(4410, dtype=np.float32)

        end_time = max(e["end"] for e in events)
        total_samples = int(end_time * sr) + sr
        output = np.zeros(total_samples, dtype=np.float64)

        for event in events:
            start_sample = int(event["start"] * sr)
            # bebebese beeps are very short and uniform
            beep_duration = 0.06 + random.random() * 0.02
            n_samples = int(beep_duration * sr)

            freq = self.base_freq + random.randint(-30, 30)
            t = np.arange(n_samples, dtype=np.float64) / sr

            beep = np.sin(2 * np.pi * freq * t)

            # smooth envelope
            attack = min(int(n_samples * 0.1), 50)
            release = min(int(n_samples * 0.2), 100)
            env = np.ones(n_samples, dtype=np.float64)
            if attack > 0:
                env[:attack] = np.linspace(0, 1, attack)
            if release > 0:
                env[-release:] = np.linspace(1, 0, release)

            beep *= env

            end_idx = min(start_sample + len(beep), total_samples)
            copy_len = end_idx - start_sample
            output[start_sample:end_idx] += beep[:copy_len]

        output = np.trim_zeros(output, 'b')
        if len(output) == 0:
            return np.zeros(4410, dtype=np.float32)

        peak = np.abs(output).max()
        if peak > 0:
            output = output / peak * 0.85

        return output.astype(np.float32)
