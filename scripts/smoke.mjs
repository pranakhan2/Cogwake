// Smoke test: boots the game in a headless browser at landscape phone size,
// opens the build menu, chooses a cottage, checks that a tap on a panel does
// not reach the map, taps the map until the cottage is built, then checks
// the inspection panel opened and explains where the cottage's food comes from,
// and that the demolish dialog keeps keyboard focus inside it and gives it
// back when closed. Fails on any console error or uncaught page error.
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
    const lockedNote = await page.locator('.build-card.is-locked .build-card__missing').first().textContent();
    assert(/Unlocks with goal/.test(lockedNote), 'locked buildings do not say which goal unlocks them');
    steps.push(`locked buildings are shown and explained: "${lockedNote.trim()}"`);

    await page.locator('.build-card[data-building-kind="cottage"]').click();
    await page.getByTestId('mode-hint-bar').waitFor({ state: 'visible' });
    steps.push('cottage chosen; placing hint shown');

    const buildingsBeforePanelTap = await page.evaluate(() => window.cogwakeDevelopment.buildingCount());
    await page.getByTestId('milestone-banner').locator('.milestone-banner__title').click();
    await page.waitForTimeout(200);
    const buildingsAfterPanelTap = await page.evaluate(() => window.cogwakeDevelopment.buildingCount());
    assert(buildingsAfterPanelTap === buildingsBeforePanelTap, 'a tap on an interface panel reached the map and built something');
    steps.push('taps on interface panels do not reach the map');

    await page.getByRole('button', { name: 'Cancel' }).click();
    const adviceText = await page.getByTestId('goal-advice').locator('.goal-advice__text').textContent();
    await page.getByTestId('goal-advice').click();
    const adviceMode = await page.evaluate(() => window.cogwakeDevelopment.session.interaction.mode);
    assert(adviceMode.kind === 'placingBuilding', `a tap on the goal card's advice did not start placing (mode ${adviceMode.kind})`);
    steps.push(`goal card advice "${adviceText.trim()}" starts placing a ${adviceMode.buildingKind} when tapped`);
    await page.getByRole('button', { name: 'Cancel' }).click();
    await page.getByTestId('build-button').click();
    await page.locator('.build-card[data-building-kind="cottage"]').click();

    const placed = await tapMapUntilBuilt(page);
    assert(placed, 'no tap on the map built the cottage');
    steps.push('cottage built by tapping the map');
    await page.getByTestId('inspection-panel').waitFor({ state: 'visible', timeout: 5000 });
    steps.push('inspection panel opened for the new building');
    const foodLine = await page.getByTestId('inspection-panel').getByText(/Fetches food from|within . tiles’ walk|The larder at/).first().textContent();
    steps.push(`cottage panel explains its food: "${foodLine.trim()}"`);

    await checkDialogFocus(page);
    steps.push('demolish dialog takes focus, keeps Tab inside, and returns focus when closed');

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
