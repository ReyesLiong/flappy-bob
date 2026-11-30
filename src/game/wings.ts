import { config, ramp, wingsConfig as wc } from './config';
import type { Wing } from '../input/bus';
import type { Phase } from './game';
import { crashQuip, type CrashKind } from './quips';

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
  /** The result card's headline and line for the last crash. */
  headline = '';
  reason = '';
  crashKind: CrashKind | null = null;
  hoops: Hoop[] = [];
  /** Smoothed sideways speed, for banking the camera without shaking it. */
  lean = 0;
  /** When the last hoop was threaded, and whether it was dead centre. */
  passTime = -10;
  passBullseye = false;
  bullseyes = 0;
  /**
   * How together the two wings are, 1 in sync to 0 apart. It needs matched tempos and
   * flaps that land at the same moment. Drawn and heard only: flight rules never read it.
   */
  sync = 1;
  /** Seconds flown, and seconds of that spent in sync, for the result card. */
  flightTime = 0;
  syncTime = 0;

  /** Practice (the demo playground): the normal game, but nothing can crash Bob. */
  practice = false;
  /** Flown by real pendulums: the nudge holds at wingsConfig.assistPendulum (set by main.ts). */
  pendulums = false;
  /** Practice only: hoops stay away until the tutorial asks for them. */
  hoopsOn = true;

  private offset = 0; // how far apart the two wings' flaps land, 0 together to 1 alternating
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
    this.headline = '';
    this.reason = '';
    this.crashKind = null;
    this.lean = 0;
    this.passTime = -10;
    this.passBullseye = false;
    this.bullseyes = 0;
    this.sync = 1;
    this.flightTime = 0;
    this.syncTime = 0;
    this.offset = 0;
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

  get inSync() {
    return this.sync > 0.7;
  }

  /** Share of the flight spent in sync, 0 to 100. */
  get syncPercent() {
    return this.flightTime > 0 ? Math.round((this.syncTime / this.flightTime) * 100) : 0;
  }

  /** power scales the lift and the sideways shove of this flap. */
  flap(wing: Wing, power = 1) {
    if (this.phase === 'crashed') return;
    if (this.phase === 'ready') this.phase = 'flying';
    this.flaps++;
    if (wing === 'both') {
      this.vy -= config.kick * power;
      this.wing = [1, 1];
      this.noteTempo(0);
      this.noteTempo(1);
      this.offset *= 0.6;
      return;
    }
    // The left wing lifts the left side, so Bob rolls and slides to the right.
    const side = wing === 'left' ? 1 : -1;
    this.vy -= (config.kick / 2) * power;
    this.vx += side * wc.slideKick * power;
    this.wobble += side * 0.18;
    const i = wing === 'left' ? 0 : 1;
    this.wing[i] = 1;
    this.noteOffset(i);
    this.noteTempo(i);
  }

  /** Where this flap lands between the other wing's flaps: 0 on top of one, 1 half way between. */
  private noteOffset(i: 0 | 1) {
    const other = i === 0 ? 1 : 0;
    const tempo = this.tempo[other] || this.tempo[i];
    const since = this.time - this.lastFlap[other];
    if (tempo <= 0 || since > 2) return;
    const frac = (since * tempo) % 1;
    const apart = Math.min(frac, 1 - frac) * 2;
    this.offset = this.offset * 0.6 + apart * 0.4;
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

    if (this.tempo[0] > 0 && this.tempo[1] > 0) {
      const tempoMatch = 1 - clamp(Math.abs(this.tempoDiff) / 0.6, 0, 1);
      const target = Math.min(tempoMatch, 1 - this.offset);
      this.sync += (target - this.sync) * Math.min(1, dt * 4);
    }
    this.flightTime += dt;
    if (this.inSync) this.syncTime += dt;

    if (wc.flat) {
      // Easy: height looks after itself, the weights only steer.
      this.vy = 0;
      this.y = 0.5;
    } else {
      this.vy += (config.gravity - config.drag * this.vy) * dt;
      this.y += this.vy * dt;
    }
    // Early on, a nudge towards the middle of the next hoop. It fades out as the game gets harder.
    const next = this.hoops.find((h) => !h.done);
    const help = this.pendulums
      ? wc.assistPendulum
      : wc.assist * (1 - clamp((this.threaded - wc.assistHold) / (wc.assistHoops - wc.assistHold), 0, 1));
    if (next && help > 0) {
      this.vx += help * (next.x - this.x) * dt;
      if (!wc.flat) this.vy += help * (next.y - this.y) * dt;
    }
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
    if (this.y > config.floor - r) {
      if (!this.practice) return this.crash('floor');
      // Practice: Bob skims the ground instead of crashing.
      this.y = config.floor - r;
      this.vy = Math.min(0, this.vy);
    }

    // Faster as the hoops go by.
    const step = (wc.speed + (wc.speedMax - wc.speed) * ramp(this.threaded)) * dt;
    this.travelled += step;
    for (const h of this.hoops) {
      h.d -= step;
      if (!h.done && h.d <= 0) {
        h.done = true;
        const miss = Math.hypot(this.x - h.x, this.y - h.y);
        // Touching the ring is a bonk. Passing clean outside it is a miss.
        if (miss > h.r - r * 0.6) {
          if (this.practice) continue; // a miss costs nothing in practice
          return this.crash(miss > h.r + r ? 'hoop' : 'rim');
        }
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
    if (this.practice && !this.hoopsOn) return;
    for (;;) {
      const last = this.hoops[this.hoops.length - 1];
      const d = last ? last.d + wc.hoopSpacing : wc.firstHoop;
      if (d > wc.far) return;
      // A gentle start: the first hoop is big and dead ahead. The demo gives two.
      const easy = this.count < (this.practice ? 2 : 1);
      // Harder as the game goes on: k runs from 0 at the start to 1 (see `ramp`), steeper after the knee.
      // Hoops shrink, and the moves between them grow from a gentle share to the full step.
      const k = ramp(this.count - 2);
      const reach = wc.easeStart + (1 - wc.easeStart) * k;
      const r = easy ? wc.hoopRadius * 1.2 : wc.hoopRadius + (wc.hoopRadiusMin - wc.hoopRadius) * k;
      let x = 0;
      let y = 0.5;
      if (last && !easy) {
        x = clamp(last.x + (Math.random() * 2 - 1) * wc.hoopXStep * reach, -wc.hoopXRange * reach, wc.hoopXRange * reach);
        if (!wc.flat) y = clamp(last.y + (Math.random() * 2 - 1) * wc.hoopYStep * reach, wc.hoopYMin, wc.hoopYMax);
      }
      this.hoops.push({ d, x, y, r, done: false });
      this.count++;
    }
  }

  private crash(kind: CrashKind) {
    this.phase = 'crashed';
    this.crashKind = kind;
    const quip = crashQuip(kind);
    this.headline = quip.headline;
    this.reason = quip.line;
    this.crashedFor = 0;
    this.vy = -0.5;
  }
}
