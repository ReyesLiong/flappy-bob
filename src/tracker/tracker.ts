import type { InputBus, Wing } from '../input/bus';

import { MIN_SAMPLE, MOVING, defaultSettings, findBlob, sampleObject, type Blob, type TrackSettings } from './colour';
import { SwingDetector } from './swing';
import { SyntheticCamera } from './synthetic';

const W = 640;
const H = 360;
const STORE = 'flappybob.tracker.v4'; // v4: both weights green, older saves are dropped
const CONTROL = 'flappybob.control';
const WINGS: [Wing, Wing] = ['left', 'right'];
const noBlob = (): Blob => ({ found: false, x: 0, y: 0, count: 0, stray: 0, moving: 0 });
const JUMP_PX = 150; // further than a weight can travel in one frame
const BAND = 0.2; // a swinging weight is only looked for this far either side of where it was clicked

export type Control = 'weights' | 'hands';
const CAMERA_FLAG = 'flappybob.camera';

export type TrackerStatus = 'off' | 'starting' | 'camera' | 'synthetic' | 'error';

/**
 * Camera frames in, weight positions and flap events out.
 * Two green weights, told apart by side: slot 0 is the left wing (left half of the picture),
 * slot 1 the right wing (right half).
 */
export class Tracker {
  readonly W = W;
  readonly H = H;
  frame = document.createElement('canvas');
  masks: [Uint8Array, Uint8Array] = [new Uint8Array(W * H), new Uint8Array(W * H)];
  /** The previous camera frame, so a patch that moves can be told from one that does not. */
  private lastImage = new Uint8ClampedArray(W * H * 4);
  private haveLast = false;
  private lastSum = 0;
  /** Per pixel, how long it has matched each colour without a break. Long means background. */
  private stay: [Uint8Array, Uint8Array] = [new Uint8Array(W * H), new Uint8Array(W * H)];
  /** A message for the camera check, and when it was set. */
  note = '';
  noteAt = 0;
  /** When each followed patch last moved. One that sits still for 1.5 s is let go. */
  private movedAt: [number, number] = [0, 0];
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
  private lastGood: [{ x: number; y: number } | null, { x: number; y: number } | null] = [null, null];
  private jumps: [number, number] = [0, 0];
  /** Swinging weights are read sideways. Flapping hands are read up and down. */
  control: Control = localStorage.getItem(CONTROL) === 'hands' ? 'hands' : 'weights';

  constructor(private bus: InputBus) {
    this.frame.width = W;
    this.frame.height = H;
    this.ctx = this.frame.getContext('2d', { willReadFrequently: true })!;
    this.applyControl();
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

  /** The title's camera button: off for good, until it is turned on again. */
  turnOff() {
    this.stopCamera();
    this.status = 'off';
    this.release();
    localStorage.removeItem(CAMERA_FLAG);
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
    const img = this.ctx.getImageData(0, 0, W, H);
    if (this.status === 'camera') {
      // The page draws 60 times a second but the camera sends 30 pictures or fewer, so the same
      // picture often arrives twice. Reading it twice hides movement and lets one wild reading
      // count as two, so a repeat is skipped. Camera noise means two real pictures never match.
      const d = img.data;
      let sum = 0;
      for (let k = 0; k < d.length; k += 148) sum = (Math.imul(sum, 31) + d[k] + d[k + 1] * 3 + d[k + 2] * 7) | 0;
      if (sum === this.lastSum) return;
      this.lastSum = sum;
    }
    if (this.lastFrameAt) {
      const inst = 1000 / Math.max(1, now - this.lastFrameAt);
      this.fps = this.fps ? this.fps * 0.9 + inst * 0.1 : inst;
    }
    this.lastFrameAt = now;

    const last = this.haveLast ? this.lastImage : null;
    for (const i of [0, 1] as const) {
      const b = this.bus.bobs[i];
      const settings = this.settings[i];
      if (!settings.target) {
        // Not chosen yet: leave this slot to the other input sources.
        this.blobs[i].found = false;
        if (b.source === 'tracker') b.active = false;
        continue;
      }
      const swing = this.swings[i];
      // While the weight is swinging, stay close to it. While it hangs still, loosen the hold,
      // so a weight that starts moving somewhere else can take over from a still lookalike.
      const hold = swing.amp >= swing.minAmp ? 0.75 : 0.4;
      const blob = findBlob(img.data, W, H, settings, this.masks[i], last, this.lastGood[i], hold, this.stay[i]);
      // A sudden leap across the picture is far more likely to be something else of the same
      // colour than the weight. Ignore it unless it stays there.
      const was = this.lastGood[i];
      if (blob.found && was && Math.hypot(blob.x - was.x, blob.y - was.y) > JUMP_PX && ++this.jumps[i] < 4) {
        blob.found = false;
      } else if (blob.found) {
        this.jumps[i] = 0;
        this.lastGood[i] = { x: blob.x, y: blob.y };
        if (blob.moving >= MOVING || !was) this.movedAt[i] = now;
        // Still for too long: let go, so only something that moves is picked up next.
        else if (now - this.movedAt[i] > 1500) this.lastGood[i] = null;
      }
      this.blobs[i] = blob;
      if (blob.found) {
        this.lostAt[i] = 0;
        if (swing.update(this.control === 'hands' ? blob.y : blob.x, now)) this.bus.flap(WINGS[i], 'tracker');
      } else {
        // Hidden or held: send nothing. Forget the swing if it stays gone.
        if (!this.lostAt[i]) this.lostAt[i] = now;
        if (now - this.lostAt[i] > 400) {
          swing.reset();
          this.lastGood[i] = null;
        }
      }
      b.source = 'tracker';
      b.lengthCm = null;
      b.active = blob.found;
      b.swing = swing.norm;
      b.flapsPerSec = swing.flapsPerSec;
    }
    this.lastImage.set(img.data);
    this.haveLast = true;
  }

  /**
   * Click to sample: fx, fy are pixels in the mirrored 640 by 360 frame.
   * A click in the left half picks the left weight's colour, the right half the right weight's.
   */
  sampleAt(fx: number, fy: number) {
    const i = fx < W / 2 ? 0 : 1;
    // Measure the whole object under the click: its colour, how much that colour varies
    // (which sets the tolerance) and its size (which rules out bigger and smaller lookalikes).
    const sample = sampleObject(this.ctx.getImageData(0, 0, W, H).data, W, H, fx, fy);
    if (sample.size === null || sample.size < MIN_SAMPLE) {
      // A tiny or patchy sample matches half the room. Keep what we had.
      this.note = 'click missed the weight: hold it nearer and click its middle';
      this.noteAt = performance.now();
      return;
    }
    this.note = '';
    this.stay[i].fill(0);
    this.settings[i].target = sample.target;
    this.settings[i].hueTol = sample.hueTol;
    this.settings[i].size = sample.size;
    this.settings[i].satMin = sample.satMin;
    this.settings[i].homeX = fx / W;
    this.swings[i].reset();
    this.swings[i].flaps = 0;
    this.lastGood[i] = null;
    this.applyControl();
    this.save();
  }

  /** Forget both colours. */
  clearTargets() {
    for (const i of [0, 1] as const) {
      // Back to the built-in green.
      this.settings[i] = defaultSettings(i);
      this.stay[i].fill(0);
      this.lastGood[i] = null;
      this.swings[i].reset();
      this.swings[i].flaps = 0;
    }
    this.applyControl();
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

  /** Switch between swinging weights and flapping hands. */
  toggleControl() {
    this.control = this.control === 'weights' ? 'hands' : 'weights';
    localStorage.setItem(CONTROL, this.control);
    this.applyControl();
    this.resetSwings();
    this.save();
  }

  /**
   * Where each colour is looked for. A swinging weight stays near where it was clicked, so only a
   * band around that spot is searched and the rest of the room cannot be mistaken for it.
   * A hand moves much further, so it gets its whole half of the picture.
   */
  private applyControl() {
    this.bus.control = this.control;
    for (const i of [0, 1] as const) {
      const s = this.settings[i];
      const home = s.homeX;
      // Both weights are the same green, so the two zones must never overlap: each stays in its
      // own half of the picture, split down the middle.
      const lo = i === 0 ? 0 : 0.5;
      const hi = i === 0 ? 0.5 : 1;
      if (this.control === 'weights' && home !== null) s.zone = { x0: Math.max(lo, home - BAND), y0: 0, x1: Math.min(hi, home + BAND), y1: 1 };
      else s.zone = { x0: lo, y0: 0, x1: hi, y1: 1 };
      this.swings[i].strokes = this.control === 'hands';
    }
  }

  private resetSwings() {
    for (const s of this.swings) s.reset();
  }

  private save() {
    localStorage.setItem(STORE, JSON.stringify(this.settings));
  }
}

function load(): [TrackSettings, TrackSettings] {
  const out: [TrackSettings, TrackSettings] = [defaultSettings(0), defaultSettings(1)];
  try {
    const raw = localStorage.getItem(STORE);
    if (raw) {
      const saved = JSON.parse(raw);
      for (const i of [0, 1] as const) if (saved[i]?.target && saved[i].size >= MIN_SAMPLE) out[i] = { ...out[i], ...saved[i] };
    }
  } catch {
    // fall through to defaults
  }
  return out;
}
