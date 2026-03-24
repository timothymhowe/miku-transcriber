/**
 * player.js — audio playback handling
 */

class AudioPlayer {
    constructor() {
        this.audioCtx = null;
        this.currentSource = null;
    }

    _ensureContext() {
        if (!this.audioCtx) {
            this.audioCtx = new (window.AudioContext || window.webkitAudioContext)();
        }
        if (this.audioCtx.state === 'suspended') {
            this.audioCtx.resume();
        }
    }

    async playBlob(blob) {
        this._ensureContext();
        this.stop();

        const arrayBuf = await blob.arrayBuffer();
        const audioBuffer = await this.audioCtx.decodeAudioData(arrayBuf);

        this.currentSource = this.audioCtx.createBufferSource();
        this.currentSource.buffer = audioBuffer;
        this.currentSource.connect(this.audioCtx.destination);
        this.currentSource.start(0);

        return new Promise((resolve) => {
            this.currentSource.onended = resolve;
        });
    }

    async playUrl(url) {
        this._ensureContext();
        this.stop();

        const resp = await fetch(url);
        const arrayBuf = await resp.arrayBuffer();
        const audioBuffer = await this.audioCtx.decodeAudioData(arrayBuf);

        this.currentSource = this.audioCtx.createBufferSource();
        this.currentSource.buffer = audioBuffer;
        this.currentSource.connect(this.audioCtx.destination);
        this.currentSource.start(0);

        return new Promise((resolve) => {
            this.currentSource.onended = resolve;
        });
    }

    stop() {
        if (this.currentSource) {
            try { this.currentSource.stop(); } catch (e) {}
            this.currentSource = null;
        }
    }
}
