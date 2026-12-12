// The logistics tab's likely problems, each set up in a small world: a
// station nothing reaches by cart, one no train calls at, a full platform, a
// train with nowhere to unload, a producer no cart reaches or whose output
// has nowhere to go, a hub whose carts all stand idle while goods wait,
// works nobody builds, and goods shipped both ways on a sea route.

import { describe, expect, it } from 'vitest';
import { gameData } from '../../src/game-data';
import { findLogisticsProblems, type LogisticsProblemKind } from '../../src/debug/tabs/logistics/problems/logisticsProblems';
import { advanceCartSystem } from '../../src/simulation/economy/cartSystem';
import { executeCommand } from '../../src/simulation';
import type { GameState } from '../../src/simulation/GameState';
import { addStation, addTrain, layFinishedTrack, straightRun } from '../helpers/railwayWorld';
import { build, createSmallWorld } from '../helpers/smallWorld';

function problemKinds(state: GameState): LogisticsProblemKind[] {
  return findLogisticsProblems(state, gameData).map((problem) => problem.kind);
}

function problemsOfKind(state: GameState, kind: LogisticsProblemKind): string[] {
  return findLogisticsProblems(state, gameData)
    .filter((problem) => problem.kind === kind)
    .map((problem) => `${problem.subject}: ${problem.problem}`);
}

/** A depot and lumber camp side by side, and a railway along row 2 with stations by both ends. */
function servedRailway() {
  const state = createSmallWorld();
  build(state, 'depot', 5, 4);
  const railway = layFinishedTrack(state, straightRun({ column: 3, row: 2 }, { column: 30, row: 2 }));
  const near = addStation(state, { column: 6, row: 2 });
  const far = addStation(state, { column: 27, row: 2 });
  build(state, 'lumberCamp', 27, 4);
  return { state, railway, near, far };
}

describe('logistics problems', () => {
  it('finds nothing wrong with a railway whose stations are served by carts and called at by a train', () => {
    const { state, railway } = servedRailway();
    addTrain(state, railway, ['goodsWagon'], { column: 12, row: 2 });
    expect(problemKinds(state)).toEqual([]);
  });

  it('flags a station that nothing reaches by cart, and one that no train calls at', () => {
    const state = createSmallWorld();
    build(state, 'depot', 3, 15);
    layFinishedTrack(state, straightRun({ column: 20, row: 2 }, { column: 35, row: 2 }));
    addStation(state, { column: 30, row: 2 });
    expect(problemsOfKind(state, 'stationUnreachable')).toEqual([expect.stringMatching(/^station #\d+: nothing reaches it by cart/)]);
    expect(problemsOfKind(state, 'stationWithoutTrains')).toEqual([expect.stringMatching(/^station #\d+: no train calls here$/)]);
  });

  it('flags a platform full of a good', () => {
    const { state, railway, far } = servedRailway();
    addTrain(state, railway, ['goodsWagon'], { column: 12, row: 2 });
    far.storage.stone = gameData.railway.stationPlatformCapacityPerResource;
    expect(problemsOfKind(state, 'platformFull')).toEqual([expect.stringMatching(/^station #\d+: platform full of stone \(30 each\)/)]);
  });

  it('flags a train carrying goods for a platform with no room for them', () => {
    const { state, railway, far } = servedRailway();
    const train = addTrain(state, railway, ['goodsWagon'], { column: 12, row: 2 });
    train.cargo = [{ resource: 'wood', amount: 10, destinationStationId: far.id }];
    far.storage.wood = gameData.railway.stationPlatformCapacityPerResource;
    expect(problemsOfKind(state, 'trainWithNowhereToUnload')).toEqual([
      expect.stringMatching(/^train #\d+: 10\.0 wood aboard for station #\d+, whose platform has no room for wood$/),
    ]);
  });

  it('flags a train carrying goods for a station it no longer calls at', () => {
    const { state, railway, far } = servedRailway();
    const train = addTrain(state, railway, ['goodsWagon'], { column: 12, row: 2 });
    train.cargo = [{ resource: 'wood', amount: 5, destinationStationId: far.id }];
    train.overrides.skippedStationIds.push(far.id);
    expect(problemsOfKind(state, 'trainWithNowhereToUnload')).toEqual([expect.stringMatching(/where it no longer calls$/)]);
  });

  it('flags a train that calls at no station', () => {
    const { state, railway, near, far } = servedRailway();
    const train = addTrain(state, railway, ['goodsWagon'], { column: 12, row: 2 });
    train.overrides.skippedStationIds.push(near.id, far.id);
    expect(problemsOfKind(state, 'trainCallsNowhere')).toEqual([expect.stringMatching(/^train #\d+: calls at no station/)]);
  });

  it('flags a producer no cart reaches, with a full load waiting and no storehouse with room to long-haul it to', () => {
    const state = createSmallWorld();
    build(state, 'depot', 5, 5, { wood: gameData.buildings.depot.storageCapacityPerResource });
    build(state, 'lumberCamp', 30, 15, { wood: gameData.roads.carts.loadUnits });
    expect(problemsOfKind(state, 'producerUnreachable')).toEqual([expect.stringMatching(/^lumberCamp #\d+: no cart reaches it, so its 5 wood are never fetched/)]);
  });

  it('does not flag a producer beyond range whose goods a storehouse long-hauls', () => {
    const state = createSmallWorld();
    build(state, 'depot', 5, 5);
    build(state, 'lumberCamp', 30, 15, { wood: gameData.roads.carts.loadUnits });
    expect(problemsOfKind(state, 'producerUnreachable')).toEqual([]);
  });

  it('flags output waiting where no storehouse in cart reach has room for it', () => {
    const state = createSmallWorld();
    const depot = build(state, 'depot', 5, 5);
    build(state, 'lumberCamp', 8, 5, { wood: 2 * gameData.roads.carts.loadUnits });
    depot.storage.wood = gameData.buildings.depot.storageCapacityPerResource;
    expect(problemsOfKind(state, 'outputWithNowhereToGo')).toEqual([expect.stringMatching(/^lumberCamp #\d+: 10 wood wait, but no storehouse or served station in cart reach has room$/)]);
  });

  it('flags a hub whose carts all stand idle while goods wait for them, but not once they set out', () => {
    const state = createSmallWorld();
    const depot = build(state, 'depot', 5, 5);
    build(state, 'lumberCamp', 8, 5, { wood: 2 * gameData.roads.carts.loadUnits });
    depot.storage.wood = gameData.buildings.depot.storageCapacityPerResource;
    advanceCartSystem(state, gameData);
    depot.storage.wood = 0;
    expect(problemsOfKind(state, 'cartsIdleWhileGoodsWait')).toEqual([expect.stringMatching(/^depot #\d+: every cart is idle while 10 wood wait for it at lumberCamp #\d+$/)]);
    advanceCartSystem(state, gameData);
    expect(problemsOfKind(state, 'cartsIdleWhileGoodsWait')).toEqual([]);
  });

  it('flags works that no builder has joined', () => {
    const state = createSmallWorld();
    build(state, 'depot', 5, 5, { wood: 200, stone: 200 });
    expect(executeCommand(state, gameData, { kind: 'layTrack', drawnTiles: straightRun({ column: 3, row: 2 }, { column: 14, row: 2 }) }).succeeded).toBe(true);
    expect(problemsOfKind(state, 'worksWithoutBuilders')).toEqual([expect.stringMatching(/^track works #\d+: no builder has joined/)]);
  });

  it('flags a good switched on in both directions of a sea route', () => {
    const state = createSmallWorld({ oceanColumn: 20 });
    const homeHarbour = build(state, 'harbour', 19, 5);
    const ironHarbour = build(state, 'harbour', 21, 5);
    state.seaRoutes['seaRoute-1'] = {
      id: 'seaRoute-1',
      originHarbourId: homeHarbour.id,
      destinationHarbourId: ironHarbour.id,
      waterPath: [{ column: 20, row: 5 }],
      manifests: { outbound: ['food', 'wood'], return: ['ironOre', 'wood'] },
      ship: { distanceAlongPathTiles: 0, travelDirection: 'outbound', dockedAt: null, cargo: {}, position: { column: 20, row: 5 }, previousPosition: { column: 20, row: 5 } },
    };
    expect(problemsOfKind(state, 'shippedBothWays')).toEqual(['sea route #1: wood switched on in both directions, so goods may sail round in a loop']);
  });
});
