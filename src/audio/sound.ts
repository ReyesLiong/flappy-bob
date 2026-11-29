// All sound is synthesised here, with no asset files and no network.
// Sound is optional: the game plays the same when it is muted or the browser blocks audio.

import type { CrashKind } from '../game/quips';
import type { Wing } from '../input/bus';

const MUTE_KEY = 'flappybob.muted';

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let muted = localStorage.getItem(MUTE_KEY) === '1';

/** Browsers only allow sound after a key press, so call this from a key handler. */
function unlock() {
  try {
    if (!ctx) {
      ctx = new AudioContext();
      master = ctx.createGain();
      master.gain.value = muted ? 0 : 1;
      master.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') void ctx.resume();
  } catch {
    ctx = null; // no audio on this machine: stay silent
  }
}

function toggleMute(): boolean {
  muted = !muted;
  localStorage.setItem(MUTE_KEY, muted ? '1' : '0');
  if (ctx && master) master.gain.setTargetAtTime(muted ? 0 : 1, ctx.currentTime, 0.02);
  return muted;
}

/** One short note that slides from one pitch to another and fades. pan is -1 left to 1 right. */
function blip(from: number, to: number, dur: number, vol: number, pan: number, type: OscillatorType, delay = 0) {
  if (!ctx || !master) return;
  const t = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  const panner = ctx.createStereoPanner();
  osc.type = type;
  osc.frequency.setValueAtTime(from, t);
  osc.frequency.exponentialRampToValueAtTime(to, t + dur);
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(vol, t + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  panner.pan.value = pan;
  osc.connect(gain).connect(panner).connect(master);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

/** A wing beat. The left wing is lower and on the left, the right wing higher and on the right. */
function flap(wing: Wing) {
  if (wing === 'left' || wing === 'both') blip(300, 150, 0.11, 0.22, wing === 'both' ? -0.3 : -0.8, 'triangle');
  if (wing === 'right' || wing === 'both') blip(400, 200, 0.11, 0.22, wing === 'both' ? 0.3 : 0.8, 'triangle');
}

/** Through a hoop: two rising notes, three for a bullseye. */
function hoop(bullseye: boolean) {
  blip(880, 880, 0.14, 0.2, 0, 'sine');
  blip(1320, 1320, 0.18, 0.2, 0, 'sine', 0.09);
  if (bullseye) blip(1760, 1760, 0.26, 0.2, 0, 'sine', 0.18);
}

/** A burst of filtered noise: thuds, bonks and splats. */
function noise(dur: number, vol: number, cutoff: number, delay = 0) {
  if (!ctx || !master) return;
  const len = Math.floor(ctx.sampleRate * dur);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource();
  const filter = ctx.createBiquadFilter();
  const gain = ctx.createGain();
  src.buffer = buf;
  filter.type = 'lowpass';
  filter.frequency.value = cutoff;
  gain.gain.value = vol;
  src.connect(filter).connect(gain).connect(master);
  src.start(ctx.currentTime + delay);
}

const thud = (delay = 0) => {
  blip(150, 42, 0.2, 0.45, 0, 'sine', delay);
  noise(0.3, 0.35, 700, delay);
};

/**
 * Each kind of crash gets its own little score, timed to the animation in renderPixel.ts.
 * floor: a thud, then four sad falling notes.
 * hoop: a clang off the rim, a rising whistle as Bob sails away, a ding as he vanishes.
 * obstacle and rim: a bonk, a falling whistle as he drops, a thud when he lands.
 */
function crash(kind: CrashKind) {
  if (kind === 'floor') {
    thud();
    const notes = [392, 370, 349];
    notes.forEach((f, i) => blip(f, f, 0.2, 0.15, 0, 'triangle', 0.5 + i * 0.24));
    blip(330, 262, 0.6, 0.15, 0, 'triangle', 0.5 + 3 * 0.24);
  } else if (kind === 'hoop') {
    blip(1245, 1245, 0.35, 0.16, 0, 'sine');
    blip(1860, 1860, 0.3, 0.12, 0, 'sine');
    noise(0.08, 0.2, 3000);
    blip(600, 2600, 0.85, 0.11, 0, 'sine', 0.28);
    blip(2637, 2637, 0.3, 0.14, 0, 'sine', 1.13);
    blip(3520, 3520, 0.3, 0.1, 0, 'sine', 1.19);
  } else {
    blip(220, 110, 0.12, 0.22, 0, 'square');
    noise(0.1, 0.3, 1200);
    blip(1500, 350, 0.5, 0.11, 0, 'sine', 0.3);
    thud(0.8);
  }
}

export const sound = { unlock, toggleMute, flap, hoop, crash, isMuted: () => muted };
