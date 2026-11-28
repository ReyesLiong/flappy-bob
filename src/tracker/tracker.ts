import type { InputBus, Wing } from '../input/bus';
import { averageColour, defaultSettings, findBlob, type Blob, type TrackSettings } from './colour';
import { SwingDetector } from './swing';
import { SyntheticCamera } from './synthetic';

const W = 640;
const H = 360;
const STORE = 'flappybob.tracker.v1';
const CAMERA_FLAG = 'flappybob.camera';

export type TrackerStatus = 'off' | 'starting' | 'camera' | 'synthetic' | 'error';

/** Camera frames in, weight position and flap events out. One weight for now. */
export class Tracker {
  readonly W = W;
  readonly H = H;
  frame = document.createElement('canvas');
  mask = new Uint8Array(W * H);
  settings: TrackSettings = load();
  status: TrackerStatus = 'off';
  error = '';
  blob: Blob = { found: false, x: 0, y: 0, count: 0 };
  swing = new SwingDetector();
  synth = new SyntheticCamera();
  fps = 0;

  private ctx: CanvasRenderingContext2D;
  private video: HTMLVideoElement | null = null;
  private lastVideoTime = -1;
  private lastFrameAt = 0;
  private lostAt = 0;

  constructor(
    private bus: InputBus,
    private index: 0 | 1 = 0,
    private wing: Wing = 'left',
  ) {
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
      this.swing.reset();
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
      this.swing.reset();
    }
  }

  /** Call once per animation frame. pull is only used by the synthetic camera. */
  update(now: number, dt: number, pull: number) {
    if (!this.running) return;
    if (this.status === 'synthetic') {
      this.synth.update(dt, pull);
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

    const b = this.bus.bobs[this.index];
    b.source = 'tracker';
    b.lengthCm = null;
    if (!this.settings.target) {
      this.blob.found = false;
      b.active = false;
      return;
    }
    const img = this.ctx.getImageData(0, 0, W, H);
    this.blob = findBlob(img.data, W, H, this.settings, this.mask);
    if (this.blob.found) {
      this.lostAt = 0;
      if (this.swing.update(this.blob.x, now)) this.bus.flap(this.wing, 'tracker');
    } else {
      // Hidden or held: send nothing. Forget the swing if it stays gone.
      if (!this.lostAt) this.lostAt = now;
      if (now - this.lostAt > 400) this.swing.reset();
    }
    b.active = this.blob.found;
    b.swing = this.swing.norm;
    b.flapsPerSec = this.swing.flapsPerSec;
  }

  /** Click to sample: fx, fy are pixels in the mirrored 640 by 360 frame. */
  sampleAt(fx: number, fy: number) {
    const x = Math.min(W - 9, Math.max(0, Math.round(fx) - 4));
    const y = Math.min(H - 9, Math.max(0, Math.round(fy) - 4));
    this.settings.target = averageColour(this.ctx.getImageData(x, y, 9, 9).data);
    this.swing.reset();
    this.swing.flaps = 0;
    this.save();
  }

  adjustTolerance(delta: number) {
    this.settings.hueTol = Math.min(60, Math.max(4, this.settings.hueTol + delta));
    this.save();
  }

  /** Stops writing to the bus when the tracker is turned off. */
  release() {
    const b = this.bus.bobs[this.index];
    if (b.source === 'tracker') b.active = false;
  }

  private save() {
    localStorage.setItem(STORE, JSON.stringify(this.settings));
  }
}

function load(): TrackSettings {
  try {
    const raw = localStorage.getItem(STORE);
    if (raw) return { ...defaultSettings(), ...JSON.parse(raw) };
  } catch {
    // fall through to defaults
  }
  return defaultSettings();
}
