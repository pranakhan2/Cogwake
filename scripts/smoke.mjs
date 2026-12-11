// Smoke test: boots the game in a headless browser at landscape phone size,
// opens the build menu, chooses a cottage, checks that a tap on a panel does
// not reach the map, taps the map until the cottage is built, then checks
// the inspection panel opened. Fails on any console error or uncaught page error.
// Run with `npm run smoke`.

import { collectPageErrors, launchBrowser, startDevelopmentServer, waitForGame } from './browserHelpers.mjs';

const phoneViewport = { width: 844, height: 390 };

async function runSmokeTest() {
  const server = await startDevelopmentServer();
  const browser = await launchBrowser();
  const steps = [];
  const failures = [];
  let errors = [];
  try {
    const page = await browser.newPage({ viewport: phoneViewport, hasTouch: true });
    errors = collectPageErrors(page);
    await page.goto(`${server.url}?seed=1234`);
    await waitForGame(page);
    const worldViewKind = await page.evaluate(() => window.cogwakeDevelopment.worldViewKind);
    steps.push(`game booted with the ${worldViewKind === 'real' ? '3D world view' : 'stand-in world view'}`);

    await page.getByRole('button', { name: 'Skip' }).click();
    steps.push('first-run hints skipped');

    await page.getByTestId('build-button').click();
    await page.getByTestId('build-tray').waitFor({ state: 'visible' });
    const cardCount = await page.locator('.build-card[data-building-kind]').count();
    assert(cardCount > 0, 'the build menu shows no buildings');
    steps.push(`build menu opened with ${cardCount} buildings`);

    await page.locator('.build-card[data-building-kind="cottage"]').click();
    await page.getByTestId('mode-hint-bar').waitFor({ state: 'visible' });
    steps.push('cottage chosen; placing hint shown');

    const buildingsBeforePanelTap = await page.evaluate(() => window.cogwakeDevelopment.buildingCount());
    await page.getByTestId('milestone-banner').click();
    await page.waitForTimeout(200);
    const buildingsAfterPanelTap = await page.evaluate(() => window.cogwakeDevelopment.buildingCount());
    assert(buildingsAfterPanelTap === buildingsBeforePanelTap, 'a tap on an interface panel reached the map and built something');
    steps.push('taps on interface panels do not reach the map');

    const placed = await tapMapUntilBuilt(page);
    assert(placed, 'no tap on the map built the cottage');
    steps.push('cottage built by tapping the map');
    await page.getByTestId('inspection-panel').waitFor({ state: 'visible', timeout: 5000 });
    steps.push('inspection panel opened for the new building');

    await page.getByTestId('menu-button').click();
    await page.getByRole('button', { name: 'Back to the game' }).click();
    steps.push('game menu opened and closed');
    await page.waitForTimeout(1000);
  } catch (failure) {
    failures.push(failure.message);
  } finally {
    await browser.close();
    await server.close();
  }
  for (const step of steps) {
    console.log(`ok   ${step}`);
  }
  for (const failure of failures) {
    console.error(`FAIL ${failure}`);
  }
  if (errors.length > 0) {
    console.error(`FAIL ${errors.length} console error(s):\n${errors.join('\n')}`);
  } else {
    console.log('ok   no console errors');
  }
  if (failures.length > 0 || errors.length > 0) {
    process.exitCode = 1;
  }
}

/** Taps a grid of points around the middle of the screen, where the camera starts over the home depot. */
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
      const buildingsNow = await page.evaluate(() => window.cogwakeDevelopment.buildingCount());
      if (buildingsNow > buildingsBefore) {
        return true;
      }
    }
  }
  return false;
}

function assert(condition, message) {
  if (!condition) {
    throw new Error(`Smoke test failed: ${message}`);
  }
}

await runSmokeTest();
