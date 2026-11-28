import { sound } from './audio/sound';
import { config, wingsConfig } from './game/config';
import { Game } from './game/game';
import { WingsGame } from './game/wings';
import { InputBus } from './input/bus';
import { attachKeyboard } from './input/keyboard';
import { SimPendulum } from './input/sim';
import { Tracker } from './tracker/tracker';
import { drawCalibration, previewPoint } from './ui/calibrate';
import { drawDebug, drawGame, drawTitle } from './ui/render';
import { drawTitleNeon, drawWingsNeon } from './ui/renderNeon';
import { drawSoloPixel, drawTitlePixel, drawWingsPixel } from './ui/renderPixel';
import { drawWings } from './ui/renderWings';

type Screen = 'title' | 'play' | 'calibrate';
type Mode = 'solo' | 'wings';
type Look = 'classic' | 'neon' | 'pixel';
const LOOKS: Look[] = ['classic', 'neon', 'pixel'];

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
// The look is separate from the mode. Neon restyles Wings and the title (Solo keeps the notebook).
// Pixel restyles everything.
const savedLook = localStorage.getItem('flappybob.look') as Look | null;
let look: Look = savedLook && LOOKS.includes(savedLook) ? savedLook : 'pixel';
let debug = false;
let simOn = false;
let bestSolo = Number(localStorage.getItem('flappybob.best') ?? 0) || 0;
let bestWings = Number(localStorage.getItem('flappybob.best.wings') ?? 0) || 0;
const held = new Set<string>();

const current = () => (mode === 'solo' ? game : wings);

// Every input source arrives here as a flap.
bus.onFlap((e) => {
  if (screen === 'title') {
    if (e.source === 'keyboard' && e.wing === 'both') startPlay();
    return;
  }
  if (screen !== 'play') return;
  // Solo flies on one weight. If both colours are set, the left weight is the one.
  if (mode === 'solo' && e.source === 'tracker' && e.wing === 'right' && tracker.settings[0].target) return;
  const g = current();
  if (g.phase === 'crashed') {
    // Only a key restarts, so a still swinging weight cannot skip the result.
    if (e.source === 'keyboard' && e.wing === 'both' && g.crashedFor > 0.6) fresh();
    return;
  }
  g.flap(e.wing);
  sound.flap(e.wing);
});

function startPlay() {
  fresh();
  screen = 'play';
}

/** New attempt: reset the game and put the simulated strings back to the hover length, in step. */
function fresh() {
  current().reset();
  for (const s of [simL, simR]) {
    s.model.lengthCm = 25;
    s.model.phase = 0;
  }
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
    case 'KeyN':
      if (screen === 'title') {
        look = LOOKS[(LOOKS.indexOf(look) + 1) % LOOKS.length];
        localStorage.setItem('flappybob.look', look);
      }
      break;
    case 'Digit1':
      if (screen === 'title') setMode('solo');
      break;
    case 'Digit2':
      if (screen === 'title') setMode('wings');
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

  if (screen === 'play' && mode === 'solo') {
    const wasFlying = game.phase === 'flying';
    advance(game, dt);
    if (wasFlying && game.phase === 'crashed') sound.crash();
    if (wasFlying && game.phase === 'crashed' && game.metres > bestSolo) {
      bestSolo = game.metres;
      localStorage.setItem('flappybob.best', bestSolo.toFixed(2));
    }
    if (look === 'pixel') drawSoloPixel(ctx, cssW, cssH, game, bus, bestSolo);
    else drawGame(ctx, cssW, cssH, game, bus, bestSolo);
  } else if (screen === 'play') {
    const wasFlying = wings.phase === 'flying';
    const threadedBefore = wings.threaded;
    advance(wings, dt);
    if (wings.threaded > threadedBefore) sound.hoop(wings.passBullseye);
    if (wasFlying && wings.phase === 'crashed') sound.crash();
    if (wasFlying && wings.phase === 'crashed' && wings.threaded > bestWings) {
      bestWings = wings.threaded;
      localStorage.setItem('flappybob.best.wings', String(bestWings));
    }
    if (look === 'pixel') drawWingsPixel(ctx, cssW, cssH, wings, bus, bestWings);
    else if (look === 'neon') drawWingsNeon(ctx, cssW, cssH, wings, bus, bestWings);
    else drawWings(ctx, cssW, cssH, wings, bus, bestWings);
  } else if (screen === 'calibrate') {
    const truth: [number, number] | null =
      tracker.status === 'synthetic' ? [tracker.synth.models[0].crossings, tracker.synth.models[1].crossings] : null;
    drawCalibration(ctx, cssW, cssH, tracker, truth);
  } else {
    if (look === 'pixel') drawTitlePixel(ctx, cssW, cssH, clock, mode, simOn, tracker.running);
    else if (look === 'neon') drawTitleNeon(ctx, cssW, cssH, clock, mode, simOn, tracker.running);
    else drawTitle(ctx, cssW, cssH, clock, mode, simOn, tracker.running);
  }

  sound.setSync(wings.sync, screen === 'play' && mode === 'wings' && wings.phase === 'flying');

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
      `fps ${fps.toFixed(0)}   ${mode}   ${look}   screen ${screen}   phase ${current().phase}`,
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
