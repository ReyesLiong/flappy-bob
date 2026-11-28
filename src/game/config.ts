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
};
