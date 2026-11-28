import { config, wingsConfig as wc } from '../game/config';
import type { WingsGame } from '../game/wings';
import type { InputBus } from '../input/bus';
import { ACCENT, GRID_MAJOR, HAND, INK, MASS, MONO, PAPER, centred, drawPaper, panel } from './render';

type Ctx = CanvasRenderingContext2D;

/** Bob seen from behind: left wing on the left, like the player's hands. */
function drawBobBehind(ctx: Ctx, x: number, y: number, r: number, roll: number, wl: number, wr: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(roll);
  ctx.lineWidth = Math.max(2, r * 0.13);
  ctx.strokeStyle = INK;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // String trailing up from the hook
  ctx.beginPath();
  ctx.moveTo(0, -r * 1.3);
  ctx.bezierCurveTo(r * 0.5, -r * 2.0, -r * 0.6, -r * 2.4, -r * 0.1, -r * 3.2);
  ctx.stroke();

  const wingAt = (side: 1 | -1, t: number) => {
    const angle = 0.55 - 1.3 * Math.sin(Math.PI * t); // positive lifts the tip
    ctx.save();
    ctx.translate(side * r * 0.65, -r * 0.25);
    ctx.rotate(-side * angle);
    ctx.beginPath();
    ctx.ellipse(side * r * 1.15, 0, r * 1.25, r * 0.42, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#fbf9f1';
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(side * r * 0.4, 0);
    ctx.lineTo(side * r * 1.9, 0);
    ctx.stroke();
    ctx.restore();
  };
  wingAt(-1, wl);
  wingAt(1, wr);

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
  ctx.fillStyle = INK;
  ctx.font = `bold ${Math.round(r * 0.55)}px ${MONO}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('100g', 0, r * 0.08);
  ctx.restore();
}

export function drawWings(ctx: Ctx, w: number, h: number, game: WingsGame, bus: InputBus, best: number) {
  drawPaper(ctx, w, h, 0);
  const cx = w / 2;
  const cy = h / 2;
  const zb = wc.cameraBack;
  const proj = (wx: number, wy: number, d: number) => {
    const s = zb / (zb + d);
    return { x: cx + wx * s * h, y: cy + (wy - 0.5) * s * h, s };
  };

  // Floor grid in perspective, sliding towards the camera.
  ctx.strokeStyle = GRID_MAJOR;
  ctx.lineWidth = 1.5;
  const near = -zb * 0.75;
  for (let gx = -4; gx <= 4.01; gx += 0.4) {
    const a = proj(gx, config.floor, 60);
    const b = proj(gx, config.floor, near);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }
  const slide = game.travelled % 1;
  for (let k = 0; k < 30; k++) {
    const d = k - slide - 0.5;
    if (d < near) continue;
    const a = proj(-4, config.floor, d);
    const b = proj(4, config.floor, d);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }

  const next = game.hoops.find((o) => !o.done);

  const drawHoop = (o: (typeof game.hoops)[number]) => {
    const p = proj(o.x, o.y, o.d);
    const rr = o.r * p.s * h;
    const foot = proj(o.x, config.floor, o.d);
    const isNext = o === next;
    ctx.save();
    if (o.d < 0) ctx.globalAlpha = Math.max(0, 1 + o.d / (zb * 0.8)) * 0.6;
    // Clamp stand: a rod from the floor up to the ring.
    ctx.strokeStyle = INK;
    ctx.lineWidth = Math.max(1, h * 0.006 * p.s);
    ctx.beginPath();
    ctx.moveTo(p.x, p.y + rr);
    ctx.lineTo(foot.x, foot.y);
    ctx.moveTo(foot.x - rr * 0.5, foot.y);
    ctx.lineTo(foot.x + rr * 0.5, foot.y);
    ctx.stroke();
    // The ring
    ctx.lineWidth = Math.max(2, h * 0.03 * p.s);
    ctx.strokeStyle = INK;
    ctx.beginPath();
    ctx.arc(p.x, p.y, rr, 0, Math.PI * 2);
    ctx.stroke();
    ctx.lineWidth = Math.max(1, h * 0.018 * p.s);
    ctx.strokeStyle = isNext ? ACCENT : MASS;
    ctx.beginPath();
    ctx.arc(p.x, p.y, rr, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  };

  // Far hoops first, so nearer ones draw over them.
  for (let i = game.hoops.length - 1; i >= 0; i--) if (game.hoops[i].d >= 0) drawHoop(game.hoops[i]);

  // Where the next hoop will be when it arrives: its true size on Bob's plane.
  if (next && game.phase !== 'crashed') {
    const p = proj(next.x, next.y, 0);
    ctx.strokeStyle = ACCENT;
    ctx.lineWidth = Math.max(2, h * 0.004);
    ctx.setLineDash([h * 0.018, h * 0.014]);
    ctx.beginPath();
    ctx.arc(p.x, p.y, next.r * h, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.moveTo(p.x - h * 0.012, p.y);
    ctx.lineTo(p.x + h * 0.012, p.y);
    ctx.moveTo(p.x, p.y - h * 0.012);
    ctx.lineTo(p.x, p.y + h * 0.012);
    ctx.stroke();
  }

  // Bob's shadow on the floor shows his height.
  const bob = proj(game.x, Math.min(game.y, 1.3), 0);
  const br = wc.bobRadius * h;
  const sh = proj(game.x, config.floor, 0);
  ctx.fillStyle = 'rgba(31, 42, 68, 0.22)';
  ctx.beginPath();
  ctx.ellipse(sh.x, sh.y - br * 0.2, br * 1.6, br * 0.3, 0, 0, Math.PI * 2);
  ctx.fill();

  drawBobBehind(ctx, bob.x, bob.y, br, game.roll, game.wing[0], game.wing[1]);

  for (const o of game.hoops) if (o.d < 0) drawHoop(o);

  // HUD
  ctx.fillStyle = INK;
  ctx.strokeStyle = PAPER;
  ctx.lineJoin = 'round';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.font = `bold ${Math.round(h * 0.1)}px ${MONO}`;
  ctx.lineWidth = h * 0.02;
  const score = `${game.threaded} hoop${game.threaded === 1 ? '' : 's'}`;
  ctx.strokeText(score, h * 0.04, h * 0.035);
  ctx.fillText(score, h * 0.04, h * 0.035);
  ctx.font = `${Math.round(h * 0.032)}px ${MONO}`;
  ctx.lineWidth = h * 0.012;
  ctx.strokeText(`best ${best}   wings`, h * 0.045, h * 0.15);
  ctx.fillText(`best ${best}   wings`, h * 0.045, h * 0.15);

  drawSyncPanel(ctx, w - h * 0.25, h * 0.03, h, game, bus);

  if (game.phase === 'ready') {
    panel(ctx, w / 2, h * 0.8, h * 1.2, h * 0.2, h);
    centred(ctx, 'Swing both weights, or tap F and J, to take off', w / 2, h * 0.755, h * 0.048);
    centred(ctx, 'both faster: climb     left faster: slide right     right faster: slide left', w / 2, h * 0.815, h * 0.026, MONO);
    centred(ctx, 'fly through the hoops', w / 2, h * 0.86, h * 0.026, MONO);
  }
  if (game.phase === 'crashed') {
    // Sits below the sync panel so both stay readable.
    panel(ctx, w / 2, h * 0.61, h * 0.9, h * 0.42, h);
    centred(ctx, 'CRASH', w / 2, h * 0.48, h * 0.09, HAND, ACCENT);
    centred(ctx, score, w / 2, h * 0.6, h * 0.11, MONO);
    const record = game.threaded >= best && game.threaded > 0;
    centred(ctx, `${game.reason}    ${record ? 'new best' : `best ${best}`}`, w / 2, h * 0.695, h * 0.035, MONO);
    centred(ctx, 'SPACE to fly again    R for title', w / 2, h * 0.765, h * 0.032, MONO);
  }
}

/** Two small pendulums and a dial showing how far out of sync the tempos are. */
function drawSyncPanel(ctx: Ctx, cx: number, top: number, h: number, game: WingsGame, bus: InputBus) {
  const pw = h * 0.44;
  const ph = h * 0.34;
  ctx.fillStyle = 'rgba(244, 241, 230, 0.86)';
  ctx.strokeStyle = INK;
  ctx.lineWidth = Math.max(2, h * 0.004);
  ctx.beginPath();
  ctx.roundRect(cx - pw / 2, top, pw, ph, h * 0.015);
  ctx.fill();
  ctx.stroke();

  const tempos: [number, number] = [0, 0];
  for (const i of [0, 1] as const) {
    const b = bus.bobs[i];
    tempos[i] = b.active ? b.flapsPerSec : game.tempo[i];
    const px = cx + (i === 0 ? -1 : 1) * h * 0.11;
    const py = top + h * 0.03;
    ctx.strokeStyle = INK;
    ctx.beginPath();
    ctx.moveTo(px - h * 0.05, py);
    ctx.lineTo(px + h * 0.05, py);
    ctx.stroke();
    const len = ((b.lengthCm ?? 25) / 50) * h * 0.11;
    const a = b.active ? b.swing * 0.42 : 0;
    const bx = px + Math.sin(a) * len;
    const by = py + Math.cos(a) * len;
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(bx, by);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(bx, by, h * 0.016, 0, Math.PI * 2);
    ctx.fillStyle = b.active ? ACCENT : MASS;
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = INK;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.font = `bold ${Math.round(h * 0.034)}px ${MONO}`;
    ctx.fillText(tempos[i].toFixed(1), px, top + h * 0.165);
    ctx.font = `${Math.round(h * 0.02)}px ${MONO}`;
    ctx.fillText(i === 0 ? 'left /s' : 'right /s', px, top + h * 0.203);
  }

  // Sync dial: the dot sits where the tempo difference is pushing Bob.
  const diff = tempos[0] - tempos[1];
  const y = top + h * 0.262;
  const half = pw * 0.4;
  ctx.strokeStyle = INK;
  ctx.beginPath();
  ctx.moveTo(cx - half, y);
  ctx.lineTo(cx + half, y);
  ctx.moveTo(cx, y - h * 0.012);
  ctx.lineTo(cx, y + h * 0.012);
  ctx.stroke();
  const inSync = Math.abs(diff) < 0.15;
  ctx.beginPath();
  ctx.arc(cx + Math.max(-1, Math.min(1, diff / 1.5)) * half, y, h * 0.014, 0, Math.PI * 2);
  ctx.fillStyle = inSync ? INK : ACCENT;
  ctx.fill();
  ctx.fillStyle = inSync ? INK : ACCENT;
  ctx.font = `${Math.round(h * 0.024)}px ${MONO}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillText(inSync ? 'in sync' : 'out of sync', cx, y + h * 0.024);
}
