/**
 * node-graph.js — canvas-based node graph engine
 * handles rendering, dragging, port connections, hand-drawn aesthetic
 */

class NodeGraph {
    constructor(canvas) {
        this.canvas = canvas;
        this.ctx = canvas.getContext('2d');
        this.nodes = [];
        this.connections = [];
        this.dragging = null;       // { node, offsetX, offsetY }
        this.connecting = null;     // { node, port, type } — active connection drag
        this.connectPreview = null; // { x, y } — mouse pos during connection drag
        this.hoverPort = null;      // port currently hovered
        this.selectedNode = null;

        this.PORT_RADIUS = 7;
        this.PORT_HIT_RADIUS = 14;

        this._resize();
        this._bindEvents();
        this._loop();
    }

    _resize() {
        const rect = this.canvas.parentElement.getBoundingClientRect();
        const toolbar = document.getElementById('toolbar');
        const statusBar = document.getElementById('status-bar');
        const toolbarH = toolbar ? toolbar.offsetHeight : 0;
        const statusH = statusBar ? statusBar.offsetHeight : 0;

        this.canvas.width = rect.width * devicePixelRatio;
        this.canvas.height = (rect.height - toolbarH - statusH) * devicePixelRatio;
        this.canvas.style.width = rect.width + 'px';
        this.canvas.style.height = (rect.height - toolbarH - statusH) + 'px';
        this.ctx.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
    }

    _bindEvents() {
        window.addEventListener('resize', () => this._resize());

        this.canvas.addEventListener('mousedown', (e) => this._onMouseDown(e));
        this.canvas.addEventListener('mousemove', (e) => this._onMouseMove(e));
        this.canvas.addEventListener('mouseup', (e) => this._onMouseUp(e));
        this.canvas.addEventListener('dblclick', (e) => this._onDblClick(e));

        // touch support
        this.canvas.addEventListener('touchstart', (e) => {
            e.preventDefault();
            this._onMouseDown(this._touchToMouse(e));
        });
        this.canvas.addEventListener('touchmove', (e) => {
            e.preventDefault();
            this._onMouseMove(this._touchToMouse(e));
        });
        this.canvas.addEventListener('touchend', (e) => {
            e.preventDefault();
            this._onMouseUp(this._touchToMouse(e));
        });
    }

    _touchToMouse(e) {
        const touch = e.touches[0] || e.changedTouches[0];
        return { clientX: touch.clientX, clientY: touch.clientY, button: 0 };
    }

    _getMousePos(e) {
        const rect = this.canvas.getBoundingClientRect();
        return { x: e.clientX - rect.left, y: e.clientY - rect.top };
    }

    // --- hit testing ---

    _hitTestPort(mx, my) {
        for (const node of this.nodes) {
            const ports = node.getPorts();
            for (const port of ports) {
                const pos = port.getPosition(node);
                const dx = mx - pos.x;
                const dy = my - pos.y;
                if (dx * dx + dy * dy < this.PORT_HIT_RADIUS * this.PORT_HIT_RADIUS) {
                    return { node, port };
                }
            }
        }
        return null;
    }

    _hitTestNode(mx, my) {
        // iterate in reverse so topmost nodes are hit first
        for (let i = this.nodes.length - 1; i >= 0; i--) {
            const node = this.nodes[i];
            if (node.hitTest(mx, my)) {
                return node;
            }
        }
        return null;
    }

    // --- mouse handlers ---

    _onMouseDown(e) {
        const pos = this._getMousePos(e);

        // check ports first
        const portHit = this._hitTestPort(pos.x, pos.y);
        if (portHit) {
            this.connecting = {
                node: portHit.node,
                port: portHit.port,
            };
            this.connectPreview = pos;
            return;
        }

        // check nodes
        const node = this._hitTestNode(pos.x, pos.y);
        if (node) {
            this.selectedNode = node;
            // bring to front
            const idx = this.nodes.indexOf(node);
            this.nodes.splice(idx, 1);
            this.nodes.push(node);

            this.dragging = {
                node,
                offsetX: pos.x - node.x,
                offsetY: pos.y - node.y,
            };

            // if it's a play node, trigger playback
            if (node.type === 'output' && node.onPlay) {
                node.onPlay();
            }
        } else {
            this.selectedNode = null;
        }
    }

    _onMouseMove(e) {
        const pos = this._getMousePos(e);

        if (this.dragging) {
            this.dragging.node.x = pos.x - this.dragging.offsetX;
            this.dragging.node.y = pos.y - this.dragging.offsetY;
        }

        if (this.connecting) {
            this.connectPreview = pos;
        }

        // update hover state for ports
        this.hoverPort = this._hitTestPort(pos.x, pos.y);
    }

    _onMouseUp(e) {
        const pos = this._getMousePos(e);

        if (this.connecting) {
            const targetHit = this._hitTestPort(pos.x, pos.y);
            if (targetHit && targetHit.node !== this.connecting.node) {
                this._tryConnect(this.connecting, targetHit);
            }
            this.connecting = null;
            this.connectPreview = null;
        }

        this.dragging = null;
    }

    _onDblClick(e) {
        const pos = this._getMousePos(e);
        // double-click a connection to remove it
        for (let i = this.connections.length - 1; i >= 0; i--) {
            const conn = this.connections[i];
            if (this._isNearConnection(pos.x, pos.y, conn)) {
                this.connections.splice(i, 1);
                this._updateStatus('connection removed.');
                return;
            }
        }
    }

    _isNearConnection(mx, my, conn) {
        const from = conn.fromPort.getPosition(conn.fromNode);
        const to = conn.toPort.getPosition(conn.toNode);
        // point-to-line-segment distance
        const dx = to.x - from.x;
        const dy = to.y - from.y;
        const lenSq = dx * dx + dy * dy;
        if (lenSq === 0) return false;
        let t = ((mx - from.x) * dx + (my - from.y) * dy) / lenSq;
        t = Math.max(0, Math.min(1, t));
        const px = from.x + t * dx;
        const py = from.y + t * dy;
        const dist = Math.sqrt((mx - px) * (mx - px) + (my - py) * (my - py));
        return dist < 10;
    }

    // --- connections ---

    _tryConnect(source, target) {
        const srcPort = source.port;
        const tgtPort = target.port;

        // ensure one is output, one is input
        let fromNode, fromPort, toNode, toPort;
        if (srcPort.direction === 'out' && tgtPort.direction === 'in') {
            fromNode = source.node; fromPort = srcPort;
            toNode = target.node; toPort = tgtPort;
        } else if (srcPort.direction === 'in' && tgtPort.direction === 'out') {
            fromNode = target.node; fromPort = tgtPort;
            toNode = source.node; toPort = srcPort;
        } else {
            this._updateStatus('can only connect output → input.');
            return;
        }

        // check for duplicates
        const exists = this.connections.some(
            c => c.fromNode === fromNode && c.fromPort === fromPort &&
                 c.toNode === toNode && c.toPort === toPort
        );
        if (exists) return;

        // remove existing connection to this input port (single input)
        this.connections = this.connections.filter(
            c => !(c.toNode === toNode && c.toPort === toPort)
        );

        this.connections.push({ fromNode, fromPort, toNode, toPort });
        this._updateStatus(`connected ${fromNode.label} → ${toNode.label}`);
    }

    getInputNode(node, portName) {
        for (const conn of this.connections) {
            if (conn.toNode === node && conn.toPort.name === portName) {
                return conn.fromNode;
            }
        }
        return null;
    }

    getChain(outputNode) {
        // walk backwards from output node to collect the effect chain
        const chain = [];
        let current = outputNode;
        let visited = new Set();

        while (current) {
            if (visited.has(current)) break;
            visited.add(current);
            chain.unshift(current);
            // get what's connected to this node's input
            const inputConn = this.connections.find(c => c.toNode === current);
            current = inputConn ? inputConn.fromNode : null;
        }
        return chain;
    }

    // --- rendering ---

    _loop() {
        this._render();
        requestAnimationFrame(() => this._loop());
    }

    _render() {
        const ctx = this.ctx;
        const w = this.canvas.width / devicePixelRatio;
        const h = this.canvas.height / devicePixelRatio;

        // clear — transparent so CSS gradient shows through
        ctx.clearRect(0, 0, w, h);

        // draw subtle grid dots
        this._drawGrid(ctx, w, h);

        // draw connections
        for (const conn of this.connections) {
            this._drawConnection(ctx, conn);
        }

        // draw connection preview
        if (this.connecting && this.connectPreview) {
            const fromPos = this.connecting.port.getPosition(this.connecting.node);
            this._drawWire(ctx, fromPos.x, fromPos.y, this.connectPreview.x, this.connectPreview.y, true);
        }

        // draw nodes
        for (const node of this.nodes) {
            node.render(ctx, node === this.selectedNode);
        }

        // draw port hover highlight
        if (this.hoverPort && !this.dragging) {
            const pos = this.hoverPort.port.getPosition(this.hoverPort.node);
            ctx.beginPath();
            ctx.arc(pos.x, pos.y, this.PORT_RADIUS + 3, 0, Math.PI * 2);
            ctx.strokeStyle = '#e85d75';
            ctx.lineWidth = 1.5;
            ctx.stroke();
        }
    }

    _drawGrid(ctx, w, h) {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.03)';
        const spacing = 30;
        for (let x = spacing; x < w; x += spacing) {
            for (let y = spacing; y < h; y += spacing) {
                ctx.beginPath();
                ctx.arc(x, y, 0.7, 0, Math.PI * 2);
                ctx.fill();
            }
        }
    }

    _drawConnection(ctx, conn) {
        const from = conn.fromPort.getPosition(conn.fromNode);
        const to = conn.toPort.getPosition(conn.toNode);
        this._drawWire(ctx, from.x, from.y, to.x, to.y, false);
    }

    _drawWire(ctx, x1, y1, x2, y2, preview) {
        ctx.beginPath();
        ctx.strokeStyle = preview ? '#e85d7588' : 'rgba(255, 255, 255, 0.35)';
        ctx.lineWidth = preview ? 1.5 : 2;

        // bezier curve for that smooth cable look
        const dx = Math.abs(x2 - x1) * 0.5;
        ctx.moveTo(x1, y1);
        ctx.bezierCurveTo(x1 + dx, y1, x2 - dx, y2, x2, y2);

        // hand-drawn effect: slight dash
        if (!preview) {
            ctx.setLineDash([]);
        } else {
            ctx.setLineDash([6, 4]);
        }
        ctx.stroke();
        ctx.setLineDash([]);

        // arrow at the end
        if (!preview) {
            const angle = Math.atan2(y2 - (y2 - (y2 - y1) * 0.1), x2 - (x2 - dx));
            this._drawArrow(ctx, x2, y2, Math.atan2(y2 - y1, 1));
        }
    }

    _drawArrow(ctx, x, y, angle) {
        // small subtle arrow
        const size = 6;
        ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x - size, y - size * 0.5);
        ctx.lineTo(x - size, y + size * 0.5);
        ctx.closePath();
        ctx.fill();
    }

    // --- public api ---

    addNode(node) {
        this.nodes.push(node);
    }

    removeNode(node) {
        this.nodes = this.nodes.filter(n => n !== node);
        this.connections = this.connections.filter(
            c => c.fromNode !== node && c.toNode !== node
        );
    }

    clearAll() {
        this.nodes = [];
        this.connections = [];
        this.selectedNode = null;
        this._updateStatus('cleared.');
    }

    _updateStatus(text) {
        const el = document.getElementById('status-text');
        if (el) el.textContent = text;
    }
}
