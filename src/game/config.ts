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
  // One normal game. It starts gentle (big hoops, small moves between them, slow) and reaches
  // the values marked "at full difficulty" after rampHoops hoops.
  speed: 1.6, // depth units per second at the start
  speedMax: 2.1, // at full difficulty
  firstHoop: 9,
  hoopSpacing: 6, // so a hoop arrives every hoopSpacing / speed seconds
  far: 16,
  hoopRadius: 0.3, // at the start
  hoopRadiusMin: 0.16, // at full difficulty
  hoopXRange: 0.4, // at full difficulty
  hoopXStep: 0.3, // at full difficulty
  hoopYMin: 0.28,
  hoopYMax: 0.7,
  hoopYStep: 0.18, // at full difficulty
  // Difficulty runs from 0 to 1 (see `ramp` below): gently up to rampKnee hoops, at the slope that
  // would take rampHoops hoops to finish, then steeply, reaching 1 at rampFull hoops.
  rampHoops: 18.75, // so the difficulty is 0.32 at the knee
  rampKnee: 6,
  rampFull: 12,
  // A helping hand: Bob is drawn towards the middle of the next hoop, like a spring of this
  // strength. It has its own schedule, separate from the difficulty: full strength until
  // assistHold hoops have been passed, then a straight line down to nothing at assistHoops.
  assist: 0.9,
  assistHold: 6,
  assistHoops: 12,
  // With real pendulums the nudge is this strength from the first hoop to the last, instead of
  // the schedule above (which still applies to keyboard, simulated pendulums and hands).
  assistPendulum: 0.2,
  easeStart: 0.35, // share of the full range and steps that the first hoops use
  /** Bob holds his height by himself and every hoop is level. Off in the normal game, kept for tuning. */
  flat: false,
};

/**
 * How hard the game is after n hoops, 0 (the start) to 1 (full difficulty). Two straight lines:
 * a gentle one up to the knee, then a steep one. Hoop size, the moves between hoops, the speed
 * and the fading of the nudge all read this one number.
 */
export function ramp(n: number): number {
  const w = wingsConfig;
  if (n <= 0) return 0;
  const atKnee = w.rampKnee / w.rampHoops;
  if (n <= w.rampKnee) return n / w.rampHoops;
  return Math.min(1, atKnee + ((1 - atKnee) * (n - w.rampKnee)) / (w.rampFull - w.rampKnee));
}
