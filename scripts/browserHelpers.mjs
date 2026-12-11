// Shared by the smoke test and the screenshot script: starts the Vite
// development server in-process and launches a headless browser that can
// draw WebGL without a GPU (SwiftShader).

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

export async function waitForGame(page) {
  await page.waitForFunction(() => window.cogwakeDevelopment !== undefined, null, { timeout: 30000 });
}
