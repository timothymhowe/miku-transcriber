from backend.utils._lzma_compat import ensure_lzma
ensure_lzma()  # must run before any sklearn/joblib/librosa imports

import os
import uuid
import tempfile
from pathlib import Path

import numpy as np
import soundfile as sf
from fastapi import FastAPI, UploadFile, File, HTTPException
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse, JSONResponse
from fastapi.middleware.cors import CORSMiddleware

from backend.config import HOST, PORT, UPLOAD_DIR
from backend.processors.miku import MikuProcessor
from backend.processors.animalese import AnimaleseProcessor
from backend.processors.bebebese import BebebeseProcessor
from backend.processors.pitch_shift import PitchShiftProcessor
from backend.processors.reverb import ReverbProcessor

app = FastAPI(title="miku-transcriber")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

os.makedirs(UPLOAD_DIR, exist_ok=True)
os.makedirs(os.path.join(UPLOAD_DIR, "processed"), exist_ok=True)

# init processors
processors = {
    "miku": MikuProcessor(),
    "animalese": AnimaleseProcessor(),
    "bebebese": BebebeseProcessor(),
    "pitch shift": PitchShiftProcessor(),
    "reverb": ReverbProcessor(),
    "delay": ReverbProcessor(decay=0.3, room_size=0.3),  # delay is light reverb for now
}


@app.get("/api/health")
async def health():
    return {"status": "ok", "effects": list(processors.keys())}


@app.post("/api/upload")
async def upload_audio(file: UploadFile = File(...)):
    audio_id = str(uuid.uuid4())
    ext = Path(file.filename).suffix if file.filename else ".webm"
    save_path = os.path.join(UPLOAD_DIR, f"{audio_id}{ext}")
    content = await file.read()
    with open(save_path, "wb") as f:
        f.write(content)
    return {"audio_id": audio_id, "filename": f"{audio_id}{ext}"}


@app.post("/api/process")
async def process_audio(request: dict):
    audio_id = request.get("audio_id")
    effects = request.get("effects", [])

    if not audio_id:
        raise HTTPException(status_code=400, detail="audio_id required")

    # find the uploaded file
    upload_path = None
    for f in os.listdir(UPLOAD_DIR):
        if f.startswith(audio_id) and os.path.isfile(os.path.join(UPLOAD_DIR, f)):
            upload_path = os.path.join(UPLOAD_DIR, f)
            break

    if not upload_path or not os.path.exists(upload_path):
        raise HTTPException(status_code=404, detail="audio not found")

    wav_path = upload_path

    if not effects:
        return FileResponse(wav_path, media_type="audio/wav")

    # run through effect chain
    current_path = wav_path
    output_path = None

    for i, effect_name in enumerate(effects):
        effect_name_lower = effect_name.lower().strip()
        processor = processors.get(effect_name_lower)

        if not processor:
            continue

        try:
            audio_out, sr_out = processor.process(current_path)

            # save intermediate/final result
            output_path = os.path.join(
                UPLOAD_DIR, "processed",
                f"{audio_id}_{'_'.join(effects[:i+1])}.wav"
            )
            sf.write(output_path, audio_out, sr_out)
            current_path = output_path

        except Exception as e:
            raise HTTPException(
                status_code=500,
                detail=f"effect '{effect_name}' failed: {e}"
            )

    if output_path and os.path.exists(output_path):
        return FileResponse(output_path, media_type="audio/wav")
    else:
        return FileResponse(wav_path, media_type="audio/wav")


# serve frontend
app.mount("/", StaticFiles(directory="frontend", html=True), name="frontend")

if __name__ == "__main__":
    import uvicorn
    uvicorn.run("backend.app:app", host=HOST, port=PORT, reload=True)
