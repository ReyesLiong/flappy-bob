import type { Tracker } from '../tracker/tracker';
import { ACCENT, HAND, INK, MONO, drawPaper } from './render';

type Ctx = CanvasRenderingContext2D;

// Where the camera preview was last drawn, so a click can be mapped back into the frame.
const view = { x: 0, y: 0, w: 1, h: 1 };
let overlay: HTMLCanvasElement | null = null;
let overlayData: ImageData | null = null;

const SLOT_NAME = ['left', 'right'];
const SLOT_RGB: [number, number, number][] = [
  [80, 255, 120],
  [255, 200, 60],
];
const SLOT_CSS = SLOT_RGB.map(([r, g, b]) => `rgb(${r}, ${g}, ${b})`);

export function drawCalibration(ctx: Ctx, w: number, h: number, tracker: Tracker, truth: [number, number] | null) {
  drawPaper(ctx, w, h, 0);
  const pad = h * 0.04;
  ctx.fillStyle = INK;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.font = `${Math.round(h * 0.06)}px ${HAND}`;
  ctx.fillText('Camera check', pad, pad * 0.7);

  view.w = Math.min(w * 0.58, ((h * 0.62) * tracker.W) / tracker.H);
  view.h = (view.w * tracker.H) / tracker.W;
  view.x = pad;
  view.y = h * 0.14;
  const small = Math.round(h * 0.028);

  ctx.fillStyle = '#222';
  ctx.fillRect(view.x, view.y, view.w, view.h);
  const s = view.w / tracker.W;

  if (tracker.running) {
    ctx.drawImage(tracker.frame, view.x, view.y, view.w, view.h);
    drawMasks(ctx, tracker);
    // The middle line: clicks to its left pick the left weight, to its right the right weight.
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(view.x + view.w / 2, view.y);
    ctx.lineTo(view.x + view.w / 2, view.y + view.h);
    ctx.stroke();
    ctx.font = `bold ${small}px ${MONO}`;
    ctx.textBaseline = 'top';
    for (const i of [0, 1] as const) {
      ctx.fillStyle = SLOT_CSS[i];
      ctx.textAlign = i === 0 ? 'left' : 'right';
      ctx.fillText(i === 0 ? 'LEFT WEIGHT' : 'RIGHT WEIGHT', view.x + (i === 0 ? small * 0.5 : view.w - small * 0.5), view.y + small * 0.4);
    }
    const hands = tracker.control === 'hands';
    for (const i of [0, 1] as const) {
      if (!tracker.settings[i].target) continue;
      const sw = tracker.swings[i];
      const blob = tracker.blobs[i];
      // The zone this colour is looked for in
      const z = tracker.settings[i].zone;
      const zx = view.x + z.x0 * view.w;
      const zw = (z.x1 - z.x0) * view.w;
      ctx.strokeStyle = SLOT_CSS[i];
      ctx.lineWidth = 1.5;
      ctx.setLineDash([3, 5]);
      ctx.strokeRect(zx + 1, view.y + 1, zw - 2, view.h - 2);
      ctx.setLineDash([]);
      ctx.lineWidth = 2;
      if (sw.amp > 0) {
        // Dead band and centre line: upright for a swinging weight, level for a flapping hand
        ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
        ctx.strokeStyle = '#fff';
        ctx.setLineDash([8, 6]);
        ctx.beginPath();
        if (hands) {
          ctx.fillRect(zx, view.y + (sw.centre - sw.band) * s, zw, sw.band * 2 * s);
          ctx.moveTo(zx, view.y + sw.centre * s);
          ctx.lineTo(zx + zw, view.y + sw.centre * s);
        } else {
          ctx.fillRect(view.x + (sw.centre - sw.band) * s, view.y, sw.band * 2 * s, view.h);
          ctx.moveTo(view.x + sw.centre * s, view.y);
          ctx.lineTo(view.x + sw.centre * s, view.y + view.h);
        }
        ctx.stroke();
        ctx.setLineDash([]);
      }
      if (blob.found) {
        const bx = view.x + blob.x * s;
        const by = view.y + blob.y * s;
        const flash = performance.now() - sw.lastFlapT < 120;
        ctx.strokeStyle = flash ? '#fff' : SLOT_CSS[i];
        ctx.lineWidth = flash ? 5 : 3;
        ctx.beginPath();
        ctx.arc(bx, by, 22 * s + 6, 0, Math.PI * 2);
        ctx.moveTo(bx - 34 * s, by);
        ctx.lineTo(bx + 34 * s, by);
        ctx.moveTo(bx, by - 34 * s);
        ctx.lineTo(bx, by + 34 * s);
        ctx.stroke();
      }
    }
  } else {
    ctx.fillStyle = '#eee';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `${Math.round(h * 0.03)}px ${MONO}`;
    const msg =
      tracker.status === 'starting'
        ? 'starting the camera (allow it in the browser)'
        : tracker.status === 'error'
          ? `camera failed: ${tracker.error}`
          : 'camera off';
    ctx.fillText(msg, view.x + view.w / 2, view.y + view.h / 2, view.w * 0.92);
    if (tracker.status === 'error') {
      ctx.fillText('press V for the synthetic test picture', view.x + view.w / 2, view.y + view.h / 2 + h * 0.05);
    }
  }
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3;
  ctx.strokeRect(view.x, view.y, view.w, view.h);

  // Readout column: one block per weight
  const rx = view.x + view.w + pad;
  let ry = view.y;
  const big = Math.round(h * 0.11);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  let dull = false;
  let stray = '';
  for (const i of [0, 1] as const) {
    const sw = tracker.swings[i];
    const blob = tracker.blobs[i];
    const t = tracker.settings[i].target;
    ctx.fillStyle = ACCENT;
    ctx.font = `bold ${big}px ${MONO}`;
    ctx.fillText(String(sw.flaps), rx, ry);
    if (t) {
      // Swatch of the chosen colour, beside the flap count
      const sx = w - pad - small * 4;
      ctx.fillStyle = `hsl(${t.h}, ${Math.round(t.s * 100)}%, 50%)`;
      ctx.fillRect(sx, ry + small, small * 4, small * 2.4);
      ctx.strokeRect(sx, ry + small, small * 4, small * 2.4);
      if (t.s < 0.35) dull = true;
      if (blob.stray > Math.max(60, blob.count * 0.5)) stray = SLOT_NAME[i];
    }
    ry += big * 1.02;
    ctx.fillStyle = INK;
    ctx.font = `${small}px ${MONO}`;
    const lines = [
      `${SLOT_NAME[i]} weight flaps${truth === null ? '' : `   (true: ${truth[i]})`}`,
      t
        ? `${sw.flapsPerSec.toFixed(2)} flaps/s   swing ${sw.amp.toFixed(0)} px`
        : `click it in the ${SLOT_NAME[i]} half`,
      t ? `${blob.found ? `seen, ${blob.count} px${blob.moving > 0.04 ? ', moving' : ''}` : 'still or hidden'}   hue ${t.h.toFixed(0)} +-${tracker.settings[i].hueTol}${tracker.settings[i].satMin === null ? '' : `  sat ${Math.round(tracker.settings[i].satMin! * 100)}+`}` : '',
    ];
    for (const line of lines) {
      ctx.fillText(line, rx, ry, w - rx - pad * 0.5);
      ry += small * 1.45;
    }
    ry += small * 0.4;
  }
  ctx.fillStyle = INK;
  for (const line of [
    `watching   ${tracker.control === 'hands' ? 'hands flapping up and down' : 'weights swinging'}`,
    `picture    ${tracker.status}, ${tracker.fps.toFixed(0)} fps`,
  ]) {
    ctx.fillText(line, rx, ry, w - rx - pad * 0.5);
    ry += small * 1.45;
  }
  ctx.fillStyle = ACCENT;
  if (dull) {
    ctx.fillText('a colour is dull: wrap that weight', rx, ry);
    ctx.fillText('in something brighter', rx, ry + small * 1.45);
    ry += small * 3.1;
  }
  if (tracker.note && performance.now() - tracker.noteAt < 5000) {
    ctx.fillText(tracker.note, rx, ry, w - rx - pad * 0.5);
    ry += small * 1.6;
  }
  if (stray) {
    ctx.fillText(`something else in view matches the`, rx, ry);
    ctx.fillText(`${stray} colour: move it or press [`, rx, ry + small * 1.45);
  }
  // Help, under the preview
  ctx.fillStyle = INK;
  let hy = view.y + view.h + small;
  const help = [
    'Both weights are green, told apart by side: keep each in its own half. If one is missed, hold it still and click it.',
    '[ and ] tighten or loosen the match.   Backspace goes back to the built-in colours.   H: weights or hands.',
    'V switches to a synthetic test picture (W/S and arrows up/down pull its strings).   C or Esc goes back.',
  ];
  for (const line of help) {
    ctx.fillText(line, view.x, hy, w - view.x * 2);
    hy += small * 1.45;
  }
}

function drawMasks(ctx: Ctx, tracker: Tracker) {
  if (!overlay) {
    overlay = document.createElement('canvas');
    overlay.width = tracker.W;
    overlay.height = tracker.H;
    overlayData = new ImageData(tracker.W, tracker.H);
  }
  const d = overlayData!.data;
  const on = [tracker.settings[0].target !== null, tracker.settings[1].target !== null];
  const n = tracker.W * tracker.H;
  for (let i = 0; i < n; i++) {
    const j = i * 4;
    const slot = on[0] && tracker.masks[0][i] ? 0 : on[1] && tracker.masks[1][i] ? 1 : -1;
    if (slot >= 0) {
      d[j] = SLOT_RGB[slot][0];
      d[j + 1] = SLOT_RGB[slot][1];
      d[j + 2] = SLOT_RGB[slot][2];
      d[j + 3] = 170;
    } else {
      d[j + 3] = 0;
    }
  }
  overlay.getContext('2d')!.putImageData(overlayData!, 0, 0);
  ctx.drawImage(overlay, view.x, view.y, view.w, view.h);
}

/** Map a click on the page to a pixel in the tracker frame, or null if it missed the preview. */
export function previewPoint(px: number, py: number, tracker: Tracker): { x: number; y: number } | null {
  const fx = ((px - view.x) / view.w) * tracker.W;
  const fy = ((py - view.y) / view.h) * tracker.H;
  if (fx < 0 || fy < 0 || fx >= tracker.W || fy >= tracker.H) return null;
  return { x: fx, y: fy };
}
