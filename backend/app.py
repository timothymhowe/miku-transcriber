import os
import uuid
import tempfile
from pathlib import Path

from fastapi import FastAPI, UploadFile, File, HTTPException
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse, JSONResponse
from fastapi.middleware.cors import CORSMiddleware

from backend.config import HOST, PORT, UPLOAD_DIR

app = FastAPI(title="miku-transcriber")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

# ensure upload dir exists
os.makedirs(UPLOAD_DIR, exist_ok=True)


@app.get("/api/health")
async def health():
    return {"status": "ok", "effects": ["miku", "animalese", "bebebese", "pitch_shift", "reverb"]}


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
        if f.startswith(audio_id):
            upload_path = os.path.join(UPLOAD_DIR, f)
            break

    if not upload_path or not os.path.exists(upload_path):
        raise HTTPException(status_code=404, detail="audio not found")

    # for now, just return the original audio (passthrough)
    # effects processing will be wired up later
    return FileResponse(
        upload_path,
        media_type="audio/webm",
        headers={"X-Effects-Applied": ",".join(effects) if effects else "none (passthrough)"},
    )


# serve frontend static files
app.mount("/", StaticFiles(directory="frontend", html=True), name="frontend")


if __name__ == "__main__":
    import uvicorn
    uvicorn.run("backend.app:app", host=HOST, port=PORT, reload=True)
