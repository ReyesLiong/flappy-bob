import { config } from './config';
import type { Wing } from '../input/bus';
import { crashQuip, type CrashKind } from './quips';

export type Phase = 'ready' | 'flying' | 'crashed';
export type Mode = 'solo';

export interface Obstacle {
  x: number;
  gapY: number;
  gap: number;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export class Game {
  mode: Mode = 'solo';
  phase: Phase = 'ready';
  y = 0.5;
  vy = 0;
  tilt = 0;
  distance = 0;
  time = 0;
  crashedFor = 0;
  /** Flap animation per wing, 1 just flapped, falling to 0. Left then right. */
  wing: [number, number] = [0, 0];
  tempo = 0; // flaps per second, smoothed
  flaps = 0;
  /** The result card's headline and line for the last crash. */
  headline = '';
  reason = '';
  crashKind: CrashKind | null = null;
  obstacles: Obstacle[] = [];

  private lastFlapTime = -10;
  private nextX = config.firstObstacle;
  private count = 0;
  private lastGapY = 0.5;

  reset() {
    this.phase = 'ready';
    this.y = 0.5;
    this.vy = 0;
    this.tilt = 0;
    this.distance = 0;
    this.crashedFor = 0;
    this.wing = [0, 0];
    this.tempo = 0;
    this.flaps = 0;
    this.obstacles = [];
    this.lastFlapTime = -10;
    this.nextX = config.firstObstacle;
    this.count = 0;
    this.lastGapY = 0.5;
  }

  get metres() {
    return this.distance * config.metresPerScreen;
  }

  flap(wing: Wing, power = 1) {
    if (this.phase === 'crashed') return;
    if (this.phase === 'ready') this.phase = 'flying';
    // Solo: every crossing flaps both wings.
    const full = this.mode === 'solo' || wing === 'both';
    this.vy -= config.kick * (full ? 1 : 0.5) * power;
    if (full || wing === 'left') this.wing[0] = 1;
    if (full || wing === 'right') this.wing[1] = 1;
    this.flaps++;
    const gap = this.time - this.lastFlapTime;
    if (gap > 0.05 && gap < 2) {
      const inst = 1 / gap;
      this.tempo = this.tempo > 0 ? this.tempo * 0.6 + inst * 0.4 : inst;
    }
    this.lastFlapTime = this.time;
  }

  update(dt: number) {
    this.time += dt;
    this.wing[0] = Math.max(0, this.wing[0] - dt * 5);
    this.wing[1] = Math.max(0, this.wing[1] - dt * 5);
    if (this.time - this.lastFlapTime > 1.5) this.tempo = 0;

    if (this.phase === 'ready') {
      this.y = 0.5 + 0.012 * Math.sin(this.time * 3);
      return;
    }
    if (this.phase === 'crashed') {
      this.crashedFor += dt;
      if (this.y < 1.3) {
        this.vy += config.gravity * 2 * dt;
        this.y += this.vy * dt;
        this.tilt += dt * 7;
      }
      return;
    }

    this.vy += (config.gravity - config.drag * this.vy) * dt;
    this.y += this.vy * dt;
    this.distance += config.speed * dt;

    const r = config.bobRadius;
    if (this.y < r) {
      this.y = r;
      this.vy = Math.max(0, this.vy);
    }

    while (this.nextX < this.distance + 3) this.spawn();
    while (this.obstacles.length && this.obstacles[0].x < this.distance - 1.5) this.obstacles.shift();

    if (this.y > config.floor - r) this.crash('floor');
    else if (this.hitsObstacle()) this.crash('obstacle');
  }

  private spawn() {
    const gap = Math.max(config.gapMin, config.gapStart - this.count * config.gapShrink);
    const lo = config.margin + gap / 2;
    const hi = 1 - config.margin - gap / 2;
    const shift = this.count === 0 ? 0 : (Math.random() * 2 - 1) * config.maxGapShift;
    const gapY = clamp(this.lastGapY + shift, lo, hi);
    this.obstacles.push({ x: this.nextX, gapY, gap });
    this.lastGapY = gapY;
    this.nextX += config.spacing;
    this.count++;
  }

  private hitsObstacle(): boolean {
    const r = config.bobRadius * 0.85; // a little forgiving
    const half = config.obstacleWidth / 2;
    for (const o of this.obstacles) {
      if (Math.abs(this.distance - o.x) > half + r) continue;
      const top = o.gapY - o.gap / 2;
      const bottom = o.gapY + o.gap / 2;
      if (this.circleHitsRect(r, o.x - half, o.x + half, -1, top)) return true;
      if (this.circleHitsRect(r, o.x - half, o.x + half, bottom, 2)) return true;
    }
    return false;
  }

  private circleHitsRect(r: number, x0: number, x1: number, y0: number, y1: number) {
    const nx = clamp(this.distance, x0, x1);
    const ny = clamp(this.y, y0, y1);
    const dx = this.distance - nx;
    const dy = this.y - ny;
    return dx * dx + dy * dy < r * r;
  }

  private crash(kind: CrashKind) {
    this.phase = 'crashed';
    this.crashKind = kind;
    const quip = crashQuip(kind);
    this.headline = quip.headline;
    this.reason = quip.line;
    this.crashedFor = 0;
    this.vy = -0.5;
  }
}
