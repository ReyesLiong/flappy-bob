import type { InputBus, Wing } from '../input/bus';

import { averageColour, defaultSettings, findBlob, type Blob, type TrackSettings } from './colour';
import { SwingDetector } from './swing';
import { SyntheticCamera } from './synthetic';

const W = 640;
const H = 360;
const STORE = 'flappybob.tracker.v2';
const OLD_STORE = 'flappybob.tracker.v1';
const WINGS: [Wing, Wing] = ['left', 'right'];
const noBlob = (): Blob => ({ found: false, x: 0, y: 0, count: 0 });
const CAMERA_FLAG = 'flappybob.camera';

export type TrackerStatus = 'off' | 'starting' | 'camera' | 'synthetic' | 'error';

/**
 * Camera frames in, weight positions and flap events out.
 * Two weights, told apart by colour: slot 0 is the left wing, slot 1 the right wing.
 */
export class Tracker {
  readonly W = W;
  readonly H = H;
  frame = document.createElement('canvas');
  masks: [Uint8Array, Uint8Array] = [new Uint8Array(W * H), new Uint8Array(W * H)];
  settings: [TrackSettings, TrackSettings] = load();
  status: TrackerStatus = 'off';
  error = '';
  blobs: [Blob, Blob] = [noBlob(), noBlob()];
  swings: [SwingDetector, SwingDetector] = [new SwingDetector(), new SwingDetector()];
  synth = new SyntheticCamera();
  fps = 0;

  private ctx: CanvasRenderingContext2D;
  private video: HTMLVideoElement | null = null;
  private lastVideoTime = -1;
  private lastFrameAt = 0;
  private lostAt: [number, number] = [0, 0];

  constructor(private bus: InputBus) {
    this.frame.width = W;
    this.frame.height = H;
    this.ctx = this.frame.getContext('2d', { willReadFrequently: true })!;
  }

  get running() {
    return this.status === 'camera' || this.status === 'synthetic';
  }

  /** True if the camera was on when the page was last used. */
  static wantsCamera() {
    return localStorage.getItem(CAMERA_FLAG) === '1';
  }

  async startCamera() {
    if (this.status === 'camera' || this.status === 'starting') return;
    this.status = 'starting';
    this.error = '';
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: {
          facingMode: 'user',
          width: { ideal: 1280 },
          height: { ideal: 720 },
          frameRate: { ideal: 60 },
        },
      });
      const v = document.createElement('video');
      v.muted = true;
      v.playsInline = true;
      v.srcObject = stream;
      await v.play();
      if (this.status !== 'starting') {
        // The synthetic picture was chosen while the camera prompt was open.
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      this.video = v;
      this.status = 'camera';
      this.resetSwings();
      localStorage.setItem(CAMERA_FLAG, '1');
    } catch (err) {
      if (this.status !== 'starting') return;
      this.status = 'error';
      this.error = err instanceof Error ? `${err.name}: ${err.message}` : String(err);
      localStorage.removeItem(CAMERA_FLAG);
    }
  }

  stopCamera() {
    const stream = this.video?.srcObject as MediaStream | null;
    stream?.getTracks().forEach((t) => t.stop());
    this.video = null;
  }

  toggleSynthetic() {
    if (this.status === 'synthetic') {
      this.status = 'off';
      this.release();
      void this.startCamera();
    } else {
      this.stopCamera();
      this.status = 'synthetic';
      this.resetSwings();
    }
  }

  /** Call once per animation frame. The pulls are only used by the synthetic camera. */
  update(now: number, dt: number, pullLeft: number, pullRight: number) {
    if (!this.running) return;
    if (this.status === 'synthetic') {
      this.synth.update(dt, pullLeft, pullRight);
      this.synth.draw(this.ctx, W, H);
    } else {
      const v = this.video;
      if (!v || v.readyState < 2 || v.currentTime === this.lastVideoTime) return;
      this.lastVideoTime = v.currentTime;
      // Crop to 16:9 and mirror like a selfie view, so the player's left is on the left.
      const vw = v.videoWidth;
      const vh = v.videoHeight;
      const sh = Math.min(vh, (vw * H) / W);
      const sw = (sh * W) / H;
      this.ctx.save();
      this.ctx.translate(W, 0);
      this.ctx.scale(-1, 1);
      this.ctx.drawImage(v, (vw - sw) / 2, (vh - sh) / 2, sw, sh, 0, 0, W, H);
      this.ctx.restore();
    }
    if (this.lastFrameAt) {
      const inst = 1000 / Math.max(1, now - this.lastFrameAt);
      this.fps = this.fps ? this.fps * 0.9 + inst * 0.1 : inst;
    }
    this.lastFrameAt = now;

    let img: ImageData | null = null;
    for (const i of [0, 1] as const) {
      const b = this.bus.bobs[i];
      const settings = this.settings[i];
      if (!settings.target) {
        // Not chosen yet: leave this slot to the other input sources.
        this.blobs[i].found = false;
        if (b.source === 'tracker') b.active = false;
        continue;
      }
      img ??= this.ctx.getImageData(0, 0, W, H);
      const blob = findBlob(img.data, W, H, settings, this.masks[i]);
      this.blobs[i] = blob;
      const swing = this.swings[i];
      if (blob.found) {
        this.lostAt[i] = 0;
        if (swing.update(blob.x, now)) this.bus.flap(WINGS[i], 'tracker');
      } else {
        // Hidden or held: send nothing. Forget the swing if it stays gone.
        if (!this.lostAt[i]) this.lostAt[i] = now;
        if (now - this.lostAt[i] > 400) swing.reset();
      }
      b.source = 'tracker';
      b.lengthCm = null;
      b.active = blob.found;
      b.swing = swing.norm;
      b.flapsPerSec = swing.flapsPerSec;
    }
  }

  /**
   * Click to sample: fx, fy are pixels in the mirrored 640 by 360 frame.
   * A click in the left half picks the left weight's colour, the right half the right weight's.
   */
  sampleAt(fx: number, fy: number) {
    const i = fx < W / 2 ? 0 : 1;
    const x = Math.min(W - 9, Math.max(0, Math.round(fx) - 4));
    const y = Math.min(H - 9, Math.max(0, Math.round(fy) - 4));
    this.settings[i].target = averageColour(this.ctx.getImageData(x, y, 9, 9).data);
    this.swings[i].reset();
    this.swings[i].flaps = 0;
    this.save();
  }

  /** Forget both colours. */
  clearTargets() {
    for (const i of [0, 1] as const) {
      this.settings[i].target = null;
      this.swings[i].reset();
      this.swings[i].flaps = 0;
    }
    this.save();
  }

  adjustTolerance(delta: number) {
    for (const s of this.settings) s.hueTol = Math.min(60, Math.max(4, s.hueTol + delta));
    this.save();
  }

  /** Stops writing to the bus when the tracker is turned off. */
  release() {
    for (const b of this.bus.bobs) if (b.source === 'tracker') b.active = false;
  }

  private resetSwings() {
    for (const s of this.swings) s.reset();
  }

  private save() {
    localStorage.setItem(STORE, JSON.stringify(this.settings));
  }
}

function load(): [TrackSettings, TrackSettings] {
  const out: [TrackSettings, TrackSettings] = [defaultSettings(), defaultSettings()];
  try {
    const raw = localStorage.getItem(STORE);
    if (raw) {
      const saved = JSON.parse(raw);
      for (const i of [0, 1] as const) out[i] = { ...out[i], ...saved[i] };
      return out;
    }
    // Settings from the one weight version become the left weight.
    const old = localStorage.getItem(OLD_STORE);
    if (old) out[0] = { ...out[0], ...JSON.parse(old) };
  } catch {
    // fall through to defaults
  }
  return out;
}
