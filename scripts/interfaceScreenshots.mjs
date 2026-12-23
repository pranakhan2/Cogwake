// Takes a screenshot of every interface panel and state at desktop, iPad Pro
// (landscape and portrait) and landscape phone sizes into
// docs/screenshots/interface/. Uses the development preview worlds and
// `window.cogwakeDevelopment` to reach each state. The screenshots of
// drawing track and roads mid-drag come from the drawing check instead
// (`node scripts/drawingCheck.mjs --screenshots`), which drags real touches.
// The title screens (splash, main menu, complexity, settings) come from
// scripts/titleScreenshots.mjs; `node scripts/interfaceScreenshots.mjs title-` takes only those.
// Run with `npm run screenshots`; fails if the page logs an error.

import { mkdir } from 'node:fs/promises';
import { collectPageErrors, launchBrowser, startDevelopmentServer, waitForGame } from './browserHelpers.mjs';
import { takeTitleScreenshots } from './titleScreenshots.mjs';

const outputFolder = new URL('../docs/screenshots/interface/', import.meta.url);

const viewports = [
  { name: 'phone', width: 844, height: 390, deviceScaleFactor: 2, hasTouch: true, isMobile: true },
  { name: 'tablet-landscape', width: 1366, height: 1024, deviceScaleFactor: 1, hasTouch: true, isMobile: true },
  { name: 'tablet-portrait', width: 1024, height: 1366, deviceScaleFactor: 1, hasTouch: true, isMobile: true },
  { name: 'desktop', width: 1440, height: 900, deviceScaleFactor: 1, hasTouch: false, isMobile: false },
];

/**
 * Each scene opens a preview world, then puts the interface into one state:
 * `act` runs in the page with the development handle; `drive` runs here with
 * the Playwright page, for scenes a pointer has to reach.
 */
const scenes = [
  { name: 'guide-welcome', world: 'fresh', act: (dev) => dev.showWelcome() },
  { name: 'first-run-hint-1', world: 'fresh', act: (dev) => dev.showFirstRunHint(0) },
  { name: 'first-run-hint-2', world: 'fresh', act: (dev) => dev.showFirstRunHint(1) },
  { name: 'first-run-hint-3', world: 'fresh', act: (dev) => dev.showFirstRunHint(2) },
  { name: 'first-run-hint-4', world: 'fresh', act: (dev) => dev.showFirstRunHint(3) },
  // The goal card's first advice is a step to take: the guide's knowing smirk.
  { name: 'goal-card-smirk', world: 'fresh', act: () => undefined },
  // The build dock: closed, then each category's tray in turn, and a locked card tapped to say which goal opens it.
  { name: 'build-dock-closed', world: 'fresh', act: () => undefined },
  { name: 'build-dock-rails', world: 'fresh', act: (dev) => dev.openBuildMenu('rails') },
  { name: 'build-dock-roads', world: 'fresh', act: (dev) => dev.openBuildMenu('roads') },
  { name: 'build-dock-harvest', world: 'fresh', act: (dev) => dev.openBuildMenu('harvest') },
  { name: 'build-dock-mines', world: 'fresh', act: (dev) => dev.openBuildMenu('mines') },
  { name: 'build-dock-town', world: 'fresh', act: (dev) => dev.openBuildMenu('town') },
  { name: 'build-dock-sea', world: 'fresh', act: (dev) => dev.openBuildMenu('sea') },
  {
    name: 'build-dock-locked',
    world: 'fresh',
    act: (dev) => {
      dev.openBuildMenu('mines');
      document.querySelector('.build-card.is-locked')?.click();
    },
  },
  { name: 'placing-building', world: 'fresh', act: (dev) => dev.session.interaction.setMode({ kind: 'placingBuilding', buildingKind: 'lumberCamp' }) },
  { name: 'draw-track-start', world: 'fresh', act: (dev) => dev.useTransportTool('drawTrack') },
  { name: 'draw-road', world: 'fresh', act: (dev) => dev.useTransportTool('drawRoad') },
  // Moves the camera to the iron island, so it comes after the other fresh-world scenes.
  {
    name: 'build-dock-iron-island',
    world: 'fresh',
    act: (dev) => {
      dev.lookAtIsland('iron');
      dev.openBuildMenu('town');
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
  // Straight after the hitch above, with its panel closed: the goal card names the hitch, and the guide ponders it.
  { name: 'goal-card-thinking', world: 'fresh', act: () => undefined },
  // Builds where the card says until it suggests a route, then taps it: the route waits as a plan in its drawing tool.
  { name: 'goal-card-route-plan', world: 'fresh', drive: (page) => followTheGoalCardToARoute(page) },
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
  { name: 'railway-panel', world: 'established', act: (dev) => dev.openRailwayPanel() },
  { name: 'inspect-station', world: 'established', act: (dev) => dev.inspectStation('first') },
  { name: 'inspect-far-station', world: 'established', act: (dev) => dev.inspectStation('last') },
  { name: 'inspect-train', world: 'established', act: (dev) => dev.inspectTrain() },
  // Placing a station: the tiles of track a station may go on are highlighted.
  { name: 'placing-station', world: 'established', act: (dev) => dev.useTransportTool('placeStation') },
  { name: 'inspect-harbour', world: 'established', act: (dev) => dev.inspectBuilding('harbour') },
  { name: 'inspect-remote-cottage', world: 'established', act: (dev) => dev.inspectBuilding('cottage', 'home', 'newest') },
  { name: 'inspect-unreachable-farm', world: 'established', act: (dev) => dev.inspectBuilding('farm', 'home', 'newest') },
  {
    name: 'inspect-jobless-worker',
    world: 'established',
    act: (dev) => {
      const worker = Object.values(dev.session.state.workers).find((candidate) => candidate.workplaceId === null);
      dev.session.interaction.select(worker === undefined ? null : { kind: 'worker', workerId: worker.id });
    },
  },
  { name: 'inspect-sea-route', world: 'established', act: (dev) => dev.select('ship') },
  { name: 'inspect-worker', world: 'established', act: (dev) => dev.select('worker') },
  { name: 'inspect-tile', world: 'established', act: (dev) => dev.select('tile') },
  {
    name: 'charting-sea-route',
    world: 'established',
    act: (dev) => {
      dev.inspectBuilding('harbour');
      document.querySelector('[data-testid="chart-sea-route"]').click();
    },
  },
  {
    name: 'refusal-toasts',
    world: 'established',
    act: (dev) =>
      [
        { reason: 'cannotAfford', missingResources: { stone: 12, wood: 5 } },
        { reason: 'trackNotBuildable', trackRefusal: { reason: 'tooSteep', tile: { column: 0, row: 0 }, fromLevel: 1, toLevel: 3 } },
        { reason: 'stationNotPlaceable', stationRefusal: 'needsStraightTrack' },
      ].forEach((refusal) => dev.showRefusal(refusal)),
  },
  { name: 'milestone-celebration', world: 'established', act: (dev) => dev.celebrateMilestone(1) },
  // Just after a goal, with the celebration card gone: the guide is still laughing on the goal card.
  {
    name: 'goal-card-laugh',
    world: 'established',
    act: (dev) => {
      dev.celebrateMilestone(1);
      dev.closeEverything();
    },
  },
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
  { name: 'paused', world: 'established', pausesTheGame: true, act: (dev) => dev.session.togglePause() },
  // With harbours on both islands, the Sea tray offers a route.
  { name: 'build-dock-sea-route', world: 'established', act: (dev) => dev.openBuildMenu('sea') },
  { name: 'placing-harbour', world: 'established', act: (dev) => dev.session.interaction.setMode({ kind: 'placingBuilding', buildingKind: 'harbour' }) },
  // The scenes from here on change the world, so they come last.
  {
    name: 'inspect-works',
    world: 'established',
    act: (dev) => {
      dev.startARoad();
      dev.inspectWorks();
    },
  },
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
        if (building.kind === 'lumberCamp') {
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
  // A quarry whose workers have all left: its panel's "How to fix it" box, with the guide beside her words.
  // Paused, or the workers would be back before the picture is taken.
  {
    name: 'how-to-fix',
    world: 'established',
    pausesTheGame: true,
    act: (dev) => {
      dev.session.togglePause();
      const { state } = dev.session;
      const quarry = Object.values(state.buildings).find((building) => building.kind === 'quarry');
      for (const workerId of quarry.assignedWorkerIds) {
        state.workers[workerId].workplaceId = null;
      }
      quarry.assignedWorkerIds = [];
      dev.inspectBuilding('quarry');
    },
  },
  // Last, because it empties the depot for the rest of the run.
  {
    name: 'build-dock-unaffordable',
    world: 'established',
    act: (dev) => {
      const depot = Object.values(dev.session.state.buildings).find((building) => building.kind === 'depot');
      depot.storage = { wood: 14, stone: 6, food: 40 };
      dev.openBuildMenu('harvest');
    },
  },
];

async function takeScreenshots() {
  await mkdir(outputFolder, { recursive: true });
  const server = await startDevelopmentServer();
  const browser = await launchBrowser();
  const failures = [];
  try {
    for (const viewport of selectedViewports()) {
      if (wantsTitleScreens()) {
        const titleErrors = await takeTitleScreenshots(browser, server.url, viewport, outputFolder);
        failures.push(...titleErrors.map((error) => `[title screens] ${error}`));
      }
      const context = await browser.newContext({ viewport, deviceScaleFactor: viewport.deviceScaleFactor, hasTouch: viewport.hasTouch, isMobile: viewport.isMobile });
      const loadedWorlds = new Map();
      for (const scene of selectedScenes()) {
        const page = loadedWorlds.get(scene.world) ?? (await openWorld(context, server.url, scene.world, failures));
        loadedWorlds.set(scene.world, page);
        await waitForGame(page);
        await page.evaluate(() => window.cogwakeDevelopment.closeEverything());
        await page.waitForTimeout(150);
        if (scene.drive === undefined) {
          await page.evaluate(`(${scene.act.toString()})(window.cogwakeDevelopment)`);
        } else {
          await scene.drive(page);
        }
        await page.waitForTimeout(700);
        await waitForGuidePortraits(page);
        const file = new URL(`${viewport.name}-${scene.name}.png`, outputFolder);
        await page.screenshot({ path: file.pathname });
        if (scene.pausesTheGame) {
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

/** Taps the goal card and builds on its suggested sites until it suggests track or a road, then taps that too. */
async function followTheGoalCardToARoute(page) {
  const isRoute = (action) => action === 'drawTrack' || action === 'layRoad';
  for (let look = 0; look < 30; look += 1) {
    const advice = await page.evaluate(() => window.cogwakeDevelopment.goalAdvice());
    if (isRoute(advice.action)) {
      break;
    }
    if (advice.action === 'build') {
      await page.getByTestId('goal-advice').click();
      await page.waitForTimeout(200);
      await page.evaluate(() => window.cogwakeDevelopment.tapSuggestedSite());
      await page.keyboard.press('Escape');
    }
    await page.waitForTimeout(500);
  }
  await page.getByTestId('goal-advice').click();
}

/** The guide's portraits load lazily, so one just put on screen may still be on its way; a few seconds at most. */
async function waitForGuidePortraits(page) {
  const allLoaded = () => [...document.querySelectorAll('.guide-portrait__picture')].every((picture) => picture.complete);
  await page.waitForFunction(allLoaded, null, { timeout: 5000 }).catch(() => undefined);
}

async function openWorld(context, baseUrl, world, failures) {
  const page = await context.newPage();
  const errors = collectPageErrors(page);
  page.on('close', () => failures.push(...errors.map((error) => `[${world}] ${error}`)));
  await page.goto(`${baseUrl}?preview=${world}&skipSplash=1`);
  await waitForGame(page);
  await page.waitForTimeout(1500);
  return page;
}

/** `node scripts/interfaceScreenshots.mjs inspect-` takes only the scenes whose names contain the text. */
function selectedScenes() {
  const filter = process.argv[2];
  return filter === undefined ? scenes : scenes.filter((scene) => scene.name.includes(filter));
}

/** The title screens are taken with every run, and alone with a filter such as `title-`. */
function wantsTitleScreens() {
  const filter = process.argv[2];
  return filter === undefined || filter === '' || 'title-splash title-main-menu title-complexity title-settings'.includes(filter);
}

/** A second argument, such as `desktop`, takes only that size: `node scripts/interfaceScreenshots.mjs '' desktop`. */
function selectedViewports() {
  const name = process.argv[3];
  return name === undefined ? viewports : viewports.filter((viewport) => viewport.name === name);
}

await takeScreenshots();
