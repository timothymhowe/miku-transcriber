/**
 * app.js — main application, wires everything together
 */

(function () {
    const canvas = document.getElementById('graph-canvas');
    const btnRecord = document.getElementById('btn-record');
    const btnClear = document.getElementById('btn-clear');
    const statusText = document.getElementById('status-text');

    // init systems
    const graph = new NodeGraph(canvas);
    const recorder = new VoiceRecorder();
    const player = new AudioPlayer();

    // spawn default effect nodes
    const effects = ['miku', 'animalese', 'bebebese', 'pitch shift', 'reverb', 'delay'];
    const startX = 320;
    const startY = 60;
    const spacingY = 70;

    effects.forEach((name, i) => {
        const col = Math.floor(i / 3);
        const row = i % 3;
        const node = new EffectNode(name, startX + col * 160, startY + row * spacingY);
        graph.addNode(node);
    });

    // spawn output/play node
    const outputNode = new OutputNode(620, 130);
    outputNode.onPlay = () => handlePlay(outputNode);
    graph.addNode(outputNode);

    // --- recording ---

    let isHolding = false;

    function startRecording() {
        if (isHolding) return;
        isHolding = true;
        btnRecord.classList.add('recording');
        statusText.textContent = 'recording...';

        recorder.start().catch(err => {
            statusText.textContent = 'mic access denied. check permissions.';
            btnRecord.classList.remove('recording');
            isHolding = false;
        });
    }

    function stopRecording() {
        if (!isHolding) return;
        isHolding = false;
        btnRecord.classList.remove('recording');
        recorder.stop();
    }

    recorder.onRecordingComplete = (blob, duration) => {
        if (duration < 0.2) {
            statusText.textContent = 'too short. hold longer.';
            return;
        }

        // spawn a new audio bubble at a semi-random position
        const x = 60 + Math.random() * 120;
        const y = 60 + Math.random() * (canvas.clientHeight - 160);
        const bubble = new AudioBubbleNode(x, y, blob, duration);
        graph.addNode(bubble);
        statusText.textContent = `recorded ${duration.toFixed(1)}s. drag it to an effect.`;
    };

    // hold-to-record: mouse
    btnRecord.addEventListener('mousedown', (e) => {
        e.preventDefault();
        startRecording();
    });
    window.addEventListener('mouseup', () => stopRecording());

    // hold-to-record: touch
    btnRecord.addEventListener('touchstart', (e) => {
        e.preventDefault();
        startRecording();
    });
    window.addEventListener('touchend', () => stopRecording());

    // keyboard shortcut: hold space to record (when not in an input)
    window.addEventListener('keydown', (e) => {
        if (e.code === 'Space' && e.target === document.body) {
            e.preventDefault();
            startRecording();
        }
    });
    window.addEventListener('keyup', (e) => {
        if (e.code === 'Space') {
            stopRecording();
        }
    });

    // --- playback ---

    async function handlePlay(outputNode) {
        const chain = graph.getChain(outputNode);
        if (chain.length < 2) {
            statusText.textContent = 'connect an audio bubble → effect → play.';
            return;
        }

        // find the audio bubble in the chain
        const audioBubble = chain.find(n => n.type === 'audio');
        if (!audioBubble) {
            statusText.textContent = 'no audio bubble in the chain.';
            return;
        }

        // collect effect names from chain
        const effectNames = chain
            .filter(n => n.type === 'effect')
            .map(n => n.effectName);

        statusText.textContent = effectNames.length > 0
            ? `playing through: ${effectNames.join(' → ')}`
            : 'playing raw audio...';

        outputNode.playing = true;
        let statusInterval = null;

        try {
            if (effectNames.length > 0) {
                // animated status dots
                let dots = 0;
                const steps = [
                    `uploading audio`,
                    `transcribing speech with whisper`,
                    `analyzing syllables + pitch`,
                    `synthesizing through ${effectNames.join(' → ')}`,
                ];
                let stepIdx = 0;
                statusInterval = setInterval(() => {
                    dots = (dots + 1) % 4;
                    statusText.textContent = steps[stepIdx] + '.'.repeat(dots + 1);
                }, 400);

                // upload
                const formData = new FormData();
                formData.append('file', audioBubble.audioBlob, 'recording.wav');
                const uploadResp = await fetch('/api/upload', { method: 'POST', body: formData });
                const { audio_id } = await uploadResp.json();
                stepIdx = 1;

                // process
                stepIdx = 2;
                setTimeout(() => { stepIdx = 3; }, 1500);
                const processResp = await fetch('/api/process', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ audio_id, effects: effectNames }),
                });

                clearInterval(statusInterval);
                statusInterval = null;

                if (!processResp.ok) {
                    const err = await processResp.json();
                    statusText.textContent = `error: ${err.detail || 'processing failed'}`;
                    outputNode.playing = false;
                    return;
                }

                statusText.textContent = 'playing...';
                const processedBlob = await processResp.blob();
                await player.playBlob(processedBlob);
            } else {
                statusText.textContent = 'playing raw audio...';
                await player.playBlob(audioBubble.audioBlob);
            }
        } catch (err) {
            statusText.textContent = 'error: ' + err.message;
        }

        if (statusInterval) clearInterval(statusInterval);
        outputNode.playing = false;
        statusText.textContent = 'done. record more or reconnect nodes.';
    }

    // --- clear ---

    btnClear.addEventListener('click', () => {
        graph.clearAll();

        // respawn effect nodes
        effects.forEach((name, i) => {
            const col = Math.floor(i / 3);
            const row = i % 3;
            const node = new EffectNode(name, startX + col * 160, startY + row * spacingY);
            graph.addNode(node);
        });

        const newOutput = new OutputNode(620, 130);
        newOutput.onPlay = () => handlePlay(newOutput);
        graph.addNode(newOutput);

        statusText.textContent = 'drag nodes. connect ports. make noise.';
    });

    statusText.textContent = 'drag nodes. connect ports. make noise. hold rec or spacebar to record.';
})();
