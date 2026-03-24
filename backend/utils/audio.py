"""audio format conversion utilities — no ffmpeg."""

import io
import numpy as np


def webm_to_wav(webm_bytes: bytes) -> tuple[np.ndarray, int]:
    """convert webm/opus bytes to numpy array + sample rate.

    uses soundfile which relies on libsndfile.
    falls back to torchaudio if soundfile can't handle it.
    """
    try:
        import soundfile as sf
        data, sr = sf.read(io.BytesIO(webm_bytes))
        return data, sr
    except Exception:
        import torchaudio
        import torch
        # torchaudio can handle more formats
        buf = io.BytesIO(webm_bytes)
        waveform, sr = torchaudio.load(buf)
        return waveform.numpy().squeeze(), sr


def to_mono(audio: np.ndarray) -> np.ndarray:
    """convert stereo to mono by averaging channels."""
    if audio.ndim > 1:
        return audio.mean(axis=-1)
    return audio


def normalize(audio: np.ndarray) -> np.ndarray:
    """normalize audio to [-1, 1] range."""
    peak = np.abs(audio).max()
    if peak > 0:
        return audio / peak
    return audio
