// Colour tracking: "find the patch of this colour in this zone". No trained model.
// Matching uses hue and saturation, not brightness, so lighting changes matter less.

export interface Target {
  h: number; // 0..360
  s: number; // 0..1
  v: number; // 0..1
}

export interface TrackSettings {
  target: Target | null;
  hueTol: number; // degrees
  satTol: number;
  minPixels: number;
  zone: { x0: number; y0: number; x1: number; y1: number }; // fractions of the frame
  /** Where the weight was clicked, as a fraction of the frame width. The zone is built around it. */
  homeX: number | null;
  /** How many pixels the weight covered when it was clicked. Patches far from this size score low. */
  size: number | null;
  /** Least colourful a pixel may be (0..1), fitted to the room at the click. Null: a share of the weight's own. */
  satMin: number | null;
}

export interface Blob {
  found: boolean;
  x: number;
  y: number;
  count: number;
  /** Matching pixels elsewhere in the zone. A big number means the background has this colour too. */
  stray: number;
  /** Share of the patch whose pixels changed since the last camera frame, 0 for something still. */
  moving: number;
}

/**
 * The built-in colour, measured from photos of the real green weight at the venue (Sun 29 Nov).
 * Both weights are green (decided Sun 13:05: nothing else in the hall is, while red lost to the
 * walls and to faces). They are told apart by where they are: the left wing's weight hangs in
 * the left half of the picture, the right wing's in the right half. The tracker starts with
 * this colour, so it works before anyone clicks. A click on the camera check replaces it.
 * Size is for the 640 by 360 frame with the camera about as far away as in the photos.
 */
// Hue 172 +-14 (158 to 186): against a dark background the camera brightens the teal weight and
// its hue reads 175 to 183 (measured Sun 16:20), which the first setting (166 +-10) mostly missed.
const GREEN = { target: { h: 172, s: 0.53, v: 0.45 }, hueTol: 14, size: 205, satMin: 0.37 } as const;
const PRESETS = [GREEN, GREEN] as const;

export const defaultSettings = (slot: 0 | 1): TrackSettings => ({
  target: { ...PRESETS[slot].target },
  hueTol: PRESETS[slot].hueTol,
  satTol: 0.3,
  minPixels: 80,
  zone: { x0: 0, y0: 0, x1: 1, y1: 1 },
  homeX: null,
  size: PRESETS[slot].size,
  satMin: PRESETS[slot].satMin,
});

export function rgbToHsv(r: number, g: number, b: number): Target {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  let h = 0;
  if (d > 0) {
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  return { h, s: max === 0 ? 0 : d / max, v: max / 255 };
}

/**
 * The colour of the object under a click. Averages only the most colourful pixels of the patch,
 * so a click near the edge of the weight, or on a shiny highlight, still gives the weight's colour.
 */
export function sampleColour(d: Uint8ClampedArray): Target {
  const n = d.length / 4;
  const sat = new Float32Array(n);
  let top = 0;
  for (let i = 0; i < n; i++) {
    const r = d[i * 4];
    const g = d[i * 4 + 1];
    const b = d[i * 4 + 2];
    const max = Math.max(r, g, b);
    sat[i] = max < 40 ? 0 : (max - Math.min(r, g, b)) / max;
    if (sat[i] > top) top = sat[i];
  }
  let r = 0;
  let g = 0;
  let b = 0;
  let used = 0;
  for (let i = 0; i < n; i++) {
    if (sat[i] < top * 0.7) continue;
    r += d[i * 4];
    g += d[i * 4 + 1];
    b += d[i * 4 + 2];
    used++;
  }
  return rgbToHsv(r / used, g / used, b / used);
}

export interface Sample {
  target: Target;
  /** Hue tolerance that fits how much this object's own colour varies. */
  hueTol: number;
  /** Pixels the object covers, or null if it was too small to measure. */
  size: number | null;
  /** Colourfulness floor that keeps the object and drops the room, or null if not measured. */
  satMin: number | null;
}

const GROW = 70; // the object is measured this far around the click, in pixels

/**
 * Measures the object under a click. Starting from the clicked patch it spreads over the
 * touching pixels of the same colour, then reports their average colour, how much the hue
 * varies across them, and how many there are. An evenly coloured weight gets a tight match,
 * a patchy one a looser match, so nobody has to guess the tolerance.
 */
export function sampleObject(d: Uint8ClampedArray, W: number, H: number, fx: number, fy: number): Sample {
  const cx = Math.min(W - 5, Math.max(4, Math.round(fx)));
  const cy = Math.min(H - 5, Math.max(4, Math.round(fy)));
  const patch = new Uint8ClampedArray(81 * 4);
  for (let y = 0; y < 9; y++) {
    for (let x = 0; x < 9; x++) {
      const i = ((cy - 4 + y) * W + (cx - 4 + x)) * 4;
      patch.set(d.subarray(i, i + 4), (y * 9 + x) * 4);
    }
  }
  const seed = sampleColour(patch);
  const fallback: Sample = { target: seed, hueTol: 14, size: null, satMin: null };

  const x0 = Math.max(0, cx - GROW);
  const x1 = Math.min(W - 1, cx + GROW);
  const y0 = Math.max(0, cy - GROW);
  const y1 = Math.min(H - 1, cy + GROW);
  const bw = x1 - x0 + 1;
  const bh = y1 - y0 + 1;
  const hues = new Float32Array(bw * bh).fill(-1); // -1: not this colour
  const minSat = Math.max(0.2, seed.s * SAT_KEEP);
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const i = (y * W + x) * 4;
      const px = rgbToHsv(d[i], d[i + 1], d[i + 2]);
      if (px.v < 40 / 255 || px.s < minSat) continue;
      let dh = Math.abs(px.h - seed.h);
      if (dh > 180) dh = 360 - dh;
      if (dh <= 20) hues[(y - y0) * bw + (x - x0)] = px.h;
    }
  }

  // Spread outwards from the clicked patch over touching pixels of that colour.
  const seen = new Uint8Array(bw * bh);
  const stack: number[] = [];
  for (let y = cy - 4; y <= cy + 4; y++) {
    for (let x = cx - 4; x <= cx + 4; x++) {
      const k = (y - y0) * bw + (x - x0);
      if (hues[k] >= 0) {
        seen[k] = 1;
        stack.push(k);
      }
    }
  }
  let n = 0;
  let sumSin = 0;
  let sumCos = 0;
  let r = 0;
  let g = 0;
  let b = 0;
  const objSat = new Uint32Array(101); // how colourful the object's pixels are, in hundredths
  while (stack.length) {
    const k = stack.pop()!;
    const x = k % bw;
    const y = (k - x) / bw;
    const rad = (hues[k] * Math.PI) / 180;
    sumSin += Math.sin(rad);
    sumCos += Math.cos(rad);
    const i = ((y + y0) * W + (x + x0)) * 4;
    r += d[i];
    g += d[i + 1];
    b += d[i + 2];
    n++;
    seen[k] = 2; // part of the object, not just queued
    const mx = Math.max(d[i], d[i + 1], d[i + 2]);
    objSat[Math.round(((mx - Math.min(d[i], d[i + 1], d[i + 2])) / mx) * 100)]++;
    for (const [ox, oy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const xx = x + ox;
      const yy = y + oy;
      if (xx < 0 || yy < 0 || xx >= bw || yy >= bh) continue;
      const kk = yy * bw + xx;
      if (seen[kk] || hues[kk] < 0) continue;
      seen[kk] = 1;
      stack.push(kk);
    }
  }
  if (n < 30) return fallback;

  // Hue is an angle (red sits at both 0 and 360), so average it as one.
  let h = (Math.atan2(sumSin, sumCos) * 180) / Math.PI;
  if (h < 0) h += 360;
  const together = Math.min(1, Math.hypot(sumSin, sumCos) / n);
  const spread = (Math.sqrt(-2 * Math.log(Math.max(together, 1e-6))) * 180) / Math.PI;
  const mean = rgbToHsv(r / n, g / n, b / n);
  const hueTol = Math.min(20, Math.max(8, Math.round(2.5 * spread + 5)));

  // Fit the colourfulness floor to this room. Everything of this hue that is not the clicked
  // object is clutter (wallpaper, skin, a chair). Raise the floor from the usual share of the
  // weight's own colourfulness until the clutter left is under half the weight's size, but never
  // so high that the weight loses more than a fifth of its own pixels. If no floor does it
  // (a lookalike as colourful as the weight), keep the usual one: size and movement decide then.
  const roomSat = new Uint32Array(101);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (x >= x0 && x <= x1 && y >= y0 && y <= y1 && seen[(y - y0) * bw + (x - x0)] === 2) continue;
      const i = (y * W + x) * 4;
      const px = rgbToHsv(d[i], d[i + 1], d[i + 2]);
      if (px.v < 40 / 255) continue;
      let dh = Math.abs(px.h - h);
      if (dh > 180) dh = 360 - dh;
      if (dh <= hueTol) roomSat[Math.round(px.s * 100)]++;
    }
  }
  const usual = Math.round(Math.max(0.2, mean.s * SAT_KEEP) * 100);
  let below = 0;
  let cap = 0; // the floor that would cost the object a fifth of its pixels
  while (cap < 100 && below + objSat[cap] <= n * 0.2) below += objSat[cap++];
  let clutter = 0;
  for (let k = 100; k >= usual; k--) clutter += roomSat[k];
  let floor = usual;
  while (floor < cap && clutter > n * 0.5) clutter -= roomSat[floor++];
  if (clutter > n * 0.5) floor = usual;
  let size = 0;
  for (let k = floor; k <= 100; k++) size += objSat[k];

  return {
    target: { h, s: mean.s, v: mean.v },
    hueTol,
    size: size >= 30 ? size : n,
    satMin: floor / 100,
  };
}

const CELL = 8;
const CELL_ON = 3; // matching pixels a cell needs before it can join a patch
/**
 * A pixel must be at least this share as colourful as the weight was when clicked. Measured on
 * the real camera: pink wallpaper and skin share red's hue but sit at 0.2 to 0.4, the tape at 0.64.
 */
const SAT_KEEP = 0.7;
const SOLID = 5; // of a pixel's 8 neighbours, how many must match too. Speckle fails, a weight passes
/**
 * Still things are background. Each pixel counts up by 2 while it matches and down by 3 while it does
 * not, so one that matches more than 60 percent of the time climbs (a wall that flickers in and
 * out of the match still counts as still). Past STILL (about 1.5 s of matching without a break) it is ignored, so walls,
 * wallpaper and chairs drop out by themselves. A swinging weight never covers one pixel for more
 * than half the time, so it is never ignored. A weight hanging still is, until it swings again.
 */
const STILL = 90;
const STILL_MAX = 180;
/** A hue match is never tighter than this, clicked or built in: the camera's exposure shifts hue by this much. */
const MIN_HUE_TOL = 12;
/** A clicked object smaller than this is not a weight: the click is refused. */
export const MIN_SAMPLE = 60;
const CHANGED = 60; // red + green + blue change since the last frame that counts as movement
/** Share of a patch that must have changed since the last frame for it to count as moving. */
export const MOVING = 0.04;

// Scratch space, reused every frame.
let raw = new Uint8Array(0);
let cells = new Uint16Array(0);
let fresh = new Uint16Array(0);
let labels = new Int16Array(0);
let stack = new Int32Array(0);

interface Patch {
  id: number;
  n: number;
  moved: number;
  x: number;
  y: number;
  cx0: number;
  cy0: number;
  cx1: number;
  cy1: number;
}

/**
 * Marks matching pixels in `mask`, groups them into separate patches, and returns the centre of
 * the patch most likely to be the weight. A patch scores well for being the size the weight was
 * when it was clicked, for moving (the weight swings, the room does not), and for being near
 * `near`, where the weight was last seen. So a jumper, a face or a poster of the same colour
 * loses to the weight even when it is bigger.
 *
 * Only solid patches count: a matching pixel is kept when most of its neighbours match too, so
 * speckle from patterned wallpaper or camera noise never forms a patch.
 *
 * `last` is the previous camera frame's pixels: movement is a real change in the picture, not a
 * borderline pixel flickering in and out of the match. `hold` is how strongly to stay near
 * `near`, 0 to 1.
 */
export function findBlob(
  d: Uint8ClampedArray,
  W: number,
  H: number,
  s: TrackSettings,
  mask: Uint8Array,
  last: Uint8ClampedArray | null,
  near: { x: number; y: number } | null = null,
  hold = 0.75,
  stay: Uint8Array | null = null,
): Blob {
  mask.fill(0);
  const none: Blob = { found: false, x: 0, y: 0, count: 0, stray: 0, moving: 0 };
  const t = s.target;
  if (!t) return none;

  const cw = Math.ceil(W / CELL);
  const ch = Math.ceil(H / CELL);
  if (cells.length !== cw * ch) {
    cells = new Uint16Array(cw * ch);
    fresh = new Uint16Array(cw * ch);
    labels = new Int16Array(cw * ch);
    stack = new Int32Array(cw * ch);
  }
  if (raw.length !== W * H) raw = new Uint8Array(W * H);
  raw.fill(0);
  cells.fill(0);
  fresh.fill(0);
  labels.fill(0);
  const x0 = Math.max(0, Math.floor(s.zone.x0 * W));
  const x1 = Math.min(W, Math.ceil(s.zone.x1 * W));
  const y0 = Math.max(0, Math.floor(s.zone.y0 * H));
  const y1 = Math.min(H, Math.ceil(s.zone.y1 * H));
  const minSat = s.satMin ?? Math.max(0.2, t.s * SAT_KEEP);
  let total = 0;

  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const p = y * W + x;
      const i = p * 4;
      const r = d[i];
      const g = d[i + 1];
      const b = d[i + 2];
      const max = r > g ? (r > b ? r : b) : g > b ? g : b;
      let on = false;
      if (max >= 40) {
        // (darker than that is too dark to trust the hue)
        const min = r < g ? (r < b ? r : b) : g < b ? g : b;
        const delta = max - min;
        if (delta / max >= minSat) {
          let h: number;
          if (max === r) h = ((g - b) / delta) % 6;
          else if (max === g) h = (b - r) / delta + 2;
          else h = (r - g) / delta + 4;
          h *= 60;
          if (h < 0) h += 360;
          let dh = Math.abs(h - t.h);
          if (dh > 180) dh = 360 - dh;
          on = dh <= (s.hueTol < MIN_HUE_TOL ? MIN_HUE_TOL : s.hueTol);
        }
      }
      if (stay) {
        const k = stay[p];
        if (on) {
          if (k < STILL_MAX) stay[p] = k + 2;
          if (k >= STILL) on = false;
        } else if (k) stay[p] = k > 3 ? k - 3 : 0;
      }
      if (on) raw[p] = 1;
    }
  }

  // Keep the solid pixels, and note which of them changed since the last frame.
  for (let y = Math.max(y0, 1); y < Math.min(y1, H - 1); y++) {
    const row = Math.floor(y / CELL) * cw;
    for (let x = Math.max(x0, 1); x < Math.min(x1, W - 1); x++) {
      const p = y * W + x;
      if (!raw[p]) continue;
      const around =
        raw[p - W - 1] + raw[p - W] + raw[p - W + 1] + raw[p - 1] + raw[p + 1] + raw[p + W - 1] + raw[p + W] + raw[p + W + 1];
      if (around < SOLID) continue;
      mask[p] = 1;
      total++;
      const c = row + Math.floor(x / CELL);
      cells[c]++;
      if (last) {
        const i = p * 4;
        const dr = d[i] - last[i];
        const dg = d[i + 1] - last[i + 1];
        const db = d[i + 2] - last[i + 2];
        if ((dr < 0 ? -dr : dr) + (dg < 0 ? -dg : dg) + (db < 0 ? -db : db) > CHANGED) fresh[c]++;
      }
    }
  }
  none.stray = total;

  // Group touching cells into patches.
  const patches: Patch[] = [];
  for (let start = 0; start < cw * ch; start++) {
    if (cells[start] < CELL_ON || labels[start]) continue;
    const id = patches.length + 1;
    const p: Patch = { id, n: 0, moved: 0, x: 0, y: 0, cx0: cw, cy0: ch, cx1: 0, cy1: 0 };
    let top = 0;
    stack[top++] = start;
    labels[start] = id;
    while (top) {
      const c = stack[--top];
      const cx = c % cw;
      const cy = (c - cx) / cw;
      const k = cells[c];
      p.n += k;
      p.moved += fresh[c];
      p.x += k * (cx + 0.5) * CELL;
      p.y += k * (cy + 0.5) * CELL;
      if (cx < p.cx0) p.cx0 = cx;
      if (cx > p.cx1) p.cx1 = cx;
      if (cy < p.cy0) p.cy0 = cy;
      if (cy > p.cy1) p.cy1 = cy;
      for (let oy = -1; oy <= 1; oy++) {
        for (let ox = -1; ox <= 1; ox++) {
          const xx = cx + ox;
          const yy = cy + oy;
          if (xx < 0 || yy < 0 || xx >= cw || yy >= ch) continue;
          const cc = yy * cw + xx;
          if (cells[cc] < CELL_ON || labels[cc]) continue;
          labels[cc] = id;
          stack[top++] = cc;
        }
      }
    }
    p.x /= p.n;
    p.y /= p.n;
    patches.push(p);
  }

  // Pick the patch that looks most like the weight.
  const minPixels = s.size ? Math.max(30, s.size * 0.15) : s.minPixels;
  let best: Patch | null = null;
  let bestScore = 0;
  for (const p of patches) {
    if (p.n < minPixels) continue;
    let score: number;
    if (s.size) {
      const ratio = p.n / s.size;
      if (ratio > 6) continue; // far too big to be the weight
      // A moving weight blurs and loses pixels, so too small costs less than too big.
      score = ratio < 1 ? Math.sqrt(ratio) : 1 / ratio;
    } else {
      score = p.n; // size unknown (settings from before sizes were stored): biggest wins
    }
    // Only something moving can be picked up. Once it is being followed (`near`), it may pause
    // where it is, as a weight does at each end of its swing. So a face or a hand that happens
    // to be the right colour and size is not taken for the weight just by being there.
    const dist = near ? Math.hypot(p.x - near.x, p.y - near.y) : Infinity;
    if (p.moved / p.n < MOVING && dist > 40) continue;
    score *= 1 + Math.min(1, p.moved / p.n / 0.1);
    if (near) score *= 1 - hold + hold / (1 + (dist / 60) ** 2);
    if (score > bestScore) {
      bestScore = score;
      best = p;
    }
  }
  if (!best) return none;

  // Exact centre of that patch's pixels.
  let n = 0;
  let sumX = 0;
  let sumY = 0;
  const px1 = Math.min(W, (best.cx1 + 1) * CELL);
  const py1 = Math.min(H, (best.cy1 + 1) * CELL);
  for (let y = best.cy0 * CELL; y < py1; y++) {
    const row = Math.floor(y / CELL) * cw;
    for (let x = best.cx0 * CELL; x < px1; x++) {
      if (mask[y * W + x] && labels[row + Math.floor(x / CELL)] === best.id) {
        n++;
        sumX += x;
        sumY += y;
      }
    }
  }
  if (n === 0) return none;
  return { found: true, x: sumX / n + 0.5, y: sumY / n + 0.5, count: n, stray: total - n, moving: best.moved / best.n };
}
