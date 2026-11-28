// The one seam between inputs and the game. The game only ever sees flap events.

export type Wing = 'left' | 'right' | 'both';
export type Source = 'keyboard' | 'sim' | 'tracker';

export interface FlapEvent {
  wing: Wing;
  source: Source;
  t: number; // ms, performance.now()
}

/** Live state of one pendulum, for the HUD and (later) the sync meter. */
export interface BobState {
  active: boolean;
  source: Source;
  swing: number; // -1..1, where the weight is across its swing
  flapsPerSec: number;
  lengthCm: number | null; // only the simulated pendulum knows this
}

type Listener = (e: FlapEvent) => void;

const blank = (): BobState => ({
  active: false,
  source: 'keyboard',
  swing: 0,
  flapsPerSec: 0,
  lengthCm: null,
});

export class InputBus {
  private listeners: Listener[] = [];
  /** Index 0 is the left weight, 1 is the right weight. */
  bobs: [BobState, BobState] = [blank(), blank()];
  /** What the camera is watching: swinging weights, or coloured objects flapped by hand. */
  control: 'weights' | 'hands' = 'weights';

  onFlap(fn: Listener) {
    this.listeners.push(fn);
  }

  flap(wing: Wing, source: Source) {
    const e: FlapEvent = { wing, source, t: performance.now() };
    for (const fn of this.listeners) fn(e);
  }
}
