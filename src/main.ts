import { sound } from './audio/sound';
import { config, wingsConfig } from './game/config';
import { Game } from './game/game';
import { WingsGame } from './game/wings';
import { InputBus } from './input/bus';
import { attachKeyboard } from './input/keyboard';
import { SimPendulum } from './input/sim';
import { Tracker } from './tracker/tracker';
import { drawCalibration, flowBox, previewPoint } from './ui/calibrate';
import { drawDebug } from './ui/render';
import { drawSoloPixel, drawTitlePixel, drawWingsPixel, titleHit, type Banner, type Coach } from './ui/renderPixel';

type Screen = 'title' | 'play' | 'calibrate';
type Mode = 'solo' | 'wings';

const canvas = document.getElementById('game') as HTMLCanvasElement;
const ctx = canvas.getContext('2d')!;

const bus = new InputBus();
const game = new Game(); // Solo: side view, one weight
const wings = new WingsGame(); // Wings: view from behind, two weights
const simL = new SimPendulum(bus, 0, 'left');
const simR = new SimPendulum(bus, 1, 'right');
const tracker = new Tracker(bus);
attachKeyboard(bus);

let screen: Screen = 'title';
// Wings is the hero mode and the default. Solo is the fallback on key 1.
// Solo is no longer offered on the title. Its code stays (git tag solo-draft-1 is the fallback).
let mode: Mode = 'wings';
let debug = false;
let paused = false; // the PAUSE button during a flight
let simOn = false;
const held = new Set<string>();

/** True when the camera has at least one colour to follow, so the weights (or hands) can drive. */
const cameraFlies = () => tracker.running && tracker.settings.some((t) => t.target !== null);

// One normal game now (it gets harder as it goes), so one best score. v2: scores from the old
// easy, medium and hard levels do not carry over.
const bestKey = (m: Mode) => (m === 'wings' ? 'flappybob.best.wings.v2' : 'flappybob.best');
const best = (m: Mode) => Number(localStorage.getItem(bestKey(m)) ?? 0) || 0;

// The weights also work the menus, by one deliberate gesture: pull a weight out to the side
// and let it go. Seen by the camera that is a weight that was quiet (no flaps for QUIET seconds,
// because it was hanging or held) and then makes a wide first swing (RELEASE_PX or more each
// side, wider than the small swings used to fly). Weights that are simply left swinging do
// nothing on a menu, so a game never starts or restarts by itself.
const CARD_UP = 2.5; // seconds after a crash before the gesture can restart, so the result is seen
const QUIET = 1; // seconds without a flap that count as the weights being stopped
const RELEASE_PX = 28; // half-width of the first swing, in tracker pixels, that counts as a release
// After a start, the flight waits for both wings (or WAIT_BOTH seconds), so letting go of one
// weight does not send Bob off sideways before the other is moving.
const WAIT_BOTH = 2.5;
let readySeen: [boolean, boolean] = [false, false];
let readyAt = 0;
let lastSwingAt = -1e9; // game clock time of the last flap the camera saw

const current = () => (mode === 'solo' ? game : wings);

// One flow from every page load: PLAY, then the camera step (find both weights), then the demo,
// then the real game. Each flight stage opens with a card and a countdown.
// Camera step: a weight counts as found once the camera has seen FOUND_FLAPS flaps from it. When
// both are found the box turns green and, after HANDOVER seconds, the demo starts by itself.
const FOUND_FLAPS = 6;
const HANDOVER = 3;
let setupDone = false;
let setup: { start: [number, number]; ok: [boolean, boolean]; okAt: number } | null = null;
// Stage card: the title lands, then 3, 2, 1, GO. Nothing flies until it has gone.
const CARD_FOR = 1.6;
const COUNT_FOR = 0.8;
const GO_FOR = 0.5;
let intro: { real: boolean; t: number; said: string } | null = null;

function beginSetup() {
  setup = { start: [tracker.swings[0].flaps, tracker.swings[1].flaps], ok: [false, false], okAt: 0 };
  screen = 'calibrate';
  if (!tracker.running) void tracker.startCamera();
}

/** Leaves the camera step, found or skipped, and moves on to the demo. */
function finishSetup() {
  setup = null;
  setupDone = true;
  startPlay();
}

function introBanner(): Banner | null {
  if (!intro) return null;
  const k = Math.floor((intro.t - CARD_FOR) / COUNT_FOR);
  const count = intro.t < CARD_FOR ? '' : k < 3 ? String(3 - k) : 'GO';
  return intro.real
    ? { title: 'NOW FOR REAL', line: 'THE HOOPS BITE THIS TIME. MISS ONE AND IT IS OVER.', count, t: intro.t, real: true }
    : { title: 'DEMO MODE', line: `NOTHING CAN CRASH YOU. FLY THROUGH ${HOOPS_TO_PASS} HOOPS TO BEGIN.`, count, t: intro.t, real: false };
}

// Demo: a playground before the real game. The normal game, but nothing can crash Bob. It ends
// once the player has flown through a few hoops, then the real game starts. T on the title
// starts it, Enter skips it.
interface Tutorial {
  step: number;
  t: number; // seconds in this step
  hold: number; // seconds the step's condition has held
  flaps: [number, number]; // flaps per wing during step 0
  hoops: number; // hoops threaded when the hoop step began
}
let tutorial: Tutorial | null = null;
// Two modes: the demo (this guided practice) and the normal game. The title's MODE button
// switches. Every page load starts on the demo, and finishing it moves to normal until the next reload.
let demoMode = true;

function startTutorial() {
  if (mode !== 'wings') setMode('wings');
  // Before the reset, so the practice starts with no hoops in the sky.
  wings.practice = true;
  wings.hoopsOn = true;
  fresh();
  tutorial = { step: 0, t: 0, hold: 0, flaps: [0, 0], hoops: 0 };
  screen = 'play';
  intro = { real: false, t: 0, said: '' };
}

/** Leaves practice. `done` remembers that it was seen, `play` goes straight into the real game. */
function endTutorial(done: boolean, play: boolean) {
  if (done) demoMode = false;
  tutorial = null;
  wings.practice = false;
  wings.hoopsOn = true;
  if (play) startPlay();
  else {
    wings.reset();
    screen = 'title';
  }
}

/**
 * The demo is a playground, not a lesson: the normal game with nothing able to crash Bob.
 * It runs until the player has flown through HOOPS_TO_PASS hoops (or for PLAY_LIMIT seconds,
 * so nobody gets stuck), then the real game starts. Returns what to show.
 */
const HOOPS_TO_PASS = 3;
const PLAY_LIMIT = 75;
function tutorialStep(dt: number, _hands: boolean): Coach {
  const tu = tutorial!;
  tu.t += dt;
  if (tu.step === 0) {
    const through = wings.threaded - tu.hoops;
    if (through >= HOOPS_TO_PASS || tu.t > PLAY_LIMIT) {
      // Demo over: straight to the real game's card and countdown.
      endTutorial(true, true);
      return { title: '', line: '', foot: '', progress: 0 };
    } else {
      return {
        title: 'PLAYGROUND',
        line: 'NOTHING CAN CRASH YOU HERE',
        foot: `${through}/${HOOPS_TO_PASS} HOOPS TO START   ENTER SKIPS`,
        progress: through / HOOPS_TO_PASS,
      };
    }
  }
  if (tu.t > 2.5) {
    endTutorial(true, true);
    return { title: '', line: '', foot: '', progress: 0 };
  }
  return { title: 'READY', line: 'THIS TIME THE HOOPS BITE', foot: 'GOOD LUCK', progress: tu.t / 2.5 };
}

// Every input source arrives here as a flap.
bus.onFlap((e) => {
  // Real pendulums (the camera reading swinging weights) get their own fixed nudge. The latest
  // flap decides, so a weight dropping out of view for a moment does not switch it.
  wings.pendulums = e.source === 'tracker' && tracker.control === 'weights';
  // The release gesture: this weight was quiet, and its first swing is a wide one.
  let released = false;
  if (e.source === 'tracker') {
    const i = e.wing === 'right' ? 1 : 0;
    released = clock - lastSwingAt > QUIET && (tracker.control === 'hands' || tracker.swings[i].amp >= RELEASE_PX);
    lastSwingAt = clock;
  }
  if (screen === 'title') {
    if ((e.source === 'keyboard' && e.wing === 'both') || released) startPlay();
    return;
  }
  if (screen !== 'play' || paused || intro) return;
  // Solo flies on one weight. If both colours are set, the left weight is the one.
  if (mode === 'solo' && e.source === 'tracker' && e.wing === 'right' && tracker.settings[0].target) return;
  const g = current();
  if (g.phase === 'crashed') {
    // A key restarts here, or the release gesture once the result card has been seen.
    if (e.source === 'keyboard' && e.wing === 'both' && g.crashedFor > 0.6) fresh();
    else if (released && g.crashedFor > CARD_UP) fresh();
    return;
  }
  if (g.phase === 'ready' && e.source === 'tracker' && mode === 'wings' && tracker.control === 'weights') {
    // Wait for the second weight before taking off.
    if (!readyAt) readyAt = clock;
    readySeen[e.wing === 'right' ? 1 : 0] = true;
    if (!(readySeen[0] && readySeen[1]) && clock - readyAt < WAIT_BOTH) return;
  }
  if (tutorial) {
    if (e.wing !== 'right') tutorial.flaps[0]++;
    if (e.wing !== 'left') tutorial.flaps[1]++;
  }
  // A hand stroke is one flap where a swinging weight gives two, so it counts for more.
  g.flap(e.wing, e.source === 'tracker' && tracker.control === 'hands' ? config.handsPower : 1);
  sound.flap(e.wing);
});

function startPlay() {
  if (!setupDone) return beginSetup(); // first, the camera step
  if (demoMode && !tutorial) return startTutorial(); // then the demo
  fresh();
  screen = 'play';
  intro = { real: true, t: 0, said: '' };
}

/** New attempt: reset the game and put the simulated strings back to the hover length, in step. */
function fresh() {
  paused = false;
  readySeen = [false, false];
  readyAt = 0;
  current().reset();
  for (const s of [simL, simR]) {
    s.model.lengthCm = 25;
    s.model.phase = 0;
  }
}

/** Back to the title from anywhere, leaving the demo if it was running. */
function toTitle() {
  paused = false;
  intro = null;
  setup = null;
  if (tutorial) endTutorial(false, false);
  current().reset();
  screen = 'title';
}

function setMode(m: Mode) {
  mode = m;
  localStorage.setItem('flappybob.mode', m);
  applySim();
}

/** Solo uses one simulated pendulum, Wings uses two. */
function applySim() {
  simL.enabled = simOn;
  simR.enabled = simOn && mode === 'wings';
  if (!simL.enabled && bus.bobs[0].source === 'sim') bus.bobs[0].active = false;
  if (!simR.enabled && bus.bobs[1].source === 'sim') bus.bobs[1].active = false;
}

window.addEventListener('keydown', (e) => {
  held.add(e.code);
  if (e.code === 'ArrowUp' || e.code === 'ArrowDown') e.preventDefault();
  if (e.repeat) return;
  sound.unlock(); // browsers only allow sound after a key press
  switch (e.code) {
    case 'KeyM':
      sound.toggleMute();
      break;
    case 'KeyR':
      toTitle();
      break;
    case 'KeyT':
      if (screen === 'title') startTutorial();
      break;
    case 'KeyD':
      debug = !debug;
      break;
    case 'KeyP':
      simOn = !simOn;
      applySim();
      break;
    case 'KeyC':
      if (screen === 'calibrate') screen = 'title';
      else {
        screen = 'calibrate';
        if (!tracker.running) void tracker.startCamera();
      }
      break;
    case 'Escape':
      if (screen === 'calibrate') {
        setup = null;
        screen = 'title';
      }
      else if (screen === 'play') paused = !paused; // Esc is the pause key, as in most games
      break;
    case 'Enter':
      if (setup) finishSetup();
      else if (tutorial) endTutorial(true, false);
      else if (screen === 'title') startPlay();
      else if (screen === 'play' && current().phase === 'crashed') fresh();
      break;
    case 'KeyV':
      if (screen === 'calibrate') tracker.toggleSynthetic();
      break;
    case 'Backspace':
      if (screen === 'calibrate') tracker.clearTargets();
      break;
    case 'KeyH':
      if (screen === 'calibrate') tracker.toggleControl();
      break;
    case 'BracketLeft':
      tracker.adjustTolerance(-2);
      break;
    case 'BracketRight':
      tracker.adjustTolerance(2);
      break;
  }
});
window.addEventListener('keyup', (e) => held.delete(e.code));
window.addEventListener('blur', () => held.clear());

canvas.addEventListener('click', (e) => {
  sound.unlock(); // any click counts as the gesture browsers need before sound
  if (screen === 'title') {
    const hit = titleHit(e.clientX, e.clientY, cssH);
    if (hit === 'play') startPlay();
    else if (hit === 'mode') demoMode = !demoMode;
    else if (hit === 'camera') {
      if (tracker.running || tracker.status === 'starting') tracker.turnOff();
      else void tracker.startCamera();
    }
    return;
  }
  if (screen === 'play' && mode === 'wings') {
    const hit = titleHit(e.clientX, e.clientY, cssH);
    if (hit === 'pause') paused = true;
    else if (hit === 'resume') paused = false;
    else if (hit === 'restart') fresh();
    else if (hit === 'quit') toTitle();
    else if (hit === 'sound') sound.toggleMute();
    return;
  }
  if (setup && flowBox.w && e.clientX >= flowBox.x && e.clientX <= flowBox.x + flowBox.w && e.clientY >= flowBox.y && e.clientY <= flowBox.y + flowBox.h) {
    finishSetup();
    return;
  }
  if (screen !== 'calibrate' || !tracker.running) return;
  const p = previewPoint(e.clientX, e.clientY, tracker);
  if (p) tracker.sampleAt(p.x, p.y);
});

const mouse = { x: 0, y: 0, seen: false };
window.addEventListener('mousemove', (e) => {
  mouse.x = e.clientX;
  mouse.y = e.clientY;
  mouse.seen = true;
});

let cssW = 0;
let cssH = 0;
function resize() {
  const dpr = window.devicePixelRatio || 1;
  cssW = window.innerWidth;
  cssH = window.innerHeight;
  canvas.width = Math.round(cssW * dpr);
  canvas.height = Math.round(cssH * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener('resize', resize);
resize();

/**
 * Flight physics in small fixed steps, so Bob flies the same at any frame rate.
 * Without this he sinks faster when the frame rate drops, for example while the camera is on.
 */
const STEP = 1 / 120;
function advance(g: { update(dt: number): void }, dt: number) {
  for (let left = dt; left > 1e-6; left -= STEP) g.update(Math.min(STEP, left));
}

let last = performance.now();
let fps = 60;
let clock = 0;

function frame(now: number) {
  // Ask for the next frame first, so one bad frame can never freeze the game.
  requestAnimationFrame(frame);
  // The first frame's timestamp can be a little earlier than `last`: never step backwards.
  const dt = Math.max(0, Math.min(0.05, (now - last) / 1000));
  last = now;
  clock += dt;
  if (dt > 0) fps = fps * 0.95 + (1 / dt) * 0.05;

  // Simulated strings: W/S pull or let out the left one, arrows the right one.
  const pullL = (held.has('KeyW') ? 1 : 0) - (held.has('KeyS') ? 1 : 0);
  const pullR = (held.has('ArrowUp') ? 1 : 0) - (held.has('ArrowDown') ? 1 : 0);
  const pullAny = Math.max(-1, Math.min(1, pullL + pullR));
  if (mode === 'wings') {
    simL.update(dt, pullL);
    simR.update(dt, pullR);
  } else {
    simL.update(dt, pullAny);
  }
  tracker.update(now, dt, pullL, pullR);
  const camera = cameraFlies();
  const menu = { camera, hands: tracker.control === 'hands', hold: 0, armed: clock - lastSwingAt > QUIET, muted: sound.isMuted() };

  if (screen === 'play' && mode === 'solo') {
    const wasFlying = game.phase === 'flying';
    advance(game, dt);
    if (wasFlying && game.phase === 'crashed') sound.crash(game.crashKind ?? 'floor');
    if (wasFlying && game.phase === 'crashed' && game.metres > best('solo')) {
      localStorage.setItem(bestKey('solo'), game.metres.toFixed(2));
    }
    drawSoloPixel(ctx, cssW, cssH, game, bus, best('solo'), menu);
  } else if (screen === 'play') {
    const wasFlying = wings.phase === 'flying';
    const threadedBefore = wings.threaded;
    if (intro && !paused) {
      // The stage card: a beep on each count, then the flight is released.
      intro.t += dt;
      const say = introBanner()!.count;
      if (say !== intro.said) {
        intro.said = say;
        if (say) sound.hoop(say === 'GO');
      }
      if (intro.t > CARD_FOR + 3 * COUNT_FOR + GO_FOR) intro = null;
    } else if (!paused) advance(wings, dt);
    if (wings.threaded > threadedBefore) sound.hoop(wings.passBullseye);
    if (wasFlying && wings.phase === 'crashed') sound.crash(wings.crashKind ?? 'floor');
    if (wasFlying && wings.phase === 'crashed' && wings.threaded > best('wings')) {
      localStorage.setItem(bestKey('wings'), String(wings.threaded));
    }
    const coach = tutorial ? tutorialStep(paused || intro ? 0 : dt, menu.hands) : null;
    drawWingsPixel(ctx, cssW, cssH, wings, bus, best('wings'), menu, tutorial && !intro ? coach : null, paused, paused ? null : introBanner());
  } else if (screen === 'calibrate') {
    const truth: [number, number] | null =
      tracker.status === 'synthetic' ? [tracker.synth.models[0].crossings, tracker.synth.models[1].crossings] : null;
    if (setup) {
      // A weight is found once the camera has counted a few flaps from it.
      for (const i of [0, 1] as const) {
        const n = tracker.swings[i].flaps;
        if (n < setup.start[i]) setup.start[i] = n; // the count restarts when a weight is clicked
        if (n - setup.start[i] >= FOUND_FLAPS) setup.ok[i] = true;
      }
      if (setup.ok[0] && setup.ok[1] && !setup.okAt) {
        setup.okAt = clock;
        sound.hoop(true);
      }
    }
    const go = setup && setup.okAt ? (clock - setup.okAt) / HANDOVER : 0;
    drawCalibration(ctx, cssW, cssH, tracker, truth, setup ? { ok: setup.ok, go } : null);
    if (setup && go >= 1) finishSetup();
  } else {
    drawTitlePixel(ctx, cssW, cssH, clock, demoMode, tracker.running, menu);
  }

  // A big pixel pointer on the player's screens, easier to find than the system one.
  const ownCursor = screen !== 'calibrate';
  canvas.style.cursor = ownCursor ? 'none' : 'default';
  if (ownCursor && mouse.seen) {
    const k = (cssH / 240) * 1.5; // one arrow unit, in page pixels
    const pts = [[0, 0], [0, 11], [3, 8.2], [5.2, 13], [7.4, 12], [5.2, 7.4], [9, 7.4]];
    ctx.save();
    ctx.translate(mouse.x, mouse.y);
    ctx.beginPath();
    pts.forEach(([x, y], i) => (i ? ctx.lineTo(x * k, y * k) : ctx.moveTo(x * k, y * k)));
    ctx.closePath();
    ctx.lineJoin = 'miter';
    ctx.lineWidth = k * 2.2;
    ctx.strokeStyle = '#2b1d14';
    ctx.stroke();
    ctx.fillStyle = '#ffd84a';
    ctx.fill();
    ctx.restore();
  }

  if (debug) {
    const b = bus.bobs;
    const bobLine = (i: 0 | 1) =>
      `bob${i} ${b[i].active ? b[i].source : 'idle'}  swing ${b[i].swing.toFixed(2)}  ${b[i].flapsPerSec.toFixed(2)}/s`;
    const state =
      mode === 'solo'
        ? [
            `y ${game.y.toFixed(3)}   vy ${game.vy.toFixed(3)}   flaps ${game.flaps}`,
            `tempo ${game.tempo.toFixed(2)}   hover ${(config.gravity / config.kick).toFixed(2)} flaps/s`,
          ]
        : [
            `x ${wings.x.toFixed(3)}  y ${wings.y.toFixed(3)}  vx ${wings.vx.toFixed(2)}  vy ${wings.vy.toFixed(2)}`,
            `tempo L ${wings.tempo[0].toFixed(2)}  R ${wings.tempo[1].toFixed(2)}  diff ${wings.tempoDiff.toFixed(2)}`,
          ];
    drawDebug(ctx, cssH, [
      `fps ${fps.toFixed(0)}   ${mode}   screen ${screen}   phase ${current().phase}`,
      ...state,
      `gravity ${config.gravity}  kick ${config.kick}  drag ${config.drag}`,
      bobLine(0),
      bobLine(1),
      `sim ${simOn ? `${simL.model.lengthCm.toFixed(1)} / ${simR.model.lengthCm.toFixed(1)} cm` : 'off'}   tracker ${tracker.status} ${tracker.swings[0].flaps}/${tracker.swings[1].flaps}`,
    ]);
  }
}
requestAnimationFrame(frame);

// Bring the camera back after a reload if it was on before.
if (Tracker.wantsCamera()) void tracker.startCamera();

// Handy in the console while tuning.
Object.assign(window, { game, wings, bus, simL, simR, tracker, config, wingsConfig, sound });
