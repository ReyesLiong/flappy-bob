import { sound } from './audio/sound';
import { applyDifficulty, config, wingsConfig, type Difficulty } from './game/config';
import { Game } from './game/game';
import { WingsGame } from './game/wings';
import { InputBus } from './input/bus';
import { attachKeyboard } from './input/keyboard';
import { SimPendulum } from './input/sim';
import { Tracker } from './tracker/tracker';
import { drawCalibration, previewPoint } from './ui/calibrate';
import { drawDebug } from './ui/render';
import { drawSoloPixel, drawTitlePixel, drawWingsPixel } from './ui/renderPixel';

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
let mode: Mode = localStorage.getItem('flappybob.mode') === 'solo' ? 'solo' : 'wings';
let debug = false;
let simOn = false;
const held = new Set<string>();

// Difficulty. E on the title steps through easy, medium and hard. Until someone picks, it is easy when the
// camera is flying Bob and hard on keys and simulated pendulums.
const savedDifficulty = localStorage.getItem('flappybob.difficulty');
let chosenDifficulty: Difficulty | null = savedDifficulty === 'easy' || savedDifficulty === 'medium' || savedDifficulty === 'hard' ? savedDifficulty : null;
let difficulty: Difficulty = 'hard';
/** True when the camera has at least one colour to follow, so the weights (or hands) can drive. */
const cameraFlies = () => tracker.running && tracker.settings.some((t) => t.target !== null);
function syncDifficulty() {
  const want = chosenDifficulty ?? (cameraFlies() ? 'easy' : 'hard');
  if (want === difficulty) return;
  difficulty = want;
  applyDifficulty(want);
}

// Best scores are kept apart for each difficulty, so an easy run cannot top the hard board.
const bestKey = (m: Mode) => `flappybob.best${m === 'wings' ? '.wings' : ''}${difficulty === 'easy' ? '.flat' : difficulty === 'medium' ? '.easy' : ''}`; // medium was called easy before Sun 12:50
const best = (m: Mode) => Number(localStorage.getItem(bestKey(m)) ?? 0) || 0;

// The weights also work the menus, so nobody has to reach for the keyboard.
// Title: swing for HOLD_START seconds to start.
// After a crash, once the result card is up: keep swinging for HOLD_AGAIN seconds to fly again,
// or stop the weights and swing them again, which restarts at once.
const HOLD_START = 1.5;
const HOLD_AGAIN = 3;
const CARD_UP = 2.5; // seconds after a crash before the weights can restart, so the result is seen
const STILL = 1; // seconds without a flap that count as the weights being stopped
let lastSwingAt = -1e9; // game clock time of the last flap the camera saw
let menuHold = 0;
let stilled = false;

const current = () => (mode === 'solo' ? game : wings);

// Every input source arrives here as a flap.
bus.onFlap((e) => {
  if (e.source === 'tracker') lastSwingAt = clock;
  if (screen === 'title') {
    if (e.source === 'keyboard' && e.wing === 'both') startPlay();
    return;
  }
  if (screen !== 'play') return;
  // Solo flies on one weight. If both colours are set, the left weight is the one.
  if (mode === 'solo' && e.source === 'tracker' && e.wing === 'right' && tracker.settings[0].target) return;
  const g = current();
  if (g.phase === 'crashed') {
    // A key restarts here. The weights restart through menuStep, which waits for the result
    // card first, so a still swinging weight cannot skip it.
    if (e.source === 'keyboard' && e.wing === 'both' && g.crashedFor > 0.6) fresh();
    return;
  }
  // A hand stroke is one flap where a swinging weight gives two, so it counts for more.
  g.flap(e.wing, e.source === 'tracker' && tracker.control === 'hands' ? config.handsPower : 1);
  sound.flap(e.wing);
});

function startPlay() {
  fresh();
  screen = 'play';
}

/** New attempt: reset the game and put the simulated strings back to the hover length, in step. */
function fresh() {
  syncDifficulty();
  menuHold = 0;
  stilled = false;
  current().reset();
  for (const s of [simL, simR]) {
    s.model.lengthCm = 25;
    s.model.phase = 0;
  }
}

/** Lets the swinging weights start the game and fly again. Returns 0 to 1 for the progress bar. */
function menuStep(dt: number): number {
  const swinging = clock - lastSwingAt < 0.8;
  const g = current();
  if (screen === 'title') {
    menuHold = swinging ? menuHold + dt : 0;
    if (menuHold >= HOLD_START) startPlay();
    return menuHold / HOLD_START;
  }
  if (screen === 'play' && g.phase === 'crashed' && g.crashedFor > CARD_UP) {
    if (!swinging) {
      menuHold = 0;
      if (clock - lastSwingAt > STILL) stilled = true;
    } else if (stilled) {
      fresh();
    } else {
      menuHold += dt;
      if (menuHold >= HOLD_AGAIN) fresh();
    }
    return menuHold / HOLD_AGAIN;
  }
  menuHold = 0;
  stilled = false;
  return 0;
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
      current().reset();
      screen = 'title';
      break;
    case 'KeyD':
      debug = !debug;
      break;
    case 'KeyP':
      simOn = !simOn;
      applySim();
      break;
    case 'Digit1':
      if (screen === 'title') setMode('solo');
      break;
    case 'Digit2':
      if (screen === 'title') setMode('wings');
      break;
    case 'KeyE':
      if (screen === 'title') {
        syncDifficulty();
        chosenDifficulty = difficulty === 'easy' ? 'medium' : difficulty === 'medium' ? 'hard' : 'easy';
        localStorage.setItem('flappybob.difficulty', chosenDifficulty);
        syncDifficulty();
      }
      break;
    case 'KeyC':
      if (screen === 'calibrate') screen = 'title';
      else {
        screen = 'calibrate';
        if (!tracker.running) void tracker.startCamera();
      }
      break;
    case 'Escape':
      if (screen === 'calibrate') screen = 'title';
      break;
    case 'Enter':
      if (screen === 'title') startPlay();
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
  if (screen !== 'calibrate' || !tracker.running) return;
  const p = previewPoint(e.clientX, e.clientY, tracker);
  if (p) tracker.sampleAt(p.x, p.y);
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
  if (screen === 'title') syncDifficulty(); // so the title shows what the next flight will use
  const camera = cameraFlies();
  const menu = { camera, hands: tracker.control === 'hands', hold: camera ? menuStep(dt) : 0 };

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
    advance(wings, dt);
    if (wings.threaded > threadedBefore) sound.hoop(wings.passBullseye);
    if (wasFlying && wings.phase === 'crashed') sound.crash(wings.crashKind ?? 'floor');
    if (wasFlying && wings.phase === 'crashed' && wings.threaded > best('wings')) {
      localStorage.setItem(bestKey('wings'), String(wings.threaded));
    }
    drawWingsPixel(ctx, cssW, cssH, wings, bus, best('wings'), menu);
  } else if (screen === 'calibrate') {
    const truth: [number, number] | null =
      tracker.status === 'synthetic' ? [tracker.synth.models[0].crossings, tracker.synth.models[1].crossings] : null;
    drawCalibration(ctx, cssW, cssH, tracker, truth);
  } else {
    drawTitlePixel(ctx, cssW, cssH, clock, mode, simOn, tracker.running, difficulty, menu);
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
      `fps ${fps.toFixed(0)}   ${mode}   ${difficulty}   screen ${screen}   phase ${current().phase}`,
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
