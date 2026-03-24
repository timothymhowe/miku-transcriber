# miku-transcriber

voice input → miku vocaloid / animal crossing voice synthesis

a node-graph audio playground where you record voice bubbles, drag them around, and connect them to effect nodes (miku voice conversion, animalese, bebebese, pitch shift, reverb, etc.)

## aesthetic

inspired by kendrick lamar's *untitled unmastered* — raw, minimalist, typewriter text on cream paper, sharpie-on-a-CD-sleeve energy.

## stack

- **backend**: python + fastapi
- **frontend**: vanilla js, canvas-based node graph editor
- **audio**: MediaRecorder API (browser), soundfile + torchaudio (backend, no ffmpeg)
- **miku voice**: RVC (retrieval-based voice conversion) — coming soon
- **animal crossing**: animalese + bebebese synthesis — coming soon

## status

early development — building the node graph UI first, effects are stubs for now.
