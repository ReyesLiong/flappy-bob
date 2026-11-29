// All flight and course tuning lives here. Distances are in screen heights, times in seconds.
// Targets from PLAN.md: hover at 2 flaps per second, full string range crosses the screen
// in about 3 s, bobbing between flaps under 10 percent of the screen.

export const config = {
  // Flight. Hover tempo = gravity / kick (flaps per second).
  gravity: 1.6,
  kick: 0.8, // upward speed added by one full flap (both wings)
  drag: 2.2, // air drag, stops the speed running away

  // Course
  speed: 0.3, // forward speed. Lower is easier: more time to line up each gap
  bobX: 0.38, // where Bob sits on screen, from the left edge
  bobRadius: 0.035,
  floor: 0.985,
  firstObstacle: 1.7,
  spacing: 0.95,
  obstacleWidth: 0.15,
  gapStart: 0.42,
  gapMin: 0.28,
  gapShrink: 0.006, // per obstacle
  maxGapShift: 0.22, // how far the gap centre can move between obstacles
  margin: 0.08,

  metresPerScreen: 1,

  // Hands fallback: one hand stroke is one flap, where a swinging weight flaps twice per swing.
  // Each stroke lifts this many times as much, so the flapping pace needed to hover stays human.
  // Hover pace is (gravity / kick) / handsPower strokes per second for each hand: 1.33 at 1.5.
  // Higher is less tiring but each stroke hops Bob further, so he is harder to place.
  handsPower: 1.5,
};

// Wings mode: two weights, one per wing, seen from behind. Bob flies into the screen.
// Each wing flap lifts half as much as a full flap and shoves Bob towards the other side.
// Matched tempos cancel sideways. A tempo difference holds Bob off centre:
//   sideways offset settles at slideKick * (left tempo - right tempo) / centre
export const wingsConfig = {
  slideKick: 1.0, // sideways speed added by one wing flap
  dragX: 3,
  centre: 2.0, // pull back to the middle
  xMax: 0.7,
  bobRadius: 0.045,

  cameraBack: 1.2, // how far the camera sits behind Bob, in depth units
  speed: 2, // depth units per second
  firstHoop: 9,
  hoopSpacing: 6, // so a hoop arrives every hoopSpacing / speed seconds
  far: 16,
  hoopRadius: 0.2,
  hoopRadiusMin: 0.13,
  hoopShrink: 0.005, // per hoop
  hoopXRange: 0.4,
  hoopXStep: 0.3,
  hoopYMin: 0.28,
  hoopYMax: 0.7,
  hoopYStep: 0.18,
  /** Easy: Bob holds his height by himself and every hoop is level, so the weights only steer left and right. */
  flat: false,
};

// Difficulty. Hard is the tuning above. Medium changes only the values listed here: bigger
// hoops and gaps, a gentler course and a little more time to line up. Easy is medium with
// Wings flown sideways only (`flat`): no height to hold. Solo has no sideways, so its easy is
// its medium. Easy is the default when the camera is flying Bob.
export type Difficulty = 'easy' | 'medium' | 'hard';

const mediumSolo: Partial<typeof config> = {
  speed: 0.26,
  gapStart: 0.5,
  gapMin: 0.36,
  gapShrink: 0.004,
  maxGapShift: 0.16,
};
const mediumWings: Partial<typeof wingsConfig> = {
  flat: false,
  speed: 1.7,
  hoopRadius: 0.25,
  hoopRadiusMin: 0.18,
  hoopShrink: 0.003,
  hoopXRange: 0.3,
  hoopXStep: 0.22,
  hoopYStep: 0.13,
};

const pick = <T extends object>(from: T, like: Partial<T>): Partial<T> => {
  const out: Partial<T> = {};
  for (const k of Object.keys(like) as (keyof T)[]) out[k] = from[k];
  return out;
};
const easyWings: Partial<typeof wingsConfig> = { ...mediumWings, flat: true };
const hardSolo = pick(config, mediumSolo);
const hardWings = pick(wingsConfig, mediumWings);

/** Call only when the difficulty changes, so values tuned in the console survive a new attempt. */
export function applyDifficulty(d: Difficulty) {
  Object.assign(config, d === 'hard' ? hardSolo : mediumSolo);
  Object.assign(wingsConfig, d === 'easy' ? easyWings : d === 'medium' ? mediumWings : hardWings);
}
