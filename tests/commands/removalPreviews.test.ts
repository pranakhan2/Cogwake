// The Remove tool's promise: the tag beside a tapped building, station,
// train or stretch of track names exactly what comes back, the removal then gives back exactly
// that (the whole cost plus any goods held), and a removal the rules refuse
// says why before the player tries.

import { describe, expect, it } from 'vitest';
import { gameData } from '../../src/game-data';
import {
  addGoodsToPlatform,
  executeCommand,
  islandStorageTotals,
  layCircuitCommandFor,
  loopTrainCost,
  planDrawnCircuit,
  previewRemoval,
  removalCommandFor,
  type GameState,
  type RemovalTarget,
  type TileCoordinate,
} from '../../src/simulation';
import { addAmounts } from '../../src/simulation/economy/resourceAmounts';
import { planFiguresOf } from '../../src/interface/queries/drawingPlan';
import { finishAllWorks, loopAlong, straightRun } from '../helpers/railwayWorld';
import { build, createSmallWorld, homeIslandId } from '../helpers/smallWorld';

const row = 10;

/** A side loop off the first loop's south side (which runs west): out at column 20, back in at column 14. */
const sideLoopTiles: TileCoordinate[] = [
  ...straightRun({ column: 20, row: row + 3 }, { column: 20, row: row + 6 }),
  ...straightRun({ column: 19, row: row + 6 }, { column: 14, row: row + 6 }),
  ...straightRun({ column: 14, row: row + 5 }, { column: 14, row: row + 3 }),
];

/** A depot with room to spare, a finished first loop and side loop, two stations, and a bought train beside the free one. */
function worldWithRailway(): GameState {
  const state = createSmallWorld();
  build(state, 'depot', 2, 2, { wood: 200, stone: 200 });
  for (const tiles of [loopAlong({ column: 4, row }, { column: 30, row }, 3), sideLoopTiles]) {
    executeCommand(state, gameData, layCircuitCommandFor(planDrawnCircuit(state, gameData, tiles)));
    finishAllWorks(state);
  }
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

describe('removing a tapped building, station, train or stretch of track', () => {
  it('gives back a building’s whole cost and the goods inside, as the tag says', () => {
    const state = worldWithRailway();
    const camp = build(state, 'lumberCamp', 6, 4, { wood: 3 });
    const target: RemovalTarget = { kind: 'building', buildingId: camp.id };
    expect(previewRemoval(state, gameData, target)?.refund).toEqual(addAmounts(gameData.buildings.lumberCamp.constructionCost, { wood: 3 }));
    expectRefundAsPromised(state, target);
  });

  it('gives back a station’s whole cost and the goods in its yard and on its platform', () => {
    const state = worldWithRailway();
    const [station, other] = Object.values(railway(state).stations);
    if (station === undefined || other === undefined) {
      throw new Error('no stations were built');
    }
    Object.assign(station.storage, { stone: 4 });
    addGoodsToPlatform(station, 'wood', 2, { kind: 'station', stationId: other.id }, state.tick, gameData.railway);
    const target: RemovalTarget = { kind: 'station', stationId: station.id };
    expect(previewRemoval(state, gameData, target)?.refund).toEqual(addAmounts(gameData.railway.track.stationCost, { stone: 4, wood: 2 }));
    expectRefundAsPromised(state, target);
  });

  it('gives back a train’s whole price and its cargo', () => {
    const state = worldWithRailway();
    const train = Object.values(railway(state).trains).find((each) => each.wagons.length === 1);
    if (train === undefined) {
      throw new Error('no train was bought');
    }
    const bound = Object.keys(railway(state).stations)[0] ?? '';
    train.goods = [{ resource: 'wood', amount: 5, toStationId: bound }];
    const target: RemovalTarget = { kind: 'train', trainId: train.id };
    expect(previewRemoval(state, gameData, target)?.refund).toEqual(addAmounts(loopTrainCost(['goodsWagon'], gameData.railway), { wood: 5 }));
    expectRefundAsPromised(state, target);
  });

  it('gives back the whole cost of a stretch of side loop', () => {
    const state = worldWithRailway();
    const target: RemovalTarget = { kind: 'track', tile: { column: 17, row: row + 6 } };
    const refund = previewRemoval(state, gameData, target)?.refund ?? {};
    expect((refund.wood ?? 0) + (refund.stone ?? 0)).toBeGreaterThan(0);
    const before = stock(state);
    expect(executeCommand(state, gameData, removalCommandFor(target)).succeeded).toBe(true);
    expect(stock(state)).toEqual(addAmounts(before, refund));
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
