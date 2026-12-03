import { defineConfig } from 'vite';

// Relative asset paths, so the built game works from any sub-path,
// such as GitHub Pages at /tower-defense/.
export default defineConfig({
  base: './',
});
