// All sound is synthesised here, with no asset files and no network.
// Sound is optional: the game plays the same when it is muted or the browser blocks audio.

import type { Wing } from '../input/bus';

const MUTE_KEY = 'flappybob.muted';
const DRONE_HZ = 220;

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let drone: { right: OscillatorNode; gain: GainNode } | null = null;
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

function crash() {
  if (!ctx || !master) return;
  blip(320, 50, 0.5, 0.3, 0, 'sawtooth');
  const t = ctx.currentTime;
  const len = Math.floor(ctx.sampleRate * 0.35);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource();
  const filter = ctx.createBiquadFilter();
  const gain = ctx.createGain();
  src.buffer = buf;
  filter.type = 'lowpass';
  filter.frequency.value = 900;
  gain.gain.value = 0.35;
  src.connect(filter).connect(gain).connect(master);
  src.start(t);
}

/**
 * The theme, heard: two steady tones, one per wing. In sync they are the same note.
 * As the wings fall out of sync the right one drifts sharp, and the two beat against each other.
 * sync is 1 together to 0 apart. Call every frame.
 */
function setSync(sync: number, flying: boolean) {
  if (!ctx || !master) return;
  if (!drone) {
    const gain = ctx.createGain();
    gain.gain.value = 0;
    gain.connect(master);
    const voice = (pan: number) => {
      const osc = ctx!.createOscillator();
      const panner = ctx!.createStereoPanner();
      osc.type = 'sine';
      osc.frequency.value = DRONE_HZ;
      panner.pan.value = pan;
      osc.connect(panner).connect(gain);
      osc.start();
      return osc;
    };
    voice(-0.4);
    drone = { right: voice(0.4), gain };
  }
  const t = ctx.currentTime;
  const apart = Math.min(1, Math.max(0, 1 - sync));
  drone.right.frequency.setTargetAtTime(DRONE_HZ + apart * 7, t, 0.08);
  drone.gain.gain.setTargetAtTime(flying ? 0.05 + apart * 0.05 : 0, t, 0.15);
}

export const sound = { unlock, toggleMute, flap, hoop, crash, setSync, isMuted: () => muted };
