import type { Tracker } from '../tracker/tracker';
import { ACCENT, HAND, INK, MONO, drawPaper } from './render';

type Ctx = CanvasRenderingContext2D;

// Where the camera preview was last drawn, so a click can be mapped back into the frame.
const view = { x: 0, y: 0, w: 1, h: 1 };
let overlay: HTMLCanvasElement | null = null;
let overlayData: ImageData | null = null;

export function drawCalibration(ctx: Ctx, w: number, h: number, tracker: Tracker, truth: number | null) {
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

  ctx.fillStyle = '#222';
  ctx.fillRect(view.x, view.y, view.w, view.h);
  const s = view.w / tracker.W;

  if (tracker.running) {
    ctx.drawImage(tracker.frame, view.x, view.y, view.w, view.h);
    if (tracker.settings.target) {
      drawMask(ctx, tracker);
      const sw = tracker.swing;
      ctx.lineWidth = 2;
      if (sw.amp > 0) {
        // Dead band and centre line
        ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
        ctx.fillRect(view.x + (sw.centre - sw.band) * s, view.y, sw.band * 2 * s, view.h);
        ctx.strokeStyle = '#fff';
        ctx.setLineDash([8, 6]);
        ctx.beginPath();
        ctx.moveTo(view.x + sw.centre * s, view.y);
        ctx.lineTo(view.x + sw.centre * s, view.y + view.h);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      if (tracker.blob.found) {
        const bx = view.x + tracker.blob.x * s;
        const by = view.y + tracker.blob.y * s;
        const flash = performance.now() - sw.lastFlapT < 120;
        ctx.strokeStyle = flash ? '#fff' : '#00e5ff';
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

  // Readout column
  const rx = view.x + view.w + pad;
  let ry = view.y;
  const big = Math.round(h * 0.15);
  const small = Math.round(h * 0.028);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = ACCENT;
  ctx.font = `bold ${big}px ${MONO}`;
  ctx.fillText(String(tracker.swing.flaps), rx, ry);
  ry += big * 1.02;
  ctx.fillStyle = INK;
  ctx.font = `${small}px ${MONO}`;
  const t = tracker.settings.target;
  const lines = [
    'flaps counted',
    truth === null ? '' : `true crossings: ${truth}`,
    '',
    `tempo      ${tracker.swing.flapsPerSec.toFixed(2)} flaps/s`,
    `swing      ${tracker.swing.amp.toFixed(1)} px each side`,
    `weight     ${tracker.blob.found ? `${tracker.blob.count} px, height ${tracker.blob.y.toFixed(0)}` : 'not seen'}`,
    `tolerance  ${tracker.settings.hueTol} degrees of hue`,
    `picture    ${tracker.status}, ${tracker.fps.toFixed(0)} fps`,
    `colour     ${t ? `hue ${t.h.toFixed(0)}, sat ${t.s.toFixed(2)}` : 'not chosen yet'}`,
  ];
  for (const line of lines) {
    ctx.fillText(line, rx, ry);
    ry += small * 1.45;
  }
  if (t) {
    ctx.fillStyle = `hsl(${t.h}, ${Math.round(t.s * 100)}%, 50%)`;
    // Swatch of the chosen colour, beside the flap count
    const sx = w - pad - small * 4;
    ctx.fillRect(sx, view.y + small, small * 4, small * 2.4);
    ctx.strokeRect(sx, view.y + small, small * 4, small * 2.4);
    if (t.s < 0.35) {
      ctx.fillStyle = ACCENT;
      ctx.fillText('that colour is dull: wrap the weight', rx, ry);
      ctx.fillText('in something brighter', rx, ry + small * 1.45);
      ry += small * 3.2;
    }
  }
  // Help, under the preview
  ctx.fillStyle = INK;
  let hy = view.y + view.h + small;
  const help = [
    'Click the weight to pick its colour.   [ and ] tighten or loosen the match.',
    'V switches to a synthetic test picture (arrows up/down pull its string).   C or Esc goes back.',
  ];
  for (const line of help) {
    ctx.fillText(line, view.x, hy, w - view.x * 2);
    hy += small * 1.45;
  }
}

function drawMask(ctx: Ctx, tracker: Tracker) {
  if (!overlay) {
    overlay = document.createElement('canvas');
    overlay.width = tracker.W;
    overlay.height = tracker.H;
    overlayData = new ImageData(tracker.W, tracker.H);
  }
  const d = overlayData!.data;
  const m = tracker.mask;
  for (let i = 0; i < m.length; i++) {
    const j = i * 4;
    if (m[i]) {
      d[j] = 0;
      d[j + 1] = 229;
      d[j + 2] = 255;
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
