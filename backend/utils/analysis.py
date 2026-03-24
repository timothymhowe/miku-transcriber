"""voice analysis — extract phonemes, pitch contour, and timing from audio."""

import numpy as np
import librosa
from g2p_en import G2p

_g2p = None


def get_g2p():
    global _g2p
    if _g2p is None:
        _g2p = G2p()
    return _g2p


# vowel phonemes in arpabet — these are the syllable nuclei
VOWELS = {
    'AA', 'AE', 'AH', 'AO', 'AW', 'AY', 'EH', 'ER', 'EY',
    'IH', 'IY', 'OW', 'OY', 'UH', 'UW',
}


def is_vowel(phoneme: str) -> bool:
    """check if a phoneme is a vowel (strip stress digit)."""
    return phoneme.rstrip('012') in VOWELS


def word_to_syllables(word: str) -> list[list[str]]:
    """convert a word to list of syllables, each syllable is list of phonemes.

    syllable boundaries are placed before each vowel phoneme.
    """
    g2p = get_g2p()
    phonemes = g2p(word)
    # filter out spaces and punctuation
    phonemes = [p for p in phonemes if p.strip() and p.isalpha() or any(c.isalpha() for c in p)]

    if not phonemes:
        return []

    syllables = []
    current = []

    for ph in phonemes:
        if is_vowel(ph) and current:
            # check if current syllable already has a vowel
            has_vowel = any(is_vowel(p) for p in current)
            if has_vowel:
                syllables.append(current)
                current = [ph]
            else:
                current.append(ph)
        else:
            current.append(ph)

    if current:
        syllables.append(current)

    return syllables


def extract_pitch(audio_path: str, sr: int = None) -> tuple[np.ndarray, np.ndarray, int]:
    """extract pitch contour from audio using pyin.

    returns (times, frequencies, sample_rate).
    frequencies are in Hz, 0 where unvoiced.
    """
    y, sr = librosa.load(audio_path, sr=sr)

    f0, voiced_flag, voiced_probs = librosa.pyin(
        y, fmin=60, fmax=600, sr=sr
    )

    times = librosa.times_like(f0, sr=sr)

    # replace NaN with 0
    f0 = np.nan_to_num(f0, nan=0.0)

    return times, f0, sr


def get_pitch_at_time(times, f0, t):
    """get interpolated pitch at a specific time."""
    if len(times) == 0:
        return 200.0  # default

    idx = np.searchsorted(times, t)
    idx = np.clip(idx, 0, len(f0) - 1)

    freq = f0[idx]
    if freq <= 0:
        # find nearest voiced frame
        voiced = np.where(f0 > 0)[0]
        if len(voiced) > 0:
            nearest = voiced[np.argmin(np.abs(voiced - idx))]
            freq = f0[nearest]
        else:
            freq = 200.0

    return freq


def analyze_voice(audio_path: str, words: list[dict]) -> list[dict]:
    """full analysis: words → syllables with timing and pitch.

    returns list of syllable events:
    {phonemes, start, end, pitch_hz, word}
    """
    times, f0, sr = extract_pitch(audio_path)

    syllable_events = []

    for word_info in words:
        word = word_info["word"]
        w_start = word_info["start"]
        w_end = word_info["end"]
        w_duration = w_end - w_start

        syllables = word_to_syllables(word)
        if not syllables:
            continue

        # distribute word duration evenly across syllables
        syl_duration = w_duration / len(syllables)

        for i, syl_phonemes in enumerate(syllables):
            syl_start = w_start + i * syl_duration
            syl_end = syl_start + syl_duration
            syl_mid = (syl_start + syl_end) / 2

            pitch = get_pitch_at_time(times, f0, syl_mid)

            syllable_events.append({
                "phonemes": syl_phonemes,
                "start": syl_start,
                "end": syl_end,
                "pitch_hz": float(pitch),
                "word": word,
            })

    return syllable_events
