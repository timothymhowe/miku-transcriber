/**
 * nodes.js — node type definitions
 * audio bubbles, effect nodes, output/play node
 */

// --- Port ---

class Port {
    constructor(name, direction, index = 0) {
        this.name = name;
        this.direction = direction; // 'in' or 'out'
        this.index = index;
    }

    getPosition(node) {
        if (this.direction === 'in') {
            return {
                x: node.x,
                y: node.y + 20 + this.index * 20,
            };
        } else {
            return {
                x: node.x + node.width,
                y: node.y + 20 + this.index * 20,
            };
        }
    }
}

// --- Base Node ---

class GraphNode {
    constructor(type, label, x, y, width, height) {
        this.type = type;
        this.label = label;
        this.x = x;
        this.y = y;
        this.width = width;
        this.height = height;
        this.ports = [];
    }

    getPorts() {
        return this.ports;
    }

    hitTest(mx, my) {
        return mx >= this.x && mx <= this.x + this.width &&
               my >= this.y && my <= this.y + this.height;
    }

    render(ctx, selected) {
        // override in subclasses
    }

    _drawPorts(ctx) {
        for (const port of this.ports) {
            const pos = port.getPosition(this);
            ctx.beginPath();
            ctx.arc(pos.x, pos.y, 6, 0, Math.PI * 2);
            ctx.fillStyle = port.direction === 'in' ? '#5a5a4a' : '#3a3a2a';
            ctx.fill();
            ctx.strokeStyle = '#1a1a1a';
            ctx.lineWidth = 1.5;
            ctx.stroke();
        }
    }
}

// --- Audio Bubble Node ---

class AudioBubbleNode extends GraphNode {
    constructor(x, y, audioBlob, duration) {
        super('audio', '', x, y, 80, 80);
        this.audioBlob = audioBlob;
        this.duration = duration;
        this.label = duration.toFixed(1) + 's';
        this.waveform = null; // will be set after analysis
        this.ports = [
            new Port('out', 'out', 0),
        ];
        // shift port to center vertically
        this.ports[0].getPosition = (node) => ({
            x: node.x + node.width,
            y: node.y + node.height / 2,
        });

        this._analyzeWaveform(audioBlob);
    }

    async _analyzeWaveform(blob) {
        try {
            const arrayBuf = await blob.arrayBuffer();
            const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
            const decoded = await audioCtx.decodeAudioData(arrayBuf);
            const data = decoded.getChannelData(0);

            // downsample to ~40 points for the mini waveform
            const points = 40;
            const step = Math.floor(data.length / points);
            this.waveform = [];
            for (let i = 0; i < points; i++) {
                let sum = 0;
                for (let j = 0; j < step; j++) {
                    sum += Math.abs(data[i * step + j] || 0);
                }
                this.waveform.push(sum / step);
            }
            audioCtx.close();
        } catch (e) {
            // fallback: random waveform for visual
            this.waveform = Array.from({ length: 40 }, () => Math.random() * 0.5);
        }
    }

    hitTest(mx, my) {
        // circular hit test
        const cx = this.x + this.width / 2;
        const cy = this.y + this.height / 2;
        const r = this.width / 2;
        const dx = mx - cx;
        const dy = my - cy;
        return dx * dx + dy * dy <= r * r;
    }

    render(ctx, selected) {
        const cx = this.x + this.width / 2;
        const cy = this.y + this.height / 2;
        const r = this.width / 2;

        // shadow
        ctx.beginPath();
        ctx.arc(cx + 2, cy + 2, r, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(0,0,0,0.06)';
        ctx.fill();

        // circle body
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.fillStyle = selected ? '#ede7db' : '#f0ebe2';
        ctx.fill();
        ctx.strokeStyle = selected ? '#c4450a' : '#2a2a2a';
        ctx.lineWidth = selected ? 2 : 1.5;
        ctx.stroke();

        // waveform inside circle
        if (this.waveform) {
            ctx.save();
            ctx.beginPath();
            ctx.arc(cx, cy, r - 6, 0, Math.PI * 2);
            ctx.clip();

            const ww = (this.width - 16);
            const wh = this.height * 0.35;
            const startX = this.x + 8;
            const midY = cy;

            ctx.strokeStyle = '#2a2a2a';
            ctx.lineWidth = 1.2;
            ctx.beginPath();
            for (let i = 0; i < this.waveform.length; i++) {
                const px = startX + (i / this.waveform.length) * ww;
                const amp = this.waveform[i] * wh;
                if (i === 0) {
                    ctx.moveTo(px, midY - amp);
                } else {
                    ctx.lineTo(px, midY - amp);
                }
            }
            ctx.stroke();

            // mirror
            ctx.strokeStyle = '#2a2a2a66';
            ctx.beginPath();
            for (let i = 0; i < this.waveform.length; i++) {
                const px = startX + (i / this.waveform.length) * ww;
                const amp = this.waveform[i] * wh * 0.6;
                if (i === 0) {
                    ctx.moveTo(px, midY + amp);
                } else {
                    ctx.lineTo(px, midY + amp);
                }
            }
            ctx.stroke();

            ctx.restore();
        }

        // duration label below
        ctx.font = '13px "Caveat", cursive';
        ctx.fillStyle = '#4a4a4a';
        ctx.textAlign = 'center';
        ctx.fillText(this.label, cx, this.y + this.height + 16);

        this._drawPorts(ctx);
    }
}

// --- Effect Node ---

class EffectNode extends GraphNode {
    constructor(effectName, x, y) {
        super('effect', effectName, x, y, 120, 44);
        this.effectName = effectName;
        this.ports = [
            new Port('in', 'in', 0),
            new Port('out', 'out', 0),
        ];
        // center ports vertically
        this.ports[0].getPosition = (node) => ({
            x: node.x,
            y: node.y + node.height / 2,
        });
        this.ports[1].getPosition = (node) => ({
            x: node.x + node.width,
            y: node.y + node.height / 2,
        });
    }

    render(ctx, selected) {
        const { x, y, width, height } = this;

        // shadow
        ctx.fillStyle = 'rgba(0,0,0,0.05)';
        this._drawRoundRect(ctx, x + 2, y + 2, width, height, 3);
        ctx.fill();

        // body
        this._drawRoundRect(ctx, x, y, width, height, 3);
        ctx.fillStyle = selected ? '#ede7db' : '#f0ebe2';
        ctx.fill();
        ctx.strokeStyle = selected ? '#c4450a' : '#2a2a2a';
        ctx.lineWidth = selected ? 2 : 1.5;
        ctx.stroke();

        // label
        ctx.font = '15px "Caveat", cursive';
        ctx.fillStyle = '#1a1a1a';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(this.effectName, x + width / 2, y + height / 2);

        this._drawPorts(ctx);
    }

    _drawRoundRect(ctx, x, y, w, h, r) {
        ctx.beginPath();
        ctx.moveTo(x + r, y);
        ctx.lineTo(x + w - r, y);
        ctx.quadraticCurveTo(x + w, y, x + w, y + r);
        ctx.lineTo(x + w, y + h - r);
        ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
        ctx.lineTo(x + r, y + h);
        ctx.quadraticCurveTo(x, y + h, x, y + h - r);
        ctx.lineTo(x, y + r);
        ctx.quadraticCurveTo(x, y, x + r, y);
        ctx.closePath();
    }
}

// --- Output (Play) Node ---

class OutputNode extends GraphNode {
    constructor(x, y) {
        super('output', 'play', x, y, 70, 70);
        this.playing = false;
        this.onPlay = null; // callback set by app.js
        this.ports = [
            new Port('in', 'in', 0),
        ];
        this.ports[0].getPosition = (node) => ({
            x: node.x,
            y: node.y + node.height / 2,
        });
    }

    hitTest(mx, my) {
        // triangular-ish play button, but use bounding box for simplicity
        return mx >= this.x && mx <= this.x + this.width &&
               my >= this.y && my <= this.y + this.height;
    }

    render(ctx, selected) {
        const cx = this.x + this.width / 2;
        const cy = this.y + this.height / 2;

        // shadow
        ctx.fillStyle = 'rgba(0,0,0,0.05)';
        ctx.beginPath();
        ctx.arc(cx + 2, cy + 2, this.width / 2, 0, Math.PI * 2);
        ctx.fill();

        // circle
        ctx.beginPath();
        ctx.arc(cx, cy, this.width / 2, 0, Math.PI * 2);
        ctx.fillStyle = this.playing ? '#c4450a' : (selected ? '#ede7db' : '#f0ebe2');
        ctx.fill();
        ctx.strokeStyle = selected ? '#c4450a' : '#2a2a2a';
        ctx.lineWidth = selected ? 2 : 1.5;
        ctx.stroke();

        // play triangle
        const triSize = 16;
        ctx.beginPath();
        ctx.moveTo(cx - triSize * 0.4, cy - triSize * 0.5);
        ctx.lineTo(cx - triSize * 0.4, cy + triSize * 0.5);
        ctx.lineTo(cx + triSize * 0.6, cy);
        ctx.closePath();
        ctx.fillStyle = this.playing ? '#fff' : '#1a1a1a';
        ctx.fill();

        // label
        ctx.font = '13px "Caveat", cursive';
        ctx.fillStyle = '#4a4a4a';
        ctx.textAlign = 'center';
        ctx.fillText('play', cx, this.y + this.height + 16);

        this._drawPorts(ctx);
    }
}
