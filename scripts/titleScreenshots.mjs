// Screenshots of the title screens for scripts/interfaceScreenshots.mjs, at
// each of its sizes: the studio splash, the main menu without and with
// Continue, the new-game (complexity) screen and the settings. Each size
// starts from a fresh browser, so the first menu has no saved game.

import { collectPageErrors, waitForGame } from './browserHelpers.mjs';

/** Long enough for the logo to have faded fully in. */
const splashSettledMilliseconds = 3200;
/** Long enough for the wordmark to light and the buttons to rise. */
const menuSettledMilliseconds = 3500;

export async function takeTitleScreenshots(browser, serverUrl, viewport, outputFolder) {
  const context = await browser.newContext({ viewport, deviceScaleFactor: viewport.deviceScaleFactor, hasTouch: viewport.hasTouch, isMobile: viewport.isMobile });
  const page = await context.newPage();
  const errors = collectPageErrors(page);
  const save = async (name) => {
    await page.screenshot({ path: new URL(`${viewport.name}-${name}.png`, outputFolder).pathname });
    console.log(`saved ${viewport.name}-${name}.png`);
  };
  try {
    await page.goto(serverUrl, { waitUntil: 'commit' });
    await page.getByTestId('studio-splash').waitFor({ state: 'visible' });
    await page.waitForTimeout(splashSettledMilliseconds);
    await save('title-splash');

    await page.goto(`${serverUrl}?skipSplash=1`);
    await page.getByTestId('menu-new-game').waitFor({ state: 'visible', timeout: 120000 });
    await page.waitForTimeout(menuSettledMilliseconds);
    await save('title-main-menu');

    await page.getByTestId('menu-new-game').click();
    await page.locator('.complexity-card').first().waitFor({ state: 'visible' });
    await page.waitForTimeout(1200);
    await save('title-complexity');

    await page.getByTestId('new-game-back').click();
    await page.getByTestId('menu-settings').click();
    await page.getByTestId('settings-panel').waitFor({ state: 'visible' });
    await page.waitForTimeout(600);
    await save('title-settings');

    await page.keyboard.press('Escape');
    await page.getByTestId('menu-new-game').click();
    await page.locator('.complexity-card[data-complexity="leisurely"]').click();
    await page.getByTestId('start-game').click();
    await waitForGame(page);
    await page.waitForTimeout(1500);
    await page.goto(`${serverUrl}?skipSplash=1`);
    await page.getByTestId('menu-continue').waitFor({ state: 'visible', timeout: 120000 });
    await page.waitForTimeout(menuSettledMilliseconds);
    await save('title-main-menu-continue');
  } finally {
    await context.close();
  }
  return errors;
}
