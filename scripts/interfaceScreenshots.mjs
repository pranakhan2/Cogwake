// Takes a screenshot of every interface panel and state at a landscape phone
// size and a desktop size, into docs/screenshots/interface/. Uses the
// development preview worlds and `window.cogwakeDevelopment` to reach each
// state. Run with `npm run screenshots`; fails if the page logs an error.

import { mkdir } from 'node:fs/promises';
import { collectPageErrors, launchBrowser, startDevelopmentServer, waitForGame } from './browserHelpers.mjs';

const outputFolder = new URL('../docs/screenshots/interface/', import.meta.url);

const viewports = [
  { name: 'phone', width: 844, height: 390, deviceScaleFactor: 2, hasTouch: true, isMobile: true },
  { name: 'desktop', width: 1440, height: 900, deviceScaleFactor: 1, hasTouch: false, isMobile: false },
];

/** Each scene opens a preview world, then puts the interface into one state. */
const scenes = [
  { name: 'first-run-hint-1', world: 'fresh', act: (dev) => dev.showFirstRunHint(0) },
  { name: 'first-run-hint-2', world: 'fresh', act: (dev) => dev.showFirstRunHint(1) },
  { name: 'first-run-hint-3', world: 'fresh', act: (dev) => dev.showFirstRunHint(2) },
  { name: 'build-menu-start', world: 'fresh', act: (dev) => dev.openBuildMenu() },
  { name: 'placing-building', world: 'fresh', act: (dev) => dev.session.interaction.setMode({ kind: 'placingBuilding', buildingKind: 'lumberCamp' }) },
  { name: 'overview', world: 'established', act: () => undefined },
  { name: 'inspect-producer', world: 'established', act: (dev) => dev.inspectBuilding('lumberCamp') },
  { name: 'inspect-quarry', world: 'established', act: (dev) => dev.inspectBuilding('quarry') },
  { name: 'inspect-depot', world: 'established', act: (dev) => dev.inspectBuilding('depot') },
  { name: 'inspect-cottage', world: 'established', act: (dev) => dev.inspectBuilding('cottage') },
  { name: 'inspect-hungry-cottage', world: 'established', act: (dev) => dev.inspectBuilding('cottage', 'iron') },
  { name: 'inspect-iron-mine', world: 'established', act: (dev) => dev.inspectBuilding('ironMine', 'iron') },
  { name: 'inspect-station', world: 'established', act: (dev) => dev.inspectBuilding('station') },
  { name: 'inspect-harbour', world: 'established', act: (dev) => dev.inspectBuilding('harbour') },
  { name: 'inspect-train-line', world: 'established', act: (dev) => dev.select('train') },
  { name: 'inspect-sea-route', world: 'established', act: (dev) => dev.select('ship') },
  { name: 'inspect-worker', world: 'established', act: (dev) => dev.select('worker') },
  { name: 'inspect-tile', world: 'established', act: (dev) => dev.select('tile') },
  {
    name: 'laying-track',
    world: 'established',
    act: (dev) => {
      dev.inspectBuilding('station');
      document.querySelector('[data-testid="lay-track"]').click();
    },
  },
  {
    name: 'charting-sea-route',
    world: 'established',
    act: (dev) => {
      dev.inspectBuilding('harbour');
      document.querySelector('[data-testid="chart-sea-route"]').click();
    },
  },
  { name: 'refusal-toasts', world: 'established', act: (dev) => ['cannotAfford', 'stationsOnDifferentIslands', 'tileHasTrack'].forEach((reason) => dev.showRefusal(reason)) },
  { name: 'milestone-celebration', world: 'established', act: (dev) => dev.celebrateMilestone(1) },
  { name: 'completion-screen', world: 'established', act: (dev) => dev.showCompletionScreen() },
  { name: 'game-menu', world: 'established', act: (dev) => dev.openGameMenu() },
  {
    name: 'new-game-confirmation',
    world: 'established',
    act: (dev) => {
      dev.openGameMenu();
      dev.askNewGame();
    },
  },
  {
    name: 'demolish-confirmation',
    world: 'established',
    act: (dev) => {
      dev.inspectBuilding('farm');
      dev.askDemolish();
    },
  },
  { name: 'paused', world: 'established', act: (dev) => dev.session.togglePause() },
  // Last, because it empties the depot for the rest of the run.
  {
    name: 'build-menu-unaffordable',
    world: 'established',
    act: (dev) => {
      const depot = Object.values(dev.session.state.buildings).find((building) => building.kind === 'depot');
      depot.storage = { wood: 14, stone: 6, food: 40 };
      dev.openBuildMenu();
    },
  },
];

async function takeScreenshots() {
  await mkdir(outputFolder, { recursive: true });
  const server = await startDevelopmentServer();
  const browser = await launchBrowser();
  const failures = [];
  try {
    for (const viewport of viewports) {
      const context = await browser.newContext({ viewport, deviceScaleFactor: viewport.deviceScaleFactor, hasTouch: viewport.hasTouch, isMobile: viewport.isMobile });
      const loadedWorlds = new Map();
      for (const scene of selectedScenes()) {
        const page = loadedWorlds.get(scene.world) ?? (await openWorld(context, server.url, scene.world, failures));
        loadedWorlds.set(scene.world, page);
        await waitForGame(page);
        await page.evaluate(() => window.cogwakeDevelopment.closeEverything());
        await page.waitForTimeout(150);
        await page.evaluate(`(${scene.act.toString()})(window.cogwakeDevelopment)`);
        await page.waitForTimeout(700);
        const file = new URL(`${viewport.name}-${scene.name}.png`, outputFolder);
        await page.screenshot({ path: file.pathname });
        if (scene.name === 'paused') {
          await page.evaluate(() => window.cogwakeDevelopment.session.togglePause());
        }
        console.log(`saved ${viewport.name}-${scene.name}.png`);
      }
      await context.close();
    }
  } finally {
    await browser.close();
    await server.close();
  }
  if (failures.length > 0) {
    console.error(failures.join('\n'));
    process.exitCode = 1;
  }
}

async function openWorld(context, baseUrl, world, failures) {
  const page = await context.newPage();
  const errors = collectPageErrors(page);
  page.on('close', () => failures.push(...errors.map((error) => `[${world}] ${error}`)));
  await page.goto(`${baseUrl}?preview=${world}`);
  await waitForGame(page);
  await page.waitForTimeout(1500);
  return page;
}

/** `node scripts/interfaceScreenshots.mjs inspect-` takes only the scenes whose names contain the text. */
function selectedScenes() {
  const filter = process.argv[2];
  return filter === undefined ? scenes : scenes.filter((scene) => scene.name.includes(filter));
}

await takeScreenshots();
