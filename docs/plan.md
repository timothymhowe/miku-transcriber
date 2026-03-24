# miku-transcriber plan

## context

fun side project: voice input → miku vocaloid / animal crossing voice synthesis. user records voice in browser, audio gets processed through effects, and played back transformed.

the UI is a **node-graph editor** — you record audio "bubbles" and drag-connect them to effect nodes (miku voice, animalese, bebebese, etc.). effects are dummy/placeholder for now, we'll wire up the real processors later.

aesthetic: **kendrick lamar's "untitled unmastered"** — raw, minimalist, handwritten/typewriter text, cream/off-white background, black ink, that burned-CD-with-sharpie energy.

## tech stack

- **backend**: python + fastapi
- **frontend**: vanilla js (or lightweight lib for node graph)
- **recording**: NO ffmpeg — use `sounddevice` + `soundfile` on backend, `MediaRecorder` API in browser
- **audio processing**: `numpy`, `scipy`, `pydub`, `torchaudio` for format conversion instead of ffmpeg

## alternative recording/audio libraries (no ffmpeg)

| library | purpose |
|---------|---------|
| `sounddevice` | PortAudio wrapper, record/play audio in python |
| `soundfile` (libsndfile) | read/write wav, flac, ogg without ffmpeg |
| `scipy.io.wavfile` | basic wav read/write |
| `torchaudio` | load/save/resample audio (torch backend) |
| `pydub` | audio manipulation (can use soundfile backend instead of ffmpeg) |
| `librosa` | audio analysis, pitch shifting, resampling |

browser-side: `MediaRecorder` API is fine — it captures webm/opus natively. backend converts to wav using `soundfile` or `torchaudio` instead of ffmpeg.

## project structure

```
miku-transcriber/
├── backend/
│   ├── app.py                    # fastapi main app, routes
│   ├── config.py                 # settings, env vars
│   ├── requirements.txt
│   ├── processors/               # effect processors (dummy for now)
│   │   ├── __init__.py
│   │   ├── miku.py               # rvc voice conversion (stub)
│   │   ├── animalese.py          # animalese synthesis (stub)
│   │   ├── bebebese.py           # bebebese beeps (stub)
│   │   ├── pitch_shift.py        # pitch shift effect (stub)
│   │   └── reverb.py             # reverb effect (stub)
│   ├── utils/
│   │   ├── __init__.py
│   │   └── audio.py              # audio format conversion (no ffmpeg)
│   └── models/                   # rvc model weights (gitignored, for later)
│       └── .gitkeep
├── frontend/
│   ├── index.html                # single page app
│   ├── css/
│   │   └── style.css             # untitled unmastered aesthetic
│   ├── js/
│   │   ├── app.js                # main app init
│   │   ├── recorder.js           # mic capture via MediaRecorder
│   │   ├── node-graph.js         # node graph engine (drag, connect, render)
│   │   ├── nodes.js              # node type definitions (audio bubble, effects)
│   │   └── player.js             # audio playback
│   └── assets/
│       └── fonts/                # handwritten/typewriter fonts
├── scripts/
│   ├── download_models.py        # fetch rvc model (for later)
│   └── generate_samples.py       # generate animalese samples (for later)
├── .env.example
├── .gitignore
└── Makefile
```

## UI design — node graph editor

### concept
- **canvas**: full-screen cream/off-white background, subtle paper texture
- **record button**: somewhere accessible, creates a new "audio bubble" node on the canvas
- **audio bubble nodes**: small draggable circles/rounded rects with a waveform preview inside. handwritten-style label showing duration. can be connected to effect nodes via dragging
- **effect nodes**: rectangular nodes with handwritten labels ("miku", "animalese", "bebebese", "pitch", "reverb", etc.). have input port on left, output port on right
- **connections**: hand-drawn style lines (slightly wobbly/organic) connecting output ports to input ports
- **output node**: a "speaker" or "play" node — when an audio bubble is connected through effects to the output, you can hit play to hear the result

### node graph interactions
- **drag nodes** around the canvas freely
- **connect**: click an output port, drag a line to an input port
- **disconnect**: click a connection to remove it
- **delete**: right-click or drag to trash
- **record**: click record button → new audio bubble appears near cursor

### untitled unmastered aesthetic
- **background**: `#F5F0E8` (warm cream/off-white, like aged paper)
- **text**: `#1A1A1A` (near-black), handwritten/typewriter font
- **fonts**: "Special Elite" or "Courier Prime" from google fonts for that typewriter feel, "Caveat" or "Permanent Marker" for handwritten labels
- **nodes**: minimal borders, slightly rough/hand-drawn edges (can use CSS or SVG filters)
- **connections**: dark lines with slight opacity, maybe dashed or rough
- **accents**: minimal — muted tones only. no bright colors. maybe a slight red or burnt orange for active/playing states
- **overall vibe**: like someone sketched a signal flow diagram on the back of a CD sleeve with a sharpie

### mockup
```
┌──────────────────────────────────────────────────────┐
│                                                      │
│   untitled unmastered                    [● rec]     │
│                                                      │
│                                                      │
│      ╭──────╮         ┌──────────┐                   │
│      │ ∿∿∿∿ │────────▶│  miku    │──┐               │
│      │ 2.3s │         └──────────┘  │  ┌─────────┐  │
│      ╰──────╯                       └─▶│ ▶ play  │  │
│                                     ┌─▶│         │  │
│      ╭──────╮         ┌──────────┐  │  └─────────┘  │
│      │ ∿∿∿∿ │────────▶│animalese │──┘               │
│      │ 1.1s │         └──────────┘                   │
│      ╰──────╯                                        │
│                                                      │
│              ┌──────────┐  ┌──────────┐              │
│              │ bebebese │  │  reverb  │              │
│              └──────────┘  └──────────┘              │
│                                                      │
│              ┌──────────┐  ┌──────────┐              │
│              │  pitch   │  │  delay   │              │
│              └──────────┘  └──────────┘              │
│                                                      │
└──────────────────────────────────────────────────────┘
```

## implementation order

### phase 1: project skeleton + frontend UI (start here)
1. init git repo, create directory structure
2. set up fastapi with basic health endpoint + static file serving
3. build the **node graph canvas** — cream background, drag system
4. implement **audio bubble nodes** — record via MediaRecorder, display as draggable node
5. implement **effect nodes** — draggable rectangles with input/output ports (dummy, no processing)
6. implement **connection system** — drag lines between ports, hand-drawn style
7. implement **play/output node** — plays audio (passthrough for now since effects are dummy)
8. style everything with untitled unmastered aesthetic

### phase 2: backend audio pipeline
9. set up `backend/utils/audio.py` — webm→wav conversion using soundfile/torchaudio (no ffmpeg)
10. create `POST /api/upload` — accept audio blob, store temporarily, return audio ID
11. create `POST /api/process` — accept audio ID + effect chain (list of effects), return processed audio
12. wire frontend to upload recordings and request processing when user hits play

### phase 3: wire up real effects (later)
13. implement bebebese processor (simplest, no ML needed)
14. implement animalese processor (needs whisper for transcription)
15. implement miku RVC processor (needs model download, GPU recommended)
16. implement pitch shift, reverb, etc.

## verification / testing
- open browser to `localhost:8000`, should see the node graph canvas
- record audio → bubble node appears on canvas
- drag bubble to connect to an effect node → connect to play node
- hit play → audio plays back (passthrough initially, processed once effects are wired)
- test on chrome + firefox (MediaRecorder support)

## key files to implement first
1. `frontend/index.html` — page shell, font imports, canvas container
2. `frontend/css/style.css` — untitled unmastered theme
3. `frontend/js/node-graph.js` — core drag/connect/render engine
4. `frontend/js/nodes.js` — node type definitions
5. `frontend/js/recorder.js` — MediaRecorder mic capture
6. `backend/app.py` — fastapi with static serving
