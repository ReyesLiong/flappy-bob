// What the result card says after a crash. Our own lines, kept short enough for the card.

// floor: hit the ground. hoop: flew past a hoop without touching it. rim: flew into the ring itself.
// obstacle: hit a stack in Solo.
export type CrashKind = 'floor' | 'hoop' | 'rim' | 'obstacle';

const HEADLINE: Record<CrashKind, string> = {
  floor: 'SPLAT!',
  hoop: 'MISSED!',
  rim: 'BONK!',
  obstacle: 'BONK!',
};

const LINES: Record<CrashKind, string[]> = {
  floor: [
    'BOB IS NOW A PANCAKE',
    'GRAVITY 1, BOB 0',
    'THE FLOOR SAYS HELLO',
    'THAT WAS NOT A LANDING',
    'NEWTON SENDS HIS REGARDS',
    'BOB TRIED DIGGING INSTEAD',
  ],
  hoop: [
    'HOOP? WHAT HOOP?',
    'THE HOOP WAS OVER THERE',
    'THE WINGS STOPPED TALKING',
    'LEFT WING BLAMES RIGHT WING',
    'NOT EVEN CLOSE',
    'BOB WENT HIS OWN WAY',
  ],
  rim: [
    'BOB FOUND THE RIM',
    'THE HOLE IS IN THE MIDDLE',
    'CLOSE. NOT CLOSE ENOUGH',
    'THAT ONE DID NOT MOVE',
    'HEAD FIRST. BOLD CHOICE',
    'RING 1, BOB 0',
  ],
  obstacle: [
    'BOB FOUND THE BRASS',
    'THAT ONE DID NOT MOVE',
    'HEAD FIRST. BOLD CHOICE',
    'THE GAP WAS RIGHT THERE',
  ],
};

let lastLine = '';

/** A headline and a line for this kind of crash, never the same line twice running. */
export function crashQuip(kind: CrashKind): { headline: string; line: string } {
  const pool = LINES[kind].filter((l) => l !== lastLine);
  lastLine = pool[Math.floor(Math.random() * pool.length)];
  return { headline: HEADLINE[kind], line: lastLine };
}
