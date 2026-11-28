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
}

export interface Blob {
  found: boolean;
  x: number;
  y: number;
  count: number;
  /** Matching pixels elsewhere in the zone. A big number means the background has this colour too. */
  stray: number;
}

export const defaultSettings = (): TrackSettings => ({
  target: null,
  hueTol: 14,
  satTol: 0.3,
  minPixels: 80,
  zone: { x0: 0, y0: 0, x1: 1, y1: 1 },
  homeX: null,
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

const CELL = 16;

/**
 * Marks matching pixels in `mask`, then returns the centre of the densest patch.
 * Scattered matches elsewhere (clothes, the hall) are ignored unless they are denser
 * than the weight itself.
 */
export function findBlob(
  d: Uint8ClampedArray,
  W: number,
  H: number,
  s: TrackSettings,
  mask: Uint8Array,
): Blob {
  mask.fill(0);
  const none: Blob = { found: false, x: 0, y: 0, count: 0, stray: 0 };
  const t = s.target;
  if (!t) return none;

  const cw = Math.ceil(W / CELL);
  const ch = Math.ceil(H / CELL);
  const cells = new Uint16Array(cw * ch);
  const x0 = Math.max(0, Math.floor(s.zone.x0 * W));
  const x1 = Math.min(W, Math.ceil(s.zone.x1 * W));
  const y0 = Math.max(0, Math.floor(s.zone.y0 * H));
  const y1 = Math.min(H, Math.ceil(s.zone.y1 * H));
  const minSat = Math.max(0.2, t.s - s.satTol);
  const maxSat = t.s + s.satTol;
  let total = 0;

  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const i = (y * W + x) * 4;
      const r = d[i];
      const g = d[i + 1];
      const b = d[i + 2];
      const max = r > g ? (r > b ? r : b) : g > b ? g : b;
      if (max < 40) continue; // too dark to trust the hue
      const min = r < g ? (r < b ? r : b) : g < b ? g : b;
      const delta = max - min;
      const sat = delta / max;
      if (sat < minSat || sat > maxSat) continue;
      let h: number;
      if (max === r) h = ((g - b) / delta) % 6;
      else if (max === g) h = (b - r) / delta + 2;
      else h = (r - g) / delta + 4;
      h *= 60;
      if (h < 0) h += 360;
      let dh = Math.abs(h - t.h);
      if (dh > 180) dh = 360 - dh;
      if (dh > s.hueTol) continue;
      mask[y * W + x] = 1;
      total++;
      cells[(y >> 4) * cw + (x >> 4)]++;
    }
  }

  // Densest 3 by 3 block of cells.
  let best = 0;
  let bestCx = 0;
  let bestCy = 0;
  for (let cy = 0; cy < ch; cy++) {
    for (let cx = 0; cx < cw; cx++) {
      if (!cells[cy * cw + cx]) continue;
      let sum = 0;
      let sx = 0;
      let sy = 0;
      for (let oy = -1; oy <= 1; oy++) {
        for (let ox = -1; ox <= 1; ox++) {
          const xx = cx + ox;
          const yy = cy + oy;
          if (xx < 0 || yy < 0 || xx >= cw || yy >= ch) continue;
          const c = cells[yy * cw + xx];
          sum += c;
          sx += c * (xx + 0.5) * CELL;
          sy += c * (yy + 0.5) * CELL;
        }
      }
      if (sum > best) {
        best = sum;
        bestCx = sx / sum;
        bestCy = sy / sum;
      }
    }
  }
  none.stray = total;
  if (best < s.minPixels) return none;

  // Exact centre of the matching pixels around that block.
  const rad = Math.min(120, Math.max(24, Math.sqrt(best) * 1.5));
  const wx0 = Math.max(x0, Math.floor(bestCx - rad));
  const wx1 = Math.min(x1, Math.ceil(bestCx + rad));
  const wy0 = Math.max(y0, Math.floor(bestCy - rad));
  const wy1 = Math.min(y1, Math.ceil(bestCy + rad));
  let n = 0;
  let sumX = 0;
  let sumY = 0;
  for (let y = wy0; y < wy1; y++) {
    for (let x = wx0; x < wx1; x++) {
      if (mask[y * W + x]) {
        n++;
        sumX += x;
        sumY += y;
      }
    }
  }
  if (n < s.minPixels) return none;
  return { found: true, x: sumX / n + 0.5, y: sumY / n + 0.5, count: n, stray: total - n };
}
