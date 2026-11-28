// Turns a weight's position along one axis into flap events.
// A flap is the weight crossing its centre line in either direction.
// The axis is sideways for a swinging weight and up and down for a flapping hand.

const WINDOW_MS = 2500; // must cover one full swing of the longest string
const MIN_GAP_MS = 150; // jitter cannot double count

export class SwingDetector {
  x = 0;
  centre = 0;
  amp = 0;
  band = 0;
  flaps = 0;
  flapsPerSec = 0;
  lastFlapT = -1e9;
  /** Smallest swing, in pixels each side, that counts. Below it the weight is hanging still or held. */
  minAmp = 6;

  private hist: { t: number; x: number }[] = [];
  private raw: number[] = [];
  private side = 0;
  private started = false;

  reset() {
    this.hist = [];
    this.raw = [];
    this.side = 0;
    this.started = false;
    this.amp = 0;
    this.flapsPerSec = 0;
  }

  /** -1..1 across the swing, for drawing. */
  get norm() {
    return this.amp > 0 ? Math.min(1, Math.max(-1, (this.x - this.centre) / this.amp)) : 0;
  }

  /** Feed one position (pixels) at time t (ms). Returns true on a flap. */
  update(latest: number, t: number): boolean {
    // Middle of the last three readings, so one wild frame cannot move the centre line.
    this.raw.push(latest);
    if (this.raw.length > 3) this.raw.shift();
    const rawX = this.raw.length < 3 ? latest : [...this.raw].sort((a, b) => a - b)[1];
    this.x = this.started ? this.x * 0.4 + rawX * 0.6 : rawX;
    this.started = true;
    this.hist.push({ t, x: this.x });
    while (this.hist.length && this.hist[0].t < t - WINDOW_MS) this.hist.shift();

    // The centre line is the midpoint of recent swings, so a nudged camera or chair recovers.
    let min = Infinity;
    let max = -Infinity;
    for (const p of this.hist) {
      if (p.x < min) min = p.x;
      if (p.x > max) max = p.x;
    }
    this.centre = (min + max) / 2;
    this.amp = (max - min) / 2;
    if (t - this.lastFlapT > 1500) this.flapsPerSec = 0;
    if (this.amp < this.minAmp) return false;

    this.band = Math.max(1.5, this.amp * 0.2);
    const d = this.x - this.centre;
    const side = d > this.band ? 1 : d < -this.band ? -1 : this.side;
    if (side === this.side) return false;
    const was = this.side;
    this.side = side;
    if (was === 0 || t - this.lastFlapT < MIN_GAP_MS) return false;

    const gap = t - this.lastFlapT;
    if (gap < 2000) {
      const inst = 1000 / gap;
      this.flapsPerSec = this.flapsPerSec > 0 ? this.flapsPerSec * 0.5 + inst * 0.5 : inst;
    }
    this.lastFlapT = t;
    this.flaps++;
    return true;
  }
}
