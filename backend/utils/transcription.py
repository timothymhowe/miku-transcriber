"""speech-to-text with word-level timestamps using faster-whisper."""

from backend.utils._lzma_compat import ensure_lzma  # noqa: F401
ensure_lzma()

from faster_whisper import WhisperModel

_model = None


def get_model(model_size: str = "base"):
    global _model
    if _model is None:
        _model = WhisperModel(model_size, device="cpu", compute_type="int8")
    return _model


def transcribe(audio_path: str, model_size: str = "base") -> str:
    """simple transcription, returns text only."""
    model = get_model(model_size)
    segments, _ = model.transcribe(audio_path, beam_size=3)
    text = " ".join(seg.text for seg in segments).strip()
    return text


def transcribe_words(audio_path: str, model_size: str = "base") -> list[dict]:
    """transcribe with word-level timestamps.

    returns list of {word, start, end} dicts.
    """
    model = get_model(model_size)
    segments, _ = model.transcribe(audio_path, beam_size=3, word_timestamps=True)

    words = []
    for segment in segments:
        if segment.words:
            for w in segment.words:
                words.append({
                    "word": w.word.strip(),
                    "start": w.start,
                    "end": w.end,
                })

    return words
