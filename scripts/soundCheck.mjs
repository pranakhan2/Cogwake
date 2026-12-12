// Plays the established preview world (a railway loop with a train, carts,
// producers, a building site and a ship) in a headless browser with sound,
// and checks what can be checked without ears: no sound code is loaded
// before the first real gesture (the browser's activation is made to count
// only real input; see countOnlyRealGestures); after it the audio context runs; the camera visits
// the train, a lumber camp and the harbour while the interface is pressed
// (build menu, a tool, speeds, pause, the game menu, the mute button), and
// the expected sounds are triggered (counted by name through the development
// hook). It measures the script time per frame with sound on and off (unless
// measureSeconds is 0), and fails on any console error. Run with `npm run sound-check` (about a
// minute); the smoke test runs a short version.

import { collectPageErrors, launchBrowser, startDevelopmentServer, waitForGame } from './browserHelpers.mjs';

const tabletViewport = { width: 1194, height: 834 };
/** Sounds a minute in the established world must have made. */
const expectedSounds = ['tap', 'panelOpen', 'panelClose', 'toolSelected', 'speedChange', 'pause', 'resume', 'trainChuff', 'trainClatter'];
/** Of these world sounds, which depend on timing, at least this many different ones must be heard. */
const worldSounds = ['cartCreak', 'cartThud', 'sawStroke', 'axeChop', 'pickStrike', 'chiselTap', 'scytheSwish', 'hammerStrike', 'trainWhistle', 'trainBrakeHiss', 'couplingClunk', 'shipCreak', 'shipHorn', 'shipBell', 'birdSong', 'buildingDone', 'worksDone'];
const fewestDifferentWorldSounds = 4;

/**
 * The browser's transient user activation, counting only real (trusted)
 * input. Playwright runs evaluate and waitForFunction as if the user had
 * just touched the page, which the game would rightly take as leave to start
 * sound; a real browser grants that only after a real touch, click or key.
 * The game may start sound at once after the player's tap (on Start, say),
 * so the check asks the right question: nothing before the first real
 * gesture, sound right after it.
 */
function countOnlyRealGestures() {
  const activationMilliseconds = 5000;
  let lastRealGestureAt = Number.NEGATIVE_INFINITY;
  for (const gesture of ['pointerup', 'touchend', 'click', 'keydown']) {
    window.addEventListener(gesture, (event) => {
      if (event.isTrusted) {
        lastRealGestureAt = performance.now();
      }
    }, { capture: true });
  }
  Object.defineProperty(navigator, 'userActivation', {
    configurable: true,
    get: () => ({ isActive: performance.now() - lastRealGestureAt < activationMilliseconds, hasBeenActive: lastRealGestureAt > Number.NEGATIVE_INFINITY }),
  });
}

/** Records the script time of every animation frame callback, so frames can be compared with sound on and off. */
function timeAnimationFrames() {
  const original = window.requestAnimationFrame.bind(window);
  window.frameScriptMilliseconds = [];
  window.requestAnimationFrame = (callback) =>
    original((time) => {
      const startedAt = performance.now();
      callback(time);
      window.frameScriptMilliseconds.push(performance.now() - startedAt);
    });
}

export async function checkSoundInTheGame(browser, serverUrl, { secondsPerPlace = 12, measureSeconds = 6 } = {}) {
  const lines = [];
  const page = await browser.newPage({ viewport: tabletViewport, hasTouch: true });
  const errors = collectPageErrors(page);
  await page.addInitScript(timeAnimationFrames);
  await page.addInitScript(countOnlyRealGestures);
  await page.goto(`${serverUrl}?preview=established`);
  await waitForGame(page);
  await page.waitForTimeout(1500);

  // Read after the fact: what counts is that nothing started while the game loaded with no real gesture yet.
  const before = await page.evaluate(() => ({
    state: window.cogwakeSound?.contextState,
    loaded: performance.getEntriesByType('resource').some((entry) => entry.name.includes('SoundSystem')),
  }));
  assert(before.state === 'not started' && !before.loaded, `sound started before any real gesture (${JSON.stringify(before)})`);
  lines.push('nothing of the sound system is loaded or running before the first real gesture');

  await page.mouse.click(tabletViewport.width / 2, tabletViewport.height / 2);
  await page.waitForFunction(() => window.cogwakeSound?.contextState === 'running' && window.cogwakeSound.system !== null, null, { timeout: 15000 });
  lines.push('after one click the audio context runs and the sound system has loaded');

  await pressThroughTheInterface(page);
  for (const place of ['train', 'lumberCamp', 'harbour']) {
    // The train is soon out of sight, so the camera keeps catching it up; buildings stay put.
    const looks = place === 'train' ? secondsPerPlace : 1;
    for (let look = 0; look < looks; look += 1) {
      await lookAt(page, place);
      await page.waitForTimeout((secondsPerPlace * 1000) / looks);
    }
  }
  await lookAt(page, 'train');
  const counts = await page.evaluate(() => window.cogwakeSound.system.playCounts());
  const missing = expectedSounds.filter((name) => !(counts[name] > 0));
  assert(missing.length === 0, `these sounds were never triggered: ${missing.join(', ')} (heard: ${JSON.stringify(counts)})`);
  const heardWorldSounds = worldSounds.filter((name) => counts[name] > 0);
  assert(heardWorldSounds.length >= fewestDifferentWorldSounds, `only ${heardWorldSounds.length} kinds of world sound were heard: ${heardWorldSounds.join(', ')}`);
  lines.push(`sounds triggered: ${Object.entries(counts).sort(([, first], [, second]) => second - first).map(([name, count]) => `${name} ${count}`).join(', ')}`);

  if (measureSeconds > 0) {
    const timings = await measureFrames(page, measureSeconds);
    lines.push(`script time per frame in the railway scene: sound on ${timings.on.toFixed(2)} ms, off ${timings.off.toFixed(2)} ms (difference ${(timings.on - timings.off).toFixed(2)} ms); sound's own script time ${timings.soundScript.toFixed(2)} ms per second, ${timings.voices} voices playing`);
  }
  await page.close();
  assert(errors.length === 0, `console errors:\n${errors.join('\n')}`);
  lines.push('no console errors');
  return lines;
}

async function pressThroughTheInterface(page) {
  // The first click may have selected something on the map; its panel hides the build dock.
  await page.keyboard.press('Escape');
  await page.getByTestId('build-category-rails').click();
  await page.getByTestId('build-tray').waitFor({ state: 'visible' });
  await page.locator('.build-card[data-transport-tool="drawTrack"]').click();
  await page.waitForTimeout(300);
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);
  await page.getByRole('button', { name: 'Run at 3× speed' }).click();
  await page.waitForTimeout(300);
  await page.getByRole('button', { name: 'Pause' }).click();
  await page.waitForTimeout(300);
  await page.getByRole('button', { name: 'Resume' }).click();
  await page.waitForTimeout(300);
  await page.getByTestId('menu-button').click();
  await page.waitForTimeout(300);
  await page.getByRole('button', { name: 'Back to the game' }).click();
  await page.waitForTimeout(300);
  await page.getByTestId('sound-button').click();
  await page.waitForTimeout(500);
  await page.getByTestId('sound-button').click();
  await page.waitForTimeout(300);
}

async function lookAt(page, place) {
  await page.evaluate((what) => {
    const development = window.cogwakeDevelopment;
    const state = development.session.state;
    if (what === 'train') {
      const train = Object.values(state.railways).flatMap((railway) => Object.values(railway.trains))[0];
      const tile = train?.trail.tiles[0];
      if (tile !== undefined) {
        development.lookAtTile(tile, 9);
      }
      return;
    }
    development.lookAtBuilding(what);
  }, place);
}

async function measureFrames(page, seconds) {
  const meanFrameScript = async () => {
    await page.evaluate(() => (window.frameScriptMilliseconds.length = 0));
    await page.waitForTimeout(seconds * 1000);
    return page.evaluate(() => window.frameScriptMilliseconds.reduce((total, each) => total + each, 0) / Math.max(1, window.frameScriptMilliseconds.length));
  };
  const setSound = (soundOn) => page.evaluate((on) => window.cogwakeDevelopment.session.preferences.setSound({ soundOn: on }), soundOn);
  // On and off twice over, so a slow stretch of the software renderer does not favour either.
  const on = [];
  const off = [];
  let whileSoundPlayed = null;
  for (let round = 0; round < 2; round += 1) {
    on.push(await meanFrameScript());
    // Read before muting: once muted the world is no longer listened to.
    whileSoundPlayed ??= await page.evaluate(() => ({
      soundScript: window.cogwakeSound.system.scriptMillisecondsPerSecond,
      voices: window.cogwakeSound.system.activeVoices().length,
    }));
    await setSound(false);
    off.push(await meanFrameScript());
    await setSound(true);
  }
  const mean = (values) => values.reduce((total, value) => total + value, 0) / values.length;
  return {
    on: mean(on),
    off: mean(off),
    ...whileSoundPlayed,
  };
}

function assert(condition, message) {
  if (!condition) {
    throw new Error(`Sound check failed: ${message}`);
  }
}

async function run() {
  const server = await startDevelopmentServer();
  const browser = await launchBrowser();
  try {
    for (const line of await checkSoundInTheGame(browser, server.url)) {
      console.log(`ok   ${line}`);
    }
  } catch (failure) {
    console.error(`FAIL ${failure.message}`);
    process.exitCode = 1;
  } finally {
    await browser.close();
    await server.close();
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  await run();
}
