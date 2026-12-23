// Smoke test: boots the game in a headless browser at landscape phone size
// (`?skipSplash=1`, straight into a world named by its seed) and plays it
// the way a player would. It checks the guide welcomes a new
// player once, and her portrait sits on the goal card. It follows the goal card until it
// suggests track, taps it and checks the route waits on the map for "Build
// it", then presses it and waits for the crews. It opens each tray of the
// build dock (one at a time, a locked card explained, arrow keys and
// Escape), drags more track across the map (lifting the finger builds it;
// the dock folds to its chip), drags a
// stretch straight through the depot and checks the route goes round it,
// and waits for the crews; opens the railway panel; builds a cottage by
// tapping the map and checks its inspector and the demolish dialog's
// keyboard focus. Then it runs the core of the drawing check with real
// touches on the drawing preview world (scripts/drawingCheck.mjs), checks a
// hand cart's pusher walks while it rolls and stands once it stops
// (scripts/cartAnimationCheck.mjs, in the world preview), runs a short
// sound check (scripts/soundCheck.mjs: nothing before the first tap, then the
// audio context runs and the expected sounds play), opens the
// game with `?debug=1`, clicks through every debug tab and saves the
// Logistics tab to docs/screenshots/debug/. Finally it walks the title
// screens as a new player meets them (scripts/titleScreensCheck.mjs: the
// splash's full eight seconds, the menu, settings, music, a new game at a
// chosen complexity, Continue). Fails on any console error or
// uncaught page error.
// Run with `npm run smoke`.

import { mkdir } from 'node:fs/promises';
import { collectPageErrors, dragAlongTiles, launchBrowser, startDevelopmentServer, waitForGame } from './browserHelpers.mjs';
import { checkCartAnimation } from './cartAnimationCheck.mjs';
import { checkDrawing, coreCaseNames } from './drawingCheck.mjs';
import { checkSoundInTheGame } from './soundCheck.mjs';
import { checkTitleScreens } from './titleScreensCheck.mjs';

const phoneViewport = { width: 844, height: 390 };
const debugScreenshotFolder = new URL('../docs/screenshots/debug/', import.meta.url);
/** Real seconds allowed for the crews to build the drawn stretch at the fastest game speed. */
const secondsAllowedToBuild = 150;

async function runSmokeTest() {
  const server = await startDevelopmentServer();
  const browser = await launchBrowser();
  const steps = [];
  const failures = [];
  const errors = { game: [], debug: [] };
  try {
    const page = await browser.newPage({ viewport: phoneViewport, hasTouch: true });
    errors.game = collectPageErrors(page);
    await page.goto(`${server.url}?seed=1234&skipSplash=1`);
    await waitForGame(page);
    await playTheGame(page, steps);
    await checkTheWelcomeShowsOnce(page, server.url, steps);
    await page.close();

    const drawn = await checkDrawing(browser, server.url, { name: 'phone', ...phoneViewport, deviceScaleFactor: 1 }, { caseNames: coreCaseNames });
    steps.push(...drawn.map((line) => `drawing with touches: ${line}`));
    const carts = await checkCartAnimation(browser, server.url, 'preview');
    steps.push(...carts.map((line) => `cart pushers walk: ${line}`));
    const sounds = await checkSoundInTheGame(browser, server.url, { secondsPerPlace: 5, measureSeconds: 0 });
    steps.push(...sounds.map((line) => `sound: ${line}`));

    const debugPage = await browser.newPage({ viewport: { width: 1366, height: 1024 } });
    errors.debug = collectPageErrors(debugPage);
    await debugPage.goto(`${server.url}?seed=1234&debug=1`);
    await waitForGame(debugPage);
    await clickThroughTheDebugTabs(debugPage, steps);
    await debugPage.close();

    const titleScreens = await checkTitleScreens(browser, server.url);
    steps.push(...titleScreens.map((line) => `title screens: ${line}`));
  } catch (failure) {
    failures.push(failure.message);
  } finally {
    await browser.close();
    await server.close();
  }
  report(steps, failures, errors);
}

async function playTheGame(page, steps) {
  const worldViewKind = await page.evaluate(() => window.cogwakeDevelopment.worldViewKind);
  assert(worldViewKind === 'real', 'the 3D world view did not start, so nothing can be drawn on the map');
  steps.push('game booted with the 3D world view');
  await meetTheGuide(page, steps);

  await page.evaluate(() => window.cogwakeDevelopment.session.setSpeed(3));
  await followTheGoalCardToItsTrack(page, steps);
  await openTheBuildMenu(page, steps);
  // Paused while drawing, so the works each drag starts are still there to be checked.
  await page.evaluate(() => window.cogwakeDevelopment.session.togglePause());
  await drawTrackByDragging(page, steps);
  await drawPastTheDepot(page, steps);
  await page.getByTestId('drawing-done').click();
  await page.getByTestId('drawing-bar').waitFor({ state: 'hidden' });
  steps.push('Done puts the track tool away');
  await page.evaluate(() => window.cogwakeDevelopment.session.setSpeed(3));
  await waitForTheTrackToBeBuilt(page, steps);
  await page.evaluate(() => window.cogwakeDevelopment.session.setSpeed(1));
  await openTheRailwayPanel(page, steps);
  await buildACottageByTapping(page, steps);
  await checkDialogFocus(page);
  steps.push('demolish dialog takes focus, keeps Tab inside, and returns focus when closed');
  await tapTheGoalCard(page, steps);

  await page.getByTestId('menu-button').click();
  await page.getByRole('button', { name: 'Back to the game' }).click();
  steps.push('game menu opened and closed');
}

/** A fresh game opens with the guide's welcome; skipping it ends the first-run hints. Her portrait is on the goal card. */
async function meetTheGuide(page, steps) {
  const welcome = page.locator('.first-run-hint--welcome');
  await welcome.waitFor({ state: 'visible', timeout: 5000 });
  const figureAlt = await welcome.locator('.guide-welcome__figure').getAttribute('alt');
  assert(figureAlt !== null && figureAlt.length > 0, 'the welcome shows no figure of the guide, or it has no alt text');
  steps.push(`the guide welcomes a new player: "${figureAlt}"`);
  await welcome.getByRole('button', { name: 'Skip' }).click();
  await page.getByTestId('first-run-hint').waitFor({ state: 'hidden' });
  steps.push('first-run welcome and hints skipped');

  const portrait = page.getByTestId('milestone-banner').getByTestId('guide-portrait');
  const label = await portrait.getAttribute('aria-label');
  assert(label !== null && label.length > 0, 'the goal card has no portrait of the guide');
  await page.waitForFunction(() => document.querySelector('.milestone-banner .guide-portrait__picture.is-shown')?.naturalWidth > 0, null, { timeout: 5000 });
  steps.push(`the goal card shows the guide's portrait: "${label}"`);
}

/** A new world in the same browser: the welcome, once skipped, does not come back. */
async function checkTheWelcomeShowsOnce(page, baseUrl, steps) {
  await page.goto(`${baseUrl}?seed=4321&skipSplash=1`);
  await waitForGame(page);
  await page.waitForTimeout(1000);
  assert(await page.getByTestId('first-run-hint').isHidden(), 'the welcome showed again after it was skipped');
  steps.push('a second new game does not show the welcome again');
}

/**
 * Taps the goal card and builds where it suggests until it suggests track.
 * That tap takes up the track tool and rings where to start and how far to
 * go, but lays nothing: the player draws the line by hand, out past the far
 * point and back round to where it began, and the loop wakes once built.
 */
async function followTheGoalCardToItsTrack(page, steps) {
  const followed = [];
  for (let look = 0; look < 30; look += 1) {
    const advice = await page.evaluate(() => window.cogwakeDevelopment.goalAdvice());
    if (advice.action === 'drawTrack') {
      break;
    }
    if (advice.action === 'build') {
      await page.getByTestId('goal-advice').click();
      await page.waitForTimeout(200);
      assert(await page.evaluate(() => window.cogwakeDevelopment.tapSuggestedSite()), `could not build where the card suggested: "${advice.text}"`);
      followed.push(advice.id);
      await page.keyboard.press('Escape');
    }
    await page.waitForTimeout(500);
  }
  const advice = await page.evaluate(() => window.cogwakeDevelopment.goalAdvice());
  assert(advice.action === 'drawTrack' && advice.drawTrack !== null, `the goal card never suggested track (last: "${advice.text}")`);
  steps.push(`followed the goal card (${followed.join(', ')}); it now says "${advice.text}"`);

  const worksBefore = await page.evaluate(() => window.cogwakeDevelopment.worksCount());
  await page.getByTestId('goal-advice').click();
  await page.getByTestId('drawing-bar').waitFor({ state: 'visible' });
  assert((await page.evaluate(() => window.cogwakeDevelopment.worksCount())) === worksBefore, 'tapping the track advice laid track by itself');
  steps.push('tapped: the track tool is up with the far point ringed, nothing laid');

  // Paused while drawing, so the preview read with the finger down is the one lifting builds.
  await page.evaluate(() => window.cogwakeDevelopment.session.togglePause());
  const { from, towards, backTo } = advice.drawTrack;
  const line = await page.evaluate((request) => window.cogwakeDevelopment.lineOfDrag(request), { from, through: [towards], to: backTo });
  let preview = null;
  const drawn = await dragAlongFramedTiles(page, everyFewTiles(line), async () => {
    preview = await page.evaluate(() => window.cogwakeDevelopment.transportPreview());
  });
  assert(drawn, 'the suggested loop does not fit on the screen to draw');
  assert(preview?.planKind === 'wakesFirstLoop' && preview.willBuild, `drawing out and back round did not close the first loop (kind: ${preview?.planKind}, stop: ${preview?.stop}, refusal: ${preview?.refusal})`);
  assert((await page.evaluate(() => window.cogwakeDevelopment.worksCount())) > worksBefore, 'lifting the finger did not start the loop');
  steps.push(`drew the loop by hand (${line.length} tiles, out past the far point and back to the start): the tag said it wakes once built`);
  await page.evaluate(() => window.cogwakeDevelopment.session.togglePause());
  await page.getByTestId('drawing-done').click();
  await waitForTheTrackToBeBuilt(page, steps);
  assert((await page.evaluate(() => window.cogwakeDevelopment.homeTrackTileCount())) > 0, 'the loop was built but did not wake');
}

/** A finger drawing a long line passes every other tile or so; the router joins them up. */
function everyFewTiles(tiles) {
  const kept = tiles.filter((_tile, index) => index % 2 === 0);
  const last = tiles[tiles.length - 1];
  return kept[kept.length - 1] === last ? kept : [...kept, last];
}

/** Zooms out until every tile is on screen and clear of its edges, then drags through them. */
async function dragAlongFramedTiles(page, tiles, beforeLifting) {
  const columns = tiles.map((tile) => tile.column);
  const rows = tiles.map((tile) => tile.row);
  const middle = { column: Math.round((Math.min(...columns) + Math.max(...columns)) / 2), row: Math.round((Math.min(...rows) + Math.max(...rows)) / 2) };
  for (const zoomTiles of [20, 26, 34, 44, 56]) {
    await page.evaluate(([tile, zoom]) => window.cogwakeDevelopment.lookAtTile(tile, zoom), [middle, zoomTiles]);
    await page.waitForTimeout(2000);
    const points = await page.evaluate((wanted) => wanted.map((tile) => window.cogwakeDevelopment.tileOnScreen(tile)), tiles);
    const fits = await page.evaluate((all) => all.every((point) => point !== null && Math.min(point.left, point.top, window.innerWidth - point.left, window.innerHeight - point.top) > 50), points);
    if (fits) {
      const [first, ...rest] = points;
      await page.mouse.move(first.left, first.top);
      await page.mouse.down();
      for (const point of rest) {
        await page.mouse.move(point.left, point.top, { steps: 4 });
      }
      await page.waitForTimeout(300);
      await beforeLifting();
      await page.mouse.up();
      await page.waitForTimeout(200);
      return true;
    }
  }
  return false;
}


/**
 * Opens each of the build dock's categories in turn: one tray at a time,
 * every building and every railway and road tool found in some tray. Taps a
 * locked card to hear which goal opens it, checks the arrow keys move along
 * the dock and Escape closes the tray, and leaves the Rails tray open.
 */
async function openTheBuildMenu(page, steps) {
  const categories = ['rails', 'roads', 'harvest', 'mines', 'works', 'town', 'sea'];
  const buildingKinds = new Set();
  const tools = [];
  for (const category of categories) {
    await page.getByTestId(`build-category-${category}`).click();
    await page.getByTestId('build-tray').waitFor({ state: 'visible' });
    assert((await page.getByTestId('build-tray').getAttribute('data-category')) === category, `the ${category} button did not open its own tray`);
    const expandedCount = await page.locator('[data-testid^="build-category-"][aria-expanded="true"]').count();
    assert(expandedCount === 1, `${expandedCount} trays are open at once`);
    (await page.locator('.build-card[data-building-kind]').evaluateAll((cards) => cards.map((card) => card.dataset.buildingKind))).forEach((kind) => buildingKinds.add(kind));
    tools.push(...(await page.locator('.build-card[data-transport-tool] .build-card__name').allTextContents()));
    if (category === 'works') {
      // A locked card is aria-disabled, which Playwright will not click unless forced; a finger still taps it.
      // Tap once the tray has finished unfolding: mid-animation the card is not yet where it ends up.
      await page.getByTestId('build-tray').evaluate((tray) => Promise.all(tray.getAnimations({ subtree: true }).map((animation) => animation.finished)));
      await page.locator('.build-card.is-locked').first().click({ force: true });
      const lockedNote = page.locator('.build-card.is-locked .build-card__note').first();
      await lockedNote.waitFor({ state: 'visible' });
      assert(/Unlocks with goal/.test(await lockedNote.textContent()), 'a tapped locked card does not say which goal unlocks it');
      steps.push(`a tapped locked card explains itself: "${(await lockedNote.textContent()).trim()}"`);
    }
  }
  const declaredKinds = await page.evaluate(() => Object.keys(window.cogwakeDevelopment.session.gameData.buildings));
  const missingKinds = declaredKinds.filter((kind) => !buildingKinds.has(kind));
  assert(missingKinds.length === 0 && buildingKinds.size === declaredKinds.length, `the dock's trays hold ${[...buildingKinds].join(', ')}; missing: ${missingKinds.join(', ')}`);
  assert(tools.length === 5, `the dock's trays hold ${tools.length} railway and road cards, not 5`);
  steps.push(`build dock: ${categories.length} categories, ${buildingKinds.size} buildings and ${tools.join(', ')}, one tray at a time`);

  await page.getByTestId('build-category-sea').click();
  await page.getByTestId('build-tray').waitFor({ state: 'hidden' });
  steps.push('tapping the open category again closes its tray');
  await page.getByTestId('build-category-rails').focus();
  await page.keyboard.press('ArrowDown');
  const focused = await page.evaluate(() => document.activeElement?.dataset.category);
  assert(focused === 'roads', `the arrow key moved focus to ${focused}, not along the dock to Roads`);
  await page.keyboard.press('Enter');
  await page.getByTestId('build-tray').waitFor({ state: 'visible' });
  await page.keyboard.press('Escape');
  await page.getByTestId('build-tray').waitFor({ state: 'hidden' });
  steps.push('arrow keys move along the dock, Enter opens a tray and Escape closes it');
  await page.getByTestId('build-category-rails').click();
  await page.getByTestId('build-tray').waitFor({ state: 'visible' });
}

async function drawTrackByDragging(page, steps) {
  await page.locator('.build-card[data-transport-tool="drawTrack"]').click();
  const bar = page.getByTestId('drawing-bar');
  await bar.waitFor({ state: 'visible' });
  const hint = (await bar.locator('.drawing-bar__message').textContent()).trim();
  steps.push(`track tool taken up from the build dock; the bar says "${hint}"`);
  await page.getByTestId('build-dock').waitFor({ state: 'hidden' });
  const chip = (await page.getByTestId('build-dock-chip').textContent()).trim();
  steps.push(`while drawing, the dock folds down to its chip: "${chip}"`);

  const stretch = await page.evaluate(() => window.cogwakeDevelopment.stretchToDraw('buildable'));
  assert(stretch.length >= 2, 'the world offers no stretch to draw');
  const worksBefore = await page.evaluate(() => window.cogwakeDevelopment.worksCount());
  assert(await dragAlongTiles(page, stretch), 'part of the stretch is behind the camera');
  const worksAfter = await page.evaluate(() => window.cogwakeDevelopment.worksCount());
  assert(worksAfter > worksBefore, 'lifting the pointer did not start building the track');
  await page.getByTestId('undo-chip').waitFor({ state: 'visible' });
  steps.push(`dragged ${stretch.length} tiles across the map; lifting started the works and offered Undo`);
}

async function drawPastTheDepot(page, steps) {
  const stretch = await page.evaluate(() => window.cogwakeDevelopment.stretchToDraw('pastTheDepot'));
  const depot = stretch[1];
  const isDepot = (tile) => tile.column === depot.column && tile.row === depot.row;
  // Earlier works may finish meanwhile (the game runs at 3×), so new works are told apart by id, not counted.
  const worksBefore = new Set((await page.evaluate(() => window.cogwakeDevelopment.worksUnderWay())).map((works) => works.id));
  let preview = null;
  const readPreview = async () => {
    preview = await page.evaluate(() => window.cogwakeDevelopment.transportPreview());
  };
  assert(await dragAlongTiles(page, stretch, readPreview), 'part of the stretch through the depot is behind the camera');
  assert(preview !== null && preview.routeTiles.length > 0, `a drag from ${JSON.stringify(stretch[0])} straight through the depot showed no route`);
  assert(!preview.routeTiles.some(isDepot), 'the route shown runs through the depot');
  const newWorks = (await page.evaluate(() => window.cogwakeDevelopment.worksUnderWay())).filter((works) => !worksBefore.has(works.id));
  if (newWorks.length === 0) {
    // After the first loop the stores may well be short of wood: then lifting builds nothing, as it should.
    assert(preview.refusal === 'cannotAfford', `a drag from ${JSON.stringify(stretch[0])} straight through the depot built nothing (refused: ${preview.refusal ?? preview.stop})`);
    steps.push('a drag straight through the depot showed a route round it (the stores could not pay for it yet, so nothing was built)');
    return;
  }
  assert(!newWorks.some((each) => each.tiles.some(isDepot)), 'the track was laid through the depot');
  steps.push('a drag straight through the depot built a route round it');
}

/** Waits until no works are left, at 3× speed: every stretch started so far is built. */
async function waitForTheTrackToBeBuilt(page, steps) {
  const started = Date.now();
  await page.waitForFunction(() => window.cogwakeDevelopment.worksCount() === 0, null, { timeout: secondsAllowedToBuild * 1000 });
  const tiles = await page.evaluate(() => window.cogwakeDevelopment.homeTrackTileCount());
  steps.push(`the crews finished: ${tiles} tiles of track down (${Math.round((Date.now() - started) / 1000)} s at 3× speed)`);
}

async function openTheRailwayPanel(page, steps) {
  await page.evaluate(() => window.cogwakeDevelopment.openRailwayPanel());
  const panel = page.getByTestId('railway-panel');
  await panel.waitFor({ state: 'visible', timeout: 5000 });
  const figures = await panel.locator('.figure-row').allTextContents();
  steps.push(`railway panel opened: ${figures.slice(0, 3).map((text) => text.trim()).join(' | ')}`);
  await page.keyboard.press('Escape');
}

async function buildACottageByTapping(page, steps) {
  await page.getByTestId('build-category-town').click();
  await page.locator('.build-card[data-building-kind="cottage"]').click();
  await page.getByTestId('mode-hint-bar').waitFor({ state: 'visible' });
  await page.getByTestId('build-dock-done').waitFor({ state: 'visible' });
  const buildingsBeforePanelTap = await page.evaluate(() => window.cogwakeDevelopment.buildingCount());
  await page.getByTestId('milestone-banner').locator('.milestone-banner__title').click();
  await page.waitForTimeout(200);
  const buildingsAfterPanelTap = await page.evaluate(() => window.cogwakeDevelopment.buildingCount());
  assert(buildingsAfterPanelTap === buildingsBeforePanelTap, 'a tap on an interface panel reached the map and built something');
  steps.push('cottage chosen; taps on interface panels do not reach the map');

  await page.evaluate(() => window.cogwakeDevelopment.lookAtBuilding('depot'));
  await page.waitForTimeout(1500);
  assert(await tapMapUntilBuilt(page), 'no tap on the map built the cottage');
  steps.push('cottage built by tapping the map');
  await page.getByTestId('inspection-panel').waitFor({ state: 'visible', timeout: 5000 });
  // Following the goal card earlier put everyone to work, so the new cottage is still scaffolding with nobody free to build it.
  const progressLine = await page.getByTestId('inspection-panel').getByText(/seconds to go/i).first().textContent();
  steps.push(`the new cottage's panel explains its construction: "${progressLine.trim()}"`);
}

/** Taps a grid of points around the middle of the screen, where the camera looks at the depot. */
async function tapMapUntilBuilt(page) {
  const buildingsBefore = await page.evaluate(() => window.cogwakeDevelopment.buildingCount());
  const offsets = [0, -60, 60, -120, 120, -180, 180];
  for (const rowOffset of offsets) {
    for (const columnOffset of offsets) {
      const isPlacing = await page.evaluate(() => window.cogwakeDevelopment.session.interaction.mode.kind === 'placingBuilding');
      if (!isPlacing) {
        break;
      }
      await page.mouse.click(phoneViewport.width / 2 + columnOffset, phoneViewport.height / 2 + rowOffset);
      await page.waitForTimeout(150);
      if ((await page.evaluate(() => window.cogwakeDevelopment.buildingCount())) > buildingsBefore) {
        return true;
      }
    }
  }
  return false;
}

/** Opens the demolish confirmation with the keyboard and checks focus moves in, stays in, and comes back. */
async function checkDialogFocus(page) {
  const demolishButton = page.getByTestId('demolish');
  await demolishButton.focus();
  await page.keyboard.press('Enter');
  await page.locator('.modal-card').waitFor({ state: 'visible' });
  const isFocusInside = () => page.evaluate(() => document.querySelector('.modal-layer').contains(document.activeElement));
  assert(await isFocusInside(), 'opening the dialog did not move focus into it');
  for (let press = 0; press < 4; press += 1) {
    await page.keyboard.press('Tab');
    assert(await isFocusInside(), 'Tab moved focus out of the open dialog');
  }
  await page.keyboard.press('Escape');
  await page.locator('.modal-card').waitFor({ state: 'detached' });
  const isFocusBack = await page.evaluate(() => document.activeElement?.dataset.testid === 'demolish');
  assert(isFocusBack, 'closing the dialog did not return focus to the Demolish button');
  await page.keyboard.press('Escape');
}

/** A tap on the goal card's advice either acts (a mode, a tool, a command) or shows where to look; it must never fail. */
async function tapTheGoalCard(page, steps) {
  const advice = await page.evaluate(() => window.cogwakeDevelopment.goalAdvice());
  const button = page.getByTestId('goal-advice');
  if (!(await button.isEnabled())) {
    // Advice that only waits (saving up, crews at work) has nothing to tap.
    assert(advice.action === null, `the goal card offers "${advice.text}" (${advice.action}) but cannot be tapped`);
    steps.push(`goal card says "${advice.text}": waiting, so there is nothing to tap`);
    return;
  }
  await button.click();
  await page.waitForTimeout(300);
  const mode = await page.evaluate(() => window.cogwakeDevelopment.session.interaction.mode.kind);
  steps.push(`goal card says "${advice.text}" (${advice.action ?? 'no action'}); tapped, the map is now ${mode}`);
  await page.keyboard.press('Escape');
}

async function clickThroughTheDebugTabs(page, steps) {
  const tabs = page.locator('[role="tab"].debug-tab-button');
  await tabs.first().waitFor({ state: 'visible', timeout: 15000 });
  const titles = (await tabs.locator('.debug-tab-button__title').allTextContents()).map((title) => title.trim());
  for (const title of titles) {
    await tabs.filter({ hasText: title }).click();
    await page.waitForTimeout(700);
  }
  steps.push(`debug window opened; clicked ${titles.length} tabs: ${titles.join(', ')}`);
  await mkdir(debugScreenshotFolder, { recursive: true });
  await tabs.filter({ hasText: 'Logistics' }).click();
  await page.waitForTimeout(1000);
  const file = new URL('logistics.png', debugScreenshotFolder);
  await page.screenshot({ path: file.pathname });
  steps.push('saved docs/screenshots/debug/logistics.png');
}

function report(steps, failures, errors) {
  const pageErrors = Object.entries(errors).flatMap(([page, list]) => list.map((error) => `[${page}] ${error}`));
  for (const step of steps) {
    console.log(`ok   ${step}`);
  }
  for (const failure of failures) {
    console.error(`FAIL ${failure}`);
  }
  if (pageErrors.length > 0) {
    console.error(`FAIL ${pageErrors.length} console error(s):\n${pageErrors.join('\n')}`);
  } else {
    console.log('ok   no console errors');
  }
  if (failures.length > 0 || pageErrors.length > 0) {
    process.exitCode = 1;
  }
}

function assert(condition, message) {
  if (!condition) {
    throw new Error(`Smoke test failed: ${message}`);
  }
}

await runSmokeTest();
