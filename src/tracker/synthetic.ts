import { PendulumModel } from '../input/sim';

// The same colours as the real weights (see PRESETS in colour.ts), so the built-in colours find them.
const COLOURS = ['#367365', '#a3493e']; // left weight green, right weight red

/**
 * A fake camera picture: a green and a red weight swinging in front of legs and clutter.
 * The red jumper is bigger than the red weight and almost the same colour, on purpose.
 * It lets the tracker be tested end to end with no camera and no rig.
 */
export class SyntheticCamera {
  models: [PendulumModel, PendulumModel] = [new PendulumModel(), new PendulumModel()];

  update(dt: number, pullLeft: number, pullRight: number) {
    this.models[0].step(dt, pullLeft);
    this.models[1].step(dt, pullRight);
  }

  draw(ctx: CanvasRenderingContext2D, W: number, H: number) {
    ctx.fillStyle = '#5d6672';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#8b8072';
    ctx.fillRect(0, H * 0.78, W, H * 0.22);
    // Clutter the tracker must ignore: jeans, a red jumper, an orange bag.
    ctx.fillStyle = '#2f4470';
    ctx.fillRect(W * 0.36, H * 0.1, W * 0.1, H * 0.75);
    ctx.fillRect(W * 0.52, H * 0.1, W * 0.1, H * 0.75);
    ctx.fillStyle = '#a54a44';
    ctx.fillRect(W * 0.33, 0, W * 0.32, H * 0.12);
    ctx.fillStyle = '#e08a2e';
    ctx.fillRect(W * 0.05, H * 0.55, W * 0.12, H * 0.25);
    // Pole, strings and weights.
    const py = 24;
    ctx.fillStyle = '#c9b48a';
    ctx.fillRect(0, py - 5, W, 10);
    for (const i of [0, 1] as const) {
      const m = this.models[i];
      const px = W * (i === 0 ? 0.3 : 0.7);
      const len = m.lengthCm * 5;
      const dx = 50 * m.swing + (Math.random() - 0.5);
      const bx = px + dx;
      const by = py + Math.sqrt(Math.max(1, len * len - dx * dx));
      ctx.strokeStyle = '#e8e8e8';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(bx, by);
      ctx.stroke();
      ctx.fillStyle = COLOURS[i];
      ctx.beginPath();
      ctx.arc(bx, by, 8, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}
