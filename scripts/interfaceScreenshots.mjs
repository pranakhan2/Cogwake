// Takes a screenshot of every interface panel and state at phone, tablet and
// desktop sizes, in landscape and portrait, into docs/screenshots/interface/. Uses the
// development preview worlds and `window.cogwakeDevelopment` to reach each
// state. Run with `npm run screenshots`; fails if the page logs an error.

import { mkdir } from 'node:fs/promises';
import { collectPageErrors, launchBrowser, startDevelopmentServer, waitForGame } from './browserHelpers.mjs';

const outputFolder = new URL('../docs/screenshots/interface/', import.meta.url);

const viewports = [
  { name: 'phone', width: 844, height: 390, deviceScaleFactor: 2, hasTouch: true, isMobile: true },
  { name: 'phone-portrait', width: 390, height: 844, deviceScaleFactor: 2, hasTouch: true, isMobile: true },
  { name: 'tablet-landscape', width: 1366, height: 1024, deviceScaleFactor: 1, hasTouch: true, isMobile: true },
  { name: 'tablet-portrait', width: 1024, height: 1366, deviceScaleFactor: 1, hasTouch: true, isMobile: true },
  { name: 'desktop', width: 1440, height: 900, deviceScaleFactor: 1, hasTouch: false, isMobile: false },
];

/** Each scene opens a preview world, then puts the interface into one state. */
const scenes = [
  { name: 'first-run-hint-1', world: 'fresh', act: (dev) => dev.showFirstRunHint(0) },
  { name: 'first-run-hint-2', world: 'fresh', act: (dev) => dev.showFirstRunHint(1) },
  { name: 'first-run-hint-3', world: 'fresh', act: (dev) => dev.showFirstRunHint(2) },
  { name: 'first-run-hint-4', world: 'fresh', act: (dev) => dev.showFirstRunHint(3) },
  { name: 'build-menu-start', world: 'fresh', act: (dev) => dev.openBuildMenu() },
  { name: 'placing-building', world: 'fresh', act: (dev) => dev.session.interaction.setMode({ kind: 'placingBuilding', buildingKind: 'lumberCamp' }) },
  // Moves the camera to the iron island, so it comes after the other fresh-world scenes.
  {
    name: 'build-menu-iron-island',
    world: 'fresh',
    act: (dev) => {
      dev.lookAtIsland('iron');
      dev.openBuildMenu();
    },
  },
  // These change the fresh world, so they come after the other fresh-world scenes.
  { name: 'goal-card-tapped', world: 'fresh', act: () => document.querySelector('[data-testid="goal-advice"]').click() },
  {
    name: 'goal-card-hitch',
    world: 'fresh',
    act: (dev) => {
      // The owner's first move: a lumber camp out of the depot's reach.
      const { state } = dev.session;
      const depot = Object.values(state.buildings).find((building) => building.kind === 'depot');
      const distance = (tile) => Math.max(Math.abs(tile.column - depot.tile.column), Math.abs(tile.row - depot.tile.row));
      let placed = false;
      for (let row = 0; row < state.map.heightTiles && !placed; row += 1) {
        for (let column = 0; column < state.map.widthTiles && !placed; column += 1) {
          const tile = { column, row };
          if (distance(tile) >= 6 && distance(tile) <= 8) {
            placed = dev.session.submit({ kind: 'placeBuilding', buildingKind: 'lumberCamp', tile }).succeeded;
          }
        }
      }
      // Trying spots one by one raises refusal toasts; clear them before looking.
      dev.closeEverything();
      dev.lookAtBuilding('lumberCamp');
      dev.inspectBuilding('lumberCamp');
    },
  },
  { name: 'overview', world: 'established', act: () => undefined },
  { name: 'inspect-producer', world: 'established', act: (dev) => dev.inspectBuilding('lumberCamp') },
  { name: 'inspect-construction-site', world: 'established', act: (dev) => dev.inspectConstructionSite() },
  { name: 'population-overview', world: 'established', act: (dev) => dev.openPopulationOverview() },
  {
    name: 'population-overview-hitch',
    world: 'established',
    act: (dev) => {
      dev.openPopulationOverview();
      document.querySelector('.hitch__toggle')?.click();
    },
  },
  { name: 'inspect-quarry', world: 'established', act: (dev) => dev.inspectBuilding('quarry') },
  { name: 'inspect-depot', world: 'established', act: (dev) => dev.inspectBuilding('depot') },
  { name: 'inspect-cottage', world: 'established', act: (dev) => dev.inspectBuilding('cottage') },
  { name: 'inspect-hungry-cottage', world: 'established', act: (dev) => dev.inspectBuilding('cottage', 'iron') },
  { name: 'inspect-iron-mine', world: 'established', act: (dev) => dev.inspectBuilding('ironMine', 'iron') },
  { name: 'inspect-station', world: 'established', act: (dev) => dev.inspectBuilding('station') },
  { name: 'inspect-harbour', world: 'established', act: (dev) => dev.inspectBuilding('harbour') },
  { name: 'inspect-remote-cottage', world: 'established', act: (dev) => dev.inspectBuilding('cottage', 'home', 'newest') },
  { name: 'inspect-unreachable-farm', world: 'established', act: (dev) => dev.inspectBuilding('farm', 'home', 'newest') },
  { name: 'inspect-station-without-line', world: 'established', act: (dev) => dev.inspectBuilding('station', 'home', 'newest') },
  {
    name: 'inspect-jobless-worker',
    world: 'established',
    act: (dev) => {
      const worker = Object.values(dev.session.state.workers).find((candidate) => candidate.workplaceId === null);
      dev.session.interaction.select(worker === undefined ? null : { kind: 'worker', workerId: worker.id });
    },
  },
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
  { name: 'placing-harbour', world: 'established', act: (dev) => dev.session.interaction.setMode({ kind: 'placingBuilding', buildingKind: 'harbour' }) },
  // The scenes from here on change the world, so they come last.
  {
    name: 'inspect-sea-route-empty-manifest',
    world: 'established',
    act: (dev) => {
      const route = Object.values(dev.session.state.seaRoutes)[0];
      dev.session.submit({ kind: 'setSeaRouteManifest', seaRouteId: route.id, direction: 'return', resources: [] });
      dev.select('ship');
    },
  },
  {
    name: 'inspect-sea-route-both-ways',
    world: 'established',
    act: (dev) => {
      const route = Object.values(dev.session.state.seaRoutes)[0];
      dev.session.submit({ kind: 'setSeaRouteManifest', seaRouteId: route.id, direction: 'outbound', resources: ['wood', 'food'] });
      dev.session.submit({ kind: 'setSeaRouteManifest', seaRouteId: route.id, direction: 'return', resources: ['wood', 'ironOre'] });
      dev.select('ship');
    },
  },
  {
    name: 'storage-full',
    world: 'established',
    act: (dev) => {
      const { state, gameData } = dev.session;
      for (const building of Object.values(state.buildings)) {
        if (building.islandId === 'island-home' && gameData.buildings[building.kind].isStorehouse) {
          building.storage.wood = gameData.buildings[building.kind].storageCapacityPerResource;
        }
        if (building.kind === 'lumberCamp' || building.kind === 'station') {
          building.storage.wood = gameData.buildings[building.kind].storageCapacityPerResource;
        }
      }
      dev.inspectBuilding('lumberCamp');
    },
  },
  {
    name: 'placing-on-iron-island',
    world: 'established',
    act: (dev) => {
      dev.lookAtIsland('iron');
      dev.session.interaction.setMode({ kind: 'placingBuilding', buildingKind: 'cottage' });
    },
  },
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
