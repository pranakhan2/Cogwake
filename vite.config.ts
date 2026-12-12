// Vite configuration: builds the browser game from index.html into dist/.
import { defineConfig } from 'vite';
import { menuThemeFileNames } from './src/interface/frontEnd/music/menuTheme';

/** The project carries no Node type definitions, so the one function needed from 'node:fs' is typed here. */
interface FileSystem {
  existsSync(path: URL): boolean;
}
const fileSystemModuleName = 'node:fs';
const { existsSync } = (await import(fileSystemModuleName)) as FileSystem;

/**
 * The menu theme's slot (see src/interface/frontEnd/music/menuTheme.ts).
 * Only the files that exist are offered to the browser, so the game never
 * asks for a song that is not there (which would log a missing-file error).
 * Read when the development server starts or the game is built.
 */
const menuThemeFiles = menuThemeFileNames.filter((fileName) =>
  existsSync(new URL(`./public/audio/${fileName}`, import.meta.url)),
);

export default defineConfig({
  // Relative asset paths so the build also works inside Capacitor and Tauri shells.
  base: './',
  define: {
    __MENU_THEME_FILES__: JSON.stringify(menuThemeFiles),
  },
  build: {
    outDir: 'dist',
    // Three.js alone is larger than Vite's default warning size.
    chunkSizeWarningLimit: 2000,
  },
});
