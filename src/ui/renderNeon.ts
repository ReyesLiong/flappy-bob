import { config, wingsConfig as wc } from '../game/config';
import type { Hoop, WingsGame } from '../game/wings';
import type { InputBus } from '../input/bus';
import { HAND, MONO } from './render';

// The neon look for Wings: a dark sheet, light drawn additively, and everything made of
// particles. The scene reacts to the player: each wing puffs its own colour on a flap,
// and threading a hoop shatters the ring, sends a wave of light down the tunnel and
// shifts the whole palette. Nothing here changes the game, it only watches it.

type Ctx = CanvasRenderingContext2D;
type Proj = (wx: number, wy: number, d: number) => { x: number; y: number; s: number };

const LEFT_HUE = 135; // left wing: green, like the left weight
const RIGHT_HUE = 322; // right wing: pink, like the right weight
const START_HUE = 200;
const HUE_STEP = 31; // palette shift per hoop

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const hsl = (h: number, s: number, l: number) => `hsl(${((h % 360) + 360) % 360} ${s}% ${l}%)`;
const hash = (n: number) => {
  const v = Math.sin(n * 12.9898) * 43758.5453;
  return v - Math.floor(v);
};
const rnd = () => Math.random();

interface Spark {
  x: number;
  y: number;
  d: number;
  vx: number;
  vy: number;
  vd: number;
  life: number;
  max: number;
  hue: number;
  size: number;
  white: boolean;
}

const sparks: Spark[] = [];
const fx = {
  hue: START_HUE,
  hueTarget: START_HUE,
  pulse: 0, // whole scene brightness kick, decays
  flash: 0, // crash flash, decays
  waveAt: -10, // when the last wave of light set off down the tunnel
  shockX: 0,
  shockY: 0,
  shockR: 0,
  shockBull: false,
  lastTime: 0,
  lastPass: -10,
  lastWing: [0, 0],
  lastPhase: 'ready',
};

function spawn(s: Spark) {
  if (sparks.length < 700) sparks.push(s);
}

/** Watch the game for flaps, threaded hoops and crashes, and move the particles on. */
function stepFx(game: WingsGame) {
  let dt = game.time - fx.lastTime;
  if (dt < 0 || dt > 0.5) dt = 0;
  fx.lastTime = game.time;

  if (game.phase === 'ready' && fx.lastPhase !== 'ready') {
    sparks.length = 0;
    fx.hueTarget = START_HUE;
  }
  if (game.passTime < fx.lastPass) fx.lastPass = game.passTime; // a new attempt

  // A flap: that wing puffs its own colour.
  for (const i of [0, 1] as const) {
    if (game.wing[i] > fx.lastWing[i] + 0.01 && game.phase !== 'crashed') {
      const side = i === 0 ? -1 : 1;
      for (let n = 0; n < 9; n++) {
        spawn({
          x: game.x + side * (0.06 + rnd() * 0.1),
          y: game.y + (rnd() - 0.3) * 0.04,
          d: 0,
          vx: side * (0.15 + rnd() * 0.5),
          vy: 0.15 + rnd() * 0.45,
          vd: -(0.2 + rnd() * 1.2),
          life: 0.35 + rnd() * 0.45,
          max: 0.8,
          hue: i === 0 ? LEFT_HUE : RIGHT_HUE,
          size: 0.008 + rnd() * 0.012,
          white: rnd() < 0.15,
        });
      }
      fx.pulse = Math.min(1, fx.pulse + 0.12);
    }
    fx.lastWing[i] = game.wing[i];
  }

  // A hoop threaded: the ring shatters, a wave of light runs down the tunnel, the palette moves on.
  if (game.passTime > fx.lastPass) {
    fx.lastPass = game.passTime;
    let hoop: Hoop | undefined;
    for (const o of game.hoops) if (o.done) hoop = o;
    if (hoop) {
      const count = game.passBullseye ? 130 : 75;
      for (let n = 0; n < count; n++) {
        const a = rnd() * Math.PI * 2;
        const out = 0.15 + rnd() * (game.passBullseye ? 1.5 : 1.0);
        spawn({
          x: hoop.x + Math.cos(a) * hoop.r,
          y: hoop.y + Math.sin(a) * hoop.r,
          d: 0.05,
          vx: Math.cos(a) * out,
          vy: Math.sin(a) * out,
          vd: -(0.2 + rnd() * 2.4),
          life: 0.5 + rnd() * 0.8,
          max: 1.3,
          hue: fx.hueTarget + (rnd() - 0.5) * 70,
          size: 0.009 + rnd() * 0.018,
          white: rnd() < (game.passBullseye ? 0.45 : 0.2),
        });
      }
      fx.shockX = hoop.x;
      fx.shockY = hoop.y;
      fx.shockR = hoop.r;
      fx.shockBull = game.passBullseye;
    }
    fx.waveAt = game.time;
    fx.pulse = 1;
    fx.hueTarget += HUE_STEP;
  }

  // A crash: Bob bursts.
  if (game.phase === 'crashed' && fx.lastPhase === 'flying') {
    for (let n = 0; n < 140; n++) {
      const a = rnd() * Math.PI * 2;
      const out = 0.2 + rnd() * 1.6;
      spawn({
        x: game.x,
        y: Math.min(game.y, 0.97),
        d: 0,
        vx: Math.cos(a) * out,
        vy: Math.sin(a) * out - 0.3,
        vd: -(rnd() * 1.5),
        life: 0.6 + rnd() * 0.9,
        max: 1.5,
        hue: 20 + rnd() * 30,
        size: 0.01 + rnd() * 0.02,
        white: rnd() < 0.3,
      });
    }
    fx.flash = 1;
  }
  fx.lastPhase = game.phase;

  fx.hue += (fx.hueTarget - fx.hue) * Math.min(1, dt * 2.5);
  fx.pulse = Math.max(0, fx.pulse - dt * 2.2);
  fx.flash = Math.max(0, fx.flash - dt * 2.5);

  const drift = game.phase === 'flying' ? wc.speed : 0;
  for (let i = sparks.length - 1; i >= 0; i--) {
    const s = sparks[i];
    s.life -= dt;
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.d += (s.vd - drift) * dt;
    s.vy += 0.5 * dt;
    if (s.life <= 0 || s.d < -wc.cameraBack * 0.8) sparks.splice(i, 1);
  }
}

/** A ring of light: wide soft halo, tighter glow, white hot core. */
function glowRing(ctx: Ctx, x: number, y: number, r: number, colour: string, unit: number, alpha: number) {
  if (alpha <= 0 || r <= 0) return;
  ctx.strokeStyle = colour;
  ctx.globalAlpha = alpha * 0.16;
  ctx.lineWidth = Math.max(4, 0.075 * unit);
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.globalAlpha = alpha * 0.45;
  ctx.lineWidth = Math.max(2.5, 0.032 * unit);
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = Math.max(1, 0.008 * unit);
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.stroke();
}

/** Text with a coloured glow and a white core. */
function neonText(
  ctx: Ctx,
  text: string,
  x: number,
  y: number,
  size: number,
  colour: string,
  align: CanvasTextAlign = 'center',
  font = `bold ${MONO}`,
  maxWidth?: number,
) {
  const bold = font.startsWith('bold ');
  ctx.font = `${bold ? 'bold ' : ''}${Math.round(size)}px ${bold ? font.slice(5) : font}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.shadowColor = colour;
  ctx.shadowBlur = size * 0.55;
  ctx.fillStyle = colour;
  ctx.fillText(text, x, y, maxWidth);
  ctx.shadowBlur = 0;
  const a = ctx.globalAlpha;
  ctx.globalAlpha = a * 0.8;
  ctx.fillStyle = '#ffffff';
  ctx.fillText(text, x, y, maxWidth);
  ctx.globalAlpha = a;
}

function neonPanel(ctx: Ctx, cx: number, cy: number, pw: number, ph: number, h: number, colour: string) {
  ctx.fillStyle = 'rgba(8, 5, 26, 0.86)';
  ctx.beginPath();
  ctx.roundRect(cx - pw / 2, cy - ph / 2, pw, ph, h * 0.02);
  ctx.fill();
  ctx.shadowColor = colour;
  ctx.shadowBlur = h * 0.03;
  ctx.strokeStyle = colour;
  ctx.lineWidth = Math.max(2, h * 0.005);
  ctx.stroke();
  ctx.shadowBlur = 0;
}

/** Stars, the arch of lights overhead and the floor of dots. Shared by the game and the title. */
function drawEnvironment(
  ctx: Ctx,
  w: number,
  h: number,
  proj: Proj,
  travelled: number,
  t: number,
  hue: number,
  waveFront: number,
  pulse: number,
  camX: number,
) {
  const near = -wc.cameraBack * 0.75;

  // Far stars
  ctx.fillStyle = '#cfe0ff';
  for (let i = 0; i < 90; i++) {
    const x = w / 2 + (hash(i + 7) * 2 - 1) * w * 0.9 - camX * h * 0.06;
    const y = h / 2 - hash(i + 301) * h * 0.75;
    const tw = 0.25 + 0.25 * Math.sin(t * (1 + hash(i) * 2) + i);
    const sz = 1 + hash(i + 77) * 2;
    ctx.globalAlpha = tw + pulse * 0.2;
    ctx.fillRect(x, y, sz, sz);
  }

  // Arch of lights: a tunnel that the wave of light runs down.
  const GAP = 1.5;
  const baseId = Math.floor(travelled / GAP);
  const shift = travelled % GAP;
  for (let k = 15; k >= 0; k--) {
    const d = k * GAP - shift;
    if (d < near + 0.2) continue;
    const lit = Math.max(0, 1 - Math.abs(d - waveFront) / 1.8);
    ctx.fillStyle = hsl(hue + (baseId + k) * 5 + lit * 50, 100, 60 + lit * 28);
    ctx.globalAlpha = Math.min(1, clamp(0.55 - d / 40, 0.08, 0.55) + lit * 0.6 + pulse * 0.12);
    for (let j = 0; j <= 26; j++) {
      const th = Math.PI + (j / 26) * Math.PI;
      const p = proj(1.3 * Math.cos(th), config.floor + 1.12 * Math.sin(th), d);
      const sz = Math.max(1.5, (0.014 + lit * 0.016) * p.s * h);
      ctx.fillRect(p.x - sz / 2, p.y - sz / 2, sz, sz);
    }
  }

  // Floor of dots, rippling.
  const ROW = 0.75;
  const rowBase = Math.floor(travelled / ROW);
  const rowShift = travelled % ROW;
  ctx.fillStyle = hsl(hue + 45, 100, 62);
  for (let k = 27; k >= 0; k--) {
    const d = k * ROW - rowShift - 0.6;
    if (d < near + 0.15) continue;
    const lit = Math.max(0, 1 - Math.abs(d - waveFront) / 1.8);
    ctx.globalAlpha = Math.min(1, clamp(0.8 - d / 26, 0.1, 0.8) + lit * 0.5);
    for (let gx = -9; gx <= 9; gx++) {
      const x = gx * 0.3;
      const bump = 0.018 * Math.sin(x * 2.5 + t * 2.2 + (rowBase + k) * 0.6) + lit * 0.05 + pulse * 0.012;
      const p = proj(x, config.floor - bump, d);
      const sz = Math.max(1.5, (0.011 + lit * 0.012) * p.s * h);
      ctx.fillRect(p.x - sz / 2, p.y - sz / 2, sz, sz);
    }
  }
  ctx.globalAlpha = 1;
}

/** Bob as a glowing weight. The left wing is cyan and the right is magenta. Expects additive drawing. */
function drawNeonBob(ctx: Ctx, x: number, y: number, r: number, roll: number, wl: number, wr: number) {
  ctx.save();
  ctx.translate(x, y);
  const halo = ctx.createRadialGradient(0, 0, r * 0.3, 0, 0, r * 3.4);
  halo.addColorStop(0, 'rgba(255, 150, 70, 0.5)');
  halo.addColorStop(1, 'rgba(255, 110, 40, 0)');
  ctx.fillStyle = halo;
  ctx.fillRect(-r * 3.4, -r * 3.4, r * 6.8, r * 6.8);
  ctx.rotate(roll);
  ctx.lineCap = 'round';

  // String
  ctx.strokeStyle = '#ffd2a6';
  ctx.globalAlpha = 0.8;
  ctx.lineWidth = Math.max(1.5, r * 0.09);
  ctx.beginPath();
  ctx.moveTo(0, -r * 1.3);
  ctx.bezierCurveTo(r * 0.5, -r * 2.0, -r * 0.6, -r * 2.4, -r * 0.1, -r * 3.2);
  ctx.stroke();

  const wingAt = (side: 1 | -1, t: number, hue: number) => {
    const angle = 0.55 - 1.3 * Math.sin(Math.PI * t);
    ctx.save();
    ctx.translate(side * r * 0.65, -r * 0.25);
    ctx.rotate(-side * angle);
    ctx.beginPath();
    ctx.ellipse(side * r * 1.3, 0, r * 1.4, r * 0.42, 0, 0, Math.PI * 2);
    ctx.fillStyle = hsl(hue, 100, 55);
    ctx.globalAlpha = 0.28 + t * 0.4;
    ctx.fill();
    ctx.strokeStyle = hsl(hue, 100, 65);
    ctx.globalAlpha = 0.5;
    ctx.lineWidth = Math.max(3, r * 0.28);
    ctx.stroke();
    ctx.strokeStyle = '#ffffff';
    ctx.globalAlpha = 0.95;
    ctx.lineWidth = Math.max(1.5, r * 0.08);
    ctx.stroke();
    ctx.restore();
  };
  wingAt(-1, wl, LEFT_HUE);
  wingAt(1, wr, RIGHT_HUE);

  // Hook and body
  ctx.globalAlpha = 1;
  ctx.strokeStyle = '#ffe6cc';
  ctx.lineWidth = Math.max(1.5, r * 0.1);
  ctx.beginPath();
  ctx.arc(0, -r * 1.1, r * 0.22, 0, Math.PI * 2);
  ctx.stroke();
  ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = '#ff7a2e';
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#fff3e0';
  ctx.lineWidth = Math.max(2, r * 0.12);
  ctx.stroke();
  ctx.fillStyle = '#3a0f00';
  ctx.font = `bold ${Math.round(r * 0.55)}px ${MONO}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('100g', 0, r * 0.08);
  ctx.restore();
}

/** Dark sheet, with a little of the last frame left behind so moving light leaves trails. */
function fadeSheet(ctx: Ctx, w: number, h: number) {
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1;
  ctx.shadowBlur = 0;
  ctx.setLineDash([]);
  ctx.fillStyle = 'rgba(5, 3, 15, 0.42)';
  ctx.fillRect(0, 0, w, h);
}

export function drawWingsNeon(ctx: Ctx, w: number, h: number, game: WingsGame, bus: InputBus, best: number) {
  stepFx(game);
  const cx = w / 2;
  const cy = h / 2;
  const zb = wc.cameraBack;
  const camX = game.x * 0.5;
  const camY = 0.5 + (Math.min(game.y, 1) - 0.5) * 0.5;
  const proj: Proj = (wx, wy, d) => {
    const s = zb / (zb + d);
    return { x: cx + (wx - camX) * s * h, y: cy + (wy - camY) * s * h, s };
  };
  const near = -zb * 0.75;
  const t = game.time;
  const hue = fx.hue;
  const waveFront = (t - fx.waveAt) * 16;

  fadeSheet(ctx, w, h);
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-clamp(game.lean, -0.8, 0.8) * 0.3);
  ctx.translate(-cx, -cy);
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineCap = 'round';

  // The whole scene lights up a little on every flap and a lot on every hoop.
  if (fx.pulse > 0) {
    ctx.globalAlpha = fx.pulse * 0.06;
    ctx.fillStyle = hsl(hue, 100, 60);
    ctx.fillRect(-w, -h, w * 3, h * 3);
  }

  drawEnvironment(ctx, w, h, proj, game.travelled, t, hue, waveFront, fx.pulse, camX);

  const next = game.hoops.find((o) => !o.done);
  const drawHoop = (o: Hoop) => {
    const p = proj(o.x, o.y, o.d);
    const rr = o.r * p.s * h;
    const foot = proj(o.x, config.floor, o.d);
    const passed = o.d < 0;
    const isNext = o === next;
    const fade = passed ? clamp(1 + o.d / (zb * 0.7), 0, 1) : clamp(1.3 - o.d / 16, 0.2, 1);
    const beat = isNext ? 0.8 + 0.2 * Math.sin(t * 7) : 0.6;
    const colour = passed ? '#ffffff' : hsl(isNext ? hue : hue + 75, 100, isNext ? 62 : 56);
    // A beam down to a pool of light on the floor shows where the ring stands.
    ctx.strokeStyle = colour;
    ctx.globalAlpha = fade * 0.4;
    ctx.lineWidth = Math.max(1, 0.006 * p.s * h);
    ctx.beginPath();
    ctx.moveTo(p.x, p.y + rr);
    ctx.lineTo(foot.x, foot.y);
    ctx.stroke();
    ctx.fillStyle = colour;
    ctx.globalAlpha = fade * 0.3;
    ctx.beginPath();
    ctx.ellipse(foot.x, foot.y, rr * 0.7, rr * 0.13, 0, 0, Math.PI * 2);
    ctx.fill();
    glowRing(ctx, p.x, p.y, rr, colour, p.s * h, fade * beat);
  };
  for (let i = game.hoops.length - 1; i >= 0; i--) if (game.hoops[i].d >= 0) drawHoop(game.hoops[i]);

  // Streaks of light flying past
  if (game.phase === 'flying') {
    ctx.strokeStyle = hsl(hue + 180, 100, 75);
    ctx.lineWidth = 2;
    for (let i = 0; i < 44; i++) {
      const sx = (hash(i + 1) * 2 - 1) * 2.2;
      const sy = hash(i + 51) * 1.1 - 0.2;
      let d = (hash(i + 101) * 16 - game.travelled * 1.6) % 16;
      if (d < 0) d += 16;
      d -= 0.8;
      const a = proj(sx, sy, d + 0.5);
      const b = proj(sx, sy, d);
      ctx.globalAlpha = clamp(0.6 - d / 28, 0, 0.6);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
  }

  // Where the next hoop will arrive, at its true size on Bob's plane.
  if (next && game.phase !== 'crashed') {
    const p = proj(next.x, next.y, 0);
    ctx.strokeStyle = '#ffffff';
    ctx.globalAlpha = 0.75;
    ctx.lineWidth = Math.max(2, h * 0.004);
    ctx.setLineDash([h * 0.018, h * 0.016]);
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

  // Shockwave from the hoop just threaded
  const since = t - game.passTime;
  if (since >= 0 && since < 0.7 && game.phase !== 'ready') {
    const k = since / 0.7;
    const p = proj(fx.shockX, fx.shockY, 0);
    const colour = fx.shockBull ? '#ffffff' : hsl(hue, 100, 65);
    glowRing(ctx, p.x, p.y, (fx.shockR + k * 0.45) * h, colour, h * (1 - k * 0.5), (1 - k) * 0.9);
    if (fx.shockBull && k > 0.15) {
      const k2 = (k - 0.15) / 0.85;
      glowRing(ctx, p.x, p.y, (fx.shockR + k2 * 0.3) * h, hsl(hue + 40, 100, 65), h * 0.7, (1 - k2) * 0.8);
    }
  }

  // Bob's pool of light on the floor shows his height.
  const bob = proj(game.x, Math.min(game.y, 1.3), 0);
  const br = wc.bobRadius * h;
  const sh = proj(game.x, config.floor, 0);
  ctx.fillStyle = '#ff8a3d';
  ctx.globalAlpha = 0.3;
  ctx.beginPath();
  ctx.ellipse(sh.x, sh.y - br * 0.2, br * 1.9, br * 0.34, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;

  if (game.phase !== 'crashed') drawNeonBob(ctx, bob.x, bob.y, br, game.roll, game.wing[0], game.wing[1]);
  ctx.globalCompositeOperation = 'lighter';

  // Sparks
  for (const s of sparks) {
    if (s.d <= near) continue;
    const p = proj(s.x, s.y, s.d);
    const sz = clamp(s.size * p.s * h, 1.5, h * 0.012);
    ctx.globalAlpha = clamp(s.life / s.max, 0, 1) * clamp(1 + s.d / 0.6, 0, 1);
    ctx.fillStyle = s.white ? '#ffffff' : hsl(s.hue, 100, 65);
    ctx.fillRect(p.x - sz / 2, p.y - sz / 2, sz, sz);
  }

  for (const o of game.hoops) if (o.d < 0) drawHoop(o);
  ctx.restore();
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1;

  if (fx.flash > 0) {
    ctx.fillStyle = `rgba(255, 90, 60, ${fx.flash * 0.35})`;
    ctx.fillRect(0, 0, w, h);
  }

  // HUD
  const main = hsl(hue, 100, 65);
  neonText(ctx, 'HOOPS', h * 0.045, h * 0.05, h * 0.03, main, 'left');
  neonText(ctx, String(game.threaded).padStart(2, '0'), h * 0.04, h * 0.135, h * 0.13 * (1 + fx.pulse * 0.12), main, 'left');
  neonText(ctx, `BEST ${String(best).padStart(2, '0')}   BULLSEYE ${game.bullseyes}`, h * 0.045, h * 0.225, h * 0.026, main, 'left');

  if (since >= 0 && since < 0.9 && game.phase === 'flying') {
    ctx.globalAlpha = clamp(1.6 - since * 1.8, 0, 1);
    const word = game.passBullseye ? 'BULLSEYE' : 'THROUGH';
    neonText(ctx, word, w / 2, h * 0.15 - since * h * 0.04, h * 0.07, game.passBullseye ? '#ffffff' : main);
    ctx.globalAlpha = 1;
  }

  drawSyncNeon(ctx, w - h * 0.25, h * 0.03, h, game, bus);

  if (game.phase === 'ready') {
    neonPanel(ctx, w / 2, h * 0.8, h * 1.25, h * 0.2, h, main);
    neonText(ctx, 'SWING BOTH WEIGHTS, OR TAP F AND J, TO TAKE OFF', w / 2, h * 0.755, h * 0.034, main, 'center', `bold ${MONO}`, h * 1.15);
    neonText(ctx, 'both faster: climb     left faster: slide right     right faster: slide left', w / 2, h * 0.812, h * 0.024, '#9fb6ff', 'center', MONO, h * 1.15);
    neonText(ctx, 'fly through the hoops', w / 2, h * 0.857, h * 0.024, '#9fb6ff', 'center', MONO);
  }
  if (game.phase === 'crashed') {
    const hot = '#ff4d6d';
    neonPanel(ctx, w / 2, h * 0.61, h * 0.9, h * 0.42, h, hot);
    neonText(ctx, 'CRASH', w / 2, h * 0.475, h * 0.08, hot);
    neonText(ctx, `${game.threaded} HOOP${game.threaded === 1 ? '' : 'S'}`, w / 2, h * 0.595, h * 0.1, main);
    const record = game.threaded >= best && game.threaded > 0;
    const detail = `${game.reason}    ${game.bullseyes} bullseye${game.bullseyes === 1 ? '' : 's'}    ${record ? 'new best' : `best ${best}`}`;
    neonText(ctx, detail, w / 2, h * 0.695, h * 0.028, '#9fb6ff', 'center', MONO);
    neonText(ctx, 'SPACE to fly again    R for title', w / 2, h * 0.765, h * 0.03, '#9fb6ff', 'center', MONO);
  }
}

/** Two pendulums in the wing colours and a dial for how far out of sync they are. */
function drawSyncNeon(ctx: Ctx, cx: number, top: number, h: number, game: WingsGame, bus: InputBus) {
  const pw = h * 0.44;
  const ph = h * 0.34;
  neonPanel(ctx, cx, top + ph / 2, pw, ph, h, 'rgba(160, 180, 255, 0.7)');
  const tempos: [number, number] = [0, 0];
  ctx.lineCap = 'round';
  for (const i of [0, 1] as const) {
    const b = bus.bobs[i];
    const colour = hsl(i === 0 ? LEFT_HUE : RIGHT_HUE, 100, 62);
    tempos[i] = b.active ? b.flapsPerSec : game.tempo[i];
    const px = cx + (i === 0 ? -1 : 1) * h * 0.11;
    const py = top + h * 0.03;
    ctx.strokeStyle = colour;
    ctx.shadowColor = colour;
    ctx.shadowBlur = h * 0.015;
    ctx.lineWidth = Math.max(2, h * 0.004);
    const len = ((b.lengthCm ?? 25) / 50) * h * 0.11;
    const a = b.active ? b.swing * 0.42 : 0;
    const bx = px + Math.sin(a) * len;
    const by = py + Math.cos(a) * len;
    ctx.beginPath();
    ctx.moveTo(px - h * 0.05, py);
    ctx.lineTo(px + h * 0.05, py);
    ctx.moveTo(px, py);
    ctx.lineTo(bx, by);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(bx, by, h * 0.016, 0, Math.PI * 2);
    ctx.fillStyle = b.active || game.wing[i] > 0 ? colour : 'rgba(8, 5, 26, 1)';
    ctx.fill();
    ctx.stroke();
    ctx.shadowBlur = 0;
    neonText(ctx, tempos[i].toFixed(1), px, top + h * 0.183, h * 0.034, colour);
    neonText(ctx, i === 0 ? 'left /s' : 'right /s', px, top + h * 0.214, h * 0.019, colour, 'center', MONO);
  }

  const diff = tempos[0] - tempos[1];
  const y = top + h * 0.262;
  const half = pw * 0.4;
  const inSync = game.inSync;
  const colour = inSync ? '#ffffff' : hsl(diff > 0 ? LEFT_HUE : RIGHT_HUE, 100, 62);
  ctx.strokeStyle = 'rgba(190, 205, 255, 0.8)';
  ctx.lineWidth = Math.max(2, h * 0.004);
  ctx.beginPath();
  ctx.moveTo(cx - half, y);
  ctx.lineTo(cx + half, y);
  ctx.moveTo(cx, y - h * 0.012);
  ctx.lineTo(cx, y + h * 0.012);
  ctx.stroke();
  ctx.shadowColor = colour;
  ctx.shadowBlur = h * 0.02;
  ctx.fillStyle = colour;
  ctx.beginPath();
  ctx.arc(cx + clamp(diff / 1.5, -1, 1) * half, y, h * 0.014, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;
  neonText(ctx, inSync ? 'IN SYNC' : 'OUT OF SYNC', cx, y + h * 0.04, h * 0.022, colour);
}

/** The title, in the neon look. */
export function drawTitleNeon(
  ctx: Ctx,
  w: number,
  h: number,
  time: number,
  mode: 'solo' | 'wings',
  simOn: boolean,
  cameraOn: boolean,
) {
  const cx = w / 2;
  const cy = h / 2;
  const zb = wc.cameraBack;
  const proj: Proj = (wx, wy, d) => {
    const s = zb / (zb + d);
    return { x: cx + wx * s * h, y: cy + (wy - 0.5) * s * h, s };
  };
  const hue = START_HUE + time * 9;
  const waveFront = ((time % 2.4) / 2.4) * 30; // a slow wave of light, on a loop

  fadeSheet(ctx, w, h);
  ctx.globalCompositeOperation = 'lighter';
  drawEnvironment(ctx, w, h, proj, time * 1.6, time, hue, waveFront, 0, 0);

  // Title in the two wing colours, slightly apart, with a white core.
  const ty = h * 0.18;
  const size = Math.round(h * 0.17);
  ctx.font = `${size}px ${HAND}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const off = h * 0.006 * (1 + 0.5 * Math.sin(time * 1.3));
  ctx.globalAlpha = 0.9;
  ctx.fillStyle = hsl(LEFT_HUE, 100, 55);
  ctx.fillText('FLAPPY BOB', cx - off, ty);
  ctx.fillStyle = hsl(RIGHT_HUE, 100, 55);
  ctx.fillText('FLAPPY BOB', cx + off, ty);
  ctx.globalAlpha = 1;

  const flap = (time * 2) % 1;
  drawNeonBob(ctx, cx, h * 0.5 + Math.sin(time * 3) * h * 0.015, h * 0.055, Math.sin(time * 1.1) * 0.12, 1 - flap, 1 - flap);
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1;

  const main = hsl(hue, 100, 65);
  neonText(ctx, 'a flying game you play with real pendulums', cx, h * 0.295, h * 0.034, '#b9c8ff', 'center', MONO);

  const modes = [
    { id: 'solo', key: '1', name: 'SOLO', line: 'one weight, side view (notebook look)' },
    { id: 'wings', key: '2', name: 'WINGS', line: 'two weights, one per wing' },
  ] as const;
  modes.forEach((m, i) => {
    const bx = cx + (i === 0 ? -1 : 1) * h * 0.33;
    const by = h * 0.665;
    const on = m.id === mode;
    neonPanel(ctx, bx, by, h * 0.6, h * 0.13, h, on ? main : 'rgba(120, 135, 200, 0.35)');
    ctx.globalAlpha = on ? 1 : 0.55;
    neonText(ctx, `${m.key}  ${m.name}`, bx, by - h * 0.02, h * 0.045, on ? main : '#8fa0e0');
    neonText(ctx, m.line, bx, by + h * 0.033, h * 0.022, '#b9c8ff', 'center', MONO, h * 0.56);
    ctx.globalAlpha = 1;
  });

  ctx.globalAlpha = 0.75 + 0.25 * Math.sin(time * 4);
  neonText(ctx, 'SPACE TO START', cx, h * 0.81, h * 0.055, '#ffffff');
  ctx.globalAlpha = 1;
  const input = cameraOn ? 'camera on' : simOn ? 'simulated pendulums on' : 'keyboard';
  neonText(ctx, `look: NEON  (N: next look)      input: ${input}`, cx, h * 0.875, h * 0.025, main, 'center', MONO);
  neonText(
    ctx,
    'P simulated pendulums (W/S pull the left string, arrows up/down the right)   C camera   D debug   R title',
    cx,
    h * 0.925,
    h * 0.02,
    '#8fa0e0',
    'center',
    MONO,
    w * 0.96,
  );
}
