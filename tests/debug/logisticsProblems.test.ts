// The logistics tab's likely problems, each set up in a small world: a
// station nothing reaches by cart, a railway with no goods train, a full
// platform, a train idle with goods aboard, a break in the network rule, a producer no cart reaches or whose output
// has nowhere to go, a hub whose carts all stand idle while goods wait,
// works nobody builds, and goods shipped both ways on a sea route.

import { describe, expect, it } from 'vitest';
import { gameData } from '../../src/game-data';
import { findLogisticsProblems, type LogisticsProblemKind } from '../../src/debug/tabs/logistics/problems/logisticsProblems';
import { advanceCartSystem } from '../../src/simulation/economy/cartSystem';
import { executeCommand, layCircuitCommandFor, planDrawnCircuit } from '../../src/simulation';
import type { GameState } from '../../src/simulation/GameState';
import { addStation, addTrain, layFinishedLoop, loopAlong, removeAllTrains } from '../helpers/railwayWorld';
import { build, createSmallWorld } from '../helpers/smallWorld';

function problemKinds(state: GameState): LogisticsProblemKind[] {
  return findLogisticsProblems(state, gameData).map((problem) => problem.kind);
}

function problemsOfKind(state: GameState, kind: LogisticsProblemKind): string[] {
  return findLogisticsProblems(state, gameData)
    .filter((problem) => problem.kind === kind)
    .map((problem) => `${problem.subject}: ${problem.problem}`);
}

/** A depot and lumber camp, and a loop with its south side along row 2 and stations by both; no trains yet. */
function servedRailway() {
  const state = createSmallWorld();
  build(state, 'depot', 5, 4);
  const railway = layFinishedLoop(state, loopAlong({ column: 3, row: 2 }, { column: 30, row: 2 }, -2));
  removeAllTrains(railway);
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

  it('flags a station that nothing reaches by cart, on a railway no goods train runs on', () => {
    const state = createSmallWorld();
    build(state, 'depot', 3, 15);
    removeAllTrains(layFinishedLoop(state, loopAlong({ column: 20, row: 2 }, { column: 35, row: 2 }, 3)));
    addStation(state, { column: 30, row: 2 });
    expect(problemsOfKind(state, 'stationUnreachable')).toEqual([expect.stringMatching(/^station #\d+: nothing reaches it by cart/)]);
    expect(problemsOfKind(state, 'stationWithoutTrains')).toEqual([expect.stringMatching(/^station #\d+: no goods train runs on this railway$/)]);
  });

  it('flags a platform full of a good', () => {
    const { state, railway, far } = servedRailway();
    addTrain(state, railway, ['goodsWagon'], { column: 12, row: 2 });
    far.storage.stone = gameData.railway.track.stationPlatformCapacityPerResource;
    expect(problemsOfKind(state, 'platformFull')).toEqual([expect.stringMatching(/^station #\d+: platform full of stone \(30 each\)/)]);
  });

  it('flags a train standing idle with goods aboard and no call planned to set them down', () => {
    const { state, railway, far } = servedRailway();
    const train = addTrain(state, railway, ['goodsWagon'], { column: 12, row: 2 });
    train.goods = [{ resource: 'wood', amount: 10, toStationId: far.id }];
    train.plan = [];
    expect(problemsOfKind(state, 'trainWithNowhereToUnload')).toEqual([expect.stringMatching(/^train #\d+: 10\.0 goods aboard but no call planned to set them down$/)]);
  });

  it('flags a break in the network rule as a bug in the railway rules', () => {
    const { state, railway } = servedRailway();
    const someTile = Object.values(railway.track)[0];
    if (someTile === undefined) {
      throw new Error('the test railway has no track');
    }
    delete railway.track[`${someTile.tile.column},${someTile.tile.row}`];
    expect(problemKinds(state)).toContain('railwayFault');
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
    const route = loopAlong({ column: 3, row: 8 }, { column: 14, row: 8 }, 3);
    expect(executeCommand(state, gameData, layCircuitCommandFor(planDrawnCircuit(state, gameData, route))).succeeded).toBe(true);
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
