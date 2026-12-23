// The dispatcher gives each free train a round of station calls from the
// supply and demand waiting on platforms: most urgent first, never a load
// another train has promised to fetch, never more than the wagons hold, and
// with cheap pickups along the way combined into one round.

import { describe, expect, it } from 'vitest';
import type { WagonKind } from '../../src/game-data/railway';
import { planRound } from '../../src/simulation/loopRailway/dispatcher';
import type { LoopRailway, LoopStation, LoopTrain } from '../../src/simulation/loopRailway/loopRailwayState';
import { addGoodsToPlatform, addWaitingPassengers, placeLoopStation, setStationWants } from '../../src/simulation/loopRailway/loopStations';
import { routeTablesOf } from '../../src/simulation/loopRailway/routeTables';
import { buyLoopTrain } from '../../src/simulation/loopRailway/trainPurchase';
import type { TileCoordinate } from '../../src/simulation/world/worldState';
import { flatGround, idIssuer, rectangleRailway, runTicks, settings, tile } from './loopTestGround';

const ticksPerSecond = 10;
const ground = flatGround(32, 22);

/** The loop runs east along row 5, south down column 25, west along row 15, north up column 5. */
function railwayWithStations(): { railway: LoopRailway; stations: Record<'a' | 'b' | 'c' | 'd', LoopStation>; issueId: ReturnType<typeof idIssuer> } {
  const issueId = idIssuer();
  const railway = rectangleRailway(ground, 5, 5, 25, 15, issueId);
  const place = (at: TileCoordinate) => {
    const result = placeLoopStation(railway, at, settings, issueId);
    if (!result.placed) {
      throw new Error(result.refusal);
    }
    return result.station;
  };
  return { railway, issueId, stations: { a: place(tile(10, 5)), b: place(tile(16, 5)), c: place(tile(25, 10)), d: place(tile(12, 15)) } };
}

/** Sets the train standing with its front at `front`, its cars on the tiles behind along row 5 or column 5. */
function standAt(train: LoopTrain, trailTiles: readonly TileCoordinate[]): void {
  train.trail = { tiles: [...trailTiles], frontProgressTiles: 1 };
  train.reservedTiles = [];
}

function onlyTrain(railway: LoopRailway): LoopTrain {
  const [train] = Object.values(railway.trains);
  if (train === undefined) {
    throw new Error('no train');
  }
  return train;
}

function buy(railway: LoopRailway, wagons: WagonKind[], issueId: ReturnType<typeof idIssuer>): LoopTrain {
  const result = buyLoopTrain(railway, wagons, settings, issueId);
  if (!result.bought) {
    throw new Error(result.refusal);
  }
  return result.train;
}

describe('choosing work', () => {
  it('fetches the goods that have waited longest first, even from further away', () => {
    // Both loads go to B and together would overfill the one wagon, so only
    // one can be fetched this round: the one that has waited longest, from A,
    // although the train must go almost all the way round to reach it.
    const { railway, stations, issueId } = railwayWithStations();
    delete railway.trains[onlyTrain(railway).id];
    const train = buy(railway, ['goodsWagon'], issueId);
    standAt(train, [tile(14, 5), tile(13, 5), tile(12, 5), tile(11, 5)]);
    addGoodsToPlatform(stations.c, 'stone', 10, { kind: 'station', stationId: stations.b.id }, 590 * ticksPerSecond, settings);
    addGoodsToPlatform(stations.a, 'wood', 10, { kind: 'station', stationId: stations.b.id }, 0, settings);
    const plan = planRound(railway, train, routeTablesOf(railway, settings), 600 * ticksPerSecond, settings);
    expect(plan.map((call) => call.stationId)).toEqual([stations.a.id, stations.b.id]);
    expect(plan[0]?.pickUps).toEqual([expect.objectContaining({ resource: 'wood', amount: 10 })]);
  });

  it('counts what a train leaves behind as waiting afresh, so a pile that never empties does not keep trains from others', () => {
    const { railway, stations, issueId } = railwayWithStations();
    addGoodsToPlatform(stations.a, 'food', 30, { kind: 'station', stationId: stations.b.id }, 0, settings);
    let fetchedAtTick: number | null = null;
    for (let tick = 1; tick < 100 * ticksPerSecond && fetchedAtTick === null; tick += 1) {
      const events = runTicks(railway, issueId, tick, 1);
      fetchedAtTick = events.some((event) => event.kind === 'goodsPickedUp') ? tick : null;
    }
    expect(fetchedAtTick).not.toBeNull();
    expect(stations.a.goods[0]?.amount).toBeGreaterThan(0);
    expect(stations.a.goods[0]?.waitingSinceTick).toBe(fetchedAtTick);
  });

  it('never chases a load another train has promised, and shares a big load between trains', () => {
    const { railway, stations, issueId } = railwayWithStations();
    const first = onlyTrain(railway);
    const second = buy(railway, ['goodsWagon'], issueId);
    addGoodsToPlatform(stations.a, 'wood', 18, { kind: 'station', stationId: stations.c.id }, 0, settings);
    const tables = routeTablesOf(railway, settings);
    first.plan = planRound(railway, first, tables, 100, settings);
    second.plan = planRound(railway, second, tables, 100, settings);
    const pickedBy = (train: LoopTrain) => train.plan.flatMap((call) => call.pickUps).reduce((total, load) => total + load.amount, 0);
    expect(pickedBy(first)).toBe(10);
    expect(pickedBy(second)).toBe(8);
    const third = buy(railway, ['goodsWagon'], issueId);
    expect(planRound(railway, third, tables, 100, settings)).toEqual([]);
  });

  it('never loads more than the wagons hold at any point of the round', () => {
    const { railway, stations } = railwayWithStations();
    const train = onlyTrain(railway);
    standAt(train, [tile(8, 5), tile(7, 5), tile(6, 5), tile(5, 5)]);
    addGoodsToPlatform(stations.a, 'wood', 8, { kind: 'station', stationId: stations.c.id }, 0, settings);
    addGoodsToPlatform(stations.b, 'stone', 8, { kind: 'station', stationId: stations.c.id }, 0, settings);
    const plan = planRound(railway, train, routeTablesOf(railway, settings), 100, settings);
    let aboard = 0;
    let fullest = 0;
    for (const call of plan) {
      aboard -= call.setDowns.filter((load) => load.kind === 'goods').reduce((total, load) => total + load.amount, 0);
      aboard += call.pickUps.filter((load) => load.kind === 'goods').reduce((total, load) => total + load.amount, 0);
      fullest = Math.max(fullest, aboard);
    }
    expect(fullest).toBeLessThanOrEqual(settings.track.wagons.goodsWagon.cargoCapacityUnits);
    expect(fullest).toBe(10);
  });

  it('combines pickups along the way into one round', () => {
    const { railway, stations } = railwayWithStations();
    const train = onlyTrain(railway);
    standAt(train, [tile(8, 5), tile(7, 5), tile(6, 5), tile(5, 5)]);
    addGoodsToPlatform(stations.a, 'wood', 4, { kind: 'station', stationId: stations.c.id }, 0, settings);
    addWaitingPassengers(stations.b, stations.c.id, ['worker-1', 'worker-2'], 2, 0);
    const plan = planRound(railway, train, routeTablesOf(railway, settings), 100, settings);
    expect(plan.map((call) => call.stationId)).toEqual([stations.a.id, stations.b.id, stations.c.id]);
    expect(plan[2]?.setDowns.map((load) => load.kind).sort()).toEqual(['goods', 'passengers']);
  });

  it('takes goods for any station that wants them to the nearest one that does', () => {
    const { railway, stations } = railwayWithStations();
    const train = onlyTrain(railway);
    setStationWants(stations.c, { wood: 3 });
    setStationWants(stations.d, { wood: 10 });
    addGoodsToPlatform(stations.a, 'wood', 6, { kind: 'anyStationWanting' }, 0, settings);
    const plan = planRound(railway, train, routeTablesOf(railway, settings), 100, settings);
    const setDowns = plan.flatMap((call) => call.setDowns.map((load) => ({ at: call.stationId, amount: load.amount })));
    expect(setDowns).toEqual([
      { at: stations.c.id, amount: 3 },
      { at: stations.d.id, amount: 3 },
    ]);
  });

  it('sets down what it carries first, nearest station first', () => {
    const { railway, stations } = railwayWithStations();
    const train = onlyTrain(railway);
    standAt(train, [tile(8, 5), tile(7, 5), tile(6, 5), tile(5, 5)]);
    train.goods = [
      { resource: 'wood', amount: 3, toStationId: stations.d.id },
      { resource: 'stone', amount: 2, toStationId: stations.b.id },
    ];
    const plan = planRound(railway, train, routeTablesOf(railway, settings), 100, settings);
    expect(plan.map((call) => call.stationId)).toEqual([stations.b.id, stations.d.id]);
  });
});
