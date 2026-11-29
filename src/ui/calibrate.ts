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

/** The camera step of the start flow: which weights have been found, and how close the handover is. */
export interface SetupFlow {
  ok: [boolean, boolean];
  /** 0 until both are found, then 0 to 1 as the handover to the demo counts down. */
  go: number;
}
/** Where the continue box was last drawn, so a click can press it. */
export const flowBox = { x: 0, y: 0, w: 0, h: 0 };

export function drawCalibration(ctx: Ctx, w: number, h: number, tracker: Tracker, _truth: [number, number] | null, flow: SetupFlow | null = null) {
  drawPaper(ctx, w, h, 0);
  const pad = h * 0.04;
  ctx.fillStyle = INK;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.font = `${Math.round(h * 0.06)}px ${HAND}`;
  ctx.fillText(flow ? 'Step 1: find the weights' : 'Camera check', pad, pad * 0.7);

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
    // On the picture: what each weight matched, and a ring that flashes white on every flap.
    for (const i of [0, 1] as const) {
      if (!tracker.settings[i].target) continue;
      const sw = tracker.swings[i];
      const blob = tracker.blobs[i];
      if (blob.found) {
        const bx = view.x + blob.x * s;
        const by = view.y + blob.y * s;
        const flash = performance.now() - sw.lastFlapT < 120;
        ctx.strokeStyle = flash ? '#fff' : SLOT_CSS[i];
        ctx.lineWidth = flash ? 5 : 3;
        ctx.beginPath();
        ctx.arc(bx, by, 22 * s + 6, 0, Math.PI * 2);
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

  // Readout column: one big flaps-per-second number per weight, and one line on what to do.
  const rx = view.x + view.w + pad;
  const maxW = w - rx - pad * 0.5;
  let ry = view.y;
  const big = Math.round(h * 0.13);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  let stray = '';
  for (const i of [0, 1] as const) {
    const sw = tracker.swings[i];
    const blob = tracker.blobs[i];
    const t = tracker.settings[i].target;
    if (t && blob.stray > Math.max(60, blob.count * 0.5)) stray = SLOT_NAME[i];
    ctx.fillStyle = INK;
    ctx.font = `bold ${small}px ${MONO}`;
    ctx.fillText(`${SLOT_NAME[i].toUpperCase()} WEIGHT`, rx, ry);
    ry += small * 1.3;
    ctx.fillStyle = ACCENT;
    ctx.font = `bold ${big}px ${MONO}`;
    const num = sw.flapsPerSec.toFixed(1);
    ctx.fillText(num, rx, ry);
    const nw = ctx.measureText(num).width;
    ctx.fillStyle = INK;
    ctx.font = `${small}px ${MONO}`;
    ctx.fillText('flaps/s', rx + nw + small * 0.5, ry + big * 0.55);
    ry += big * 1.02;
    const status = flow?.ok[i] ? 'FOUND' : !t ? `click it in the ${SLOT_NAME[i]} half` : blob.found ? 'tracking' : 'not seen: swing it';
    if (flow?.ok[i]) ctx.fillStyle = '#1f8a3b';
    ctx.fillText(status, rx, ry, maxW);
    ry += small * 2.2;
  }
  // Only the warnings that need action.
  ctx.fillStyle = ACCENT;
  ctx.font = `${small}px ${MONO}`;
  const warn: string[] = [];
  if (tracker.control === 'hands') warn.push('watching hands (H for weights)');
  if (tracker.running && tracker.fps < 20) warn.push(`too dark: ${tracker.fps.toFixed(0)} fps`);
  if (stray) warn.push(`something else matches the ${stray} weight`);
  if (tracker.note && performance.now() - tracker.noteAt < 5000) warn.push(tracker.note);
  for (const line of warn) {
    ctx.fillText(line, rx, ry, maxW);
    ry += small * 1.45;
  }
  // The start flow's signal: a box that turns green when both weights have been found.
  flowBox.w = 0;
  if (flow) {
    const all = flow.ok[0] && flow.ok[1];
    const bx = rx;
    const bw = Math.min(maxW, h * 0.62);
    const bh = small * 4.4;
    const by = Math.max(ry + small * 0.5, view.y + view.h - bh);
    Object.assign(flowBox, { x: bx, y: by, w: bw, h: bh });
    ctx.fillStyle = all ? '#1f8a3b' : '#fff';
    ctx.fillRect(bx, by, bw, bh);
    if (all) {
      ctx.fillStyle = '#35c24a';
      ctx.fillRect(bx, by, bw * Math.min(1, flow.go), bh);
    }
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3;
    ctx.strokeRect(bx, by, bw, bh);
    ctx.fillStyle = all ? '#fff' : INK;
    ctx.font = `bold ${Math.round(small * 1.25)}px ${MONO}`;
    ctx.fillText(all ? 'BOTH WEIGHTS FOUND' : 'SWING BOTH WEIGHTS', bx + small * 0.7, by + small * 0.7, bw - small * 1.4);
    ctx.font = `${small}px ${MONO}`;
    ctx.fillText(all ? 'starting the demo...' : `found ${Number(flow.ok[0]) + Number(flow.ok[1])} of 2.  Click here to skip.`, bx + small * 0.7, by + small * 2.6, bw - small * 1.4);
  }
  // Help, under the preview: one line.
  ctx.fillStyle = INK;
  ctx.font = `${small}px ${MONO}`;
  ctx.fillText('Keep each weight in its own half. Missed? Hold it still and click it.   H: hands   Esc: back', view.x, view.y + view.h + small, w - view.x * 2);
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
