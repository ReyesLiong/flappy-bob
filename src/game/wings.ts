import { config, wingsConfig as wc } from './config';
import type { Wing } from '../input/bus';
import type { Phase } from './game';

export interface Hoop {
  d: number; // depth ahead of Bob. 0 is Bob's plane, negative is behind him.
  x: number;
  y: number;
  r: number;
  done: boolean;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Two wings, two axes. In sync flies straight, out of sync veers. */
export class WingsGame {
  phase: Phase = 'ready';
  x = 0;
  y = 0.5;
  vx = 0;
  vy = 0;
  time = 0;
  crashedFor = 0;
  travelled = 0;
  wing: [number, number] = [0, 0];
  tempo: [number, number] = [0, 0];
  threaded = 0;
  flaps = 0;
  reason = '';
  hoops: Hoop[] = [];
  /** Smoothed sideways speed, for banking the camera without shaking it. */
  lean = 0;
  /** When the last hoop was threaded, and whether it was dead centre. */
  passTime = -10;
  passBullseye = false;
  bullseyes = 0;

  private wobble = 0;
  private spin = 0;
  private lastFlap: [number, number] = [-10, -10];
  private count = 0;

  constructor() {
    this.reset();
  }

  reset() {
    this.phase = 'ready';
    this.x = 0;
    this.y = 0.5;
    this.vx = 0;
    this.vy = 0;
    this.crashedFor = 0;
    this.travelled = 0;
    this.wing = [0, 0];
    this.tempo = [0, 0];
    this.threaded = 0;
    this.flaps = 0;
    this.reason = '';
    this.lean = 0;
    this.passTime = -10;
    this.passBullseye = false;
    this.bullseyes = 0;
    this.wobble = 0;
    this.spin = 0;
    this.lastFlap = [-10, -10];
    this.count = 0;
    this.hoops = [];
    this.fillHoops();
  }

  /** Bank angle for drawing. Positive leans right. */
  get roll() {
    return clamp(this.vx * 0.9 + this.wobble, -0.8, 0.8) + this.spin;
  }

  get tempoDiff() {
    return this.tempo[0] - this.tempo[1];
  }

  flap(wing: Wing) {
    if (this.phase === 'crashed') return;
    if (this.phase === 'ready') this.phase = 'flying';
    this.flaps++;
    if (wing === 'both') {
      this.vy -= config.kick;
      this.wing = [1, 1];
      this.noteTempo(0);
      this.noteTempo(1);
      return;
    }
    // The left wing lifts the left side, so Bob rolls and slides to the right.
    const side = wing === 'left' ? 1 : -1;
    this.vy -= config.kick / 2;
    this.vx += side * wc.slideKick;
    this.wobble += side * 0.18;
    const i = wing === 'left' ? 0 : 1;
    this.wing[i] = 1;
    this.noteTempo(i);
  }

  private noteTempo(i: 0 | 1) {
    const gap = this.time - this.lastFlap[i];
    if (gap > 0.05 && gap < 2) {
      const inst = 1 / gap;
      this.tempo[i] = this.tempo[i] > 0 ? this.tempo[i] * 0.6 + inst * 0.4 : inst;
    }
    this.lastFlap[i] = this.time;
  }

  update(dt: number) {
    this.time += dt;
    for (const i of [0, 1] as const) {
      this.wing[i] = Math.max(0, this.wing[i] - dt * 5);
      if (this.time - this.lastFlap[i] > 1.5) this.tempo[i] = 0;
    }
    this.wobble *= Math.exp(-dt * 5);

    if (this.phase === 'ready') {
      this.y = 0.5 + 0.012 * Math.sin(this.time * 3);
      return;
    }
    if (this.phase === 'crashed') {
      this.crashedFor += dt;
      if (this.y < 1.3) {
        this.vy += config.gravity * 2 * dt;
        this.y += this.vy * dt;
        this.spin += dt * 7;
      }
      return;
    }

    this.vy += (config.gravity - config.drag * this.vy) * dt;
    this.y += this.vy * dt;
    this.vx += (-wc.dragX * this.vx - wc.centre * this.x) * dt;
    this.x += this.vx * dt;
    this.lean += (this.vx - this.lean) * Math.min(1, dt * 3);

    const r = wc.bobRadius;
    if (this.y < r) {
      this.y = r;
      this.vy = Math.max(0, this.vy);
    }
    if (Math.abs(this.x) > wc.xMax) {
      this.x = clamp(this.x, -wc.xMax, wc.xMax);
      this.vx = 0;
    }
    if (this.y > config.floor - r) return this.crash('hit the floor');

    const step = wc.speed * dt;
    this.travelled += step;
    for (const h of this.hoops) {
      h.d -= step;
      if (!h.done && h.d <= 0) {
        h.done = true;
        const miss = Math.hypot(this.x - h.x, this.y - h.y);
        if (miss > h.r - r * 0.6) return this.crash('missed the hoop');
        this.threaded++;
        this.passTime = this.time;
        this.passBullseye = miss < h.r * 0.3;
        if (this.passBullseye) this.bullseyes++;
      }
    }
    while (this.hoops.length && this.hoops[0].d < -wc.cameraBack) this.hoops.shift();
    this.fillHoops();
  }

  private fillHoops() {
    for (;;) {
      const last = this.hoops[this.hoops.length - 1];
      const d = last ? last.d + wc.hoopSpacing : wc.firstHoop;
      if (d > wc.far) return;
      const r = Math.max(wc.hoopRadiusMin, wc.hoopRadius - this.count * wc.hoopShrink);
      let x = 0;
      let y = 0.5;
      if (last && this.count > 0) {
        x = clamp(last.x + (Math.random() * 2 - 1) * wc.hoopXStep, -wc.hoopXRange, wc.hoopXRange);
        y = clamp(last.y + (Math.random() * 2 - 1) * wc.hoopYStep, wc.hoopYMin, wc.hoopYMax);
      }
      this.hoops.push({ d, x, y, r, done: false });
      this.count++;
    }
  }

  private crash(reason: string) {
    this.phase = 'crashed';
    this.reason = reason;
    this.crashedFor = 0;
    this.vy = -0.5;
  }
}
