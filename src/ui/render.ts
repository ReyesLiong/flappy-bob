// Shared bits for the camera check screen and the debug box: graph paper, ink, one accent colour.

export const INK = '#1f2a44';
export const PAPER = '#f4f1e6';
export const GRID = '#d3dce8';
export const GRID_MAJOR = '#b7c5d8';
export const ACCENT = '#e4572e';
export const HAND = '"Marker Felt", "Bradley Hand", "Segoe Print", "Comic Sans MS", cursive';
export const MONO = 'ui-monospace, Menlo, Consolas, monospace';

type Ctx = CanvasRenderingContext2D;

export function drawPaper(ctx: Ctx, w: number, h: number, scroll: number) {
  ctx.fillStyle = PAPER;
  ctx.fillRect(0, 0, w, h);
  const cell = h / 20;
  const off = (scroll * h) % (cell * 5);
  ctx.lineWidth = 1;
  for (let i = 0, x = -off; x < w; x += cell, i++) {
    ctx.strokeStyle = i % 5 === 0 ? GRID_MAJOR : GRID;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }
  for (let j = 0; j <= 20; j++) {
    ctx.strokeStyle = j % 5 === 0 ? GRID_MAJOR : GRID;
    ctx.beginPath();
    ctx.moveTo(0, j * cell);
    ctx.lineTo(w, j * cell);
    ctx.stroke();
  }
}

export function drawDebug(ctx: Ctx, h: number, lines: string[]) {
  const size = Math.max(12, Math.round(h * 0.022));
  ctx.font = `${size}px ${MONO}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  const pad = size * 0.6;
  const boxW = size * 26;
  const boxH = lines.length * size * 1.3 + pad * 2;
  const y0 = h - boxH - size;
  ctx.fillStyle = 'rgba(31, 42, 68, 0.88)';
  ctx.fillRect(size, y0, boxW, boxH);
  ctx.fillStyle = '#f4f1e6';
  lines.forEach((line, i) => ctx.fillText(line, size + pad, y0 + pad + i * size * 1.3));
}
