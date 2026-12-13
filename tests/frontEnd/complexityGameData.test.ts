// Complexity levels are a pure transformation of the game data: Steady is
// the game as designed, every level yields valid data, and a short game
// starts and builds on each.

import { describe, expect, it } from 'vitest';
import { gameData, type GameData, type ResourceAmounts } from '../../src/game-data';
import { complexityAdjustments, complexityLevels } from '../../src/game-data/complexity';
import { gameDataAtComplexity, scaledAmount } from '../../src/session/complexityGameData';
import { createNewGame, findPlacementRefusal, islandIdFor, Simulation, tileAt, type GameState, type TileCoordinate } from '../../src/simulation';

const seed = 1234;
const shortRunSeconds = 120;

function allAmountsAreWholeAndPositive(amounts: ResourceAmounts): boolean {
  return Object.values(amounts).every((amount) => Number.isInteger(amount) && amount > 0);
}

function costsOf(data: GameData): ResourceAmounts[] {
  return [
    ...data.buildingKinds.map((kind) => data.buildings[kind].constructionCost),
    data.railway.track.trackCostPerTile,
    data.railway.track.bridgeCostPerTile,
    data.railway.track.stationCost,
    data.roads.roadBridgeCostPerTile,
    data.homeDepotStartingStock,
  ];
}

function depotStock(state: GameState): ResourceAmounts {
  const depot = Object.values(state.buildings).find((building) => building.kind === 'depot');
  return depot?.storage ?? {};
}

/** The first tile on the home island where a lumber camp may stand, as a player would find one. */
function lumberCampSite(state: GameState, data: GameData): TileCoordinate | null {
  for (let row = 0; row < state.map.heightTiles; row += 1) {
    for (let column = 0; column < state.map.widthTiles; column += 1) {
      const tile = { column, row };
      if (tileAt(state.map, tile)?.islandId === islandIdFor('home') && findPlacementRefusal(state, data, 'lumberCamp', tile) === null) {
        return tile;
      }
    }
  }
  return null;
}

describe('complexity levels', () => {
  it('Steady is the game as designed, the very same data', () => {
    expect(gameDataAtComplexity(gameData, 'steady')).toBe(gameData);
  });

  it('a positive amount never scales away to nothing, and is rounded to whole units', () => {
    expect(scaledAmount(1, 0.5)).toBe(1);
    expect(scaledAmount(3, 1.5)).toBe(5);
    expect(scaledAmount(0, 2)).toBe(0);
  });

  it.each(complexityLevels)('%s yields valid game data', (level) => {
    const data = gameDataAtComplexity(gameData, level);
    expect(Object.keys(data)).toEqual(Object.keys(gameData));
    expect(data.buildingKinds).toEqual(gameData.buildingKinds);
    for (const cost of costsOf(data)) {
      expect(allAmountsAreWholeAndPositive(cost)).toBe(true);
    }
    for (const ground of data.naturalResources.grounds) {
      expect(ground.regrowthSharePerMinute).toBeGreaterThan(0);
    }
    expect(data.milestones.map((milestone) => milestone.id)).toEqual(gameData.milestones.map((milestone) => milestone.id));
    // The designed data itself is never changed.
    expect(gameDataAtComplexity(gameData, 'steady')).toBe(gameData);
  });

  it('Leisurely is gentler and Intricate harder than Steady on every lever', () => {
    const leisurely = gameDataAtComplexity(gameData, 'leisurely');
    const intricate = gameDataAtComplexity(gameData, 'intricate');
    const firstGoalWithAmount = 1; // ironHorse: goods and riders set down by train
    const deliveries = (data: GameData) => {
      const condition = data.milestones[firstGoalWithAmount]?.condition;
      return condition?.kind === 'deliveriesAroundLoop' ? condition.deliveries : Number.NaN;
    };
    expect(leisurely.homeDepotStartingStock.wood).toBeGreaterThan(gameData.homeDepotStartingStock.wood ?? 0);
    expect(intricate.homeDepotStartingStock.wood).toBeLessThan(gameData.homeDepotStartingStock.wood ?? 0);
    expect(leisurely.railway.track.trackCostPerTile.wood).toBeLessThan(gameData.railway.track.trackCostPerTile.wood ?? 0);
    expect(intricate.railway.track.trackCostPerTile.wood).toBeGreaterThan(gameData.railway.track.trackCostPerTile.wood ?? 0);
    expect(intricate.railway.track.bridgeCostPerTile.wood).toBeGreaterThan(gameData.railway.track.bridgeCostPerTile.wood ?? 0);
    expect(leisurely.buildings.cottage.constructionCost.wood).toBeLessThan(gameData.buildings.cottage.constructionCost.wood ?? 0);
    expect(leisurely.naturalResources.grounds[0]?.regrowthSharePerMinute).toBeGreaterThan(gameData.naturalResources.grounds[0]?.regrowthSharePerMinute ?? 0);
    expect(intricate.naturalResources.grounds[0]?.regrowthSharePerMinute).toBeLessThan(gameData.naturalResources.grounds[0]?.regrowthSharePerMinute ?? 0);
    expect(deliveries(leisurely)).toBeLessThan(deliveries(gameData));
    expect(deliveries(intricate)).toBeGreaterThan(deliveries(gameData));
    // The first line still needs two stations at every level.
    expect(leisurely.milestones[0]?.condition).toEqual(gameData.milestones[0]?.condition);
  });

  it.each(complexityLevels)('a short game starts and builds at %s', (level) => {
    const data = gameDataAtComplexity(gameData, level);
    const state = createNewGame(seed, data);
    expect(depotStock(state).wood).toBe(Math.min(data.homeDepotStartingStock.wood ?? 0, data.buildings.depot.storageCapacityPerResource));
    const simulation = new Simulation(state, data);
    const site = lumberCampSite(state, data);
    expect(site).not.toBeNull();
    if (site === null) {
      return;
    }
    const woodBefore = depotStock(simulation.state).wood ?? 0;
    expect(simulation.submit({ kind: 'placeBuilding', buildingKind: 'lumberCamp', tile: site }).succeeded).toBe(true);
    expect(woodBefore - (depotStock(simulation.state).wood ?? 0)).toBe(data.buildings.lumberCamp.constructionCost.wood ?? 0);
    simulation.advance(shortRunSeconds);
    const camp = Object.values(simulation.state.buildings).find((building) => building.kind === 'lumberCamp');
    // The company's crew has started on it: the game runs at this level.
    expect(camp?.construction?.workDoneSeconds ?? 0).toBeGreaterThan(0);
  });

  it('every level has its adjustments written out', () => {
    expect(Object.keys(complexityAdjustments).sort()).toEqual([...complexityLevels].sort());
  });
});
