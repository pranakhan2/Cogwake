// Smoke test: boots the game in a headless browser at landscape phone size
// and plays it the way a player would. It follows the goal card until it
// suggests track, taps it and checks the route waits on the map as a plan,
// then presses Build it and waits for the crews. It opens the build menu,
// draws more track by dragging a pointer across the map, confirms it and
// waits for the crews to build it; draws a stretch through the depot and
// checks the foreman refuses it; opens the railway panel; builds a cottage
// by tapping the map and checks its inspector and the demolish dialog's
// keyboard focus. Then it opens the game with `?debug=1`, clicks through
// every debug tab and saves the Logistics tab to docs/screenshots/debug/.
// Fails on any console error or uncaught page error.
// Run with `npm run smoke`.

import { mkdir } from 'node:fs/promises';
import { collectPageErrors, dragAlongTiles, launchBrowser, startDevelopmentServer, waitForGame } from './browserHelpers.mjs';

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
    await page.goto(`${server.url}?seed=1234`);
    await waitForGame(page);
    await playTheGame(page, steps);
    await page.close();

    const debugPage = await browser.newPage({ viewport: { width: 1366, height: 1024 } });
    errors.debug = collectPageErrors(debugPage);
    await debugPage.goto(`${server.url}?seed=1234&debug=1`);
    await waitForGame(debugPage);
    await clickThroughTheDebugTabs(debugPage, steps);
    await debugPage.close();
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
  await page.getByRole('button', { name: 'Skip' }).click();
  steps.push('first-run hints skipped');

  await page.evaluate(() => window.cogwakeDevelopment.session.setSpeed(3));
  await followTheGoalCardToItsTrack(page, steps);
  await openTheBuildMenu(page, steps);
  await drawTrackByDragging(page, steps);
  await drawARefusedStretch(page, steps);
  await page.getByTestId('drawing-done').click();
  await page.getByTestId('drawing-bar').waitFor({ state: 'hidden' });
  steps.push('Done puts the track tool away');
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

/**
 * Taps the goal card and builds where it suggests until it suggests track.
 * That tap must leave the route pending in the track tool, not lay it: the
 * player presses Build it.
 */
async function followTheGoalCardToItsTrack(page, steps) {
  const followed = [];
  for (let look = 0; look < 30; look += 1) {
    const advice = await page.evaluate(() => window.cogwakeDevelopment.goalAdvice());
    if (advice.action === 'layTrack') {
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
  assert(advice.action === 'layTrack', `the goal card never suggested track (last: "${advice.text}")`);
  steps.push(`followed the goal card (${followed.join(', ')}); it now says "${advice.text}"`);

  const worksBefore = await page.evaluate(() => window.cogwakeDevelopment.worksCount());
  await page.getByTestId('goal-advice').click();
  await page.getByTestId('drawing-bar').waitFor({ state: 'visible' });
  const help = (await page.locator('.drawing-bar__help').textContent()).trim();
  assert(help.length > 0, 'the drawing bar gives no first-use hint');
  steps.push(`track tool opened by the card; first-use hint: "${help}"`);
  const preview = await page.evaluate(() => window.cogwakeDevelopment.transportPreview());
  assert(preview?.tool === 'drawTrack' && preview.isPending, 'tapping the track advice did not leave the route pending in the track tool');
  assert((await page.evaluate(() => window.cogwakeDevelopment.worksCount())) === worksBefore, 'tapping the track advice laid track without asking');
  const figures = await page.locator('.drawing-bar__figure').allTextContents();
  steps.push(`tapped: the route waits on the map as a plan (${figures.map((text) => text.trim()).join(' | ')}), nothing laid yet`);
  await page.getByTestId('drawing-confirm').click();
  await page.waitForTimeout(300);
  assert((await page.evaluate(() => window.cogwakeDevelopment.worksCount())) > worksBefore, 'Build it did not start the suggested track');
  await page.getByTestId('drawing-done').click();
  await waitForTheTrackToBeBuilt(page, steps);
}

async function openTheBuildMenu(page, steps) {
  await page.getByTestId('build-button').click();
  await page.getByTestId('build-tray').waitFor({ state: 'visible' });
  const buildingCount = await page.locator('.build-card[data-building-kind]').count();
  const toolCount = await page.locator('.build-card[data-transport-tool]').count();
  assert(buildingCount > 0, 'the build menu shows no buildings');
  assert(toolCount === 6, `the build menu shows ${toolCount} railway and road cards, not 6`);
  const tools = await page.locator('.build-card[data-transport-tool] .build-card__name').allTextContents();
  steps.push(`build menu opened with ${buildingCount} buildings and ${tools.join(', ')}`);
  const lockedNote = await page.locator('.build-card.is-locked .build-card__missing').first().textContent();
  assert(/Unlocks with goal/.test(lockedNote), 'locked buildings do not say which goal unlocks them');
  steps.push(`locked buildings are shown and explained: "${lockedNote.trim()}"`);
}

async function drawTrackByDragging(page, steps) {
  await page.locator('.build-card[data-transport-tool="drawTrack"]').click();
  const bar = page.getByTestId('drawing-bar');
  await bar.waitFor({ state: 'visible' });
  assert(!(await bar.locator('.drawing-bar__help').isVisible()), 'the first-use hint still shows on the second use');
  steps.push('track tool taken up from the build menu; the first-use hint has gone');

  const stretch = await page.evaluate(() => window.cogwakeDevelopment.stretchToDraw('buildable'));
  assert(stretch.length >= 2, 'the world offers no stretch to draw');
  assert(await dragAlongTiles(page, stretch), 'part of the stretch is behind the camera');
  const preview = await page.evaluate(() => window.cogwakeDevelopment.transportPreview());
  assert(preview?.isPending === true, 'letting go did not leave the stretch waiting for Confirm');
  assert(preview.refusal === null, `the stretch was refused: ${preview.refusal}`);
  const figures = await bar.locator('.drawing-bar__figure').allTextContents();
  steps.push(`dragged ${stretch.length} tiles across the map; the bar shows ${figures.map((text) => text.trim()).join(' | ')}`);

  const worksBefore = await page.evaluate(() => window.cogwakeDevelopment.worksCount());
  await page.getByTestId('drawing-confirm').click();
  await page.waitForTimeout(300);
  const worksAfter = await page.evaluate(() => window.cogwakeDevelopment.worksCount());
  assert(worksAfter > worksBefore, 'Confirm did not start building the track');
  steps.push('Confirm paid for the stretch and the crews started on it');
}

async function drawARefusedStretch(page, steps) {
  const stretch = await page.evaluate(() => window.cogwakeDevelopment.stretchToDraw('refused'));
  assert(await dragAlongTiles(page, stretch), 'part of the refused stretch is behind the camera');
  const preview = await page.evaluate(() => window.cogwakeDevelopment.transportPreview());
  assert(preview?.refusal !== null && preview?.refusal !== undefined, 'a stretch through the depot was not refused');
  const message = (await page.locator('.drawing-bar__message.is-refused').textContent()).trim();
  assert(message.length > 0, 'the refusal has no words');
  assert(await page.getByTestId('drawing-confirm').isDisabled(), 'Confirm stays enabled for a refused stretch');
  steps.push(`a stretch through the depot is refused (${preview.refusal}): "${message}"`);
  await page.getByTestId('drawing-cancel').click();
}

/** Waits until no works are left, at 3× speed: every stretch confirmed so far is built. */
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
  await page.getByTestId('build-button').click();
  await page.locator('.build-card[data-building-kind="cottage"]').click();
  await page.getByTestId('mode-hint-bar').waitFor({ state: 'visible' });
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
  await page.getByTestId('goal-advice').click();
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
