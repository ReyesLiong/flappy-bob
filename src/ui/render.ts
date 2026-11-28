import { config } from '../game/config';
import type { Game } from '../game/game';
import type { BobState, InputBus } from '../input/bus';

// Engineer's notebook look: graph paper, ink lines, one accent colour.
export const INK = '#1f2a44';
export const PAPER = '#f4f1e6';
export const GRID = '#d3dce8';
export const GRID_MAJOR = '#b7c5d8';
export const ACCENT = '#e4572e';
export const MASS = '#e7e1d0';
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

function drawWing(ctx: Ctx, x: number, y: number, r: number, t: number, fill: string) {
  // t is 1 just after a flap and falls to 0. The wing sweeps down and back up.
  const angle = 0.7 - 1.4 * Math.sin(Math.PI * t);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.beginPath();
  ctx.ellipse(-r * 0.95, 0, r * 1.05, r * 0.42, 0, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-r * 0.3, 0);
  ctx.lineTo(-r * 1.6, 0);
  ctx.stroke();
  ctx.restore();
}

/** Bob: a pendulum weight with a hook, a trailing string and two wings. Not a bird. */
export function drawBob(
  ctx: Ctx,
  x: number,
  y: number,
  r: number,
  tilt: number,
  wingL: number,
  wingR: number,
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(tilt);
  ctx.lineWidth = Math.max(2, r * 0.13);
  ctx.strokeStyle = INK;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Trailing string
  ctx.beginPath();
  ctx.moveTo(0, -r * 1.3);
  ctx.bezierCurveTo(-r * 0.9, -r * 2.3, -r * 2.0, -r * 1.5, -r * 3.0, -r * 2.3);
  ctx.stroke();

  drawWing(ctx, -r * 0.1, -r * 0.4, r, wingL, '#d8d2bf'); // far (left) wing

  // Hook ring, then the weight
  ctx.beginPath();
  ctx.arc(0, -r * 1.1, r * 0.22, 0, Math.PI * 2);
  ctx.fillStyle = PAPER;
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fillStyle = ACCENT;
  ctx.fill();
  ctx.stroke();

  // Eye
  ctx.beginPath();
  ctx.arc(r * 0.45, -r * 0.22, r * 0.28, 0, Math.PI * 2);
  ctx.fillStyle = '#fff';
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(r * 0.54, -r * 0.2, r * 0.12, 0, Math.PI * 2);
  ctx.fillStyle = INK;
  ctx.fill();

  drawWing(ctx, -r * 0.2, r * 0.1, r, wingR, '#fbf9f1'); // near (right) wing
  ctx.restore();
}

/** An obstacle is a stack of slotted lab masses. The whole stack is solid. */
function drawStack(ctx: Ctx, x: number, w: number, y0: number, y1: number, fromTop: boolean, h: number) {
  const disc = h * 0.05;
  ctx.lineWidth = Math.max(2, h * 0.004);
  ctx.strokeStyle = INK;
  ctx.fillStyle = MASS;
  const n = Math.ceil((y1 - y0) / disc);
  for (let i = 0; i < n; i++) {
    // Count from the gap edge so the mass facing the gap is always whole.
    const top = fromTop ? y1 - (i + 1) * disc : y0 + i * disc;
    ctx.beginPath();
    ctx.roundRect(x - w / 2, top, w, disc, disc * 0.28);
    ctx.fill();
    ctx.stroke();
    if (i > 0) {
      ctx.beginPath();
      ctx.moveTo(x, top + disc * 0.2);
      ctx.lineTo(x, top + disc * 0.8);
      ctx.stroke();
    }
  }
  // Mark the mass facing the gap.
  const edgeTop = fromTop ? y1 - disc : y0;
  ctx.fillStyle = INK;
  ctx.font = `${Math.round(disc * 0.5)}px ${MONO}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('100 g', x - w / 2 + disc * 0.3, edgeTop + disc / 2);
}

function drawGround(ctx: Ctx, w: number, h: number, scroll: number) {
  const y = config.floor * h;
  ctx.strokeStyle = INK;
  ctx.lineWidth = Math.max(2, h * 0.004);
  ctx.beginPath();
  ctx.moveTo(0, y);
  ctx.lineTo(w, y);
  ctx.stroke();
  const step = h * 0.03;
  const off = (scroll * h) % step;
  ctx.lineWidth = 1.5;
  for (let x = -off; x < w + step; x += step) {
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x - step * 0.6, h);
    ctx.stroke();
  }
}

/** Small pendulum diagram showing what the input is doing. */
function drawPendulumWidget(ctx: Ctx, x: number, y: number, h: number, bob: BobState, tempo: number) {
  const span = h * 0.09;
  ctx.fillStyle = 'rgba(244, 241, 230, 0.86)';
  ctx.strokeStyle = INK;
  ctx.lineWidth = Math.max(2, h * 0.004);
  ctx.beginPath();
  ctx.roundRect(x - h * 0.17, y - h * 0.035, h * 0.34, h * 0.345, h * 0.015);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x - span, y);
  ctx.lineTo(x + span, y);
  ctx.stroke();
  for (let i = -3; i <= 3; i++) {
    ctx.beginPath();
    ctx.moveTo(x + (i * span) / 3.2, y);
    ctx.lineTo(x + (i * span) / 3.2 + h * 0.012, y - h * 0.014);
    ctx.stroke();
  }
  const len = ((bob.lengthCm ?? 25) / 50) * h * 0.17;
  const a = bob.active ? bob.swing * 0.42 : 0;
  const bx = x + Math.sin(a) * len;
  const by = y + Math.cos(a) * len;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(bx, by);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(bx, by, h * 0.02, 0, Math.PI * 2);
  ctx.fillStyle = bob.active ? ACCENT : MASS;
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = INK;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.font = `bold ${Math.round(h * 0.04)}px ${MONO}`;
  ctx.fillText(`${tempo.toFixed(1)} flaps/s`, x, y + h * 0.215);
  ctx.font = `${Math.round(h * 0.026)}px ${MONO}`;
  let label = 'keyboard';
  if (bob.source === 'sim' && bob.active) label = `sim, ${bob.lengthCm?.toFixed(0)} cm string`;
  else if (bob.source === 'tracker') label = bob.active ? 'camera' : 'weight not seen';
  ctx.fillText(label, x, y + h * 0.262);
}

export function centred(ctx: Ctx, text: string, x: number, y: number, size: number, font = HAND, colour = INK) {
  ctx.font = `${Math.round(size)}px ${font}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = colour;
  ctx.fillText(text, x, y);
}

export function panel(ctx: Ctx, cx: number, cy: number, pw: number, ph: number, h: number) {
  ctx.fillStyle = PAPER;
  ctx.strokeStyle = INK;
  ctx.lineWidth = Math.max(3, h * 0.006);
  ctx.beginPath();
  ctx.roundRect(cx - pw / 2, cy - ph / 2, pw, ph, h * 0.02);
  ctx.fill();
  ctx.stroke();
}

export function drawGame(ctx: Ctx, w: number, h: number, game: Game, bus: InputBus, best: number) {
  drawPaper(ctx, w, h, game.distance);
  const bx = config.bobX * h;
  const ow = config.obstacleWidth * h;
  for (const o of game.obstacles) {
    const sx = (o.x - game.distance) * h + bx;
    if (sx < -ow || sx > w + ow) continue;
    drawStack(ctx, sx, ow, 0, (o.gapY - o.gap / 2) * h, true, h);
    drawStack(ctx, sx, ow, (o.gapY + o.gap / 2) * h, config.floor * h, false, h);
  }
  drawGround(ctx, w, h, game.distance);

  const lean = game.phase === 'crashed' ? 0 : Math.max(-0.45, Math.min(0.5, game.vy * 0.6));
  drawBob(ctx, bx, game.y * h, config.bobRadius * h, game.tilt + lean, game.wing[0], game.wing[1]);

  // HUD: large, because the laptop sits on a chair well below the player's eyes.
  ctx.fillStyle = INK;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.strokeStyle = PAPER;
  ctx.lineJoin = 'round';
  ctx.lineWidth = h * 0.02;
  ctx.font = `bold ${Math.round(h * 0.1)}px ${MONO}`;
  ctx.strokeText(`${game.metres.toFixed(1)} m`, h * 0.04, h * 0.035);
  ctx.fillText(`${game.metres.toFixed(1)} m`, h * 0.04, h * 0.035);
  ctx.font = `${Math.round(h * 0.032)}px ${MONO}`;
  ctx.lineWidth = h * 0.012;
  ctx.strokeText(`best ${best.toFixed(1)} m   solo`, h * 0.045, h * 0.15);
  ctx.fillText(`best ${best.toFixed(1)} m   solo`, h * 0.045, h * 0.15);

  const bob = bus.bobs[0];
  const tempo = bob.active ? bob.flapsPerSec : game.tempo;
  drawPendulumWidget(ctx, w - h * 0.2, h * 0.06, h, bob, tempo);

  if (game.phase === 'ready') {
    panel(ctx, w / 2, h * 0.78, h * 1.05, h * 0.16, h);
    centred(ctx, 'Swing the weight, or tap SPACE, to take off', w / 2, h * 0.755, h * 0.05);
    centred(ctx, 'faster swings climb, slower swings sink', w / 2, h * 0.815, h * 0.03, MONO);
  }
  if (game.phase === 'crashed') {
    panel(ctx, w / 2, h * 0.47, h * 0.9, h * 0.42, h);
    centred(ctx, 'CRASH', w / 2, h * 0.34, h * 0.09, HAND, ACCENT);
    centred(ctx, `${game.metres.toFixed(1)} m`, w / 2, h * 0.46, h * 0.11, MONO);
    const record = game.metres >= best && game.metres > 0;
    centred(ctx, record ? 'new best' : `best ${best.toFixed(1)} m`, w / 2, h * 0.555, h * 0.035, MONO);
    centred(ctx, 'SPACE to fly again    R for title', w / 2, h * 0.625, h * 0.032, MONO);
  }
}

export function drawTitle(
  ctx: Ctx,
  w: number,
  h: number,
  time: number,
  mode: 'solo' | 'wings',
  simOn: boolean,
  cameraOn: boolean,
) {
  drawPaper(ctx, w, h, time * 0.05);
  drawGround(ctx, w, h, time * 0.05);
  centred(ctx, 'FLAPPY BOB', w / 2, h * 0.17, h * 0.17, HAND);
  centred(ctx, 'a flying game you play with real pendulums', w / 2, h * 0.295, h * 0.04, MONO);

  const flap = (time * 2) % 1;
  drawBob(ctx, w / 2, h * 0.47 + Math.sin(time * 3) * h * 0.015, h * 0.065, -0.08, 1 - flap, 1 - flap);

  // Mode select
  const modes = [
    { id: 'solo', key: '1', name: 'SOLO', line: 'one weight, side view' },
    { id: 'wings', key: '2', name: 'WINGS', line: 'two weights, one per wing' },
  ] as const;
  modes.forEach((m, i) => {
    const bx = w / 2 + (i === 0 ? -1 : 1) * h * 0.33;
    const by = h * 0.665;
    const on = m.id === mode;
    ctx.fillStyle = on ? '#fbf9f1' : PAPER;
    ctx.strokeStyle = on ? ACCENT : GRID_MAJOR;
    ctx.lineWidth = on ? Math.max(4, h * 0.008) : 2;
    ctx.beginPath();
    ctx.roundRect(bx - h * 0.3, by - h * 0.065, h * 0.6, h * 0.13, h * 0.02);
    ctx.fill();
    ctx.stroke();
    centred(ctx, `${m.key}  ${m.name}`, bx, by - h * 0.02, h * 0.05, HAND, on ? ACCENT : INK);
    centred(ctx, m.line, bx, by + h * 0.032, h * 0.025, MONO);
  });

  centred(ctx, 'SPACE to start', w / 2, h * 0.81, h * 0.06, HAND, ACCENT);
  const input = cameraOn ? 'camera on' : simOn ? 'simulated pendulums on' : 'keyboard';
  centred(ctx, `look: classic  (N: next look)      input: ${input}`, w / 2, h * 0.875, h * 0.026, MONO);
  centred(
    ctx,
    'P simulated pendulums (W/S pull the left string, arrows up/down the right)   C camera   D debug   R title',
    w / 2,
    h * 0.925,
    h * 0.021,
    MONO,
  );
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
