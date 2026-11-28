import type { InputBus, Wing } from './bus';

export const MIN_LENGTH_CM = 12;
export const MAX_LENGTH_CM = 50;
const PULL_RATE_CM_PER_S = 40;

/** Phase and length of an ideal pendulum. Shared by the sim input and the synthetic camera. */
export class PendulumModel {
  lengthCm = 25;
  phase = 0;
  crossings = 0;

  /** pull: +1 shortens the string, -1 lets it out. Returns true on a centre crossing. */
  step(dt: number, pull: number): boolean {
    this.lengthCm = Math.min(
      MAX_LENGTH_CM,
      Math.max(MIN_LENGTH_CM, this.lengthCm - pull * PULL_RATE_CM_PER_S * dt),
    );
    const before = Math.sin(this.phase);
    this.phase += this.omega * dt;
    const after = Math.sin(this.phase);
    const crossed = (before <= 0 && after > 0) || (before >= 0 && after < 0);
    if (crossed) this.crossings++;
    return crossed;
  }

  get omega() {
    return Math.sqrt(9.81 / (this.lengthCm / 100));
  }
  get flapsPerSec() {
    return this.omega / Math.PI;
  }
  get swing() {
    return Math.sin(this.phase);
  }
}

/** A fake weight for building and testing without the rig. */
export class SimPendulum {
  enabled = false;
  model = new PendulumModel();

  constructor(
    private bus: InputBus,
    private index: 0 | 1,
    private wing: Wing,
  ) {}

  update(dt: number, pull: number) {
    if (!this.enabled) return;
    if (this.model.step(dt, pull)) this.bus.flap(this.wing, 'sim');
    const b = this.bus.bobs[this.index];
    b.active = true;
    b.source = 'sim';
    b.swing = this.model.swing;
    b.flapsPerSec = this.model.flapsPerSec;
    b.lengthCm = this.model.lengthCm;
  }
}
