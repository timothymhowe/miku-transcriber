import os
from dotenv import load_dotenv

load_dotenv()

RVC_MODEL_PATH = os.getenv("RVC_MODEL_PATH", "backend/models/miku_v2.pth")
WHISPER_MODEL = os.getenv("WHISPER_MODEL", "small")
DEVICE = os.getenv("DEVICE", "cpu")
HOST = os.getenv("HOST", "0.0.0.0")
PORT = int(os.getenv("PORT", "8000"))
UPLOAD_DIR = os.getenv("UPLOAD_DIR", "tmp/uploads")
