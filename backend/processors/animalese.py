"""animalese synthesis — driven by syllable analysis.

takes user voice → extracts syllables + pitch + timing →
synthesizes each syllable as a short vocal chirp at a
randomized pitch, animal crossing style.
"""

import random
import numpy as np
from backend.utils.transcription import transcribe_words
from backend.utils.analysis import analyze_voice, is_vowel

# simplified vowel sounds — each vowel gets a formant pair
VOWEL_SOUNDS = {
    'AA': (730, 1090), 'AE': (660, 1720), 'AH': (520, 1190),
    'AO': (570, 840),  'AW': (630, 1020), 'AY': (700, 1220),
    'EH': (530, 1840), 'ER': (490, 1350), 'EY': (440, 2020),
    'IH': (390, 1990), 'IY': (270, 2290), 'OW': (490, 910),
    'OY': (570, 840),  'UH': (440, 1020), 'UW': (300, 870),
}

# animalese is pitched way up and wobbly
PITCH_MULT = 2.2  # pitch everything way up
PITCH_WOBBLE = 0.4  # random variation range


class AnimaleseProcessor:
    def __init__(self):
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
            duration = event["end"] - event["start"]

            # animalese clips each syllable short
            clip_duration = min(duration, 0.12)
            n_samples = int(clip_duration * sr)
            if n_samples <= 0:
                continue

            phonemes = event["phonemes"]
            base_pitch = event["pitch_hz"]

            # animalese pitch: way up + random wobble
            pitch = base_pitch * PITCH_MULT * (1 + random.uniform(-PITCH_WOBBLE, PITCH_WOBBLE))

            syl_audio = self._synth_chirp(phonemes, pitch, n_samples)

            # sharp envelope — quick attack, quick release
            syl_audio = self._chirp_envelope(syl_audio)

            end_idx = min(start_sample + len(syl_audio), total_samples)
            copy_len = end_idx - start_sample
            output[start_sample:end_idx] += syl_audio[:copy_len]

        output = np.trim_zeros(output, 'b')
        if len(output) == 0:
            return np.zeros(4410, dtype=np.float32)

        peak = np.abs(output).max()
        if peak > 0:
            output = output / peak * 0.9

        return output.astype(np.float32)

    def _synth_chirp(self, phonemes, pitch_hz, n_samples):
        """synthesize a short chirpy vowel sound."""
        sr = self.sample_rate
        t = np.arange(n_samples, dtype=np.float64) / sr

        # find the vowel for formant shape
        vowel_ph = None
        for ph in phonemes:
            if is_vowel(ph):
                vowel_ph = ph.rstrip('012')
                break

        if vowel_ph and vowel_ph in VOWEL_SOUNDS:
            f1, f2 = VOWEL_SOUNDS[vowel_ph]
        else:
            f1, f2 = 520, 1190  # default

        # scale formants up with pitch
        f1_scaled = f1 * (pitch_hz / 200)
        f2_scaled = f2 * (pitch_hz / 200)

        # simple additive synthesis
        sig = (
            0.5 * np.sin(2 * np.pi * pitch_hz * t) +
            0.25 * np.sin(2 * np.pi * pitch_hz * 2 * t) +
            0.15 * np.sin(2 * np.pi * f1_scaled * 0.5 * t) +
            0.1 * np.sin(2 * np.pi * f2_scaled * 0.3 * t)
        )

        return sig

    def _chirp_envelope(self, audio):
        """sharp attack, quick release — that snappy AC sound."""
        n = len(audio)
        attack = min(int(n * 0.05), 50)
        release = min(int(n * 0.25), 200)
        env = np.ones(n, dtype=np.float64)
        if attack > 0:
            env[:attack] = np.linspace(0, 1, attack)
        if release > 0:
            env[-release:] = np.linspace(1, 0, release)
        return audio * env
