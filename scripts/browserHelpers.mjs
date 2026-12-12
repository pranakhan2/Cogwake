// Shared by the smoke test and the screenshot script: starts the Vite
// development server in-process, launches a headless browser that can
// draw WebGL without a GPU (SwiftShader), and draws on the map with a pointer.

import { createRequire } from 'node:module';
import { createServer } from 'vite';

const require = createRequire(import.meta.url);

export async function startDevelopmentServer() {
  // No hot reloading: other developers' edits must not reload the page in the middle of a run.
  const server = await createServer({ server: { port: 0, host: '127.0.0.1', hmr: false }, logLevel: 'error' });
  await server.listen();
  const address = server.httpServer.address();
  return {
    url: `http://127.0.0.1:${address.port}/`,
    close: () => server.close(),
  };
}

export async function launchBrowser() {
  // Playwright is pre-installed in the development container rather than listed in package.json.
  const { chromium } = require('playwright');
  return chromium.launch({
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
  });
}

/** Collects console errors and uncaught page errors, so a run can fail on any of them. */
export function collectPageErrors(page) {
  const errors = [];
  page.on('console', (message) => {
    if (message.type() === 'error') {
      errors.push(`console: ${message.text()}`);
    }
  });
  page.on('pageerror', (error) => errors.push(`page: ${error.message}`));
  return errors;
}

/** The established preview world is built in the page before the game appears, which takes a while in software rendering. */
export async function waitForGame(page) {
  await page.waitForFunction(() => window.cogwakeDevelopment !== undefined, null, { timeout: 120000 });
}

/**
 * Centres the camera on the stretch, then drags the left button through each
 * tile's centre, as a player draws track or road. False if a tile is behind the camera.
 */
export async function dragAlongTiles(page, tiles) {
  const middle = tiles[Math.floor(tiles.length / 2)];
  await page.evaluate((tile) => window.cogwakeDevelopment.lookAtTile(tile), middle);
  await page.waitForTimeout(1800);
  const points = await page.evaluate((stretch) => stretch.map((tile) => window.cogwakeDevelopment.tileOnScreen(tile)), tiles);
  if (points.length < 2 || points.some((point) => point === null)) {
    return false;
  }
  const [first, ...rest] = points;
  await page.mouse.move(first.left, first.top);
  await page.mouse.down();
  for (const point of rest) {
    await page.mouse.move(point.left, point.top, { steps: 4 });
  }
  await page.mouse.up();
  await page.waitForTimeout(200);
  return true;
}
