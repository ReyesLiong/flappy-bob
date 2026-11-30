import { defineConfig } from 'vite';

// Relative asset paths, so the same build runs locally and from GitHub Pages under /flappy-bob/.
export default defineConfig({ base: './' });
