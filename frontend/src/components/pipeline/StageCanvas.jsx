import { useEffect, useRef } from 'react';

const CYAN = '#00E6C3';
const WARM = '#FF3D8A';
const DIM = 'rgba(255,255,255,0.12)';

function drawSeparation(ctx, w, h, t) {
  ctx.clearRect(0, 0, w, h);
  const mid = h * 0.5;
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = 0; x < w; x += 2) {
    const y = mid + Math.sin(x * 0.02 + t * 2) * 6 + Math.sin(x * 0.05 + t) * 3;
    x === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
  }
  ctx.stroke();
  const split = Math.min(1, (t % 6) / 3);
  ctx.strokeStyle = CYAN;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  for (let x = 0; x < w; x += 2) {
    const y = mid - split * 40 + Math.sin(x * 0.03 + t * 2.4) * 8;
    x === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
  }
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  for (let x = 0; x < w; x += 2) {
    const y = mid + split * 40 + Math.sin(x * 0.04 + t * 1.6 + 2) * 5;
    x === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
  }
  ctx.stroke();
}

function drawTranscribe(ctx, w, h, t) {
  ctx.clearRect(0, 0, w, h);
  const rows = 6;
  const rowH = h / rows;
  const speakers = [CYAN, 'rgba(255,255,255,0.5)'];
  for (let r = 0; r < rows; r++) {
    const y = r * rowH;
    const offset = ((t * 40 + r * 90) % (w + 200)) - 200;
    const wBar = 60 + ((r * 37) % 90);
    ctx.fillStyle = speakers[r % 2];
    ctx.globalAlpha = 0.85 - r * 0.06;
    ctx.fillRect(offset, y + rowH * 0.35, wBar, rowH * 0.3);
  }
  ctx.globalAlpha = 1;
}

function drawTranslate(ctx, w, h, t) {
  ctx.clearRect(0, 0, w, h);
  ctx.strokeStyle = DIM;
  ctx.beginPath();
  ctx.moveTo(w * 0.5, 0);
  ctx.lineTo(w * 0.5, h);
  ctx.stroke();
  const n = 10;
  for (let i = 0; i < n; i++) {
    const prog = ((t * 0.35 + i / n) % 1);
    const x = prog * w;
    const y = h * 0.15 + (i / n) * h * 0.7;
    const size = 3 + 3 * Math.sin(prog * Math.PI);
    ctx.fillStyle = prog < 0.5 ? 'rgba(255,255,255,0.55)' : CYAN;
    ctx.fillRect(x - size / 2, y - size / 2, size, size * 2.4);
  }
}

function drawVoice(ctx, w, h, t) {
  ctx.clearRect(0, 0, w, h);
  const mid = h * 0.5;
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  for (let x = 0; x < w; x += 2) {
    const y = mid + Math.sin(x * 0.05 + t * 2) * 14 * Math.sin(t * 0.5);
    x === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
  }
  ctx.stroke();
  ctx.strokeStyle = WARM;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  for (let x = 0; x < w; x += 2) {
    const conv = Math.min(1, (t % 5) / 2.5);
    const y = mid + Math.sin(x * 0.05 + t * 2 + (1 - conv) * 2) * 14 * Math.sin(t * 0.5);
    x === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
  }
  ctx.stroke();
}

function drawTTS(ctx, w, h, t) {
  ctx.clearRect(0, 0, w, h);
  const bars = 48;
  const bw = w / bars;
  for (let i = 0; i < bars; i++) {
    const n = Math.sin(i * 0.4 + t * 3) * 0.5 + 0.5;
    const bh = n * h * 0.6 * Math.abs(Math.sin(i * 0.15 + t));
    ctx.fillStyle = CYAN;
    ctx.globalAlpha = 0.4 + n * 0.6;
    ctx.fillRect(i * bw + 1, h / 2 - bh / 2, bw - 2, bh);
  }
  ctx.globalAlpha = 1;
}

function drawLipsync(ctx, w, h, t) {
  ctx.clearRect(0, 0, w, h);
  const cols = 14;
  const rows = 4;
  const cw = w / cols;
  const ch = h / rows;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const phase = c * 0.5 + r * 0.3;
      const v = Math.sin(t * 4 + phase) * 0.5 + 0.5;
      ctx.fillStyle = WARM;
      ctx.globalAlpha = 0.15 + v * 0.55;
      const pad = 3;
      ctx.fillRect(c * cw + pad, r * ch + pad, cw - pad * 2, ch - pad * 2);
    }
  }
  ctx.globalAlpha = 1;
}

function drawMux(ctx, w, h, t) {
  ctx.clearRect(0, 0, w, h);
  const lanes = 3;
  const laneH = h / (lanes + 1);
  const colors = [CYAN, 'rgba(255,255,255,0.5)', WARM];
  for (let l = 0; l < lanes; l++) {
    const y = laneH * (l + 0.6);
    const converge = Math.min(1, (t % 6) / 4);
    const targetY = h * 0.5;
    const cy = y + (targetY - y) * converge * 0.9;
    ctx.strokeStyle = colors[l];
    ctx.lineWidth = 2;
    ctx.globalAlpha = 0.8;
    ctx.beginPath();
    for (let x = 0; x < w; x += 4) {
      const yy = cy + Math.sin(x * 0.04 + t * 2 + l) * 3;
      x === 0 ? ctx.moveTo(x, yy) : ctx.lineTo(x, yy);
    }
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

const DRAWERS = {
  separation: drawSeparation,
  transcribe: drawTranscribe,
  translate: drawTranslate,
  voice: drawVoice,
  tts: drawTTS,
  lipsync: drawLipsync,
  mux: drawMux,
};

const StageCanvas = ({ vizKey }) => {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const dpr = window.devicePixelRatio || 1;
    const resize = () => {
      const rect = canvas.parentElement.getBoundingClientRect();
      canvas.width = rect.width * dpr;
      canvas.height = rect.height * dpr;
    };
    resize();
    window.addEventListener('resize', resize);

    const ctx = canvas.getContext('2d');
    const start = performance.now();
    let raf;

    const loop = () => {
      const t = (performance.now() - start) / 1000;
      DRAWERS[vizKey]?.(ctx, canvas.width, canvas.height, t);
      raf = requestAnimationFrame(loop);
    };
    loop();

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
    };
  }, [vizKey]);

  return (
    <canvas
      ref={canvasRef}
      style={{ width: '100%', height: '100%', display: 'block' }}
    />
  );
};

export default StageCanvas;
