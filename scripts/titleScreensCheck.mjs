// Browser check of the title screens, the way a player meets them in a fresh
// browser: the studio splash shows at once and stays its full eight seconds,
// then the main menu (no Continue without a save). That part runs with
// WebGL switched off: in software rendering the 3D backdrop's first frames
// block the page for half a minute, which would hide the timing being
// checked (the painted backdrop stands in). The rest runs with the 3D
// world: a tap during the splash starts the title music; the settings change and keep the volumes (muting
// silences the music), graphics and reduce motion; New game leads to the
// complexity cards, Start begins a game at the chosen level and the music
// fades. Reloading offers Continue, which resumes that game at that level;
// the game menu's "Main menu" comes back; and New game with a save asks first.
// Used by the smoke test; run alone with `node scripts/titleScreensCheck.mjs`.

import { collectPageErrors, launchBrowser, startDevelopmentServer, waitForGame } from './browserHelpers.mjs';

const tabletLandscape = { width: 1366, height: 1024 };
/** The splash must still be up just before its eight seconds are over. */
const stillShowingAtMilliseconds = 7500;
/** And the menu should be there soon after: the splash's minimum plus its cross-fade. */
const menuByMilliseconds = 9500;

export async function checkTitleScreens(browser, serverUrl) {
  const steps = [];
  const timingContext = await browser.newContext({ viewport: tabletLandscape });
  await timingContext.addInitScript(switchOffWebGl);
  const timingPage = await timingContext.newPage();
  const timingErrors = collectPageErrors(timingPage);
  try {
    await checkTheSplash(timingPage, serverUrl, steps);
  } finally {
    await timingContext.close();
  }
  // Three.js reports the missing WebGL as an error before the painted backdrop takes over; that one is expected.
  const unexpected = timingErrors.filter((error) => !error.includes('WebGL'));
  assert(unexpected.length === 0, `the splash logged errors:\n${unexpected.join('\n')}`);

  const context = await browser.newContext({ viewport: tabletLandscape });
  const page = await context.newPage();
  const errors = collectPageErrors(page);
  try {
    await tapDuringTheSplash(page, serverUrl, steps);
    await checkTheMusicStartsOnTheFirstClick(page, steps);
    await changeTheSettings(page, steps);
    const started = await startANewGame(page, steps);
    await continueTheGame(page, serverUrl, started, steps);
    await returnToTheMainMenu(page, steps);
    await askBeforeReplacingTheSave(page, steps);
  } finally {
    await context.close();
  }
  assert(errors.length === 0, `the title screens logged errors:\n${errors.join('\n')}`);
  return steps;
}

async function checkTheSplash(page, serverUrl, steps) {
  // 'commit': as soon as the page starts arriving, before its scripts load.
  await page.goto(serverUrl, { waitUntil: 'commit' });
  const splash = page.getByTestId('studio-splash');
  await splash.waitFor({ state: 'visible', timeout: 5000 });
  const shownAt = Number(await splash.getAttribute('data-shown-at'));
  const scriptsLoaded = await page.evaluate(() => window.cogwakeMenuMusic !== undefined);
  steps.push(`the splash is on screen ${Math.round(shownAt)} ms into the page's life${scriptsLoaded ? '' : ', before the game\u2019s scripts had run'}`);
  // A tap during the splash, once the page can hear it, must not skip it.
  await page.waitForFunction(() => window.cogwakeMenuMusic !== undefined, null, { timeout: 15000 });
  await page.mouse.click(tabletLandscape.width / 2, tabletLandscape.height / 2);
  // Timed on the page's own clock, from the moment the splash appeared.
  await page.waitForFunction((until) => performance.now() >= until, shownAt + stillShowingAtMilliseconds, { timeout: 15000, polling: 50 });
  const isLeaving = await page.evaluate(() => document.getElementById('studio-splash')?.classList.contains('is-leaving') ?? true);
  assert((await splash.isVisible()) && !isLeaving, 'the splash had gone before 7.5 seconds (a click must not skip it)');
  steps.push('a click during the splash did not skip it; still showing at 7.5 s');
  await page.getByTestId('menu-new-game').waitFor({ state: 'visible', timeout: 10000 });
  const menuAt = await page.evaluate(() => performance.now());
  assert(menuAt - shownAt >= 8000, `the menu appeared after only ${Math.round(menuAt - shownAt)} ms`);
  assert(menuAt - shownAt <= menuByMilliseconds, `the menu took ${Math.round(menuAt - shownAt)} ms to appear`);
  steps.push(`the main menu was there ${((menuAt - shownAt) / 1000).toFixed(1)} s after the splash appeared`);
  assert((await page.getByTestId('menu-continue').count()) === 0, 'Continue was offered with no saved game');
  steps.push('no Continue without a saved game');
}

/** With the 3D world this time: the menu comes once the backdrop is drawn, which software rendering makes slow. */
async function tapDuringTheSplash(page, serverUrl, steps) {
  await page.goto(serverUrl, { waitUntil: 'commit' });
  await page.waitForFunction(() => window.cogwakeMenuMusic !== undefined, null, { timeout: 30000 });
  await page.mouse.click(tabletLandscape.width / 2, tabletLandscape.height / 2);
  await page.getByTestId('menu-new-game').waitFor({ state: 'visible', timeout: 120000 });
  const menuAt = await page.evaluate(() => performance.now());
  steps.push(`with the 3D backdrop (software rendering) the menu came ${(menuAt / 1000).toFixed(1)} s into the page's life`);
}

/** Runs in the page before its own scripts: no WebGL, as on a device without it. */
function switchOffWebGl() {
  const getContext = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (kind, ...rest) {
    return kind === 'webgl' || kind === 'webgl2' ? null : getContext.call(this, kind, ...rest);
  };
}

async function checkTheMusicStartsOnTheFirstClick(page, steps) {
  // The click during the splash was the first gesture: the music should be playing by now.
  await page.waitForFunction(() => window.cogwakeMenuMusic?.readout.isPlaying === true, null, { timeout: 15000 });
  await page.waitForTimeout(2500);
  const readout = await musicReadout(page);
  assert(readout.state === 'playing' && readout.level > 0.1, `the music was not audible after the first click: ${JSON.stringify(readout)}`);
  steps.push(`the title music plays after the first click (level ${readout.level.toFixed(2)})`);
}

async function changeTheSettings(page, steps) {
  await page.getByTestId('menu-settings').click();
  const panel = page.getByTestId('settings-panel');
  await panel.waitFor({ state: 'visible' });
  await panel.locator('[data-setting="musicVolume"]').fill('30');
  await panel.getByRole('switch', { name: 'Mute all' }).click();
  await page.waitForTimeout(600);
  const muted = await musicReadout(page);
  assert(muted.level < 0.01, `the music was not silent when muted: ${JSON.stringify(muted)}`);
  steps.push('Mute all silences the music');
  await panel.getByRole('switch', { name: 'Mute all' }).click();
  await page.waitForTimeout(600);
  const unmuted = await musicReadout(page);
  assert(Math.abs(unmuted.level - 0.3) < 0.02, `unmuted, the music did not follow its 30% volume: ${JSON.stringify(unmuted)}`);
  steps.push(`unmuted, the music follows its slider (level ${unmuted.level.toFixed(2)})`);
  await panel.getByRole('switch', { name: 'Reduce motion' }).click();
  await panel.getByRole('radio', { name: 'Low' }).click();
  await panel.getByRole('button', { name: 'Back' }).click();
  await page.getByTestId('menu-new-game').waitFor({ state: 'visible' });
  steps.push('settings changed: music 30%, reduce motion on, graphics Low; Back returns to the menu');
}

async function startANewGame(page, steps) {
  await page.getByTestId('menu-new-game').click();
  const cards = page.locator('.complexity-card');
  await cards.first().waitFor({ state: 'visible' });
  assert((await cards.count()) === 3, 'the new-game screen does not show three complexity cards');
  assert((await page.locator('.complexity-card[aria-checked="true"]').getAttribute('data-complexity')) === 'steady', 'Steady is not chosen at first');
  await page.locator('.complexity-card[data-complexity="leisurely"]').click();
  const seedBefore = await page.locator('.new-game__seed-label').textContent();
  await page.getByTestId('another-island').click();
  const seedAfter = await page.locator('.new-game__seed-label').textContent();
  assert(seedBefore !== seedAfter, '"Another island" did not change the island');
  steps.push(`complexity screen: three cards, Steady first; chose Leisurely; "${seedBefore}" re-rolled to "${seedAfter}"`);
  await page.getByTestId('start-game').click();
  await waitForGame(page);
  const game = await page.evaluate(() => ({
    seed: window.cogwakeDevelopment.session.state.seed,
    startingWood: window.cogwakeDevelopment.session.gameData.homeDepotStartingStock.wood,
    savedComplexity: window.localStorage.getItem('cogwake.autosave.complexity'),
  }));
  assert(`Island No. ${game.seed}` === seedAfter, `the game did not start on the chosen island (${game.seed})`);
  assert(game.savedComplexity === 'leisurely' && game.startingWood === 195, `the game is not at Leisurely: ${JSON.stringify(game)}`);
  steps.push(`Start began island ${game.seed} at Leisurely (${game.startingWood} wood in the depot)`);
  const fading = await musicReadout(page);
  assert(fading.state === 'fadedOut', `the music did not fade out as the game began: ${JSON.stringify(fading)}`);
  await page.waitForTimeout(2000);
  const after = await musicReadout(page);
  assert(!after.isPlaying, `the music still plays in the game: ${JSON.stringify(after)}`);
  await page.getByTestId('title-screens').waitFor({ state: 'detached' });
  steps.push('the music faded and stopped, and the title screens are gone');
  return game;
}

async function continueTheGame(page, serverUrl, started, steps) {
  await page.waitForTimeout(1500);
  await page.goto(`${serverUrl}?skipSplash=1`);
  const continueButton = page.getByTestId('menu-continue');
  await continueButton.waitFor({ state: 'visible', timeout: 60000 });
  const line = (await continueButton.textContent()).trim();
  assert(line.includes('Leisurely'), `Continue does not say the game's level: "${line}"`);
  steps.push(`after a reload Continue is offered first: "${line}"`);
  await page.getByTestId('menu-settings').click();
  const panel = page.getByTestId('settings-panel');
  const kept = {
    music: await panel.locator('[data-setting="musicVolume"]').inputValue(),
    reduceMotion: await panel.getByRole('switch', { name: 'Reduce motion' }).getAttribute('aria-checked'),
    low: await panel.getByRole('radio', { name: 'Low' }).getAttribute('aria-checked'),
  };
  assert(kept.music === '30' && kept.reduceMotion === 'true' && kept.low === 'true', `settings were not kept: ${JSON.stringify(kept)}`);
  steps.push('settings were kept across the reload');
  await page.keyboard.press('Escape');
  await continueButton.click();
  await waitForGame(page);
  const resumed = await page.evaluate(() => ({
    seed: window.cogwakeDevelopment.session.state.seed,
    trackWood: window.cogwakeDevelopment.session.gameData.railway.track.trackCostPerTile.wood,
  }));
  assert(resumed.seed === started.seed && resumed.trackWood === 1, `Continue did not resume the Leisurely game: ${JSON.stringify(resumed)}`);
  steps.push(`Continue resumed island ${resumed.seed} at Leisurely (track costs ${resumed.trackWood} wood a tile)`);
}

async function returnToTheMainMenu(page, steps) {
  const skip = page.getByRole('button', { name: 'Skip' });
  if (await skip.isVisible()) {
    await skip.click();
  }
  await page.getByTestId('menu-button').click();
  await page.getByTestId('game-menu-main-menu').click();
  await page.getByTestId('menu-continue').waitFor({ state: 'visible', timeout: 60000 });
  steps.push('the game menu\'s "Main menu" saves and returns to the title screens, with Continue');
}

async function askBeforeReplacingTheSave(page, steps) {
  await page.getByTestId('menu-new-game').click();
  const question = page.locator('.modal-card.confirmation');
  await question.waitFor({ state: 'visible' });
  await question.getByRole('button', { name: 'Keep my island' }).click();
  await page.getByTestId('menu-continue').waitFor({ state: 'visible' });
  steps.push('New game with a saved game asks first; "Keep my island" returns to the menu');
}

function musicReadout(page) {
  return page.evaluate(() => window.cogwakeMenuMusic?.readout ?? { state: 'missing', level: 0, isPlaying: false });
}

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const server = await startDevelopmentServer();
  const browser = await launchBrowser();
  try {
    const steps = await checkTitleScreens(browser, server.url);
    console.log(steps.map((step) => `  ok  ${step}`).join('\n'));
  } catch (failure) {
    console.error(`FAILED: ${failure.message}`);
    process.exitCode = 1;
  } finally {
    await browser.close();
    await server.close();
  }
}
