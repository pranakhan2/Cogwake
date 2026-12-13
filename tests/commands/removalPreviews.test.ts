// The Remove tool's promise: the tag beside a tapped building, station or
// train names exactly what comes back, the removal then gives back exactly
// that (the whole cost plus any goods held), and a removal the rules refuse
// says why before the player tries.

import { describe, expect, it } from 'vitest';
import { gameData } from '../../src/game-data';
import { executeCommand, islandStorageTotals, previewRemoval, removalCommandFor, type GameState, type RemovalTarget } from '../../src/simulation';
import { addAmounts } from '../../src/simulation/economy/resourceAmounts';
import { planFiguresOf } from '../../src/interface/queries/drawingPlan';
import { finishAllWorks, straightRun } from '../helpers/railwayWorld';
import { build, createSmallWorld, homeIslandId } from '../helpers/smallWorld';

const row = 10;

/** A depot with room to spare, finished track with two stations, and one train carrying wood. */
function worldWithRailway(): GameState {
  const state = createSmallWorld();
  build(state, 'depot', 2, 2, { wood: 150, stone: 150 });
  executeCommand(state, gameData, { kind: 'layTrack', drawnTiles: straightRun({ column: 4, row }, { column: 30, row }) });
  finishAllWorks(state);
  for (const column of [8, 24]) {
    executeCommand(state, gameData, { kind: 'placeStation', tile: { column, row } });
  }
  finishAllWorks(state);
  executeCommand(state, gameData, { kind: 'buyTrain', islandId: homeIslandId, wagons: ['goodsWagon'], nearTile: { column: 12, row } });
  return state;
}

function railway(state: GameState) {
  const found = state.railways[homeIslandId];
  if (found === undefined) {
    throw new Error('the home island has no railway');
  }
  return found;
}

function stock(state: GameState) {
  return islandStorageTotals(state, gameData, homeIslandId);
}

/** Removes the target and checks the stores gained exactly what the preview promised. */
function expectRefundAsPromised(state: GameState, target: RemovalTarget): void {
  const preview = previewRemoval(state, gameData, target);
  expect(preview?.refusal).toBeNull();
  const before = stock(state);
  expect(executeCommand(state, gameData, removalCommandFor(target)).succeeded).toBe(true);
  expect(stock(state)).toEqual(addAmounts(before, preview?.refund ?? {}));
  expect(previewRemoval(state, gameData, target)).toBeNull();
}

describe('removing a tapped building, station or train', () => {
  it('gives back a building’s whole cost and the goods inside, as the tag says', () => {
    const state = worldWithRailway();
    const camp = build(state, 'lumberCamp', 6, 4, { wood: 3 });
    const target: RemovalTarget = { kind: 'building', buildingId: camp.id };
    expect(previewRemoval(state, gameData, target)?.refund).toEqual(addAmounts(gameData.buildings.lumberCamp.constructionCost, { wood: 3 }));
    expectRefundAsPromised(state, target);
  });

  it('gives back a station’s whole cost and the goods on its platform', () => {
    const state = worldWithRailway();
    const station = Object.values(railway(state).stations)[0];
    if (station === undefined) {
      throw new Error('no station was built');
    }
    station.storage = { stone: 4 };
    const target: RemovalTarget = { kind: 'station', stationId: station.id };
    expect(previewRemoval(state, gameData, target)?.refund).toEqual(addAmounts(gameData.railway.stationCost, { stone: 4 }));
    expectRefundAsPromised(state, target);
  });

  it('gives back a train’s whole price and its cargo', () => {
    const state = worldWithRailway();
    const train = Object.values(railway(state).trains)[0];
    if (train === undefined) {
      throw new Error('no train was bought');
    }
    const bound = Object.keys(railway(state).stations)[0] ?? '';
    train.cargo = [{ resource: 'wood', amount: 5, destinationStationId: bound }];
    const target: RemovalTarget = { kind: 'train', trainId: train.id };
    const price = addAmounts(gameData.railway.trains.locomotiveCost, gameData.railway.wagons.goodsWagon.cost);
    expect(previewRemoval(state, gameData, target)?.refund).toEqual(addAmounts(price, { wood: 5 }));
    expectRefundAsPromised(state, target);
  });

  it('says in plain words why the only storehouse stays, before anything is tried', () => {
    const state = worldWithRailway();
    const depot = Object.values(state.buildings).find((building) => building.kind === 'depot');
    if (depot === undefined) {
      throw new Error('no depot');
    }
    const figures = planFiguresOf(state, gameData, { tool: 'remove', target: { kind: 'building', buildingId: depot.id }, finger: depot.tile });
    expect(figures.willBuild).toBe(false);
    expect(figures.warning).toMatch(/at least one depot or harbour/);
  });

  it('puts the refund on the tag, with how to confirm', () => {
    const state = worldWithRailway();
    const camp = build(state, 'lumberCamp', 6, 4);
    const figures = planFiguresOf(state, gameData, { tool: 'remove', target: { kind: 'building', buildingId: camp.id }, finger: camp.tile });
    expect(figures.refund).toEqual(gameData.buildings.lumberCamp.constructionCost);
    expect(figures.willBuild).toBe(true);
    expect(figures.isWaiting).toBe(true);
    expect(figures.warning).toBeNull();
  });
});
