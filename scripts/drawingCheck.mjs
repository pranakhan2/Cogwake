// Drawing check: opens `?preview=drawing` (a first loop of track, a finished
// road, full stores) in the real game and draws on it with real touches, the
// way a player would, then checks the track and roads in the game state.
// Each case that starts works ends by pressing Undo, which must call the
// works off and pay everything back, so the next case starts from the same
// world. Taking up road, and the Remove tool, come last.
//
// Run with `node scripts/drawingCheck.mjs` (iPad landscape and phone; name
// cases to run only those, as in `node scripts/drawingCheck.mjs loop`), or
// `node scripts/drawingCheck.mjs --screenshots` to also save the drawing
// screenshots at all four sizes into docs/screenshots/interface/ (with one
// of a first loop being drawn on a fresh island); add
// `--viewport=phone` for one size only. The smoke
// test runs the core cases at phone size. Fails on any console error.

import { mkdir } from 'node:fs/promises';
import { collectPageErrors, launchBrowser, startDevelopmentServer, Touchscreen, waitForGame } from './browserHelpers.mjs';
import { check, drawingCases } from './drawingCases.mjs';

const screenshotFolder = new URL('../docs/screenshots/interface/', import.meta.url);

export const checkedViewports = [
  { name: 'tablet-landscape', width: 1366, height: 1024, deviceScaleFactor: 1 },
  { name: 'phone', width: 844, height: 390, deviceScaleFactor: 2 },
];
const screenshotViewports = [...checkedViewports, { name: 'tablet-portrait', width: 1024, height: 1366, deviceScaleFactor: 1 }, { name: 'desktop', width: 1440, height: 900, deviceScaleFactor: 1 }];

/** The cases the smoke test runs: one of each kind of drawing. */
export const coreCaseNames = ['diagonal', 'bridge', 'track over road', 'loop', 'bring it round', 'tap-tap', 'second finger', 'take up road', 'remove tool'];

/** Runs the named cases (all by default) in a fresh drawing world at one size; returns what each showed. */
export async function checkDrawing(browser, serverUrl, viewport, { caseNames = null, saveScreenshots = false } = {}) {
  const context = await browser.newContext({ viewport, deviceScaleFactor: viewport.deviceScaleFactor, hasTouch: true, isMobile: true });
  const page = await context.newPage();
  const errors = collectPageErrors(page);
  const results = [];
  try {
    await page.goto(`${serverUrl}?preview=drawing`);
    await waitForGame(page);
    await page.waitForTimeout(1500);
    // Paused, so no crew finishes a step between lifting the finger and pressing Undo.
    await page.evaluate(() => window.cogwakeDevelopment.session.togglePause());
    const drawing = await DrawingHand.on(page, viewport, saveScreenshots);
    for (const drawingCase of drawingCases.filter((each) => caseNames === null || caseNames.includes(each.name))) {
      await page.evaluate(() => window.cogwakeDevelopment.closeEverything());
      try {
        results.push(`(${drawingCase.letter}) ${drawingCase.name}: ${await drawingCase.run(drawing)}`);
      } catch (failure) {
        throw new Error(`(${drawingCase.letter}) ${drawingCase.name}: ${failure.message}`);
      }
    }
  } finally {
    await context.close();
  }
  if (errors.length > 0) {
    throw new Error(`the page logged errors at ${viewport.name}: ${errors.join('; ')}`);
  }
  return results;
}

/**
 * The screenshot of a first loop being drawn, on `?preview=fresh` where the
 * island has no track yet: a drag out from beside the depot and round back
 * to where it began, the finger held down as the line closes. A few drags
 * are tried, as the land round the depot differs from seed to seed.
 */
async function screenshotFirstLoop(browser, serverUrl, viewport) {
  const context = await browser.newContext({ viewport, deviceScaleFactor: viewport.deviceScaleFactor, hasTouch: true, isMobile: true });
  const page = await context.newPage();
  try {
    await page.goto(`${serverUrl}?preview=fresh`);
    await waitForGame(page);
    await page.waitForTimeout(1500);
    await page.evaluate(() => window.cogwakeDevelopment.session.togglePause());
    const drawing = await DrawingHand.on(page, viewport, true);
    const depot = await page.evaluate(() => Object.values(window.cogwakeDevelopment.session.state.buildings).find((building) => building.kind === 'depot').tile);
    const at = (across, down) => ({ column: depot.column + across, row: depot.row + down });
    const roundFrom = (across, down) => [at(2 * across, 2 * down), at(10 * across, 2 * down), at(10 * across, 8 * down), at(2 * across, 8 * down), at(2 * across, 3 * down)];
    const drags = [roundFrom(1, 1), roundFrom(-1, 1), roundFrom(1, -1), roundFrom(-1, -1)];
    await page.evaluate(() => window.cogwakeDevelopment.closeEverything());
    await drawing.use('drawTrack');
    for (const tiles of drags) {
      let saved = false;
      await drawing.drag(tiles, async () => {
        const route = await drawing.preview();
        if (route !== null && route.willBuild && route.planKind === 'wakesFirstLoop') {
          await drawing.screenshot('first-loop');
          saved = true;
        }
      });
      // Nothing is kept: whatever lifting the finger started is undone.
      if ((await drawing.works()).length > 0) {
        await page.getByTestId('undo-button').click();
      }
      if (saved) {
        return 'a first loop drawn out from beside the depot';
      }
    }
    throw new Error('no drag beside the depot gave a first loop to photograph');
  } finally {
    await context.close();
  }
}

/** Drawing on the map with a finger, and reading back what the game made of it. */
class DrawingHand {
  static async on(page, viewport, saveScreenshots) {
    return new DrawingHand(page, viewport, saveScreenshots, await Touchscreen.on(page), await page.evaluate(() => window.cogwakeDevelopment.drawingLandmarks));
  }

  constructor(page, viewport, saveScreenshots, touch, landmarks) {
    this.page = page;
    this.viewport = viewport;
    this.saveScreenshots = saveScreenshots;
    this.touch = touch;
    this.at = landmarks;
  }

  async use(tool) {
    await this.page.evaluate((chosen) => window.cogwakeDevelopment.useTransportTool(chosen), tool);
  }

  /**
   * Brings the tiles into view, zooming out until every one lands on open map
   * (not under a panel) and clear of the screen's edges, where a resting
   * finger would scroll the map.
   */
  async frame(tiles) {
    const columns = tiles.map((tile) => tile.column);
    const rows = tiles.map((tile) => tile.row);
    const middle = { column: Math.round((Math.min(...columns) + Math.max(...columns)) / 2), row: Math.round((Math.min(...rows) + Math.max(...rows)) / 2) };
    // On a small screen the goal card can hide part of the tiles, so the camera also tries looking a little to each side.
    const sideSteps = [[0, 0], [-4, 0], [4, 0], [0, -4], [0, 4]];
    const looks = [16, 20, 26, 34].flatMap((zoomTiles) => sideSteps.map(([across, down]) => ({ zoomTiles, centre: { column: middle.column + across, row: middle.row + down } })));
    for (const { zoomTiles, centre } of looks) {
      await this.page.evaluate(([tile, zoom]) => window.cogwakeDevelopment.lookAtTile(tile, zoom), [centre, zoomTiles]);
      await this.waitForTheCameraToSettle(centre);
      const points = await this.page.evaluate((wanted) => {
        const development = window.cogwakeDevelopment;
        return wanted.map((tile) => {
          const point = development.tileOnScreen(tile);
          const clearOfEdges = point !== null && Math.min(point.left, point.top, window.innerWidth - point.left, window.innerHeight - point.top) > 60;
          // Clear of panels by a finger's width all round, as panels can grow a line while the finger moves.
          const isOpenMap = (left, top) => document.elementFromPoint(left, top)?.tagName === 'CANVAS';
          const panels = [...document.querySelectorAll('.panel')].map((panel) => panel.getBoundingClientRect()).filter((box) => box.width > 0);
          const isBesidePanel = panels.some((box) => point.left > box.left - 40 && point.left < box.right + 40 && point.top > box.top - 40 && point.top < box.bottom + 40);
          const roomAround = clearOfEdges && !isBesidePanel && [[0, 0], [-30, 0], [30, 0], [0, -30], [0, 30]].every(([right, down]) => isOpenMap(point.left + right, point.top + down));
          return roomAround ? point : null;
        });
      }, tiles);
      if (points.every((point) => point !== null)) {
        return points;
      }
    }
    throw new Error(`could not bring ${JSON.stringify(tiles)} into view on open map at ${this.viewport.name}`);
  }

  /** Software rendering can be slow to draw frames, so the glide is watched rather than timed. */
  async waitForTheCameraToSettle(tile) {
    let last = null;
    for (let look = 0; look < 40; look += 1) {
      await this.page.waitForTimeout(250);
      const point = await this.page.evaluate((watched) => window.cogwakeDevelopment.tileOnScreen(watched), tile);
      if (point !== null && last !== null && Math.hypot(point.left - last.left, point.top - last.top) < 0.5) {
        return;
      }
      last = point;
    }
  }

  /** Drags a finger through the tiles; `beforeLifting` runs with the finger still down. */
  async drag(tiles, beforeLifting) {
    const points = await this.frame(tiles);
    await this.touch.drag(points, { beforeLifting });
  }

  async tap(tile) {
    const [point] = await this.frame([tile]);
    await this.touch.tap(point);
  }

  preview() {
    return this.page.evaluate(() => window.cogwakeDevelopment.transportPreview());
  }

  railway() {
    return this.page.evaluate(() => window.cogwakeDevelopment.homeRailway());
  }

  works() {
    return this.page.evaluate(() => window.cogwakeDevelopment.worksUnderWay());
  }

  stores() {
    return this.page.evaluate(() => window.cogwakeDevelopment.homeStores());
  }

  roadTileCount() {
    return this.page.evaluate(() => Object.keys(window.cogwakeDevelopment.session.state.roads.tilesByKey).length);
  }

  /** What the tag beside the finger says, and whether it is amber. */
  tag() {
    return this.page.evaluate(() => {
      const tag = document.querySelector('[data-testid="drag-tag"]');
      return tag === null || tag.hidden ? null : { text: tag.textContent.trim(), isWarning: tag.classList.contains('is-warning'), box: tag.getBoundingClientRect().toJSON() };
    });
  }

  /** Presses Undo on the chip and checks the works are gone and the stores are as they were. */
  async undo(storesBefore) {
    await this.page.getByTestId('undo-button').click();
    await this.page.waitForTimeout(200);
    const works = await this.works();
    check(works.length === 0, `Undo left ${works.length} works under way`);
    const storesAfter = await this.stores();
    for (const resource of ['wood', 'stone']) {
      check(Math.abs((storesAfter[resource] ?? 0) - (storesBefore[resource] ?? 0)) < 0.5, `Undo did not pay back the ${resource}: ${storesBefore[resource]} before, ${storesAfter[resource]} after`);
    }
  }

  async screenshot(name) {
    if (this.saveScreenshots) {
      await this.page.screenshot({ path: new URL(`${this.viewport.name}-drawing-${name}.png`, screenshotFolder).pathname });
    }
  }
}

async function runDrawingCheck() {
  const saveScreenshots = process.argv.includes('--screenshots');
  if (saveScreenshots) {
    await mkdir(screenshotFolder, { recursive: true });
  }
  const server = await startDevelopmentServer();
  const browser = await launchBrowser();
  let failed = false;
  try {
    const viewports = (saveScreenshots ? screenshotViewports : checkedViewports).filter((viewport) => wantedViewportName() === null || viewport.name === wantedViewportName());
    for (const viewport of viewports) {
      try {
        const results = await checkDrawing(browser, server.url, viewport, { saveScreenshots, caseNames: namedCases() });
        if (saveScreenshots) {
          results.push(`first loop screenshot: ${await screenshotFirstLoop(browser, server.url, viewport)}`);
        }
        console.log(`${viewport.name} (${viewport.width}×${viewport.height}):\n  ${results.join('\n  ')}`);
      } catch (failure) {
        failed = true;
        console.error(`${viewport.name}: FAILED: ${failure.message}`);
      }
    }
  } finally {
    await browser.close();
    await server.close();
  }
  process.exitCode = failed ? 1 : 0;
}

/** Case names given on the command line (`node scripts/drawingCheck.mjs loop bridge`), or null for all. */
function namedCases() {
  const names = process.argv.slice(2).filter((argument) => !argument.startsWith('--'));
  return names.length === 0 ? null : names;
}

/** One screen size given as `--viewport=phone`, or null for every size. */
function wantedViewportName() {
  const option = process.argv.find((argument) => argument.startsWith('--viewport='));
  return option === undefined ? null : option.slice('--viewport='.length);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  await runDrawingCheck();
}
