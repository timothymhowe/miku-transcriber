/**
 * recorder.js — MediaRecorder mic capture
 */

class VoiceRecorder {
    constructor() {
        this.mediaRecorder = null;
        this.chunks = [];
        this.stream = null;
        this.startTime = 0;
        this.onRecordingComplete = null; // callback: (blob, duration) => {}
    }

    async init() {
        if (this.stream) return;
        this.stream = await navigator.mediaDevices.getUserMedia({
            audio: {
                echoCancellation: true,
                noiseSuppression: true,
                sampleRate: 44100,
            }
        });
    }

    async start() {
        await this.init();
        this.chunks = [];

        // prefer webm opus, fall back to whatever's available
        const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
            ? 'audio/webm;codecs=opus'
            : 'audio/webm';

        this.mediaRecorder = new MediaRecorder(this.stream, { mimeType });

        this.mediaRecorder.ondataavailable = (e) => {
            if (e.data.size > 0) {
                this.chunks.push(e.data);
            }
        };

        this.mediaRecorder.onstop = () => {
            const blob = new Blob(this.chunks, { type: mimeType });
            const duration = (Date.now() - this.startTime) / 1000;
            if (this.onRecordingComplete) {
                this.onRecordingComplete(blob, duration);
            }
        };

        this.startTime = Date.now();
        this.mediaRecorder.start(100); // collect data every 100ms
    }

    stop() {
        if (this.mediaRecorder && this.mediaRecorder.state === 'recording') {
            this.mediaRecorder.stop();
        }
    }

    get isRecording() {
        return this.mediaRecorder && this.mediaRecorder.state === 'recording';
    }
}
