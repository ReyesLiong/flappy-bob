import type { InputBus } from './bus';

// Always active. This is the demo fallback: Space flaps both wings, F left, J right.
export function attachKeyboard(bus: InputBus) {
  window.addEventListener('keydown', (e) => {
    if (e.repeat) return;
    if (e.code === 'Space') {
      e.preventDefault();
      bus.flap('both', 'keyboard');
    } else if (e.code === 'KeyF') {
      bus.flap('left', 'keyboard');
    } else if (e.code === 'KeyJ') {
      bus.flap('right', 'keyboard');
    }
  });
}
