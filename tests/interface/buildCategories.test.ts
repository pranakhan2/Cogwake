// The build dock sorts everything the player can build into seven trays from
// the game data (docs/GAME_DESIGN.md, "Controls"): every buildable thing in
// exactly one tray, locked buildings still listed with the goal that opens
// them, and the tray holding the goal card's next step marked so the dock
// can make its button glint.

import { describe, expect, it } from 'vitest';
import { gameData, type BuildingDefinition } from '../../src/game-data';
import { buildCategories, buildItemKey, categoryOfBuilding, type BuildCategoryId } from '../../src/interface/build/buildCatalogue';
import { keyFiguresOf, priceOf } from '../../src/interface/build/buildItemFigures';
import { describeBuildCategories, type BuildCategoryState, type BuildSituation } from '../../src/interface/build/buildItemStates';
import { whereARouteSetsOut } from '../../src/interface/build/routeDocks';
import type { GuidanceAction } from '../../src/interface/guidance/adviceTypes';
import { transportToolWords } from '../../src/interface/text';
import { executeCommand, type Command } from '../../src/simulation';
import type { GameState } from '../../src/simulation/GameState';
import { islandIdFor } from '../../src/simulation/world/generateWorld';
import { createNewGame } from '../../src/simulation/world/createNewGame';
import { build, createSmallWorld, homeIslandId, ironIslandId } from '../helpers/smallWorld';
import { createGameWithEverythingUnlocked, homeDepot, testSeed } from '../helpers/testWorld';

function situation(state: GameState, overrides: Partial<BuildSituation> = {}): BuildSituation {
  return { state, data: gameData, islandId: homeIslandId, suggestion: null, canDrawOnMap: true, ...overrides };
}

function itemIn(categories: readonly BuildCategoryState[], key: string) {
  const found = categories.flatMap((category) => category.items).find((item) => item.key === key);
  if (found === undefined) {
    throw new Error(`no item ${key} in the dock`);
  }
  return found;
}

function categoriesHoldingTheNextStep(categories: readonly BuildCategoryState[]): BuildCategoryId[] {
  return categories.filter((category) => category.holdsNextStep).map((category) => category.id);
}

const lumberCampHere: GuidanceAction = {
  kind: 'build',
  buildingKind: 'lumberCamp',
  islandId: homeIslandId,
  purpose: { kind: 'collectedBy', hubIds: [] },
};

describe('the build dock categories', () => {
  const categories = buildCategories(gameData);
  const keys = categories.flatMap((category) => category.items.map(buildItemKey));

  it('put every building, every railway and road tool and the sea and air routes in exactly one tray (Remove has its own button)', () => {
    const toolsInTrays = Object.keys(transportToolWords).filter((tool) => tool !== 'remove');
    const buildable = [...gameData.buildingKinds, ...toolsInTrays, 'seaRoute', 'airRoute'];
    expect([...keys].sort()).toEqual([...buildable].sort());
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('sort buildings by what they do: what grows is harvest, what is dug mines, what turns goods into goods works, homes, storehouses and landmarks town, shore buildings and docks sea', () => {
    const keysIn = (id: BuildCategoryId) => categories.find((category) => category.id === id)?.items.map(buildItemKey);
    expect(keysIn('rails')).toEqual(['drawTrack', 'placeStation', 'buyTrain']);
    expect(keysIn('roads')).toEqual(['drawRoad', 'removeRoad']);
    expect(keysIn('harvest')).toEqual(['lumberCamp', 'farm']);
    expect(keysIn('mines')).toEqual(['quarry', 'ironMine', 'coalMine', 'clayPit', 'copperMine', 'crystalMine']);
    expect(keysIn('works')).toEqual(['smelter', 'steelworks', 'brickworks', 'brassworks']);
    expect(keysIn('town')).toEqual(['depot', 'cottage', 'townhouse', 'clockTower', 'aetherClock']);
    expect(keysIn('sea')).toEqual(['harbour', 'seaRoute', 'airshipDock', 'airRoute', 'fishery']);
  });

  it('place a building it has never seen by its game data alone', () => {
    const orchard: BuildingDefinition = { ...gameData.buildings.farm, displayName: 'Orchard' };
    const saltMine: BuildingDefinition = { ...gameData.buildings.coalMine, displayName: 'Salt mine', allowedTerrain: ['rock'] };
    const sawmill: BuildingDefinition = { ...gameData.buildings.smelter, displayName: 'Sawmill' };
    const boathouse: BuildingDefinition = { ...gameData.buildings.depot, mustTouchOcean: true };
    expect(categoryOfBuilding(orchard)).toBe('harvest');
    expect(categoryOfBuilding(saltMine)).toBe('mines');
    expect(categoryOfBuilding(sawmill)).toBe('works');
    expect(categoryOfBuilding(boathouse)).toBe('sea');
  });

  it('never hold more than six items in a tray, so none needs scrolling', () => {
    for (const category of categories) {
      expect(category.items.length).toBeLessThanOrEqual(6);
    }
  });
});

describe('the build dock items', () => {
  it('keep locked buildings listed, saying which goal opens them', () => {
    const categories = describeBuildCategories(situation(createNewGame(testSeed, gameData)));
    for (const key of ['harbour', 'ironMine', 'smelter', 'seaRoute']) {
      expect(itemIn(categories, key).lockedNote).toMatch(/Unlocks with goal \d/);
    }
    for (const key of ['depot', 'cottage', 'lumberCamp', 'quarry', 'farm', 'drawTrack', 'drawRoad']) {
      expect(itemIn(categories, key).lockedNote).toBeNull();
    }
  });

  it('unlock every building once every goal is reached', () => {
    const categories = describeBuildCategories(situation(createGameWithEverythingUnlocked()));
    expect(categories.flatMap((category) => category.items).filter((item) => item.lockedNote !== null)).toEqual([]);
  });

  it('say what the stores lack for a building the island cannot afford', () => {
    const state = createNewGame(testSeed, gameData);
    homeDepot(state).storage = { wood: 3 };
    const lumberCamp = itemIn(describeBuildCategories(situation(state)), 'lumberCamp');
    expect(lumberCamp.missing).toEqual([{ resource: 'wood', amount: 5 }]);
  });

  it('ask for track before a station or a train, and for the 3D map before any drawing tool', () => {
    const noTrack = describeBuildCategories(situation(createSmallWorld()));
    expect(itemIn(noTrack, 'placeStation').unavailableNote).toMatch(/track/i);
    expect(itemIn(noTrack, 'buyTrain').unavailableNote).toMatch(/track/i);
    expect(itemIn(noTrack, 'drawTrack').unavailableNote).toBeNull();
    const withoutMap = describeBuildCategories(situation(createSmallWorld(), { canDrawOnMap: false }));
    expect(itemIn(withoutMap, 'drawRoad').unavailableNote).toMatch(/3D map/);
  });

  it('chart a sea route only between finished harbours on two islands', () => {
    const state = createSmallWorld({ oceanColumn: 20 });
    state.progression.completedMilestoneIds = gameData.milestones.map((milestone) => milestone.id);
    expect(itemIn(describeBuildCategories(situation(state)), 'seaRoute').unavailableNote).toMatch(/harbour on this island/);
    build(state, 'harbour', 19, 4);
    expect(itemIn(describeBuildCategories(situation(state)), 'seaRoute').unavailableNote).toMatch(/another island/);
    build(state, 'harbour', 21, 4);
    expect(itemIn(describeBuildCategories(situation(state)), 'seaRoute').unavailableNote).toBeNull();
  });

  it('chart an air route only between finished airship docks, at the price of an airship', () => {
    const state = createSmallWorld({ oceanColumn: 20 });
    state.progression.completedMilestoneIds = gameData.milestones.map((milestone) => milestone.id);
    // The dock opens with the town clock, a goal only worlds with the copper island have.
    const copperIslandId = islandIdFor('copper');
    state.islands[copperIslandId] = { id: copperIslandId, role: 'copper', name: 'Copper island', centreTile: { column: 0, row: 0 }, settlerArrivalProgress: 0 };
    const airRoute = () => itemIn(describeBuildCategories(situation(state)), 'airRoute');
    build(state, 'harbour', 19, 4);
    build(state, 'harbour', 21, 4);
    expect(airRoute().unavailableNote).toMatch(/airship dock here/);
    build(state, 'airshipDock', 15, 4);
    build(state, 'airshipDock', 25, 4);
    build(state, 'depot', 4, 4, { ...gameData.vehicles.airship.cost, brass: 0 });
    expect(airRoute()).toMatchObject({ unavailableNote: null, missing: [{ resource: 'brass', amount: gameData.vehicles.airship.cost.brass }] });
    expect(priceOf({ kind: 'seaRoute', vessel: 'airship' }, gameData)).toEqual({ amounts: gameData.vehicles.airship.cost, unit: 'once' });
    expect(priceOf({ kind: 'seaRoute', vessel: 'steamship' }, gameData).unit).toBe('free');
  });

  it('price an air route by the island that will pay, and set out from its dock', () => {
    const state = createSmallWorld({ oceanColumn: 20 });
    const { cost } = gameData.vehicles.airship;
    const setsOut = () => whereARouteSetsOut(state, gameData, ironIslandId, 'airship');
    const homeDock = build(state, 'airshipDock', 15, 4);
    expect(setsOut()).toBeNull();
    const dockInView = build(state, 'airshipDock', 25, 4);
    const homeStores = build(state, 'depot', 4, 4, cost);
    expect(setsOut()).toEqual({ dock: homeDock, missing: [] });
    // Charting from there is what the simulation then charges.
    const command: Command = { kind: 'createSeaRoute', originHarbourId: homeDock.id, destinationHarbourId: dockInView.id };
    expect(executeCommand(structuredClone(state), gameData, command).succeeded).toBe(true);
    // With neither able to pay, the card names the smaller shortfall; with both able, the island in view pays.
    homeStores.storage = { ...cost, brass: (cost.brass ?? 0) - 1 };
    expect(setsOut()).toEqual({ dock: homeDock, missing: [{ resource: 'brass', amount: 1 }] });
    dockInView.storage = { ...cost };
    expect(setsOut()).toEqual({ dock: dockInView, missing: [] });
    // A steamship is free, so it always sets out from the harbour in view.
    build(state, 'harbour', 19, 4);
    const harbourInView = build(state, 'harbour', 21, 4);
    expect(whereARouteSetsOut(state, gameData, ironIslandId, 'steamship')).toEqual({ dock: harbourInView, missing: [] });
  });

  it('read their key figures from the game data', () => {
    const figureOf = (buildingKind: 'quarry' | 'cottage' | 'smelter' | 'depot') => keyFiguresOf({ kind: 'building', buildingKind }, gameData);
    expect(figureOf('quarry')).toEqual(['2 stone a batch', '2 workers']);
    expect(figureOf('cottage')).toEqual(['Houses 4 settlers']);
    expect(figureOf('smelter')).toEqual(['1 wood + 2 iron ore → 1 iron', '2 workers']);
    expect(figureOf('depot')).toEqual(['Holds 200 of each good']);
    expect(priceOf({ kind: 'transportTool', tool: 'drawTrack' }, gameData)).toEqual({ amounts: gameData.railway.track.trackCostPerTile, unit: 'perTile' });
    expect(priceOf({ kind: 'transportTool', tool: 'removeRoad' }, gameData).unit).toBe('refund');
  });
});

describe('the tray holding the next step', () => {
  it('is the one with the building the goal card suggests', () => {
    const categories = describeBuildCategories(situation(createNewGame(testSeed, gameData), { suggestion: lumberCampHere }));
    expect(categoriesHoldingTheNextStep(categories)).toEqual(['harvest']);
    expect(itemIn(categories, 'lumberCamp').isNextStep).toBe(true);
  });

  it('is none while the suggested building is meant for another island', () => {
    const elsewhere = { ...lumberCampHere, islandId: ironIslandId };
    const categories = describeBuildCategories(situation(createNewGame(testSeed, gameData), { suggestion: elsewhere }));
    expect(categoriesHoldingTheNextStep(categories)).toEqual([]);
  });

  it('follows the suggested track, road or sea route to its tray', () => {
    const state = createGameWithEverythingUnlocked();
    const trayFor = (suggestion: GuidanceAction) => categoriesHoldingTheNextStep(describeBuildCategories(situation(state, { suggestion })));
    expect(trayFor({ kind: 'drawTrack', from: { column: 0, row: 0 }, towards: { column: 5, row: 0 }, backTo: { column: 0, row: 0 } })).toEqual(['rails']);
    expect(trayFor({ kind: 'layRoad', drawnTiles: [] })).toEqual(['roads']);
    expect(trayFor({ kind: 'chartSeaRoute', fromHarbourId: 'a', toHarbourId: 'b' })).toEqual(['sea']);
  });

  it('is none while the suggestion is locked or is not something the dock offers', () => {
    const state = createNewGame(testSeed, gameData);
    const harbourSoon: GuidanceAction = { ...lumberCampHere, buildingKind: 'harbour' };
    expect(categoriesHoldingTheNextStep(describeBuildCategories(situation(state, { suggestion: harbourSoon })))).toEqual([]);
    expect(categoriesHoldingTheNextStep(describeBuildCategories(situation(state, { suggestion: { kind: 'inspect', buildingId: 'b' } })))).toEqual([]);
  });
});
