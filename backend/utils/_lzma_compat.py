"""patch missing lzma module on pyenv builds without xz.

must be called before importing anything that touches
sklearn/joblib/librosa/faster-whisper.
"""

import io
import sys


def ensure_lzma():
    try:
        import lzma
        # verify it's the real module, not our stub
        if hasattr(lzma, 'LZMAFile'):
            return
    except ImportError:
        pass

    # build a more complete stub
    import types

    _stub = types.ModuleType("lzma")

    class _LZMAError(Exception):
        pass

    class _LZMAFile(io.RawIOBase):
        def __init__(self, *args, **kwargs):
            raise _LZMAError("lzma not available — python built without xz/liblzma")

    class _LZMACompressor:
        def __init__(self, *args, **kwargs):
            raise _LZMAError("lzma not available")

    class _LZMADecompressor:
        def __init__(self, *args, **kwargs):
            raise _LZMAError("lzma not available")

    _stub.LZMAError = _LZMAError
    _stub.LZMAFile = _LZMAFile
    _stub.LZMACompressor = _LZMACompressor
    _stub.LZMADecompressor = _LZMADecompressor
    _stub.FORMAT_AUTO = 0
    _stub.FORMAT_XZ = 1
    _stub.FORMAT_ALONE = 2
    _stub.FORMAT_RAW = 3
    _stub.CHECK_NONE = 0
    _stub.CHECK_CRC32 = 1
    _stub.CHECK_CRC64 = 4
    _stub.CHECK_SHA256 = 10
    _stub.CHECK_UNKNOWN = 16
    _stub.PRESET_DEFAULT = 6
    _stub.PRESET_EXTREME = 0

    def _open(*args, **kwargs):
        raise _LZMAError("lzma not available")

    _stub.open = _open
    _stub.compress = lambda *a, **kw: (_ for _ in ()).throw(_LZMAError("lzma not available"))
    _stub.decompress = lambda *a, **kw: (_ for _ in ()).throw(_LZMAError("lzma not available"))
    _stub.is_check_supported = lambda check_id: False

    sys.modules["lzma"] = _stub
    sys.modules["_lzma"] = _stub
