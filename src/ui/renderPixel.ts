import { config, wingsConfig as wc } from '../game/config';
import type { Game } from '../game/game';
import type { Hoop, WingsGame } from '../game/wings';
import type { InputBus } from '../input/bus';

// The pixel look: a bright daytime arcade style in our own art. Everything is drawn into a
// small buffer (240 pixels tall) and scaled up without smoothing, so it comes out chunky.
// Gates are brass clock-bezel rings on stands, Bob is the winged weight, the ground is a
// checker grass field. This file only watches the game. It never changes game state.

type B = CanvasRenderingContext2D;
type Proj = (wx: number, wy: number, d: number) => { x: number; y: number; s: number };

const LH = 240;
const C = {
  sky: ['#6fc3ea', '#7fcbed', '#90d3f0', '#a4dcf3', '#bce6f6'],
  cloud: '#ffffff',
  cloudShade: '#cfeaf7',
  hillFar: '#a9dd92',
  hill: '#6cc25a',
  hillLight: '#8fd673',
  grassA: '#8bd65c',
  grassB: '#77c44e',
  edge: '#4c9a3a',
  ink: '#2b1d14',
  gold: '#f2b233',
  goldLight: '#ffe08a',
  goldDark: '#b5761c',
  steel: '#9aa1ab',
  steelDark: '#6b7079',
  bob: '#ff8a1f',
  bobLight: '#ffc27a',
  bobDark: '#d9620f',
  white: '#ffffff',
  cream: '#fff1c9',
  creamDark: '#e9cf8f',
  panelEdge: '#7a4a1e',
  red: '#e8453c',
  green: '#3c9a3c',
  left: '#3fa9f5',
  right: '#f0568c',
  title: '#ffd84a',
};

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const hash = (n: number) => {
  const v = Math.sin(n * 12.9898) * 43758.5453;
  return v - Math.floor(v);
};
const rnd = Math.random;

// ---------- Low resolution buffer ----------

const buf = document.createElement('canvas');
const b = buf.getContext('2d')!;

function begin(w: number, h: number) {
  const W = Math.max(1, Math.round((LH * w) / h));
  if (buf.width !== W || buf.height !== LH) {
    buf.width = W;
    buf.height = LH;
  }
  b.setTransform(1, 0, 0, 1, 0, 0);
  b.globalAlpha = 1;
  b.globalCompositeOperation = 'source-over';
  b.imageSmoothingEnabled = false;
  return W;
}

function present(ctx: B, w: number, h: number, shake: number) {
  const px = h / LH;
  const sx = shake > 0 ? Math.round((rnd() * 2 - 1) * 3) * px : 0;
  const sy = shake > 0 ? Math.round((rnd() * 2 - 1) * 3) * px : 0;
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(buf, sx, sy, w, h);
  ctx.restore();
}

// ---------- 5 by 7 bitmap font ----------

const GLYPHS: Record<string, string> = {
  A: '.###.|#...#|#...#|#####|#...#|#...#|#...#',
  B: '####.|#...#|#...#|####.|#...#|#...#|####.',
  C: '.###.|#...#|#....|#....|#....|#...#|.###.',
  D: '####.|#...#|#...#|#...#|#...#|#...#|####.',
  E: '#####|#....|#....|####.|#....|#....|#####',
  F: '#####|#....|#....|####.|#....|#....|#....',
  G: '.###.|#...#|#....|#.###|#...#|#...#|.####',
  H: '#...#|#...#|#...#|#####|#...#|#...#|#...#',
  I: '.###.|..#..|..#..|..#..|..#..|..#..|.###.',
  J: '..###|...#.|...#.|...#.|...#.|#..#.|.##..',
  K: '#...#|#..#.|#.#..|##...|#.#..|#..#.|#...#',
  L: '#....|#....|#....|#....|#....|#....|#####',
  M: '#...#|##.##|#.#.#|#.#.#|#...#|#...#|#...#',
  N: '#...#|#...#|##..#|#.#.#|#..##|#...#|#...#',
  O: '.###.|#...#|#...#|#...#|#...#|#...#|.###.',
  P: '####.|#...#|#...#|####.|#....|#....|#....',
  Q: '.###.|#...#|#...#|#...#|#.#.#|#..#.|.##.#',
  R: '####.|#...#|#...#|####.|#.#..|#..#.|#...#',
  S: '.####|#....|#....|.###.|....#|....#|####.',
  T: '#####|..#..|..#..|..#..|..#..|..#..|..#..',
  U: '#...#|#...#|#...#|#...#|#...#|#...#|.###.',
  V: '#...#|#...#|#...#|#...#|#...#|.#.#.|..#..',
  W: '#...#|#...#|#...#|#.#.#|#.#.#|#.#.#|.#.#.',
  X: '#...#|#...#|.#.#.|..#..|.#.#.|#...#|#...#',
  Y: '#...#|#...#|.#.#.|..#..|..#..|..#..|..#..',
  Z: '#####|....#|...#.|..#..|.#...|#....|#####',
  '0': '.###.|#...#|#..##|#.#.#|##..#|#...#|.###.',
  '1': '..#..|.##..|..#..|..#..|..#..|..#..|.###.',
  '2': '.###.|#...#|....#|...#.|..#..|.#...|#####',
  '3': '####.|....#|....#|.###.|....#|....#|####.',
  '4': '...#.|..##.|.#.#.|#..#.|#####|...#.|...#.',
  '5': '#####|#....|####.|....#|....#|#...#|.###.',
  '6': '.###.|#....|#....|####.|#...#|#...#|.###.',
  '7': '#####|....#|...#.|..#..|.#...|.#...|.#...',
  '8': '.###.|#...#|#...#|.###.|#...#|#...#|.###.',
  '9': '.###.|#...#|#...#|.####|....#|....#|.###.',
  '.': '.....|.....|.....|.....|.....|.##..|.##..',
  ',': '.....|.....|.....|.....|.##..|..#..|.#...',
  '/': '....#|....#|...#.|..#..|.#...|#....|#....',
  ':': '.....|.##..|.##..|.....|.##..|.##..|.....',
  '-': '.....|.....|.....|.###.|.....|.....|.....',
  '!': '..#..|..#..|..#..|..#..|..#..|.....|..#..',
  '+': '.....|..#..|..#..|#####|..#..|..#..|.....',
  '(': '...#.|..#..|.#...|.#...|.#...|..#..|...#.',
  ')': '.#...|..#..|...#.|...#.|...#.|..#..|.#...',
};
const ROWS: Record<string, string[]> = {};
for (const [k, v] of Object.entries(GLYPHS)) ROWS[k] = v.split('|');

const textCache = new Map<string, HTMLCanvasElement>();

function textCanvas(str: string, s: number, fill: string, outline: string | null) {
  const key = `${str}|${s}|${fill}|${outline}`;
  const hit = textCache.get(key);
  if (hit) return hit;
  if (textCache.size > 400) textCache.clear();
  const up = str.toUpperCase();
  const o = outline ? Math.max(1, Math.floor(s / 2)) : 0;
  const cw = 6 * s;
  const c = document.createElement('canvas');
  c.width = Math.max(1, up.length * cw - s + 2 * o);
  c.height = 7 * s + 2 * o;
  const g = c.getContext('2d')!;
  const paint = (colour: string, dx: number, dy: number) => {
    g.fillStyle = colour;
    for (let i = 0; i < up.length; i++) {
      const rows = ROWS[up[i]];
      if (!rows) continue;
      for (let r = 0; r < 7; r++) {
        for (let col = 0; col < 5; col++) {
          if (rows[r][col] === '#') g.fillRect(o + i * cw + col * s + dx, o + r * s + dy, s, s);
        }
      }
    }
  };
  if (outline) {
    for (let dx = -o; dx <= o; dx++) for (let dy = -o; dy <= o; dy++) if (dx || dy) paint(outline, dx, dy);
  }
  paint(fill, 0, 0);
  textCache.set(key, c);
  return c;
}

/** Bitmap text centred vertically on y. */
function txt(
  str: string,
  x: number,
  y: number,
  s: number,
  fill: string,
  outline: string | null = C.ink,
  align: 'left' | 'center' | 'right' = 'center',
) {
  const c = textCanvas(str, s, fill, outline);
  const dx = align === 'center' ? x - c.width / 2 : align === 'right' ? x - c.width : x;
  b.drawImage(c, Math.round(dx), Math.round(y - c.height / 2));
}

function panel(x: number, y: number, w: number, h: number) {
  x = Math.round(x);
  y = Math.round(y);
  b.fillStyle = C.ink;
  b.fillRect(x - 1, y - 1, w + 2, h + 2);
  b.fillStyle = C.panelEdge;
  b.fillRect(x, y, w, h);
  b.fillStyle = C.cream;
  b.fillRect(x + 2, y + 2, w - 4, h - 4);
  b.fillStyle = C.creamDark;
  b.fillRect(x + 2, y + h - 4, w - 4, 2);
}

function button(x: number, y: number, w: number, h: number, on: boolean) {
  x = Math.round(x);
  y = Math.round(y);
  b.fillStyle = C.ink;
  b.fillRect(x - 1, y - 1, w + 2, h + 2);
  b.fillStyle = on ? C.title : C.cream;
  b.fillRect(x, y, w, h);
  b.fillStyle = on ? '#fff0a8' : '#fffaf0';
  b.fillRect(x, y, w, 2);
  b.fillStyle = on ? '#d9a21c' : C.creamDark;
  b.fillRect(x, y + h - 3, w, 3);
}

function cloud(x: number, y: number, s: number) {
  for (const [colour, dy] of [
    [C.cloudShade, 2],
    [C.cloud, 0],
  ] as const) {
    b.fillStyle = colour;
    b.beginPath();
    b.arc(x - s, y + dy, s * 0.75, 0, Math.PI * 2);
    b.arc(x, y - s * 0.35 + dy, s, 0, Math.PI * 2);
    b.arc(x + s * 1.05, y + dy, s * 0.7, 0, Math.PI * 2);
    b.fill();
    b.fillRect(x - s * 1.7, y + dy, s * 3.4, s * 0.55);
  }
}

// ---------- Particles ----------

interface Bit {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  col: string;
  size: number;
}

class PixFx {
  bits: Bit[] = [];
  flash = 0;
  shake = 0;
  popText = '';
  popAt = -10;
  popX = 0;
  popY = 0;
  ringAt = -10;
  ringX = 0;
  ringY = 0;
  ringR = 0;
  lastTime = 0;

  tick(time: number) {
    let dt = time - this.lastTime;
    if (dt < 0 || dt > 0.5) dt = 0;
    this.lastTime = time;
    this.flash = Math.max(0, this.flash - dt);
    this.shake = Math.max(0, this.shake - dt);
    for (let i = this.bits.length - 1; i >= 0; i--) {
      const p = this.bits[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.bits.splice(i, 1);
        continue;
      }
      p.vy += 260 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
  }

  burst(x: number, y: number, n: number, cols: string[], speed: number, ring = 0) {
    for (let i = 0; i < n && this.bits.length < 400; i++) {
      const a = rnd() * Math.PI * 2;
      const sp = speed * (0.4 + rnd());
      this.bits.push({
        x: x + Math.cos(a) * ring,
        y: y + Math.sin(a) * ring,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - speed * 0.3,
        life: 0.5 + rnd() * 0.5,
        col: cols[Math.floor(rnd() * cols.length)],
        size: rnd() < 0.3 ? 2 : 1,
      });
    }
  }

  puff(x: number, y: number, side: number) {
    for (let i = 0; i < 3; i++) {
      this.bits.push({ x, y, vx: side * (20 + rnd() * 25), vy: -10 + rnd() * 20, life: 0.25 + rnd() * 0.2, col: C.white, size: 1 });
    }
  }

  draw() {
    for (const p of this.bits) {
      b.fillStyle = p.col;
      b.fillRect(Math.round(p.x), Math.round(p.y), p.size, p.size);
    }
  }

  drawPop(t: number) {
    const since = t - this.popAt;
    if (since < 0 || since > 0.7) return;
    txt(this.popText, this.popX, this.popY - since * 30, this.popText.length > 3 ? 2 : 3, C.white);
  }
}

const CONFETTI = [C.gold, C.goldLight, C.white, '#ff6b6b', '#6bd0ff'];

// ---------- Bob ----------

function bobBody(r: number) {
  b.fillStyle = C.ink;
  b.beginPath();
  b.arc(0, 0, r + 1.5, 0, Math.PI * 2);
  b.fill();
  b.fillStyle = C.bobDark;
  b.beginPath();
  b.arc(0, 0, r, 0, Math.PI * 2);
  b.fill();
  b.fillStyle = C.bob;
  b.beginPath();
  b.arc(-r * 0.08, -r * 0.1, r * 0.86, 0, Math.PI * 2);
  b.fill();
  b.fillStyle = C.bobLight;
  b.beginPath();
  b.arc(-r * 0.38, -r * 0.4, r * 0.3, 0, Math.PI * 2);
  b.fill();
  b.fillStyle = C.white;
  b.fillRect(Math.round(-r * 0.55), Math.round(-r * 0.6), 2, 2);
}

/** Bob from behind: left wing on the left, like the player's hands. */
function bobBehind(x: number, y: number, r: number, roll: number, wl: number, wr: number) {
  b.save();
  b.translate(Math.round(x), Math.round(y));
  b.rotate(roll);
  b.lineJoin = 'round';
  b.lineCap = 'round';
  b.strokeStyle = C.ink;
  b.lineWidth = 1;
  b.beginPath();
  b.moveTo(0, -r * 1.3);
  b.bezierCurveTo(r * 0.5, -r * 2.0, -r * 0.6, -r * 2.4, -r * 0.1, -r * 3.2);
  b.stroke();
  const wing = (side: 1 | -1, t: number) => {
    const angle = 0.55 - 1.3 * Math.sin(Math.PI * t);
    b.save();
    b.translate(side * r * 0.65, -r * 0.25);
    b.rotate(-side * angle);
    b.beginPath();
    b.ellipse(side * r * 1.25, 0, r * 1.3, r * 0.45, 0, 0, Math.PI * 2);
    b.fillStyle = C.white;
    b.fill();
    b.lineWidth = 1.5;
    b.strokeStyle = C.ink;
    b.stroke();
    b.lineWidth = 1;
    b.strokeStyle = '#c3d3df';
    b.beginPath();
    b.moveTo(side * r * 0.5, r * 0.08);
    b.lineTo(side * r * 2.0, r * 0.08);
    b.stroke();
    b.restore();
  };
  wing(-1, wl);
  wing(1, wr);
  b.strokeStyle = C.ink;
  b.lineWidth = 1.5;
  b.beginPath();
  b.arc(0, -r * 1.12, r * 0.24, 0, Math.PI * 2);
  b.stroke();
  bobBody(r);
  b.restore();
}

/** Bob from the side, with an eye. */
function bobSide(x: number, y: number, r: number, tilt: number, wl: number, wr: number) {
  b.save();
  b.translate(Math.round(x), Math.round(y));
  b.rotate(tilt);
  b.lineJoin = 'round';
  b.lineCap = 'round';
  b.strokeStyle = C.ink;
  b.lineWidth = 1;
  b.beginPath();
  b.moveTo(0, -r * 1.3);
  b.bezierCurveTo(-r * 0.9, -r * 2.3, -r * 2.0, -r * 1.5, -r * 3.0, -r * 2.3);
  b.stroke();
  const wing = (t: number, fill: string, dx: number, dy: number) => {
    const angle = 0.7 - 1.4 * Math.sin(Math.PI * t);
    b.save();
    b.translate(dx, dy);
    b.rotate(angle);
    b.beginPath();
    b.ellipse(-r * 0.95, 0, r * 1.05, r * 0.42, 0, 0, Math.PI * 2);
    b.fillStyle = fill;
    b.fill();
    b.lineWidth = 1.5;
    b.strokeStyle = C.ink;
    b.stroke();
    b.restore();
  };
  wing(wl, '#d6dde3', -r * 0.1, -r * 0.4);
  b.lineWidth = 1.5;
  b.beginPath();
  b.arc(0, -r * 1.12, r * 0.24, 0, Math.PI * 2);
  b.stroke();
  bobBody(r);
  b.fillStyle = C.ink;
  b.beginPath();
  b.arc(r * 0.42, -r * 0.24, r * 0.34 + 1, 0, Math.PI * 2);
  b.fill();
  b.fillStyle = C.white;
  b.beginPath();
  b.arc(r * 0.42, -r * 0.24, r * 0.34, 0, Math.PI * 2);
  b.fill();
  b.fillStyle = C.ink;
  b.fillRect(Math.round(r * 0.5), Math.round(-r * 0.32), 2, 2);
  wing(wr, C.white, -r * 0.2, r * 0.1);
  b.restore();
}

// ---------- World seen from behind (Wings and the title) ----------

function world3d(W: number, H: number, proj: Proj, travelled: number, t: number, camX: number) {
  const cx = W / 2;
  const cy = H / 2;
  const big = W * 2;

  const edges = [cy - big, cy - H * 0.3, cy - H * 0.17, cy - H * 0.08, cy - H * 0.03, cy];
  for (let i = 0; i < 5; i++) {
    b.fillStyle = C.sky[i];
    b.fillRect(cx - big, Math.round(edges[i]), big * 2, Math.round(edges[i + 1]) - Math.round(edges[i]));
  }

  for (let i = 0; i < 8; i++) {
    const span = W * 1.8;
    let x = (hash(i + 1) * span - t * (3 + hash(i + 9) * 3) - camX * H * 0.15) % span;
    if (x < 0) x += span;
    cloud(x - W * 0.4, cy - H * (0.07 + hash(i + 20) * 0.3), H * (0.03 + hash(i + 40) * 0.035));
  }

  b.fillStyle = C.hillFar;
  for (let i = -12; i <= 12; i++) {
    const r = H * (0.05 + hash(i + 60) * 0.05);
    b.beginPath();
    b.arc(cx + i * H * 0.2 - camX * H * 0.1, cy + r * 0.35, r, 0, Math.PI * 2);
    b.fill();
  }
  for (let i = -10; i <= 10; i++) {
    const r = H * (0.035 + hash(i + 80) * 0.04);
    const x = cx + (i + 0.5) * H * 0.28 - camX * H * 0.18;
    const y = cy + r * 0.45;
    b.fillStyle = C.edge;
    b.beginPath();
    b.arc(x, y, r + 1, 0, Math.PI * 2);
    b.fill();
    b.fillStyle = C.hill;
    b.beginPath();
    b.arc(x, y, r, 0, Math.PI * 2);
    b.fill();
    b.fillStyle = C.hillLight;
    b.beginPath();
    b.arc(x - r * 0.3, y - r * 0.35, r * 0.35, 0, Math.PI * 2);
    b.fill();
  }

  // Checker grass field rushing towards the camera.
  b.fillStyle = C.grassB;
  b.fillRect(cx - big, cy, big * 2, big);
  b.fillStyle = C.grassA;
  const near = -wc.cameraBack * 0.75;
  const n0 = Math.floor(travelled);
  for (let n = n0 + 30; n >= n0 - 1; n--) {
    const d1 = n + 1 - travelled;
    if (d1 <= near) continue;
    const d0 = Math.max(n - travelled, near + 0.01);
    for (let c = -16; c <= 15; c++) {
      if ((n + c) & 1) continue;
      const x0 = c * 0.5;
      const x1 = x0 + 0.5;
      const a = proj(x0, config.floor, d0);
      const p = proj(x1, config.floor, d0);
      const q = proj(x1, config.floor, d1);
      const r = proj(x0, config.floor, d1);
      b.beginPath();
      b.moveTo(a.x, a.y);
      b.lineTo(p.x, p.y);
      b.lineTo(q.x, q.y);
      b.lineTo(r.x, r.y);
      b.closePath();
      b.fill();
    }
  }
  const haze = b.createLinearGradient(0, cy, 0, cy + H * 0.08);
  haze.addColorStop(0, 'rgba(188, 230, 246, 0.9)');
  haze.addColorStop(1, 'rgba(188, 230, 246, 0)');
  b.fillStyle = haze;
  b.fillRect(cx - big, cy, big * 2, H * 0.08);
  b.fillStyle = C.edge;
  b.fillRect(cx - big, Math.round(cy), big * 2, 1);
}

/** A brass clock-bezel ring on a steel stand. */
function gate(proj: Proj, o: Hoop, H: number, isNext: boolean, t: number) {
  const p = proj(o.x, o.y, o.d);
  const rr = o.r * p.s * H;
  if (rr < 1) return;
  const foot = proj(o.x, config.floor, o.d);
  const passed = o.d < 0;
  const th = Math.max(2, 0.042 * p.s * H);
  b.globalAlpha = passed ? clamp(1 + o.d / (wc.cameraBack * 0.6), 0, 1) : clamp(1.5 - o.d / 14, 0.45, 1);

  const pw = Math.max(1, 0.016 * p.s * H);
  const top = p.y + rr + th / 2;
  b.fillStyle = C.ink;
  b.fillRect(p.x - pw / 2 - 1, top, pw + 2, foot.y - top);
  b.fillStyle = C.steel;
  b.fillRect(p.x - pw / 2, top, pw, foot.y - top);
  const bh = Math.max(1, th * 0.5);
  b.fillStyle = C.ink;
  b.fillRect(foot.x - rr * 0.35 - 1, foot.y - bh - 1, rr * 0.7 + 2, bh + 2);
  b.fillStyle = C.steelDark;
  b.fillRect(foot.x - rr * 0.35, foot.y - bh, rr * 0.7, bh);

  b.lineWidth = th + 2;
  b.strokeStyle = C.ink;
  b.beginPath();
  b.arc(p.x, p.y, rr, 0, Math.PI * 2);
  b.stroke();
  b.lineWidth = th;
  b.strokeStyle = passed && o.d > -0.4 ? C.white : C.gold;
  b.stroke();
  b.lineWidth = Math.max(1, th * 0.35);
  b.strokeStyle = C.goldLight;
  b.beginPath();
  b.arc(p.x, p.y, rr - th * 0.15, Math.PI * 1.05, Math.PI * 1.6);
  b.stroke();
  b.strokeStyle = C.goldDark;
  b.beginPath();
  b.arc(p.x, p.y, rr + th * 0.15, Math.PI * 0.05, Math.PI * 0.6);
  b.stroke();
  if (rr > 10) {
    b.fillStyle = C.ink;
    const tr = rr - th * 0.5 - 2;
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI * 2;
      const big = k % 3 === 0 ? 2 : 1;
      b.fillRect(Math.round(p.x + Math.cos(a) * tr - big / 2), Math.round(p.y + Math.sin(a) * tr - big / 2), big, big);
    }
  }
  // A small bouncing arrow over the next gate.
  if (isNext && rr > 4) {
    const ay = Math.round(p.y - rr - th - 6 - Math.abs(Math.sin(t * 6)) * 3);
    const ax = Math.round(p.x);
    b.fillStyle = C.ink;
    b.fillRect(ax - 4, ay - 1, 9, 4);
    b.fillRect(ax - 3, ay + 3, 7, 2);
    b.fillRect(ax - 1, ay + 5, 3, 2);
    b.fillStyle = C.white;
    b.fillRect(ax - 3, ay, 7, 2);
    b.fillRect(ax - 2, ay + 2, 5, 2);
    b.fillRect(ax, ay + 4, 1, 2);
  }
  b.globalAlpha = 1;
}

function dottedRing(x: number, y: number, r: number, n: number, colour: string) {
  b.fillStyle = colour;
  for (let k = 0; k < n; k++) {
    const a = (k / n) * Math.PI * 2;
    b.fillRect(Math.round(x + Math.cos(a) * r) - 1, Math.round(y + Math.sin(a) * r) - 1, 2, 2);
  }
}

function pendulumIcon(x: number, y: number, len: number, swing: number, active: boolean, colour: string) {
  b.fillStyle = C.ink;
  b.fillRect(Math.round(x) - 8, Math.round(y), 17, 1);
  const a = active ? swing * 0.42 : 0;
  const bx = x + Math.sin(a) * len;
  const by = y + Math.cos(a) * len;
  b.strokeStyle = C.ink;
  b.lineWidth = 1;
  b.beginPath();
  b.moveTo(x + 0.5, y + 1);
  b.lineTo(bx + 0.5, by);
  b.stroke();
  b.fillStyle = C.ink;
  b.beginPath();
  b.arc(bx + 0.5, by, 4, 0, Math.PI * 2);
  b.fill();
  b.fillStyle = active ? colour : C.creamDark;
  b.beginPath();
  b.arc(bx + 0.5, by, 3, 0, Math.PI * 2);
  b.fill();
}

// ---------- Wings ----------

const wfx = new PixFx();
const wstate = { lastPass: -10, lastPhase: 'ready', lastWing: [0, 0] };

export function drawWingsPixel(ctx: B, w: number, h: number, game: WingsGame, bus: InputBus, best: number) {
  const W = begin(w, h);
  const H = LH;
  const cx = W / 2;
  const cy = H / 2;
  const zb = wc.cameraBack;
  const camX = game.x * 0.5;
  const camY = 0.5 + (Math.min(game.y, 1) - 0.5) * 0.5;
  const proj: Proj = (wx, wy, d) => {
    const s = zb / (zb + d);
    return { x: cx + (wx - camX) * s * H, y: cy + (wy - camY) * s * H, s };
  };
  const t = game.time;
  wfx.tick(t);

  const bob = proj(game.x, Math.min(game.y, 1.3), 0);
  const br = wc.bobRadius * H;

  if (game.phase === 'ready' && wstate.lastPhase !== 'ready') wfx.bits.length = 0;
  if (game.passTime < wstate.lastPass) wstate.lastPass = game.passTime;
  if (game.passTime > wstate.lastPass) {
    wstate.lastPass = game.passTime;
    let hoop: Hoop | undefined;
    for (const o of game.hoops) if (o.done) hoop = o;
    if (hoop) {
      const p = proj(hoop.x, hoop.y, 0);
      wfx.ringAt = t;
      wfx.ringX = p.x;
      wfx.ringY = p.y;
      wfx.ringR = hoop.r * H;
      wfx.burst(p.x, p.y, game.passBullseye ? 60 : 36, CONFETTI, game.passBullseye ? 150 : 110, hoop.r * H);
    }
    wfx.popText = game.passBullseye ? 'BULLSEYE!' : '+1';
    wfx.popAt = t;
    wfx.popX = bob.x;
    wfx.popY = bob.y - br * 3.2;
  }
  for (const i of [0, 1] as const) {
    if (game.wing[i] > wstate.lastWing[i] + 0.01 && game.phase !== 'crashed') {
      const side = i === 0 ? -1 : 1;
      wfx.puff(bob.x + side * br * 2.6, bob.y - br * 0.3, side);
    }
    wstate.lastWing[i] = game.wing[i];
  }
  if (game.phase === 'crashed' && wstate.lastPhase === 'flying') {
    wfx.flash = 0.1;
    wfx.shake = 0.35;
    wfx.burst(bob.x, bob.y, 40, [C.bob, C.bobLight, C.white, C.ink], 120);
  }
  wstate.lastPhase = game.phase;

  b.save();
  b.translate(cx, cy);
  b.rotate(-clamp(game.lean, -0.8, 0.8) * 0.25);
  b.translate(-cx, -cy);
  world3d(W, H, proj, game.travelled, t, camX);

  const next = game.hoops.find((o) => !o.done);
  for (let i = game.hoops.length - 1; i >= 0; i--) if (game.hoops[i].d >= 0) gate(proj, game.hoops[i], H, game.hoops[i] === next, t);

  if (next && game.phase !== 'crashed') {
    const p = proj(next.x, next.y, 0);
    dottedRing(p.x, p.y, next.r * H, 32, C.white);
  }
  const since = t - wfx.ringAt;
  if (since >= 0 && since < 0.3 && game.phase !== 'ready') dottedRing(wfx.ringX, wfx.ringY, wfx.ringR + since * 140, 40, C.goldLight);

  const sh = proj(game.x, config.floor, 0);
  b.fillStyle = 'rgba(40, 80, 30, 0.35)';
  b.beginPath();
  b.ellipse(Math.round(sh.x), Math.round(sh.y - 1), br * 1.6, Math.max(1, br * 0.3), 0, 0, Math.PI * 2);
  b.fill();

  if (game.phase !== 'crashed') bobBehind(bob.x, bob.y, br, game.roll, game.wing[0], game.wing[1]);
  wfx.draw();
  for (const o of game.hoops) if (o.d < 0) gate(proj, o, H, false, t);
  b.restore();

  // HUD
  txt(String(game.threaded), cx, 20, 4, C.white);
  txt(`BEST ${best}   BULLSEYE ${game.bullseyes}`, cx, 40, 1, C.white);
  wfx.drawPop(t);

  const px = W - 78;
  panel(px, 5, 72, 58);
  const tempos: [number, number] = [0, 0];
  for (const i of [0, 1] as const) {
    const bb = bus.bobs[i];
    tempos[i] = bb.active ? bb.flapsPerSec : game.tempo[i];
    const ix = px + 18 + i * 36;
    pendulumIcon(ix, 10, 6 + ((bb.lengthCm ?? 25) / 50) * 12, bb.swing, bb.active || game.wing[i] > 0, i === 0 ? C.left : C.right);
    txt(tempos[i].toFixed(1), ix, 38, 1, C.ink, null);
  }
  const diff = tempos[0] - tempos[1];
  const inSync = Math.abs(diff) < 0.15;
  b.fillStyle = C.ink;
  b.fillRect(px + 8, 46, 56, 1);
  b.fillRect(px + 36, 44, 1, 5);
  b.fillStyle = inSync ? C.green : C.red;
  b.fillRect(Math.round(px + 36 + clamp(diff / 1.5, -1, 1) * 26) - 2, 45, 4, 4);
  txt(inSync ? 'IN SYNC' : 'OUT OF SYNC', px + 36, 55, 1, inSync ? C.green : C.red, null);

  if (game.phase === 'ready') {
    const pw = Math.min(W - 10, 284);
    panel(cx - pw / 2, H - 66, pw, 56);
    txt('SWING BOTH WEIGHTS', cx, H - 54, 2, C.ink, null);
    txt('OR TAP F AND J TO FLY', cx, H - 40, 1, C.ink, null);
    txt('BOTH FASTER: CLIMB', cx, H - 30, 1, C.panelEdge, null);
    txt('LEFT FASTER: GO RIGHT   RIGHT FASTER: GO LEFT', cx, H - 21, 1, C.panelEdge, null);
  }
  if (game.phase === 'crashed') drawCrashPanel(W, H, `${game.threaded} HOOP${game.threaded === 1 ? '' : 'S'}`, game.reason, game.threaded >= best && game.threaded > 0, `BEST ${best}`);

  if (wfx.flash > 0) {
    b.fillStyle = 'rgba(255, 255, 255, 0.85)';
    b.fillRect(0, 0, W, H);
  }
  present(ctx, w, h, wfx.shake);
}

function drawCrashPanel(W: number, H: number, score: string, reason: string, record: boolean, bestLine: string) {
  const cx = W / 2;
  const pw = 170;
  const top = H / 2 - 40;
  panel(cx - pw / 2, top, pw, 100);
  txt('CRASH', cx, top + 16, 3, C.red);
  txt(score, cx, top + 39, 2, C.ink, null);
  txt(reason, cx, top + 54, 1, C.panelEdge, null);
  txt(record ? 'NEW BEST!' : bestLine, cx, top + 66, 1, record ? C.goldDark : C.ink, null);
  txt('SPACE: FLY AGAIN   R: TITLE', cx, top + 84, 1, C.ink, null);
}

// ---------- Solo, side view ----------

const sfx = new PixFx();
const sstate = { lastFlaps: 0, lastPhase: 'ready', passed: new WeakSet<object>() };

function massStack(x: number, w: number, y0: number, y1: number, fromTop: boolean) {
  const disc = 10;
  const left = Math.round(x - w / 2);
  const width = Math.round(w);
  const n = Math.ceil((y1 - y0) / disc);
  for (let i = 0; i < n; i++) {
    const top = Math.round(fromTop ? y1 - (i + 1) * disc : y0 + i * disc);
    b.fillStyle = C.ink;
    b.fillRect(left, top, width, disc);
    b.fillStyle = C.gold;
    b.fillRect(left + 1, top + 1, width - 2, disc - 2);
    b.fillStyle = C.goldLight;
    b.fillRect(left + 1, top + 1, width - 2, 1);
    b.fillRect(left + 2, top + 1, 2, disc - 2);
    b.fillStyle = C.goldDark;
    b.fillRect(left + 1, top + disc - 2, width - 2, 1);
    b.fillRect(left + width - 4, top + 1, 2, disc - 2);
    if (i === 0) txt('100G', x, top + disc / 2, 1, C.ink, null);
    else b.fillRect(Math.round(x), top + 2, 1, disc - 4);
  }
}

export function drawSoloPixel(ctx: B, w: number, h: number, game: Game, bus: InputBus, best: number) {
  const W = begin(w, h);
  const H = LH;
  const cx = W / 2;
  const t = game.time;
  const scroll = game.distance;
  const floorY = Math.round(config.floor * H);
  sfx.tick(t);

  const bx = config.bobX * H;
  const by = game.y * H;
  const r = config.bobRadius * H;

  if (game.phase === 'ready' && sstate.lastPhase !== 'ready') sfx.bits.length = 0;
  if (game.flaps > sstate.lastFlaps && game.phase !== 'crashed') sfx.puff(bx - r * 1.5, by, -1);
  sstate.lastFlaps = game.flaps;
  const half = config.obstacleWidth / 2;
  for (const o of game.obstacles) {
    if (!sstate.passed.has(o) && o.x + half < game.distance - config.bobRadius && game.phase === 'flying') {
      sstate.passed.add(o);
      sfx.burst(bx, by, 14, CONFETTI, 70);
    }
  }
  if (game.phase === 'crashed' && sstate.lastPhase === 'flying') {
    sfx.flash = 0.1;
    sfx.shake = 0.35;
    sfx.burst(bx, Math.min(by, floorY - 2), 40, [C.bob, C.bobLight, C.white, C.ink], 120);
  }
  sstate.lastPhase = game.phase;

  const edges = [0, floorY * 0.35, floorY * 0.55, floorY * 0.7, floorY * 0.82, floorY];
  for (let i = 0; i < 5; i++) {
    b.fillStyle = C.sky[i];
    b.fillRect(0, Math.round(edges[i]), W, Math.round(edges[i + 1]) - Math.round(edges[i]));
  }
  for (let i = 0; i < 7; i++) {
    const span = W * 1.6;
    let x = (hash(i + 1) * span - scroll * H * 0.15 - t * 2) % span;
    if (x < 0) x += span;
    cloud(x - W * 0.3, H * (0.12 + hash(i + 20) * 0.4), H * (0.03 + hash(i + 40) * 0.035));
  }
  b.fillStyle = C.hillFar;
  for (let i = 0; i < 14; i++) {
    const span = W * 1.5;
    let x = (i * span) / 14 - ((scroll * H * 0.3) % span);
    if (x < -40) x += span;
    const rr = H * (0.08 + hash(i + 60) * 0.06);
    b.beginPath();
    b.arc(x, floorY + rr * 0.2, rr, 0, Math.PI * 2);
    b.fill();
  }
  for (let i = 0; i < 12; i++) {
    const span = W * 1.4;
    let x = (i * span) / 12 - ((scroll * H * 0.5) % span);
    if (x < -40) x += span;
    const rr = H * (0.05 + hash(i + 80) * 0.05);
    b.fillStyle = C.edge;
    b.beginPath();
    b.arc(x, floorY + rr * 0.3, rr + 1, 0, Math.PI * 2);
    b.fill();
    b.fillStyle = C.hill;
    b.beginPath();
    b.arc(x, floorY + rr * 0.3, rr, 0, Math.PI * 2);
    b.fill();
    b.fillStyle = C.hillLight;
    b.beginPath();
    b.arc(x - rr * 0.3, floorY - rr * 0.3, rr * 0.3, 0, Math.PI * 2);
    b.fill();
  }

  const ow = config.obstacleWidth * H;
  for (const o of game.obstacles) {
    const sx = (o.x - scroll) * H + bx;
    if (sx < -ow || sx > W + ow) continue;
    massStack(sx, ow, 0, (o.gapY - o.gap / 2) * H, true);
    massStack(sx, ow, (o.gapY + o.gap / 2) * H, floorY, false);
  }

  b.fillStyle = C.edge;
  b.fillRect(0, floorY - 1, W, 1);
  const tile = 4;
  const off = Math.floor((scroll * H) % (tile * 2));
  for (let x = -off; x < W; x += tile) {
    const odd = Math.floor((x + off) / tile) % 2 === 0;
    b.fillStyle = odd ? C.grassA : C.grassB;
    b.fillRect(x, floorY, tile, H - floorY);
  }

  if (game.phase !== 'crashed' || game.y < 1.25) {
    const lean = game.phase === 'crashed' ? 0 : clamp(game.vy * 0.6, -0.45, 0.5);
    bobSide(bx, by, r, game.tilt + lean, game.wing[0], game.wing[1]);
  }
  sfx.draw();

  txt(`${game.metres.toFixed(1)}M`, cx, 20, 4, C.white);
  txt(`BEST ${best.toFixed(1)}M`, cx, 40, 1, C.white);

  const bb = bus.bobs[0];
  const px = W - 62;
  panel(px, 5, 56, 52);
  pendulumIcon(px + 28, 10, 6 + ((bb.lengthCm ?? 25) / 50) * 14, bb.swing, bb.active, C.left);
  txt((bb.active ? bb.flapsPerSec : game.tempo).toFixed(1), px + 28, 38, 1, C.ink, null);
  const label = bb.source === 'sim' && bb.active ? `SIM ${bb.lengthCm?.toFixed(0)}CM` : bb.source === 'tracker' ? (bb.active ? 'CAMERA' : 'NO WEIGHT') : 'KEYS';
  txt(label, px + 28, 48, 1, C.panelEdge, null);

  if (game.phase === 'ready') {
    const pw = Math.min(W - 10, 220);
    panel(cx - pw / 2, H - 60, pw, 48);
    txt('SWING THE WEIGHT', cx, H - 48, 2, C.ink, null);
    txt('OR TAP SPACE TO FLY', cx, H - 34, 1, C.ink, null);
    txt('FASTER: CLIMB   SLOWER: SINK', cx, H - 24, 1, C.panelEdge, null);
  }
  if (game.phase === 'crashed') drawCrashPanel(W, H, `${game.metres.toFixed(1)} M`, 'CRASHED', game.metres >= best && game.metres > 0, `BEST ${best.toFixed(1)} M`);

  if (sfx.flash > 0) {
    b.fillStyle = 'rgba(255, 255, 255, 0.85)';
    b.fillRect(0, 0, W, H);
  }
  present(ctx, w, h, sfx.shake);
}

// ---------- Title ----------

export function drawTitlePixel(ctx: B, w: number, h: number, time: number, mode: 'solo' | 'wings', simOn: boolean, cameraOn: boolean) {
  const W = begin(w, h);
  const H = LH;
  const cx = W / 2;
  const cy = H / 2;
  const zb = wc.cameraBack;
  const proj: Proj = (wx, wy, d) => {
    const s = zb / (zb + d);
    return { x: cx + wx * s * H, y: cy + (wy - 0.5) * s * H, s };
  };
  world3d(W, H, proj, time * 1.5, time, 0);

  txt('FLAPPY BOB', cx, 34, 5, C.ink, C.ink);
  txt('FLAPPY BOB', cx, 31, 5, C.title);
  txt('A FLYING GAME YOU PLAY WITH REAL PENDULUMS', cx, 58, 1, C.white);

  const flap = (time * 2.2) % 1;
  bobSide(cx, 92 + Math.sin(time * 3) * 3, 13, -0.08, 1 - flap, 1 - flap);

  const modes = [
    { id: 'solo', key: '1', name: 'SOLO', line: 'ONE WEIGHT, SIDE VIEW' },
    { id: 'wings', key: '2', name: 'WINGS', line: 'ONE WEIGHT PER WING' },
  ] as const;
  modes.forEach((m, i) => {
    const bx = cx + (i === 0 ? -1 : 1) * 77;
    const on = m.id === mode;
    button(bx - 72, 134, 144, 32, on);
    txt(`${m.key} ${m.name}`, bx, 145, 2, on ? C.ink : '#7a6a54', null);
    txt(m.line, bx, 158, 1, on ? C.ink : '#7a6a54', null);
  });

  if (Math.floor(time * 2.5) % 2 === 0) txt('PRESS SPACE', cx, 186, 2, C.white);
  const input = cameraOn ? 'CAMERA ON' : simOn ? 'SIM PENDULUMS' : 'KEYBOARD';
  txt(`LOOK: PIXEL   N: NEXT LOOK   INPUT: ${input}`, cx, 206, 1, C.white);
  txt('P SIM  W/S LEFT  UP/DOWN RIGHT  C CAMERA  D DEBUG', cx, 218, 1, C.white);
  present(ctx, w, h, 0);
}
