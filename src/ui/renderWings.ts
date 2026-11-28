import { config, wingsConfig as wc } from '../game/config';
import type { Hoop, WingsGame } from '../game/wings';
import type { InputBus } from '../input/bus';
import { ACCENT, HAND, INK, MONO, PAPER, centred, panel } from './render';

// Wings is drawn as a blueprint: blue sheet, white construction lines, one orange accent.
// The feel is an on-rails flight: a horizon, ground rushing past, a banking camera,
// things streaming by on both sides, and gates to fly through.
const SHEET = '#1f55a0';
const GROUND = '#184686';
const LINE = '#eaf2ff';
const HOT = '#ff8a4c';

type Ctx = CanvasRenderingContext2D;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const hash = (n: number) => {
  const v = Math.sin(n * 12.9898) * 43758.5453;
  return v - Math.floor(v);
};

/** Bob seen from behind: left wing on the left, like the player's hands. */
function drawBobBehind(ctx: Ctx, x: number, y: number, r: number, roll: number, wl: number, wr: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(roll);
  ctx.lineWidth = Math.max(2, r * 0.13);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // String trailing up from the hook
  ctx.strokeStyle = LINE;
  ctx.beginPath();
  ctx.moveTo(0, -r * 1.3);
  ctx.bezierCurveTo(r * 0.5, -r * 2.0, -r * 0.6, -r * 2.4, -r * 0.1, -r * 3.2);
  ctx.stroke();

  ctx.strokeStyle = INK;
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
  const cx = w / 2;
  const cy = h / 2;
  const zb = wc.cameraBack;
  // The camera trails Bob by half, so the world slides past as he moves.
  const camX = game.x * 0.5;
  const camY = 0.5 + (Math.min(game.y, 1) - 0.5) * 0.5;
  const proj = (wx: number, wy: number, d: number) => {
    const s = zb / (zb + d);
    return { x: cx + (wx - camX) * s * h, y: cy + (wy - camY) * s * h, s };
  };
  const near = -zb * 0.75;
  const big = Math.max(w, h) * 2;

  ctx.fillStyle = SHEET;
  ctx.fillRect(0, 0, w, h);

  // Everything in the world banks with Bob.
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-clamp(game.lean, -0.8, 0.8) * 0.3);
  ctx.translate(-cx, -cy);
  ctx.lineCap = 'round';

  // Sky: a drawn "moon" with its dimension line, far away.
  const moon = proj(-0.9 + camX * 0.9, -0.55 + (camY - 0.5) * 0.9, 3);
  ctx.strokeStyle = 'rgba(234, 242, 255, 0.5)';
  ctx.lineWidth = 2;
  ctx.setLineDash([h * 0.012, h * 0.012]);
  ctx.beginPath();
  ctx.arc(moon.x, moon.y, h * 0.09, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.beginPath();
  ctx.moveTo(moon.x - h * 0.12, moon.y);
  ctx.lineTo(moon.x + h * 0.12, moon.y);
  ctx.moveTo(moon.x, moon.y - h * 0.12);
  ctx.lineTo(moon.x, moon.y + h * 0.12);
  ctx.stroke();

  // Ground and horizon
  const horizon = proj(0, config.floor, 400).y;
  ctx.fillStyle = GROUND;
  ctx.fillRect(cx - big, horizon, big * 2, big);
  ctx.strokeStyle = LINE;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cx - big, horizon);
  ctx.lineTo(cx + big, horizon);
  ctx.stroke();

  // Ground grid rushing towards the camera
  ctx.strokeStyle = 'rgba(234, 242, 255, 0.3)';
  ctx.lineWidth = 1.5;
  for (let gx = -6; gx <= 6.01; gx += 0.4) {
    const a = proj(gx, config.floor, 80);
    const b = proj(gx, config.floor, near);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }
  const slide = game.travelled % 1;
  for (let k = 0; k < 40; k++) {
    const d = k - slide - 0.5;
    if (d < near) continue;
    const a = proj(-6, config.floor, d);
    const b = proj(6, config.floor, d);
    ctx.globalAlpha = clamp(1.4 - d / 30, 0.2, 1);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  // Roadside metronomes, each ticking at its own tempo, so they are never in step.
  const POST_GAP = 3;
  const firstId = Math.floor(game.travelled / POST_GAP);
  const postShift = game.travelled % POST_GAP;
  const drawPost = (id: number, side: 1 | -1, d: number) => {
    const x = side * 1.05;
    const alpha = clamp(1.2 - d / 18, 0, 1) * (d < 0 ? clamp(1 + d / 0.7, 0, 1) : 1);
    if (alpha <= 0) return;
    const bl = proj(x - 0.09, config.floor, d);
    const br = proj(x + 0.09, config.floor, d);
    const tl = proj(x - 0.03, 0.6, d);
    const tr = proj(x + 0.03, 0.6, d);
    const theta = 0.55 * Math.sin(game.time * (2.6 + hash(id * 2 + side) * 2.4) + id);
    const pivot = proj(x, 0.82, d);
    const tip = proj(x + 0.42 * Math.sin(theta), 0.82 - 0.42 * Math.cos(theta), d);
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = LINE;
    ctx.fillStyle = GROUND;
    ctx.lineWidth = Math.max(1, h * 0.005 * bl.s);
    ctx.beginPath();
    ctx.moveTo(bl.x, bl.y);
    ctx.lineTo(tl.x, tl.y);
    ctx.lineTo(tr.x, tr.y);
    ctx.lineTo(br.x, br.y);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(pivot.x, pivot.y);
    ctx.lineTo(tip.x, tip.y);
    ctx.stroke();
    const wt = { x: pivot.x + (tip.x - pivot.x) * 0.7, y: pivot.y + (tip.y - pivot.y) * 0.7 };
    ctx.beginPath();
    ctx.arc(wt.x, wt.y, 0.028 * bl.s * h, 0, Math.PI * 2);
    ctx.fillStyle = LINE;
    ctx.fill();
    ctx.globalAlpha = 1;
  };

  const next = game.hoops.find((o) => !o.done);
  const drawHoop = (o: Hoop) => {
    const p = proj(o.x, o.y, o.d);
    const rr = o.r * p.s * h;
    const foot = proj(o.x, config.floor, o.d);
    const passed = o.d < 0;
    const fade = passed ? clamp(1 + o.d / (zb * 0.7), 0, 1) : clamp(1.3 - o.d / 16, 0.25, 1);
    ctx.globalAlpha = fade;
    // Clamp stand: a rod from the floor up to the ring.
    ctx.strokeStyle = LINE;
    ctx.lineWidth = Math.max(1, h * 0.006 * p.s);
    ctx.beginPath();
    ctx.moveTo(p.x, p.y + rr);
    ctx.lineTo(foot.x, foot.y);
    ctx.moveTo(foot.x - rr * 0.5, foot.y);
    ctx.lineTo(foot.x + rr * 0.5, foot.y);
    ctx.stroke();
    // The ring: a bright band with a thin white edge. The next one is orange.
    ctx.lineWidth = Math.max(2, h * 0.034 * p.s);
    ctx.strokeStyle = LINE;
    ctx.beginPath();
    ctx.arc(p.x, p.y, rr, 0, Math.PI * 2);
    ctx.stroke();
    ctx.lineWidth = Math.max(1, h * 0.02 * p.s);
    ctx.strokeStyle = o === next ? HOT : passed ? LINE : SHEET;
    ctx.beginPath();
    ctx.arc(p.x, p.y, rr, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
  };

  // Posts and hoops ahead of Bob, far to near.
  const ahead: { d: number; draw: () => void }[] = [];
  for (let k = 0; k < 7; k++) {
    const d = k * POST_GAP - postShift;
    const id = firstId + k;
    if (d >= 0) {
      ahead.push({ d, draw: () => drawPost(id, -1, d) });
      ahead.push({ d, draw: () => drawPost(id, 1, d) });
    }
  }
  for (const o of game.hoops) if (o.d >= 0) ahead.push({ d: o.d, draw: () => drawHoop(o) });
  ahead.sort((a, b) => b.d - a.d);
  for (const item of ahead) item.draw();

  // Streaks flying past, for a sense of speed.
  if (game.phase === 'flying') {
    ctx.strokeStyle = LINE;
    ctx.lineWidth = 2;
    for (let i = 0; i < 34; i++) {
      const sx = (hash(i + 1) * 2 - 1) * 2.2;
      const sy = hash(i + 51) * 1.1 - 0.2;
      let d = (hash(i + 101) * 16 - game.travelled * 1.6) % 16;
      if (d < 0) d += 16;
      d -= 0.8;
      const a = proj(sx, sy, d + 0.45);
      const b = proj(sx, sy, d);
      ctx.globalAlpha = clamp(0.55 - d / 30, 0, 0.55);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  // Where the next hoop will be when it arrives: its true size on Bob's plane.
  if (next && game.phase !== 'crashed') {
    const p = proj(next.x, next.y, 0);
    ctx.strokeStyle = HOT;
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
  ctx.fillStyle = 'rgba(8, 24, 56, 0.45)';
  ctx.beginPath();
  ctx.ellipse(sh.x, sh.y - br * 0.2, br * 1.6, br * 0.3, 0, 0, Math.PI * 2);
  ctx.fill();

  // A burst when a hoop is threaded.
  const since = game.time - game.passTime;
  if (since < 0.45 && game.phase === 'flying') {
    const t = since / 0.45;
    ctx.strokeStyle = game.passBullseye ? HOT : LINE;
    ctx.globalAlpha = 1 - t;
    ctx.lineWidth = Math.max(2, h * 0.008);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const r0 = br * (1.8 + t * 3);
      const r1 = br * (2.4 + t * 5);
      ctx.beginPath();
      ctx.moveTo(bob.x + Math.cos(a) * r0, bob.y + Math.sin(a) * r0);
      ctx.lineTo(bob.x + Math.cos(a) * r1, bob.y + Math.sin(a) * r1);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  drawBobBehind(ctx, bob.x, bob.y, br, game.roll, game.wing[0], game.wing[1]);

  // Things that have passed Bob sweep by in front of him.
  for (const o of game.hoops) if (o.d < 0) drawHoop(o);
  for (let k = -1; k < 1; k++) {
    const d = k * POST_GAP - postShift;
    if (d < 0 && d > near) {
      drawPost(firstId + k, -1, d);
      drawPost(firstId + k, 1, d);
    }
  }
  ctx.restore();

  // HUD
  ctx.fillStyle = LINE;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.font = `bold ${Math.round(h * 0.1)}px ${MONO}`;
  const score = `${game.threaded} hoop${game.threaded === 1 ? '' : 's'}`;
  ctx.fillText(score, h * 0.04, h * 0.035);
  ctx.font = `${Math.round(h * 0.032)}px ${MONO}`;
  ctx.fillText(`best ${best}   wings`, h * 0.045, h * 0.15);

  if (since < 0.9 && game.phase === 'flying') {
    ctx.globalAlpha = clamp(1.6 - since * 1.8, 0, 1);
    centred(ctx, game.passBullseye ? 'BULLSEYE' : 'THROUGH', w / 2, h * 0.16 - since * h * 0.04, h * 0.075, HAND, game.passBullseye ? HOT : LINE);
    ctx.globalAlpha = 1;
  }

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
    const detail = `${game.reason}    ${game.bullseyes} bullseye${game.bullseyes === 1 ? '' : 's'}    ${record ? 'new best' : `best ${best}`}`;
    centred(ctx, detail, w / 2, h * 0.695, h * 0.03, MONO);
    centred(ctx, 'SPACE to fly again    R for title', w / 2, h * 0.765, h * 0.032, MONO);
  }
}

/** Two small pendulums and a dial showing how far out of sync the tempos are. */
function drawSyncPanel(ctx: Ctx, cx: number, top: number, h: number, game: WingsGame, bus: InputBus) {
  const pw = h * 0.44;
  const ph = h * 0.34;
  ctx.fillStyle = 'rgba(16, 48, 100, 0.88)';
  ctx.strokeStyle = LINE;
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
    ctx.strokeStyle = LINE;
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
    ctx.fillStyle = b.active ? HOT : SHEET;
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = LINE;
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
  ctx.strokeStyle = LINE;
  ctx.beginPath();
  ctx.moveTo(cx - half, y);
  ctx.lineTo(cx + half, y);
  ctx.moveTo(cx, y - h * 0.012);
  ctx.lineTo(cx, y + h * 0.012);
  ctx.stroke();
  const inSync = Math.abs(diff) < 0.15;
  ctx.beginPath();
  ctx.arc(cx + clamp(diff / 1.5, -1, 1) * half, y, h * 0.014, 0, Math.PI * 2);
  ctx.fillStyle = inSync ? LINE : HOT;
  ctx.fill();
  ctx.font = `${Math.round(h * 0.024)}px ${MONO}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillText(inSync ? 'in sync' : 'out of sync', cx, y + h * 0.024);
}
