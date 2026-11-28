import { config } from './game/config';
import { Game } from './game/game';
import { InputBus } from './input/bus';
import { attachKeyboard } from './input/keyboard';
import { SimPendulum } from './input/sim';
import { Tracker } from './tracker/tracker';
import { drawCalibration, previewPoint } from './ui/calibrate';
import { drawDebug, drawGame, drawTitle } from './ui/render';

type Screen = 'title' | 'play' | 'calibrate';

const canvas = document.getElementById('game') as HTMLCanvasElement;
const ctx = canvas.getContext('2d')!;

const bus = new InputBus();
const game = new Game();
const sim = new SimPendulum(bus, 0, 'left');
const tracker = new Tracker(bus, 0, 'left');
attachKeyboard(bus);

let screen: Screen = 'title';
let debug = false;
let best = Number(localStorage.getItem('flappybob.best') ?? 0) || 0;
const held = new Set<string>();

// Every input source arrives here as a flap.
bus.onFlap((e) => {
  if (screen === 'title') {
    if (e.source === 'keyboard' && e.wing === 'both') startPlay();
    return;
  }
  if (screen !== 'play') return;
  if (game.phase === 'crashed') {
    // Only a key restarts, so a still swinging weight cannot skip the result.
    if (e.source === 'keyboard' && e.wing === 'both' && game.crashedFor > 0.6) game.reset();
    return;
  }
  game.flap(e.wing);
});

function startPlay() {
  game.reset();
  screen = 'play';
}

window.addEventListener('keydown', (e) => {
  held.add(e.code);
  if (e.code === 'ArrowUp' || e.code === 'ArrowDown') e.preventDefault();
  if (e.repeat) return;
  switch (e.code) {
    case 'KeyR':
      game.reset();
      screen = 'title';
      break;
    case 'KeyD':
      debug = !debug;
      break;
    case 'KeyS':
      sim.enabled = !sim.enabled;
      if (!sim.enabled && bus.bobs[0].source === 'sim') bus.bobs[0].active = false;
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
      else if (screen === 'play' && game.phase === 'crashed') game.reset();
      break;
    case 'KeyV':
      if (screen === 'calibrate') tracker.toggleSynthetic();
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

let last = performance.now();
let fps = 60;
let clock = 0;

function frame(now: number) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  clock += dt;
  if (dt > 0) fps = fps * 0.95 + (1 / dt) * 0.05;
  const pull = (held.has('ArrowUp') ? 1 : 0) - (held.has('ArrowDown') ? 1 : 0);

  sim.update(dt, pull);
  tracker.update(now, dt, pull);

  if (screen === 'play') {
    const wasFlying = game.phase === 'flying';
    game.update(dt);
    if (wasFlying && game.phase === 'crashed' && game.metres > best) {
      best = game.metres;
      localStorage.setItem('flappybob.best', best.toFixed(2));
    }
    drawGame(ctx, cssW, cssH, game, bus, best);
  } else if (screen === 'calibrate') {
    const truth = tracker.status === 'synthetic' ? tracker.synth.model.crossings : null;
    drawCalibration(ctx, cssW, cssH, tracker, truth);
  } else {
    drawTitle(ctx, cssW, cssH, clock, sim.enabled, tracker.running);
  }

  if (debug) {
    const b = bus.bobs[0];
    drawDebug(ctx, cssH, [
      `fps ${fps.toFixed(0)}   screen ${screen}   phase ${game.phase}`,
      `y ${game.y.toFixed(3)}   vy ${game.vy.toFixed(3)}   flaps ${game.flaps}`,
      `tempo ${game.tempo.toFixed(2)}   hover ${(config.gravity / config.kick).toFixed(2)} flaps/s`,
      `gravity ${config.gravity}  kick ${config.kick}  drag ${config.drag}`,
      `bob0 ${b.active ? b.source : 'idle'}  swing ${b.swing.toFixed(2)}  ${b.flapsPerSec.toFixed(2)}/s`,
      `sim ${sim.enabled ? `${sim.model.lengthCm.toFixed(1)} cm` : 'off'}   tracker ${tracker.status} ${tracker.swing.flaps}`,
    ]);
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Bring the camera back after a reload if it was on before.
if (Tracker.wantsCamera()) void tracker.startCamera();

// Handy in the console while tuning.
Object.assign(window, { game, bus, sim, tracker, config });
