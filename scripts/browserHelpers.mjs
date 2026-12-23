// Shared by the smoke test, the drawing check and the screenshot script:
// starts the Vite development server in-process, launches a headless browser
// that can draw WebGL without a GPU (SwiftShader), and draws on the map with
// a mouse pointer or real touches.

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
export async function dragAlongTiles(page, tiles, beforeLifting = async () => {}) {
  const middle = tiles[Math.floor(tiles.length / 2)];
  await page.evaluate((tile) => window.cogwakeDevelopment.lookAtTile(tile), middle);
  const points = await tilesOnceCameraRests(page, tiles);
  if (points.length < 2 || points.some((point) => point === null)) {
    return false;
  }
  const [first, ...rest] = points;
  await page.mouse.move(first.left, first.top);
  await page.mouse.down();
  for (const point of rest) {
    await page.mouse.move(point.left, point.top, { steps: 4 });
  }
  await beforeLifting();
  await page.mouse.up();
  await page.waitForTimeout(200);
  return true;
}

/**
 * Where the tiles lie on screen once the camera has stopped gliding: read
 * any sooner, the pointer would come down beside them. The glide is counted
 * in drawn frames, not seconds, for software rendering may take a second
 * over each.
 */
function tilesOnceCameraRests(page, tiles) {
  return page.evaluate(async (stretch) => {
    const restingFrames = 3;
    const restsWithinPixels = 0.3;
    const longestGlideFrames = 600;
    const nextFrame = () => new Promise((resolve) => requestAnimationFrame(resolve));
    const read = () => stretch.map((tile) => window.cogwakeDevelopment.tileOnScreen(tile));
    const moved = (now, before) => now.some((point, index) => {
      const last = before[index];
      return point === null || last === null ? point !== last : Math.hypot(point.left - last.left, point.top - last.top) > restsWithinPixels;
    });
    let points = read();
    let framesAtRest = 0;
    for (let frame = 0; frame < longestGlideFrames && framesAtRest < restingFrames; frame += 1) {
      await nextFrame();
      const now = read();
      framesAtRest = moved(now, points) || now.includes(null) ? 0 : framesAtRest + 1;
      points = now;
    }
    return points;
  }, tiles);
}

/**
 * Real touches, sent through the browser's input layer so the page sees the
 * same pointer events a finger makes. Each finger is `{ left, top }` in CSS
 * pixels. A finger that moves glides there in small steps, a frame apart, so
 * the game sees every tile on the way.
 */
export class Touchscreen {
  static async on(page) {
    return new Touchscreen(page, await page.context().newCDPSession(page));
  }

  constructor(page, session) {
    this.page = page;
    this.session = session;
    this.fingers = new Map();
  }

  async down(fingerId, point) {
    this.fingers.set(fingerId, point);
    await this.send('touchStart');
  }

  async moveTo(fingerId, point) {
    const from = this.fingers.get(fingerId);
    const steps = Math.max(3, Math.ceil(Math.hypot(point.left - from.left, point.top - from.top) / 12));
    for (let step = 1; step <= steps; step += 1) {
      this.fingers.set(fingerId, { left: from.left + ((point.left - from.left) * step) / steps, top: from.top + ((point.top - from.top) * step) / steps });
      await this.send('touchMove');
      await this.page.waitForTimeout(20);
    }
  }

  async up(fingerId) {
    this.fingers.delete(fingerId);
    // The fingers still down are listed; the one missing is lifted.
    await this.send('touchEnd');
  }

  /** One finger down at the first point, through the rest, held still a moment before lifting (so it does not fling). */
  async drag(points, { beforeLifting } = {}) {
    const [first, ...rest] = points;
    await this.down(0, first);
    await this.page.waitForTimeout(40);
    for (const point of rest) {
      await this.moveTo(0, point);
    }
    await this.page.waitForTimeout(150);
    if (beforeLifting !== undefined) {
      await beforeLifting();
    }
    await this.up(0);
    await this.page.waitForTimeout(150);
  }

  /**
   * Down and up sent together: software rendering can take a second over a
   * frame, and waiting for the page to take the touch before lifting would
   * make a tap look like a long press.
   */
  async tap(point) {
    this.fingers.set(0, point);
    const down = this.send('touchStart');
    this.fingers.delete(0);
    await Promise.all([down, this.send('touchEnd')]);
    await this.page.waitForTimeout(150);
  }

  async send(type) {
    const touchPoints = [...this.fingers].map(([id, point]) => ({ x: point.left, y: point.top, id, radiusX: 4, radiusY: 4, force: 1 }));
    await this.session.send('Input.dispatchTouchEvent', { type, touchPoints });
  }
}
