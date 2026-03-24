/**
 * recorder.js — records mic audio directly as WAV
 * uses AudioWorklet for raw PCM capture, then encodes to WAV blob
 */

class VoiceRecorder {
    constructor() {
        this.stream = null;
        this.audioCtx = null;
        this.sourceNode = null;
        this.processorNode = null;
        this.chunks = [];
        this.startTime = 0;
        this.recording = false;
        this.onRecordingComplete = null; // callback: (blob, duration) => {}
        this.sampleRate = 44100;
    }

    async init() {
        if (this.stream) return;
        this.stream = await navigator.mediaDevices.getUserMedia({
            audio: {
                echoCancellation: true,
                noiseSuppression: true,
                sampleRate: this.sampleRate,
            }
        });
    }

    async start() {
        await this.init();
        this.chunks = [];
        this.recording = true;

        this.audioCtx = new (window.AudioContext || window.webkitAudioContext)({
            sampleRate: this.sampleRate,
        });

        this.sourceNode = this.audioCtx.createMediaStreamSource(this.stream);

        // use ScriptProcessorNode to capture raw PCM
        // (AudioWorklet would be cleaner but requires a separate file)
        const bufferSize = 4096;
        this.processorNode = this.audioCtx.createScriptProcessor(bufferSize, 1, 1);

        this.processorNode.onaudioprocess = (e) => {
            if (!this.recording) return;
            const input = e.inputBuffer.getChannelData(0);
            this.chunks.push(new Float32Array(input));
        };

        this.sourceNode.connect(this.processorNode);
        this.processorNode.connect(this.audioCtx.destination);

        this.startTime = Date.now();
    }

    stop() {
        if (!this.recording) return;
        this.recording = false;

        const duration = (Date.now() - this.startTime) / 1000;

        // disconnect nodes
        if (this.processorNode) {
            this.processorNode.disconnect();
            this.processorNode = null;
        }
        if (this.sourceNode) {
            this.sourceNode.disconnect();
            this.sourceNode = null;
        }
        if (this.audioCtx) {
            this.audioCtx.close();
            this.audioCtx = null;
        }

        // merge chunks into single float32 buffer
        const totalLength = this.chunks.reduce((sum, c) => sum + c.length, 0);
        const merged = new Float32Array(totalLength);
        let offset = 0;
        for (const chunk of this.chunks) {
            merged.set(chunk, offset);
            offset += chunk.length;
        }

        // encode to WAV
        const wavBlob = this._encodeWAV(merged, this.sampleRate);

        if (this.onRecordingComplete) {
            this.onRecordingComplete(wavBlob, duration);
        }
    }

    get isRecording() {
        return this.recording;
    }

    _encodeWAV(samples, sampleRate) {
        const numChannels = 1;
        const bitsPerSample = 16;
        const bytesPerSample = bitsPerSample / 8;
        const blockAlign = numChannels * bytesPerSample;
        const dataLength = samples.length * bytesPerSample;
        const bufferLength = 44 + dataLength;

        const buffer = new ArrayBuffer(bufferLength);
        const view = new DataView(buffer);

        // WAV header
        this._writeString(view, 0, 'RIFF');
        view.setUint32(4, bufferLength - 8, true);
        this._writeString(view, 8, 'WAVE');

        // fmt chunk
        this._writeString(view, 12, 'fmt ');
        view.setUint32(16, 16, true); // chunk size
        view.setUint16(20, 1, true);  // PCM format
        view.setUint16(22, numChannels, true);
        view.setUint32(24, sampleRate, true);
        view.setUint32(28, sampleRate * blockAlign, true);
        view.setUint16(32, blockAlign, true);
        view.setUint16(34, bitsPerSample, true);

        // data chunk
        this._writeString(view, 36, 'data');
        view.setUint32(40, dataLength, true);

        // write PCM samples (float32 → int16)
        let pos = 44;
        for (let i = 0; i < samples.length; i++) {
            let sample = Math.max(-1, Math.min(1, samples[i]));
            sample = sample < 0 ? sample * 0x8000 : sample * 0x7FFF;
            view.setInt16(pos, sample, true);
            pos += 2;
        }

        return new Blob([buffer], { type: 'audio/wav' });
    }

    _writeString(view, offset, str) {
        for (let i = 0; i < str.length; i++) {
            view.setUint8(offset + i, str.charCodeAt(i));
        }
    }
}
