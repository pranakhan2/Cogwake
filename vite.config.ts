// Vite configuration: builds the browser game from index.html into dist/.
import { defineConfig } from 'vite';

export default defineConfig({
  // Relative asset paths so the build also works inside Capacitor and Tauri shells.
  base: './',
  build: {
    outDir: 'dist',
    // Three.js alone is larger than Vite's default warning size.
    chunkSizeWarningLimit: 2000,
  },
});
