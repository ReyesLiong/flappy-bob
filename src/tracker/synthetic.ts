import { PendulumModel } from '../input/sim';

/**
 * A fake camera picture: a pink weight swinging in front of legs and clutter.
 * It lets the tracker be tested end to end with no camera and no rig.
 */
export class SyntheticCamera {
  model = new PendulumModel();

  update(dt: number, pull: number) {
    this.model.step(dt, pull);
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
    ctx.fillStyle = '#b3323a';
    ctx.fillRect(W * 0.33, 0, W * 0.32, H * 0.12);
    ctx.fillStyle = '#e08a2e';
    ctx.fillRect(W * 0.05, H * 0.55, W * 0.12, H * 0.25);
    // Pole, string and weight.
    const px = W / 2;
    const py = 24;
    ctx.fillStyle = '#c9b48a';
    ctx.fillRect(0, py - 5, W, 10);
    const len = this.model.lengthCm * 5;
    const dx = 50 * this.model.swing + (Math.random() - 0.5);
    const bx = px + dx;
    const by = py + Math.sqrt(Math.max(1, len * len - dx * dx));
    ctx.strokeStyle = '#e8e8e8';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(bx, by);
    ctx.stroke();
    ctx.fillStyle = '#ff3fa4';
    ctx.beginPath();
    ctx.arc(bx, by, 17, 0, Math.PI * 2);
    ctx.fill();
  }
}
