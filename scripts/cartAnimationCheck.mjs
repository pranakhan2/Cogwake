// Cart animation check: watches a hand cart rolling along a road, in the
// world preview's railway scenario and in the real game's established
// preview world, and checks through the development hooks that its pusher
// really walks: the stride phase and the wheel angle move on while the cart
// moves, and both stand still once it stops (the game is paused, so every
// cart stops). With `--frames` it also saves a contact sheet of frames
// following the cart to docs/screenshots/world/cart-animation-<place>.png.
//
// Run with `node scripts/cartAnimationCheck.mjs [--frames]`, adding
// `--skip-preview` or `--skip-game` to watch one place only. The smoke test
// runs the preview check without frames. Fails on any console error.

import { mkdir, writeFile } from 'node:fs/promises';
import { collectPageErrors, launchBrowser, startDevelopmentServer, waitForGame } from './browserHelpers.mjs';

const screenshotFolder = new URL('../docs/screenshots/world/', import.meta.url);
const viewport = { width: 900, height: 640 };
const framesOnTheSheet = 8;
const closestZoomTiles = 1.5;
const clearanceFromBuildingsTiles = 1.6;
/** Each frame on the sheet shows this much of the map round the cart, in CSS pixels. */
const frameSize = { width: 170, height: 128 };
/** A walking pusher's legs swing at least this far, in radians. */
const smallestWalkingSwing = 0.3;

/** How each place is opened, and how its carts and camera are reached from the page. */
const places = {
  preview: {
    path: 'world-preview.html?scenario=railway&sight=carts,4&panel=0&quality=medium',
    ready: () => window.cogwakePreview !== undefined,
    install: () => {
      const { view, session } = window.cogwakePreview;
      window.cartCheck = {
        carts: () => view.cartAnimations(),
        obstacleTiles: () => obstacleTilesOf(session.state),
        lookAt: (cart, zoom) => view.focusOnTile({ column: cart.column, row: cart.row }, zoom),
        onScreen: (cart) => view.screenPositionOf(cart.column, view.groundHeightAt(cart.column, cart.row), cart.row),
        togglePause: () => session.togglePause(),
      };
    },
  },
  game: {
    path: '?preview=established',
    ready: () => window.cogwakeDevelopment !== undefined,
    install: () => {
      const development = window.cogwakeDevelopment;
      window.cartCheck = {
        carts: () => development.cartAnimations(),
        obstacleTiles: () => obstacleTilesOf(development.session.state),
        lookAt: (cart, zoom) => development.lookAtTile({ column: cart.column, row: cart.row }, zoom),
        onScreen: (cart) => development.tileOnScreen({ column: cart.column, row: cart.row }),
        togglePause: () => development.session.togglePause(),
      };
    },
  },
};

export async function checkCartAnimation(browser, serverUrl, placeName, { saveFrames = false } = {}) {
  const place = places[placeName];
  const page = await browser.newPage({ viewport, deviceScaleFactor: 2 });
  const errors = collectPageErrors(page);
  const results = [];
  try {
    await page.goto(`${serverUrl}${place.path}`);
    if (placeName === 'game') {
      await waitForGame(page);
    }
    await page.waitForFunction(place.ready, null, { timeout: 120000 });
    await page.evaluate(place.install);
    await page.evaluate(installPageHelpers);
    const cart = await waitForAMovingCart(page);
    await page.evaluate(([chosen, zoom]) => window.cartCheck.lookAt(chosen, zoom), [cart, closestZoomTiles]);
    await page.waitForTimeout(2000);
    const frames = await followTheCart(page, cart.cartId, saveFrames);
    results.push(checkWalking(frames));
    results.push(await checkStandingStill(page, cart.cartId));
    if (saveFrames) {
      await saveContactSheet(browser, frames, placeName);
      results.push(`saved docs/screenshots/world/cart-animation-${placeName}.png`);
    }
    const pageErrors = errors.filter((error) => !error.includes('GL Driver Message'));
    if (pageErrors.length > 0) {
      throw new Error(`console errors: ${pageErrors.join(' | ')}`);
    }
    return results.map((line) => `${placeName}: ${line}`);
  } finally {
    await page.close();
  }
}

/** A cart on its way, away from buildings and track, where roofs and trains would hide it from the camera. */
async function waitForAMovingCart(page) {
  for (let look = 0; look < 90; look += 1) {
    const moving = await page.evaluate((clearance) => {
      const obstacles = window.cartCheck.obstacleTiles();
      const isInTheOpen = (cart) => obstacles.every((tile) => Math.hypot(tile.column - cart.column, tile.row - cart.row) > clearance);
      return window.cartCheck.carts().find((cart) => cart.isMoving && cart.groundSpeedTilesPerSecond > 0.2 && isInTheOpen(cart)) ?? null;
    }, clearanceFromBuildingsTiles);
    if (moving !== null) {
      return moving;
    }
    await page.waitForTimeout(1000);
  }
  throw new Error('no cart was on its way in the open within 90 seconds');
}

/**
 * Frames of the cart on its way, with what the hooks say about it in each;
 * the camera keeps it in view. Software rendering is slow enough that a
 * screenshot would land frames after the reading, so each frame is cut from
 * the map's own canvas in the very animation frame the cart is read in.
 */
async function followTheCart(page, cartId, saveFrames) {
  const frames = [];
  for (let frame = 0; frame < framesOnTheSheet; frame += 1) {
    const captured = await page.evaluate(([id, size, withImage]) => captureCartFrame(id, size, withImage), [cartId, frameSize, saveFrames]);
    if (captured === null || !captured.cart.isMoving) {
      break;
    }
    frames.push(captured);
    await page.evaluate(([chosen, zoom]) => window.cartCheck.lookAt(chosen, zoom), [captured.cart, closestZoomTiles]);
    await page.waitForTimeout(300);
  }
  return frames;
}

/**
 * Runs in the page: what hides a cart from the camera (buildings and track),
 * and a frame grab that, on the next animation frame after the map has drawn
 * it, reads the cart and cuts the map around it into an image (a data URL).
 */
function installPageHelpers() {
  window.obstacleTilesOf = (state) => [
    ...Object.values(state.buildings).map((building) => building.tile),
    ...Object.values(state.railways).flatMap((railway) => [railway.mainLine, ...Object.values(railway.branches)].flatMap((line) => line.tiles.map((trackTile) => trackTile.tile))),
  ];
  window.captureCartFrame = (cartId, size, withImage) =>
    new Promise((resolve) => {
      // Asked from a timer, this runs after the map's own drawing in the next frame, while its picture is still there.
      requestAnimationFrame(() => {
        const cart = window.cartCheck.carts().find((each) => each.cartId === cartId) ?? null;
        const point = cart === null ? null : window.cartCheck.onScreen(cart);
        if (cart === null || point === null || !withImage) {
          resolve(cart === null ? null : { cart, image: null });
          return;
        }
        const map = [...document.querySelectorAll('canvas')].sort((first, second) => second.width * second.height - first.width * first.height)[0];
        const box = map.getBoundingClientRect();
        const scale = map.width / box.width;
        const cut = document.createElement('canvas');
        cut.width = size.width * scale;
        cut.height = size.height * scale;
        const left = (point.left - box.left - size.width / 2) * scale;
        const top = (point.top - box.top - size.height * 0.6) * scale;
        cut.getContext('2d').drawImage(map, left, top, cut.width, cut.height, 0, 0, cut.width, cut.height);
        resolve({ cart, image: cut.toDataURL('image/png') });
      });
    });
}

function checkWalking(frames) {
  const carts = frames.map((frame) => frame.cart);
  let rollingSteps = 0;
  for (let index = 1; index < carts.length; index += 1) {
    const [before, after] = [carts[index - 1], carts[index]];
    // A cart can wait a moment at a crossing; only steps where it really moved must turn the wheels.
    if (Math.hypot(after.column - before.column, after.row - before.row) < 0.01) {
      continue;
    }
    rollingSteps += 1;
    if (!(after.wheelAngleRadians > before.wheelAngleRadians)) {
      throw new Error(`the wheels did not turn between frames ${index - 1} and ${index} while the cart moved: ${JSON.stringify([before, after])}`);
    }
    if (Math.abs(after.stridePhase - before.stridePhase) < 1e-4) {
      throw new Error(`the stride did not move on between frames ${index - 1} and ${index} while the cart moved`);
    }
  }
  if (rollingSteps < 2) {
    throw new Error(`the cart moved between only ${rollingSteps} of ${carts.length} frames, too few to watch it walk`);
  }
  const strongest = Math.max(...carts.map((cart) => cart.legSwingRadians));
  if (strongest < smallestWalkingSwing) {
    throw new Error(`the pusher's legs swung only ${strongest.toFixed(2)} rad while the cart moved`);
  }
  const first = carts[0];
  const last = carts[carts.length - 1];
  const turns = (last.wheelAngleRadians - first.wheelAngleRadians) / (2 * Math.PI);
  return `over ${carts.length} frames (${rollingSteps} rolling) at ${first.groundSpeedTilesPerSecond.toFixed(2)} tiles/s the wheels turned ${turns.toFixed(1)} times and the legs swung up to ±${strongest.toFixed(2)} rad; lean ${first.leanRadians.toFixed(2)} rad`;
}

/** Pausing stops every cart where it is: the pusher must come to a stand, not walk on the spot. */
async function checkStandingStill(page, cartId) {
  await page.evaluate(() => window.cartCheck.togglePause());
  try {
    const read = () => page.evaluate((id) => window.cartCheck.carts().find((each) => each.cartId === id) ?? null, cartId);
    // Software rendering draws few frames a second, so the pusher is given time to come to a stand.
    await page.waitForFunction((id) => (window.cartCheck.carts().find((each) => each.cartId === id)?.legSwingRadians ?? 0) < 0.02, cartId, { timeout: 20000 });
    const before = await read();
    await page.waitForTimeout(1000);
    const after = await read();
    if (before === null || after === null) {
      throw new Error('the cart went out of sight while the game was paused');
    }
    if (after.wheelAngleRadians !== before.wheelAngleRadians) {
      throw new Error('the wheels kept turning on a stopped cart');
    }
    if (Math.abs(after.stridePhase - before.stridePhase) > 0.05 || after.legSwingRadians > 0.05) {
      throw new Error(`the pusher kept walking on a stopped cart (stride moved ${(after.stridePhase - before.stridePhase).toFixed(3)}, legs swing ${after.legSwingRadians.toFixed(3)})`);
    }
    return `stopped: wheels and stride stood still, legs together (swing ${after.legSwingRadians.toFixed(3)} rad), standing lean ${after.leanRadians.toFixed(2)} rad`;
  } finally {
    await page.evaluate(() => window.cartCheck.togglePause());
  }
}

/** Lays the frames out in a row of cards, each captioned with the stride and wheel readings. */
async function saveContactSheet(browser, frames, placeName) {
  const cards = frames
    .filter((frame) => frame.image !== null)
    .map(({ cart, image }, index) => `<figure><img src="${image}"><figcaption>${index + 1}: stride ${cart.stridePhase.toFixed(2)} · legs ±${cart.legSwingRadians.toFixed(2)} · wheel ${cart.wheelAngleRadians.toFixed(1)} rad</figcaption></figure>`)
    .join('');
  const sheet = await browser.newPage({ viewport: { width: 1416, height: 400 } });
  try {
    await sheet.setContent(`<style>body{margin:8px;font:12px sans-serif;background:#f4ecd8;display:grid;grid-template-columns:repeat(4,340px);gap:8px}figure{margin:0}img{width:340px;height:256px;display:block;border-radius:4px}</style>${cards}`);
    await mkdir(screenshotFolder, { recursive: true });
    await writeFile(new URL(`cart-animation-${placeName}.png`, screenshotFolder), await sheet.screenshot({ fullPage: true }));
  } finally {
    await sheet.close();
  }
}

async function runCartAnimationCheck() {
  const saveFrames = process.argv.includes('--frames');
  const server = await startDevelopmentServer();
  const browser = await launchBrowser();
  let failed = false;
  try {
    for (const placeName of Object.keys(places).filter((name) => !process.argv.includes(`--skip-${name}`))) {
      try {
        console.log((await checkCartAnimation(browser, server.url, placeName, { saveFrames })).join('\n'));
      } catch (failure) {
        failed = true;
        console.error(`${placeName}: FAILED: ${failure.message}`);
      }
    }
  } finally {
    await browser.close();
    await server.close();
  }
  process.exitCode = failed ? 1 : 0;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  await runCartAnimationCheck();
}
