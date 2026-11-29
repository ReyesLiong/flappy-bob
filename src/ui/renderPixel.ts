import { config, wingsConfig as wc } from '../game/config';
import type { Game } from '../game/game';
import type { Hoop, WingsGame } from '../game/wings';
import type { InputBus } from '../input/bus';
import { MAX_LENGTH_CM, MIN_LENGTH_CM } from '../input/sim';

// The pixel look: a flat daytime arcade style in our own art. Everything is drawn into a
// small buffer (240 pixels tall) and scaled up without smoothing, so it comes out chunky.
// Flat sky, a pale skyline of college spires, chunky dark outlines, a scrolling grass and soil
// strip, pill buttons. Gates are brass clock-bezel rings, Solo obstacles are stacked brass
// masses, Bob is a hand placed pixel sprite of the winged weight.
// This file only watches the game. It never changes game state.

type B = CanvasRenderingContext2D;
type Proj = (wx: number, wy: number, d: number) => { x: number; y: number; s: number };

const LH = 240;
const C = {
  sky: ['#79c9ec', '#79c9ec', '#79c9ec', '#8dd2ef', '#a6dcf2'],
  skyFlat: '#79c9ec',
  spire: '#b4e0ee',
  spireLight: '#cdebf4',
  soil: '#c99a62',
  soilDark: '#a97a45',
  soilLight: '#dcb37c',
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
  // Both real weights are green. On screen each wing keeps its own colour so they read apart.
  left: '#35c24a', // left wing: green
  right: '#ffb52e', // right wing: gold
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

function present(ctx: B, w: number, h: number, shake: number, punch = 0) {
  const px = h / LH;
  const sx = shake > 0 ? Math.round((rnd() * 2 - 1) * 3) * px : 0;
  const sy = shake > 0 ? Math.round((rnd() * 2 - 1) * 3) * px : 0;
  const zoom = 1 + 0.12 * punch;
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(buf, sx - (w * (zoom - 1)) / 2, sy - (h * (zoom - 1)) / 2, w * zoom, h * zoom);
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
  '0': '.###.|#...#|#...#|#...#|#...#|#...#|.###.',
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
  '?': '.###.|#...#|....#|...#.|..#..|.....|..#..',
  '+': '.....|..#..|..#..|#####|..#..|..#..|.....',
  '(': '...#.|..#..|.#...|.#...|.#...|..#..|...#.',
  ')': '.#...|..#..|...#.|...#.|...#.|..#..|.#...',
};
const ROWS: Record<string, string[]> = {};
for (const [k, v] of Object.entries(GLYPHS)) ROWS[k] = v.split('|');

const textCache = new Map<string, HTMLCanvasElement>();

function textCanvas(str: string, s: number, fill: string, outline: string | null, bold = false) {
  const key = `${str}|${s}|${fill}|${outline}|${bold}`;
  const hit = textCache.get(key);
  if (hit) return hit;
  if (textCache.size > 400) textCache.clear();
  const up = str.toUpperCase();
  const o = outline ? Math.max(1, Math.floor(s / 2)) : 0;
  const extra = bold ? Math.ceil(s / 2) : 0;
  const cw = 6 * s + extra;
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
          if (rows[r][col] === '#') g.fillRect(o + i * cw + col * s + dx, o + r * s + dy, s + extra, s);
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
  bold = false,
) {
  const c = textCanvas(str, s, fill, outline, bold);
  const dx = align === 'center' ? x - c.width / 2 : align === 'right' ? x - c.width : x;
  b.drawImage(c, Math.round(dx), Math.round(y - c.height / 2));
}

/** A rectangle with its corners cut by c pixels, the pixel art way of rounding. */
function roundRect(x: number, y: number, w: number, h: number, c: number, colour: string) {
  b.fillStyle = colour;
  b.fillRect(x + c, y, w - 2 * c, h);
  b.fillRect(x, y + c, w, h - 2 * c);
  if (c > 1) {
    b.fillRect(x + 1, y + 1, w - 2, h - 2);
  }
}

function panel(x: number, y: number, w: number, h: number) {
  x = Math.round(x);
  y = Math.round(y);
  w = Math.round(w);
  h = Math.round(h);
  roundRect(x - 1, y + 1, w + 2, h + 2, 2, 'rgba(43, 29, 20, 0.35)');
  roundRect(x - 1, y - 1, w + 2, h + 2, 2, C.ink);
  roundRect(x, y, w, h, 2, C.panelEdge);
  roundRect(x + 2, y + 2, w - 4, h - 4, 1, C.cream);
  b.fillStyle = C.creamDark;
  b.fillRect(x + 3, y + h - 4, w - 6, 2);
}

/** A chunky pill button: light top, slightly darker lower half, a lip underneath. */
function button(x: number, y: number, w: number, h: number, on: boolean) {
  x = Math.round(x);
  y = Math.round(y);
  roundRect(x - 1, y + 1, w + 2, h + 3, 3, 'rgba(43, 29, 20, 0.35)');
  roundRect(x - 1, y - 1, w + 2, h + 2, 3, C.ink);
  roundRect(x, y, w, h, 2, on ? '#e9a82a' : C.creamDark);
  roundRect(x, y, w, h - 3, 2, on ? C.title : '#efece4');
  roundRect(x, y, w, Math.round((h - 3) / 2), 2, on ? '#ffe37a' : '#fbfaf6');
}

/** Big outlined numbers with a drop shadow, for the score. */
function bigTxt(str: string, x: number, y: number, s: number, fill: string, align: 'left' | 'center' | 'right' = 'center', bold = false) {
  txt(str, x, y + Math.max(1, s >> 1), s, C.ink, C.ink, align, bold);
  txt(str, x, y, s, fill, C.ink, align, bold);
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

// ---------- Side view scenery ----------

/** A pale skyline of college spires and pinnacles standing on baseY, scrolling by off pixels. */
function spires(W: number, baseY: number, off: number, scale = 1) {
  const span = 260;
  let x0 = -((off % span) + span) % span;
  for (; x0 < W; x0 += span) {
    let x = x0;
    let i = 0;
    while (x < x0 + span) {
      const kind = Math.floor(hash(i + 3) * 5);
      const w = Math.round((8 + hash(i + 11) * 12) * scale);
      const h = Math.round((14 + hash(i + 23) * 20) * scale);
      const left = Math.round(x);
      const top = Math.round(baseY - h);
      b.fillStyle = C.spire;
      b.fillRect(left, top, w, h + 1);
      if (kind === 0) {
        // A spire.
        const sh = Math.round(h * 0.9);
        b.beginPath();
        b.moveTo(left + 1, top);
        b.lineTo(left + w / 2, top - sh);
        b.lineTo(left + w - 1, top);
        b.fill();
      } else if (kind === 1) {
        // A chapel with four pinnacles.
        for (const px of [0, w - 2]) {
          b.fillRect(left + px, top - 7, 2, 7);
          b.fillRect(left + px, top - 9, 1, 2);
        }
        b.fillRect(left + 2, top - 3, w - 4, 3);
      } else if (kind === 2) {
        // A gable.
        b.beginPath();
        b.moveTo(left, top);
        b.lineTo(left + w / 2, top - w / 2);
        b.lineTo(left + w, top);
        b.fill();
      } else {
        // Battlements.
        for (let k = 0; k < w; k += 3) b.fillRect(left + k, top - 2, 2, 2);
      }
      // Lit windows.
      b.fillStyle = C.spireLight;
      for (let wy = top + 3; wy < baseY - 2; wy += 5) for (let wx = left + 2; wx < left + w - 2; wx += 3) b.fillRect(wx, wy, 1, 2);
      x += w + Math.round(hash(i + 37) * 3);
      i++;
    }
  }
}

/** A puffy cloud bank sitting on the skyline. */
function cloudBank(W: number, baseY: number, off: number) {
  for (const [colour, dy] of [
    ['#d6f0f8', 0],
    ['#e8f7fb', 3],
  ] as const) {
    b.fillStyle = colour;
    const span = 180;
    let x0 = -((off % span) + span) % span - 30;
    for (; x0 < W + 30; x0 += span) {
      for (let k = 0; k < 7; k++) {
        const r = 10 + hash(k + 51) * 12;
        b.beginPath();
        b.arc(Math.round(x0 + k * 28), Math.round(baseY - r * 0.5 + dy), r, 0, Math.PI * 2);
        b.fill();
      }
    }
    b.fillRect(0, Math.round(baseY + dy - 2), W, 40);
  }
}

/** The ground strip: an ink edge, a checker grass band, a shadow line, then soil with pebbles. */
function groundStrip(W: number, H: number, floorY: number, scroll: number) {
  const y0 = Math.round(floorY);
  b.fillStyle = C.ink;
  b.fillRect(0, y0, W, 1);
  b.fillStyle = '#c6ef8e';
  b.fillRect(0, y0 + 1, W, 1);
  const tile = 6;
  const off = ((Math.floor(scroll) % (tile * 2)) + tile * 2) % (tile * 2);
  for (let row = 0; row < 2; row++) {
    for (let x = -off; x < W; x += tile) {
      const k = Math.floor((x + off) / tile) + row;
      b.fillStyle = k % 2 === 0 ? C.grassA : C.grassB;
      b.fillRect(x, y0 + 2 + row * 4, tile, 4);
    }
  }
  b.fillStyle = C.edge;
  b.fillRect(0, y0 + 10, W, 2);
  b.fillStyle = C.soilLight;
  b.fillRect(0, y0 + 12, W, 1);
  b.fillStyle = C.soil;
  b.fillRect(0, y0 + 13, W, H - y0 - 13);
  const span = 64;
  const poff = ((Math.floor(scroll) % span) + span) % span;
  for (let x = -poff; x < W + span; x += span) {
    for (let k = 0; k < 6; k++) {
      const px = Math.round(x + hash(k + 70) * span);
      const py = Math.round(y0 + 16 + hash(k + 90) * (H - y0 - 20));
      if (py >= H - 1) continue;
      b.fillStyle = C.soilDark;
      b.fillRect(px, py, 2, 1);
      b.fillStyle = C.soilLight;
      b.fillRect(px, py - 1, 1, 1);
    }
  }
}

/** The side view backdrop shared by Solo and the title. scroll is in buffer pixels. */
function sideBackdrop(W: number, floorY: number, scroll: number, t: number) {
  b.fillStyle = C.skyFlat;
  b.fillRect(0, 0, W, Math.ceil(floorY));
  for (let i = 0; i < 5; i++) {
    const span = W * 1.6;
    let x = (hash(i + 1) * span - scroll * 0.05 - t * 2) % span;
    if (x < 0) x += span;
    cloud(x - W * 0.3, floorY * (0.1 + hash(i + 20) * 0.3), 6 + hash(i + 40) * 6);
  }
  const sky = floorY - 34;
  cloudBank(W, sky, scroll * 0.1);
  spires(W, floorY - 10, scroll * 0.2);
  // A hedge of round bushes in front of the skyline.
  for (let i = 0; i < 14; i++) {
    const span = W * 1.4;
    let x = (i * span) / 14 - ((scroll * 0.5) % span);
    if (x < -40) x += span;
    const rr = 9 + hash(i + 80) * 9;
    const y = floorY + rr * 0.25;
    b.fillStyle = C.edge;
    b.beginPath();
    b.arc(x, y, rr + 1, 0, Math.PI * 2);
    b.fill();
    b.fillStyle = C.hill;
    b.beginPath();
    b.arc(x, y, rr, 0, Math.PI * 2);
    b.fill();
    b.fillStyle = C.hillLight;
    b.beginPath();
    b.arc(x - rr * 0.3, y - rr * 0.4, rr * 0.3, 0, Math.PI * 2);
    b.fill();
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
  /** A feather drifts down slowly and sways, where other bits fall like stones. */
  feather?: boolean;
}

class PixFx {
  bits: Bit[] = [];
  flash = 0;
  shake = 0;
  /** A quick zoom in on impact, 1 at the hit, easing back to 0. */
  punch = 0;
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
    this.punch = Math.max(0, this.punch - dt * 5);
    for (let i = this.bits.length - 1; i >= 0; i--) {
      const p = this.bits[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.bits.splice(i, 1);
        continue;
      }
      if (p.feather) {
        p.vx *= Math.exp(-dt * 3);
        p.vy = Math.min(16, p.vy + 110 * dt);
        p.x += Math.sin(p.life * 7) * 16 * dt;
      } else {
        p.vy += 260 * dt;
      }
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

  /** Feathers thrown up from a hit. They hang about long after everything else has landed. */
  feathers(x: number, y: number, n: number, speed: number) {
    for (let i = 0; i < n && this.bits.length < 400; i++) {
      const a = -Math.PI * rnd();
      const sp = speed * (0.3 + rnd());
      this.bits.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 1.6 + rnd() * 1.6, col: rnd() < 0.8 ? C.white : '#cdd8e0', size: 1, feather: true });
    }
  }

  /** A low cloud of dust rolling out along the ground. */
  dust(x: number, y: number, n: number) {
    for (let i = 0; i < n && this.bits.length < 400; i++) {
      const side = rnd() < 0.5 ? -1 : 1;
      this.bits.push({ x, y: y - rnd() * 2, vx: side * (30 + rnd() * 90), vy: -30 - rnd() * 60, life: 0.35 + rnd() * 0.4, col: rnd() < 0.5 ? C.cream : C.creamDark, size: rnd() < 0.5 ? 2 : 1 });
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
      if (p.feather) {
        const lean = Math.sin(p.life * 7) > 0 ? 1 : 0;
        b.fillRect(Math.round(p.x), Math.round(p.y), 3, 1);
        b.fillRect(Math.round(p.x) + lean, Math.round(p.y) + 1, 2, 1);
      } else {
        b.fillRect(Math.round(p.x), Math.round(p.y), p.size, p.size);
      }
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

// ---------- Bob as a pixel sprite (Solo and the title) ----------

// Wing frames, 7 by 5: k ink, w white, s shade. Anchored to the left side of the body.
const WING_FRAMES = [
  // up
  ['kk.....', 'kwkk...', 'kwwwkk.', '.kwwssk', '..kkkk.'],
  // level
  ['.......', 'kkkkkk.', 'kwwwwwk', 'kwwsssk', '.kkkkk.'],
  // down
  ['.kkkkk.', 'kwwwwwk', 'kwwssk.', 'kwkk...', 'kk.....'],
];
const WING_DY = [-3, 0, 1];
const SPRITE_PAL: Record<string, string> = { k: C.ink, w: C.white, s: '#cdd8e0' };
const bobSprites: HTMLCanvasElement[] = [];

/** Builds Bob pixel by pixel: hook, round orange weight, big eye, a white wing. */
function makeBobSprite(frame: number) {
  const c = document.createElement('canvas');
  c.width = 26;
  c.height = 26;
  const g = c.getContext('2d')!;
  const cx = 13;
  const cy = 14;
  const R = 7.2;
  const dot = (x: number, y: number, col: string) => {
    g.fillStyle = col;
    g.fillRect(x, y, 1, 1);
  };
  // Hook ring on top.
  for (const [x, y] of [
    [-1, -11], [0, -11], [1, -11], [-2, -10], [2, -10], [-2, -9], [2, -9], [-1, -8], [1, -8], [0, -8],
  ])
    dot(cx + x, cy + y, C.ink);
  dot(cx - 1, cy - 10, C.steel);
  dot(cx + 1, cy - 10, C.steelDark);
  // Body.
  for (let y = 0; y < c.height; y++) {
    for (let x = 0; x < c.width; x++) {
      const dx = x + 0.5 - cx;
      const dy = y + 0.5 - cy;
      const d = Math.hypot(dx, dy);
      if (d > R + 0.6) continue;
      if (d > R - 0.6) dot(x, y, C.ink);
      else if (dx + dy > R * 0.75) dot(x, y, C.bobDark);
      else if (Math.hypot(dx + 3.2, dy + 3.2) < 2) dot(x, y, C.bobLight);
      else dot(x, y, C.bob);
    }
  }
  dot(cx - 4, cy - 4, C.white);
  dot(cx - 3, cy - 5, C.white);
  // Neck between hook and body.
  dot(cx, cy - 7, C.ink);
  // Eye: white with an ink rim, pupil looking ahead.
  const ex = cx + 1;
  const ey = cy - 4;
  g.fillStyle = C.ink;
  g.fillRect(ex, ey, 6, 6);
  g.fillStyle = C.white;
  g.fillRect(ex + 1, ey + 1, 4, 4);
  g.fillStyle = C.ink;
  g.fillRect(ex + 3, ey + 2, 1, 2);
  // Cheek dash of the brass band.
  g.fillStyle = C.goldDark;
  g.fillRect(cx - 2, cy + 4, 7, 1);
  g.fillStyle = C.gold;
  g.fillRect(cx - 2, cy + 3, 7, 1);
  // Wing.
  const rows = WING_FRAMES[frame];
  const wx = cx - 9;
  const wy = cy - 1 + WING_DY[frame];
  rows.forEach((row, ry) => {
    for (let rx = 0; rx < row.length; rx++) {
      const col = SPRITE_PAL[row[rx]];
      if (col) dot(wx + rx, wy + ry, col);
    }
  });
  return c;
}

function bobSprite(x: number, y: number, angle: number, frame: number, scale = 1, string = true, squashX = 1, squashY = 1) {
  if (!bobSprites.length) for (let f = 0; f < WING_FRAMES.length; f++) bobSprites.push(makeBobSprite(f));
  const c = bobSprites[frame];
  b.save();
  b.translate(Math.round(x), Math.round(y));
  b.rotate(angle);
  b.scale(scale * squashX, scale * squashY);
  // A short string trailing back from the hook.
  b.fillStyle = C.ink;
  if (string) for (let k = 0; k < 6; k++) b.fillRect(-2 - k * 2, -11 - Math.round(Math.sin(k * 0.9) * 1.5) - k, 2, 1);
  b.drawImage(c, -13, -14);
  b.restore();
}

/** Wing frame from the flap animation value (1 just flapped, falling to 0). */
const wingFrame = (w: number) => (w > 0.6 ? 2 : w > 0.25 ? 1 : 0);

// ---------- World seen from behind (Wings) ----------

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

  b.save();
  b.translate(-W, 0);
  spires(W * 3, Math.round(cy) + 1, camX * H * 0.15 + t * 1.5, 0.75);
  b.restore();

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

function pendulumIcon(x: number, y: number, len: number, swing: number, active: boolean, colour: string, r = 3) {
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
  b.arc(bx + 0.5, by, r + 1, 0, Math.PI * 2);
  b.fill();
  b.fillStyle = active ? colour : C.creamDark;
  b.beginPath();
  b.arc(bx + 0.5, by, r, 0, Math.PI * 2);
  b.fill();
}

// ---------- Crash theatre ----------
// Drawn only. The game stopped at the crash, so none of this changes a score.

/** A small four pointed star. */
function pixStar(x: number, y: number, r: number, col: string) {
  const px = Math.round(x);
  const py = Math.round(y);
  b.fillStyle = col;
  b.fillRect(px - r, py, r * 2 + 1, 1);
  b.fillRect(px, py - r, 1, r * 2 + 1);
  if (r >= 3) b.fillRect(px - 1, py - 1, 3, 3);
}

/** Stars going round and round above a very flat Bob. */
function dizzyStars(x: number, y: number, t: number) {
  for (let i = 0; i < 3; i++) {
    const a = t * 5 + (i * Math.PI * 2) / 3;
    pixStar(x + Math.cos(a) * 13, y + Math.sin(a) * 4, Math.sin(a) > 0 ? 2 : 1, C.title);
  }
}

/** Comic book impact lines, flying outwards for a fraction of a second. */
function impactRays(x: number, y: number, since: number) {
  if (since > 0.22) return;
  const r0 = 9 + since * 70;
  b.strokeStyle = C.white;
  b.lineWidth = 1;
  b.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = (i * Math.PI * 2) / 10 + 0.3;
    const r1 = r0 + (i % 2 ? 7 : 4);
    b.moveTo(x + Math.cos(a) * r0, y + Math.sin(a) * r0);
    b.lineTo(x + Math.cos(a) * r1, y + Math.sin(a) * r1);
  }
  b.stroke();
}

/** How much a freshly flattened Bob is still wobbling: 1 at the hit, ringing down to 0. */
const wobble = (since: number) => Math.exp(-since * 7) * Math.cos(since * 26);

/** Bob from behind, as a pancake on the ground with his wings flat out either side. */
function pancakeBehind(x: number, y: number, r: number, since: number) {
  const w = wobble(since);
  b.save();
  b.translate(Math.round(x), Math.round(y));
  for (const side of [-1, 1]) {
    b.beginPath();
    b.ellipse(side * r * (2.5 + 0.4 * w), 0, r * 1.4, Math.max(1.5, r * 0.26), 0, 0, Math.PI * 2);
    b.fillStyle = C.white;
    b.fill();
    b.lineWidth = 1.5;
    b.strokeStyle = C.ink;
    b.stroke();
  }
  b.translate(0, -r * (0.3 - 0.12 * w));
  b.scale(1.9 + 0.7 * w, 0.34 - 0.14 * w);
  bobBody(r);
  b.restore();
}

/** How long the result card waits, so it does not cover the show. */
const CARD_DELAY = { floor: 0.9, hoop: 1.4, rim: 1.45, obstacle: 1.45 };

// ---------- Wings ----------

const wfx = new PixFx();
const wstate = { lastPass: -10, lastPhase: 'ready', lastWing: [0, 0], crashX: 0, crashY: 0.5, dir: 1, trailAt: 0, late: false, landed: false };

/** The tutorial's current instruction, drawn over Wings in place of the usual start panel. */
export interface Coach {
  title: string;
  line: string;
  foot: string;
  /** 0 to 1: how far the player is through this step. */
  progress: number;
}

/** A stage card over the flight: what is about to start, and a countdown. */
export interface Banner {
  title: string;
  line: string;
  /** '3', '2', '1', 'GO', or '' while the title is still landing. */
  count: string;
  /** Seconds since the card appeared, for the slam-in. */
  t: number;
  /** Demo cards are gold, the real game's is orange. */
  real: boolean;
}

export function drawWingsPixel(ctx: B, w: number, h: number, game: WingsGame, bus: InputBus, best: number, menu: Menu = NO_MENU, coach: Coach | null = null, paused = false, banner: Banner | null = null) {
  const W = begin(w, h);
  const H = LH;
  const cx = W / 2;
  const cy = H / 2;
  const zb = wc.cameraBack;
  // On a crash the game lets Bob fall off the bottom. The show is drawn from where he hit instead.
  const crashedNow = game.phase === 'crashed' && wstate.lastPhase === 'flying';
  if (crashedNow) {
    wstate.crashX = game.x;
    wstate.crashY = Math.min(game.y, config.floor - wc.bobRadius);
    const hit = game.hoops.filter((o) => o.done).pop();
    wstate.dir = hit && game.x < hit.x ? -1 : 1;
    wstate.trailAt = 0;
    wstate.late = false;
    wstate.landed = false;
  }
  const crashed = game.phase === 'crashed';
  const camX = game.x * 0.5;
  const camY = 0.5 + ((crashed ? wstate.crashY : Math.min(game.y, 1)) - 0.5) * 0.5;
  const proj: Proj = (wx, wy, d) => {
    const s = zb / (zb + d);
    return { x: cx + (wx - camX) * s * H, y: cy + (wy - camY) * s * H, s };
  };
  const t = game.time;
  wfx.tick(t);

  const bob = proj(game.x, crashed ? wstate.crashY : Math.min(game.y, 1.3), 0);
  const br = wc.bobRadius * H;

  if (game.phase === 'ready' && wstate.lastPhase !== 'ready') {
    wfx.bits.length = 0;
    wfx.punch = 0;
  }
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
  const ground = proj(game.x, config.floor, 0);
  if (crashedNow) {
    wfx.flash = 0.12;
    wfx.shake = 0.5;
    wfx.punch = 1;
    if (game.crashKind === 'floor') {
      wfx.dust(ground.x, ground.y, 30);
      wfx.feathers(ground.x, ground.y - br, 18, 95);
    } else {
      wfx.feathers(bob.x, bob.y, 12, 80);
      wfx.burst(bob.x, bob.y, 14, [C.white, C.goldLight], 90);
    }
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

  const sh = ground;
  if (!crashed || game.crashKind !== 'hoop') {
    const flat = crashed && (game.crashKind === 'floor' || wstate.landed);
    b.fillStyle = 'rgba(40, 80, 30, 0.35)';
    b.beginPath();
    b.ellipse(Math.round(sh.x), Math.round(sh.y - 1), br * (flat ? 3.6 : 1.6), Math.max(1, br * 0.3), 0, 0, Math.PI * 2);
    b.fill();
  }

  if (!crashed) bobBehind(bob.x, bob.y, br, game.roll, game.wing[0], game.wing[1]);
  else if (game.crashKind === 'floor') {
    // Splat: a pancake that wobbles to rest, stars going round, and one last feather.
    const since = game.crashedFor;
    pancakeBehind(ground.x, ground.y - 1, br, since);
    if (since > 0.2) dizzyStars(ground.x, ground.y - br * 2.2, since);
    if (since > 0.55 && !wstate.late) {
      wstate.late = true;
      wfx.feathers(ground.x + 6, ground.y - 70, 1, 0);
    }
  } else if (game.crashKind === 'rim') {
    // Bonk: flat against the ring for a stunned moment, then he peels off, drops and lands as a
    // pancake. The same show as hitting a stack in Solo.
    const since = game.crashedFor;
    const STUCK = 0.3;
    const DROP = 0.5;
    const fell = since - STUCK - DROP;
    if (since < STUCK) {
      impactRays(bob.x, bob.y, since);
      b.save();
      b.translate(bob.x + Math.round((rnd() * 2 - 1) * 1.5), bob.y + Math.round((rnd() * 2 - 1) * 1.5));
      b.scale(1.4, 0.7);
      bobBehind(0, 0, br, 0, 0.5, 0.5);
      b.restore();
    } else if (fell < 0) {
      const k = (since - STUCK) / DROP;
      bobBehind(bob.x, bob.y + (ground.y - br * 0.5 - bob.y) * k * k, br, wstate.dir * k * 9, 0.5, 0.5);
    } else {
      if (!wstate.landed) {
        wstate.landed = true;
        wfx.shake = 0.3;
        wfx.punch = 0.6;
        wfx.dust(ground.x, ground.y, 24);
        wfx.feathers(ground.x, ground.y - br, 8, 70);
      }
      pancakeBehind(ground.x, ground.y - 1, br, fell);
      if (fell > 0.2) dizzyStars(ground.x, ground.y - br * 2.2, since);
    }
  } else {
    // Missed: a stunned moment in mid air, then he sails off into the sky and twinkles out.
    const since = game.crashedFor;
    const tx = cx + wstate.dir * W * 0.27;
    const ty = H * 0.11;
    const HOLD = 0.28;
    const FLY = 0.85;
    if (since < HOLD) {
      impactRays(bob.x, bob.y, since);
      bobBehind(bob.x + Math.round((rnd() * 2 - 1) * 1.5), bob.y + Math.round((rnd() * 2 - 1) * 1.5), br * 1.15, wstate.dir * 0.5, 0.5, 0.5);
    } else if (since < HOLD + FLY) {
      const k = (since - HOLD) / FLY;
      const x = bob.x + (tx - bob.x) * k;
      const y = bob.y + (ty - bob.y) * (1 - (1 - k) * (1 - k));
      b.save();
      b.translate(x, y);
      b.scale(1 - 0.93 * k, 1 - 0.93 * k);
      bobBehind(0, 0, br, wstate.dir * (0.5 + (since - HOLD) * 16), 0.5, 0.5);
      b.restore();
      if (since - wstate.trailAt > 0.06 && k < 0.7) {
        wstate.trailAt = since;
        wfx.feathers(x, y, 1, 20);
      }
    } else {
      const tw = (since - HOLD - FLY) / 0.4;
      if (tw < 1) pixStar(tx, ty, Math.round(1 + 5 * Math.sin(Math.PI * tw)), tw < 0.5 ? C.white : C.title);
    }
  }
  wfx.draw();
  for (const o of game.hoops) if (o.d < 0) gate(proj, o, H, false, t);
  b.restore();

  // HUD
  bigTxt(String(game.threaded), cx, 20, 4, C.white);
  txt(`BEST ${best}   BULLSEYE ${game.bullseyes}`, cx, 40, 1, C.white);
  wfx.drawPop(t);

  // Live mirror: each weight has its own panel in its own corner and colour, on the same
  // side as the real one, so people watching can see the screen follow the rig.
  const tempos: [number, number] = [0, 0];
  for (const i of [0, 1] as const) {
    const bb = bus.bobs[i];
    tempos[i] = bb.active ? bb.flapsPerSec : game.tempo[i];
    const px = i === 0 ? 5 : W - 61;
    panel(px, 5, 56, 66);
    const live = bb.active || game.wing[i] > 0;
    const range = MAX_LENGTH_CM - MIN_LENGTH_CM;
    const len = 16 + (clamp(((bb.lengthCm ?? (MIN_LENGTH_CM + MAX_LENGTH_CM) / 2) - MIN_LENGTH_CM) / range, 0, 1)) * 22;
    pendulumIcon(px + 28, 10, len, bb.swing, live, i === 0 ? C.left : C.right, 6);
    txt(`${tempos[i].toFixed(1)}/S`, px + 28, 63, 1, C.ink, null);
  }

  // The theme, front and centre: a sync bar under the score.
  if (game.phase !== 'crashed') {
    const inSync = game.inSync;
    const bw = 84;
    const bx = Math.round(cx - bw / 2);
    roundRect(bx - 1, 49, bw + 2, 7, 1, C.ink);
    b.fillStyle = C.cream;
    b.fillRect(bx, 50, bw, 5);
    b.fillStyle = inSync ? C.left : C.bob;
    b.fillRect(bx, 50, Math.round(bw * clamp(game.sync, 0, 1)), 5);
    b.fillStyle = C.ink;
    b.fillRect(bx + Math.round(bw * 0.7), 50, 1, 5);
    const shake = inSync || game.phase !== 'flying' ? 0 : Math.round(Math.sin(t * 40));
    txt(inSync ? 'IN SYNC' : 'OUT OF SYNC', cx + shake, 65, 2, inSync ? C.white : C.title);
  }

  titleButtons.length = 0;
  if (coach) {
    // A slim strip, so Bob stays in view when he is low.
    const pw = Math.min(W - 10, 270);
    panel(cx - pw / 2, H - 40, pw, 33);
    txt(`${coach.title}: ${coach.line}`, cx, H - 31, 1, C.ink, null);
    const bw = 120;
    const bx = Math.round(cx - bw / 2);
    roundRect(bx - 1, H - 25, bw + 2, 6, 1, C.ink);
    b.fillStyle = C.cream;
    b.fillRect(bx, H - 24, bw, 4);
    b.fillStyle = C.left;
    b.fillRect(bx, H - 24, Math.round(bw * clamp(coach.progress, 0, 1)), 4);
    txt(coach.foot, cx, H - 14, 1, C.panelEdge, null);
  } else if (game.phase === 'ready') {
    // One instruction and the one rule, nothing else.
    const pw = Math.min(W - 10, 270);
    panel(cx - pw / 2, H - 46, pw, 39);
    txt(bus.control === 'hands' ? 'FLAP BOTH HANDS' : 'SWING BOTH WEIGHTS', cx, H - 33, 2, C.ink, null);
    txt('IN SYNC FLIES STRAIGHT. OUT OF SYNC VEERS.', cx, H - 18, 1, C.panelEdge, null);
  }
  if (game.phase === 'crashed')
    drawCrashPanel(W, H, game.crashedFor, String(game.threaded), game.reason, game.threaded >= best && game.threaded > 0, `BEST ${best}`, `${game.syncPercent} PERCENT IN SYNC`, game.headline, CARD_DELAY[game.crashKind ?? 'floor'], menu);

  if (wfx.flash > 0) {
    b.fillStyle = 'rgba(255, 255, 255, 0.85)';
    b.fillRect(0, 0, W, H);
  }

  // One small pause button. Pressing it opens the pause menu: resume, restart, sound on or off, or back to the title.
  // Not on the result card, which has its own buttons.
  if (game.phase === 'crashed') {
    // nothing
  } else if (!paused) {
    const px = 5;
    const py = H - 21;
    button(px, py, 17, 17, false);
    b.fillStyle = C.ink;
    b.fillRect(px + 5, py + 4, 2, 7);
    b.fillRect(px + 10, py + 4, 2, 7);
    titleButtons.push({ id: 'pause', x: px, y: py, w: 17, h: 17 });
  } else {
    b.fillStyle = 'rgba(43, 29, 20, 0.55)';
    b.fillRect(0, 0, W, H);
    const mw = 150;
    const mx = Math.round(cx - mw / 2);
    const my = Math.round(cy - 77);
    panel(mx, my, mw, 154);
    txt('PAUSED', cx, my + 15, 2, C.ink, null);
    const items: [TitleButton, string][] = [
      ['resume', 'RESUME'],
      ['restart', 'RESTART'],
      ['sound', menu.muted ? 'SOUND: OFF' : 'SOUND: ON'],
      ['quit', 'MAIN MENU'],
    ];
    items.forEach(([id, label], i) => {
      const iy = my + 30 + i * 30;
      button(mx + 12, iy, mw - 24, 24, i === 0);
      txt(label, cx, iy + 10, 2, C.ink, null);
      titleButtons.push({ id, x: mx + 12, y: iy, w: mw - 24, h: 24 });
    });
  }
  if (banner) {
    b.fillStyle = 'rgba(43, 29, 20, 0.6)';
    b.fillRect(0, 0, W, H);
    // A coloured band across the screen, the title slamming in on it.
    const band = banner.real ? C.bob : C.title;
    const open = Math.min(1, banner.t / 0.18);
    const bh = Math.round(46 * open);
    b.fillStyle = C.ink;
    b.fillRect(0, 62 - bh / 2 - 2, W, bh + 4);
    b.fillStyle = band;
    b.fillRect(0, 62 - bh / 2, W, bh);
    if (open >= 1) {
      const size = banner.t < 0.26 ? 5 : 4;
      bigTxt(banner.title, cx, 56, size, C.white);
      txt(banner.line, cx, 78, 1, C.ink, null);
      if (banner.count) {
        bigTxt(banner.count, cx, 138, banner.count === 'GO' ? 6 : 8, banner.count === 'GO' ? band : C.white);
      } else txt('GET READY', cx, 138, 2, C.white);
    }
  }
  present(ctx, w, h, wfx.shake, wfx.punch);
}

/** The result card. It waits a moment after the crash, then slides up with a small overshoot. */
/** What the weights are doing on a menu: whether the camera is driving, and how far a hold has got. */
export interface Menu {
  camera: boolean;
  hands: boolean;
  /** Unused since the swing-to-start hold was removed. Kept so the hold bar code still compiles. */
  hold: number;
  /** True when the weights are quiet, so pulling one back and letting go will start the game. */
  armed: boolean;
  /** Sound is muted, for the SOUND button's label. */
  muted: boolean;
}
const NO_MENU: Menu = { camera: false, hands: false, hold: 0, armed: false, muted: false };

/** A prompt for the weights, with a bar that fills while they keep swinging. */
function holdPrompt(cx: number, y: number, label: string, hold: number, blink: boolean) {
  if (hold > 0 || blink) txt(label, cx, y, 1, C.white);
  if (hold <= 0) return;
  const bw = 90;
  const bx = Math.round(cx - bw / 2);
  roundRect(bx - 1, y + 7, bw + 2, 7, 1, C.ink);
  b.fillStyle = C.cream;
  b.fillRect(bx, y + 8, bw, 5);
  b.fillStyle = C.left;
  b.fillRect(bx, y + 8, Math.round(bw * clamp(hold, 0, 1)), 5);
}

function drawCrashPanel(W: number, H: number, since: number, score: string, reason: string, record: boolean, bestLine: string, extra = '', headline = 'CRASH!', delay = 0.3, menu: Menu = NO_MENU) {
  // The headline slams in on the hit: huge for a moment, rattling, then settled.
  const size = since < 0.07 ? 6 : since < 0.14 ? 5 : 4;
  const rattle = since < 0.3 ? Math.round((rnd() * 2 - 1) * 2) : 0;
  bigTxt(headline, W / 2 + rattle, Math.round(H / 2 - 34) - 18 + (since < 0.3 ? Math.round((rnd() * 2 - 1) * 2) : 0), size, C.bob);
  if (since < delay) return;
  const k = clamp((since - delay) / 0.35, 0, 1);
  const ease = 1 + 2.2 * Math.pow(k - 1, 3) + 1.2 * Math.pow(k - 1, 2);
  const lift = Math.round((1 - ease) * H);
  const cx = W / 2;
  const pw = 170;
  const top = Math.round(H / 2 - 34) + lift;
  const more = extra ? 12 : 0;
  panel(cx - pw / 2, top, pw, 66 + more);
  if (extra) txt(extra, cx, top + 59, 1, C.ink, null);
  txt('SCORE', cx - 40, top + 12, 1, C.panelEdge, null);
  txt(score, cx - 40, top + 28, 2, C.ink, null);
  txt('BEST', cx + 42, top + 12, 1, C.panelEdge, null);
  txt(bestLine.replace('BEST ', ''), cx + 42, top + 28, 2, C.ink, null);
  b.fillStyle = C.creamDark;
  b.fillRect(Math.round(cx), top + 7, 1, 28);
  txt(reason, cx, top + 46, 1, C.panelEdge, null);
  if (record) {
    // A NEW badge on the corner.
    const bx = Math.round(cx + pw / 2 - 26);
    const by = top - 5;
    roundRect(bx - 1, by - 1, 28, 11, 1, C.ink);
    roundRect(bx, by, 26, 9, 1, C.red);
    txt('NEW', bx + 13, by + 5, 1, C.white, null);
  }
  // Two buttons under the card, the same as everywhere else. No key names on screen.
  if (since > delay + 0.5) {
    const bw = 82;
    const by = top + 72 + more;
    button(cx - bw - 3, by, bw, 17, true);
    txt('FLY AGAIN', cx - bw / 2 - 3, by + 7, 1, C.ink, null);
    titleButtons.push({ id: 'restart', x: cx - bw - 3, y: by, w: bw, h: 17 });
    button(cx + 3, by, bw, 17, false);
    txt('MAIN MENU', cx + bw / 2 + 3, by + 7, 1, C.ink, null);
    titleButtons.push({ id: 'quit', x: cx + 3, y: by, w: bw, h: 17 });
    if (menu.camera && since > 2.5) {
      // The weights can restart too: keep swinging to fill the bar, or stop them and swing again.
      // The weights can restart too, by the release gesture. They have to be stopped first.
      const label = menu.hands ? 'OR FLAP A HAND' : menu.armed ? 'OR PULL A WEIGHT BACK AND LET GO' : 'OR STOP THE WEIGHTS, PULL ONE BACK AND LET GO';
      txt(label, cx, by + 27, 1, C.white);
    }
  }
}

// ---------- Solo, side view ----------

const sfx = new PixFx();
const sstate = { lastFlaps: 0, lastPhase: 'ready', passed: new WeakSet<object>(), lastT: 0, tilt: 0, crashY: 0, landed: false };

function massStack(x: number, w: number, y0: number, y1: number, fromTop: boolean) {
  // Brass discs stacked away from the gap, with a wider hanger plate at the gap end.
  const disc = 9;
  const left = Math.round(x - w / 2);
  const width = Math.round(w);
  const capH = 9;
  const capW = width + 6;
  const capTop = Math.round(fromTop ? y1 - capH : y0);
  const bodyTop = Math.round(fromTop ? y0 : y0 + capH);
  const bodyBot = Math.round(fromTop ? y1 - capH : y1);
  if (bodyBot > bodyTop) {
    b.fillStyle = C.ink;
    b.fillRect(left, bodyTop, width, bodyBot - bodyTop);
    const n = Math.ceil((bodyBot - bodyTop) / disc);
    for (let i = 0; i < n; i++) {
      const top = fromTop ? bodyBot - (i + 1) * disc : bodyTop + i * disc;
      const t0 = Math.max(top, bodyTop);
      const t1 = Math.min(top + disc, bodyBot);
      if (t1 - t0 < 2) continue;
      b.fillStyle = C.gold;
      b.fillRect(left + 1, t0, width - 2, t1 - t0 - 1);
      b.fillStyle = C.goldLight;
      b.fillRect(left + 3, t0, 2, t1 - t0 - 1);
      b.fillRect(left + 7, t0, 1, t1 - t0 - 1);
      b.fillStyle = C.goldDark;
      b.fillRect(left + width - 5, t0, 4, t1 - t0 - 1);
      b.fillRect(left + 1, t1 - 2, width - 2, 1);
    }
  }
  const cl = Math.round(x - capW / 2);
  b.fillStyle = C.ink;
  b.fillRect(cl, capTop, capW, capH);
  b.fillStyle = C.gold;
  b.fillRect(cl + 1, capTop + 1, capW - 2, capH - 2);
  b.fillStyle = C.goldLight;
  b.fillRect(cl + 1, capTop + 1, capW - 2, 1);
  b.fillRect(cl + 3, capTop + 1, 2, capH - 2);
  b.fillStyle = C.goldDark;
  b.fillRect(cl + capW - 5, capTop + 1, 4, capH - 2);
  b.fillRect(cl + 1, capTop + capH - 2, capW - 2, 1);
  txt('100G', x, capTop + capH / 2, 1, C.ink, null);
}

export function drawSoloPixel(ctx: B, w: number, h: number, game: Game, bus: InputBus, best: number, menu: Menu = NO_MENU) {
  const W = begin(w, h);
  const H = LH;
  // World scale: the play area sits above the ground strip, so one screen height is S pixels.
  const S = Math.round(H * 0.84);
  const cx = W / 2;
  const t = game.time;
  let dt = t - sstate.lastT;
  if (dt < 0 || dt > 0.5) dt = 0;
  sstate.lastT = t;
  const scroll = game.distance * S;
  const floorY = Math.round(config.floor * S);
  sfx.tick(t);

  const bx = config.bobX * S;
  const r = config.bobRadius * S;
  const by = Math.min(game.y * S, floorY - r + 2);

  if (game.phase === 'ready' && sstate.lastPhase !== 'ready') {
    sfx.bits.length = 0;
    sfx.punch = 0;
    sstate.tilt = 0;
  }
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
    sfx.flash = 0.12;
    sfx.shake = 0.5;
    sfx.punch = 1;
    sstate.crashY = by;
    sstate.landed = game.crashKind === 'floor';
    if (game.crashKind === 'floor') {
      sfx.dust(bx, floorY, 30);
      sfx.feathers(bx, floorY - r, 18, 95);
    } else {
      sfx.feathers(bx + r, by, 12, 80);
      sfx.burst(bx + r, by, 14, [C.white, C.goldLight], 90);
    }
  }
  sstate.lastPhase = game.phase;

  // Nose up on a flap, then a slow tip forward into a dive as Bob falls.
  let target = 0;
  if (game.phase === 'crashed') target = Math.PI / 2;
  else if (game.phase === 'flying') target = clamp(-0.4 + Math.max(0, game.vy) * 2.2, -0.4, 1.3);
  const rate = target < sstate.tilt ? 14 : game.phase === 'crashed' ? 9 : 3.5;
  sstate.tilt += (target - sstate.tilt) * Math.min(1, rate * dt);

  sideBackdrop(W, floorY, scroll, t);

  const ow = config.obstacleWidth * S;
  for (const o of game.obstacles) {
    const sx = (o.x - game.distance) * S + bx;
    if (sx < -ow || sx > W + ow) continue;
    massStack(sx, ow, -2, (o.gapY - o.gap / 2) * S, true);
    massStack(sx, ow, (o.gapY + o.gap / 2) * S, floorY, false);
  }

  groundStrip(W, H, floorY, scroll);

  const frame =
    game.phase === 'ready' ? [0, 1, 2, 1][Math.floor(t * 8) % 4] : game.phase === 'crashed' ? 1 : wingFrame(game.wing[0]);
  if (game.phase !== 'crashed') bobSprite(bx, by, sstate.tilt, frame);
  else {
    // Bonk: flat against the brass for a stunned moment, then he peels off, drops and lands as a
    // pancake. Splat: straight to the pancake. Either way, stars go round.
    const since = game.crashedFor;
    const STUCK = 0.3;
    const DROP = 0.5;
    const restY = floorY - 5;
    const fell = game.crashKind === 'floor' ? since : since - STUCK - DROP;
    if (game.crashKind !== 'floor' && since < STUCK) {
      impactRays(bx + r, sstate.crashY, since);
      bobSprite(bx + 4 + Math.round((rnd() * 2 - 1) * 1.5), sstate.crashY + Math.round((rnd() * 2 - 1) * 1.5), 0, 1, 1, false, 0.5, 1.3);
    } else if (fell < 0) {
      const k = (since - STUCK) / DROP;
      bobSprite(bx - 8 * k, sstate.crashY + (restY - sstate.crashY) * k * k, -k * 9, 1);
    } else {
      if (!sstate.landed) {
        sstate.landed = true;
        sfx.shake = 0.3;
        sfx.punch = 0.6;
        sfx.dust(bx - 8, floorY, 24);
        sfx.feathers(bx - 8, floorY - r, 8, 70);
      }
      const w = wobble(fell);
      const px = game.crashKind === 'floor' ? bx : bx - 8;
      bobSprite(px, restY + 1, 0, 1, 1, false, 1.5 + 0.5 * w, 0.42 - 0.14 * w);
      if (fell > 0.2) dizzyStars(px, restY - 12, since);
    }
  }
  sfx.draw();

  if (game.phase !== 'crashed') bigTxt(`${game.metres.toFixed(1)}M`, cx, 22, 4, C.white);

  const bb = bus.bobs[0];
  const px = W - 62;
  panel(px, 5, 56, 52);
  pendulumIcon(px + 28, 10, 6 + ((bb.lengthCm ?? 25) / 50) * 14, bb.swing, bb.active, C.left);
  txt((bb.active ? bb.flapsPerSec : game.tempo).toFixed(1), px + 28, 38, 1, C.ink, null);
  const label = bb.source === 'sim' && bb.active ? `SIM ${bb.lengthCm?.toFixed(0)}CM` : bb.source === 'tracker' ? (bb.active ? 'CAMERA' : 'NO WEIGHT') : 'KEYS';
  txt(label, px + 28, 48, 1, C.panelEdge, null);

  if (game.phase === 'ready') {
    txt(`BEST ${best.toFixed(1)}M`, cx, 44, 1, C.white);
    bigTxt('SWING TO FLY', cx, 66, 3, C.title);
    const pw = Math.min(W - 10, 200);
    panel(cx - pw / 2, floorY - 52, pw, 40);
    txt('SWING THE WEIGHT', cx, floorY - 42, 1, C.ink, null);
    txt('OR TAP SPACE', cx, floorY - 32, 1, C.ink, null);
    txt('FASTER: CLIMB   SLOWER: SINK', cx, floorY - 21, 1, C.panelEdge, null);
  }
  if (game.phase === 'crashed')
    drawCrashPanel(W, H, game.crashedFor, `${game.metres.toFixed(1)}M`, game.reason, game.metres >= best && game.metres > 0, `BEST ${best.toFixed(1)}M`, '', game.headline, CARD_DELAY[game.crashKind ?? 'floor'], menu);

  if (sfx.flash > 0) {
    b.fillStyle = 'rgba(255, 255, 255, 0.85)';
    b.fillRect(0, 0, W, H);
  }
  present(ctx, w, h, sfx.shake, sfx.punch);
}

// ---------- Title ----------

/** Where the title's buttons were last drawn, in buffer pixels, so a click can find them. */
export type TitleButton = 'play' | 'mode' | 'camera' | 'pause' | 'resume' | 'restart' | 'sound' | 'quit';
const titleButtons: { id: TitleButton; x: number; y: number; w: number; h: number }[] = [];

/** Which title button is under a click at page position px, py, if any. h is the page height. */
export function titleHit(px: number, py: number, h: number): TitleButton | null {
  const x = (px * LH) / h;
  const y = (py * LH) / h;
  for (const t of titleButtons) if (x >= t.x && x <= t.x + t.w && y >= t.y && y <= t.y + t.h) return t.id;
  return null;
}

export function drawTitlePixel(ctx: B, w: number, h: number, time: number, demo: boolean, cameraOn: boolean, menu: Menu = NO_MENU) {
  const W = begin(w, h);
  const H = LH;
  const S = Math.round(H * 0.84);
  const cx = W / 2;
  const floorY = Math.round(config.floor * S);
  const scroll = time * config.speed * S;
  sideBackdrop(W, floorY, scroll, time);
  groundStrip(W, H, floorY, scroll);

  // Logo: FLAPPY in white, BOB in Bob's orange, chunky outline and a drop shadow.
  const s = W >= 340 ? 5 : 4;
  const cw = 6 * s + Math.ceil(s / 2);
  const left = Math.round(cx - (10 * cw - s) / 2);
  bigTxt('FLAPPY', left, 42, s, C.white, 'left', true);
  bigTxt('BOB', left + 7 * cw, 42, s, C.bob, 'left', true);
  txt('A FLYING GAME YOU PLAY WITH REAL PENDULUMS', cx, 72, 1, C.white);

  const flap = [0, 1, 2, 1][Math.floor(time * 8) % 4];
  bobSprite(cx, 108 + Math.round(Math.sin(time * 3) * 3), 0, flap, 2, false);

  titleButtons.length = 0;
  const place = (id: TitleButton, x: number, y: number, bw: number, bh: number, on: boolean) => {
    button(x, y, bw, bh, on);
    titleButtons.push({ id, x, y, w: bw, h: bh });
  };

  // One way in: a big play button. The weights, Space and a click all press it.
  const pw = 150;
  place('play', cx - pw / 2, 138, pw, 34, true);
  txt(demo ? 'PLAY DEMO' : 'PLAY', cx, 149, 2, C.ink, null);
  txt(demo ? 'PLAYGROUND: NO CRASHES' : 'FLY THROUGH THE HOOPS', cx, 162, 1, C.ink, null);

  const blink = Math.floor(time * 2.5) % 2 === 0;
  if (menu.camera) {
    // The weights start the game: swing them and the bar fills.
    txt(menu.hands ? 'OR FLAP A HAND' : menu.armed ? 'OR PULL A WEIGHT BACK AND LET GO' : 'OR STOP THE WEIGHTS, PULL ONE BACK AND LET GO', cx, 183, 1, C.white);
  } else if (blink) txt('OR PRESS SPACE', cx, 183, 1, C.white);

  // Two small switches where the key list used to be.
  const sw = 104;
  place('mode', cx - sw - 4, floorY + 13, sw, 16, false);
  txt(demo ? 'MODE: DEMO' : 'MODE: NORMAL', cx - sw / 2 - 4, floorY + 20, 1, C.ink, null);
  place('camera', cx + 4, floorY + 13, sw, 16, cameraOn);
  txt(cameraOn ? 'CAMERA: ON' : 'CAMERA: OFF', cx + sw / 2 + 4, floorY + 20, 1, C.ink, null);
  present(ctx, w, h, 0);
}
