"""miku voice synthesis — driven by syllable analysis.

takes user voice → extracts syllables + pitch + timing →
synthesizes each syllable as a vocaloid-style vocal sound
at miku's register with vibrato and brightness.
"""

import numpy as np
from backend.utils.transcription import transcribe_words
from backend.utils.analysis import analyze_voice, is_vowel

# arpabet vowel → base formant frequencies (f1, f2, f3) for vocal synthesis
VOWEL_FORMANTS = {
    'AA': (730, 1090, 2440),
    'AE': (660, 1720, 2410),
    'AH': (520, 1190, 2390),
    'AO': (570, 840, 2410),
    'AW': (630, 1020, 2380),
    'AY': (700, 1220, 2600),
    'EH': (530, 1840, 2480),
    'ER': (490, 1350, 1690),
    'EY': (440, 2020, 2600),
    'IH': (390, 1990, 2550),
    'IY': (270, 2290, 3010),
    'OW': (490, 910, 2440),
    'OY': (570, 840, 2410),
    'UH': (440, 1020, 2240),
    'UW': (300, 870, 2240),
}

# consonant types for shaping
FRICATIVES = {'F', 'S', 'SH', 'TH', 'V', 'Z', 'ZH', 'HH', 'DH'}
STOPS = {'B', 'D', 'G', 'K', 'P', 'T'}
NASALS = {'M', 'N', 'NG'}
LIQUIDS = {'L', 'R', 'W', 'Y'}

MIKU_PITCH_OFFSET = 1.6  # multiply pitch to get into miku's range


class MikuProcessor:
    def __init__(self):
        self.sample_rate = 44100
        self.vibrato_rate = 5.5
        self.vibrato_depth = 15  # cents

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

        # total duration
        end_time = max(e["end"] for e in events)
        total_samples = int(end_time * sr) + sr  # +1s padding
        output = np.zeros(total_samples, dtype=np.float64)

        for event in events:
            start_sample = int(event["start"] * sr)
            end_sample = int(event["end"] * sr)
            n_samples = end_sample - start_sample
            if n_samples <= 0:
                continue

            pitch_hz = event["pitch_hz"] * MIKU_PITCH_OFFSET
            phonemes = event["phonemes"]

            # synthesize this syllable
            syl_audio = self._synth_syllable(phonemes, pitch_hz, n_samples)

            # apply envelope
            syl_audio = self._apply_envelope(syl_audio)

            # mix into output
            end_idx = min(start_sample + len(syl_audio), total_samples)
            copy_len = end_idx - start_sample
            output[start_sample:end_idx] += syl_audio[:copy_len]

        # trim trailing silence
        output = np.trim_zeros(output, 'b')
        if len(output) == 0:
            return np.zeros(4410, dtype=np.float32)

        # normalize
        peak = np.abs(output).max()
        if peak > 0:
            output = output / peak * 0.92

        return output.astype(np.float32)

    def _synth_syllable(self, phonemes, pitch_hz, n_samples):
        sr = self.sample_rate
        t = np.arange(n_samples, dtype=np.float64) / sr

        # vibrato: modulate pitch
        vibrato = self.vibrato_depth * np.sin(2 * np.pi * self.vibrato_rate * t)
        freq = pitch_hz * (2 ** (vibrato / 1200))  # cents to ratio

        # generate phase from instantaneous frequency
        phase = 2 * np.pi * np.cumsum(freq) / sr

        # find the vowel in this syllable for formants
        vowel_ph = None
        for ph in phonemes:
            if is_vowel(ph):
                vowel_ph = ph.rstrip('012')
                break

        if vowel_ph and vowel_ph in VOWEL_FORMANTS:
            f1, f2, f3 = VOWEL_FORMANTS[vowel_ph]
        else:
            f1, f2, f3 = 520, 1190, 2390  # default AH

        # additive synthesis with formants
        # source: pulse-like waveform (sum of harmonics)
        source = np.zeros(n_samples, dtype=np.float64)
        for harmonic in range(1, 20):
            h_freq = harmonic
            amp = 1.0 / harmonic  # natural rolloff
            source += amp * np.sin(phase * h_freq)

        # simple formant filtering via resonant emphasis
        # weight harmonics near formant frequencies
        output = np.zeros(n_samples, dtype=np.float64)
        for harmonic in range(1, 20):
            h_freq_hz = pitch_hz * harmonic
            # formant weighting
            w1 = np.exp(-((h_freq_hz - f1) ** 2) / (2 * (f1 * 0.15) ** 2))
            w2 = np.exp(-((h_freq_hz - f2) ** 2) / (2 * (f2 * 0.12) ** 2))
            w3 = np.exp(-((h_freq_hz - f3) ** 2) / (2 * (f3 * 0.10) ** 2))
            weight = w1 * 1.0 + w2 * 0.7 + w3 * 0.3 + 0.02  # base level
            output += weight * np.sin(phase * harmonic) / harmonic

        # add consonant noise at the beginning if applicable
        for ph in phonemes:
            base_ph = ph.rstrip('012')
            if base_ph in FRICATIVES:
                noise_len = min(int(sr * 0.04), n_samples)
                noise = np.random.randn(noise_len) * 0.15
                noise_env = np.linspace(1, 0, noise_len)
                output[:noise_len] += noise * noise_env
                break
            elif base_ph in STOPS:
                burst_len = min(int(sr * 0.015), n_samples)
                burst = np.random.randn(burst_len) * 0.2
                burst_env = np.linspace(1, 0, burst_len)
                output[:burst_len] += burst * burst_env
                break

        # brightness: slight high-freq emphasis (miku is bright)
        if len(output) > 1:
            output = output + 0.15 * np.diff(output, prepend=output[0])

        return output

    def _apply_envelope(self, audio):
        n = len(audio)
        attack = min(int(n * 0.06), 200)
        release = min(int(n * 0.12), 400)
        env = np.ones(n, dtype=np.float64)
        if attack > 0:
            env[:attack] = np.linspace(0, 1, attack)
        if release > 0:
            env[-release:] = np.linspace(1, 0, release)
        return audio * env
