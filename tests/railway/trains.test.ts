// Rules from docs/GAME_DESIGN.md section 8, "Trains": buying trains with chosen
// wagons, hills, convoys on an open line, one-way running on a loop,
// branches, stations and the per-train overrides.

import { describe, expect, it } from 'vitest';
import { cargoCapacityOf, cargoOrdersAt, mayLoadAt, mayUnloadAt, passengerCapacityOf } from '../../src/simulation/railway/cargoInterface';
import { circulationOf, setCirculation } from '../../src/simulation/railway/loopCirculation';
import { createEmptyRailway, type Railway, type Train } from '../../src/simulation/railway/railwayState';
import { placeStation } from '../../src/simulation/railway/stations';
import { buyTrain, removeTrain } from '../../src/simulation/railway/trainPurchase';
import { trainLengthTiles } from '../../src/simulation/railway/trainPhysics';
import { runRailway, runRailwayChecked } from './railwayRunner';
import { at, flatGround, groundFromRows, idIssuer, lay, path, rectangleLoop, settings } from './railwayTestGround';

function boughtTrain(railway: Railway, wagons: Train['wagons'], issueId = idIssuer(), nearTile: { column: number; row: number } | null = null): Train {
  const result = buyTrain(railway, wagons, settings, issueId, nearTile);
  if (!result.bought) {
    throw new Error(`could not buy train: ${result.refusal}`);
  }
  return result.train;
}

describe('the player buys trains and chooses their wagons', () => {
  it('sets a new train down on the main line, near the tile asked for, facing the way trains run', () => {
    const railway = lay(flatGround(20, 4), {}, path([1, 1], [18, 1]));
    const train = boughtTrain(railway, ['goodsWagon', 'passengerCarriage'], idIssuer(), at(6, 1));
    expect(train.trail.tiles[0]).toEqual(at(6, 1));
    expect(train.trail.tiles[1]).toEqual(at(5, 1));
  });

  it('charges a locomotive plus each wagon, and refunds it all on removal with what it carried', () => {
    const railway = lay(flatGround(20, 4), {}, path([1, 1], [18, 1]));
    const result = buyTrain(railway, ['goodsWagon', 'passengerCarriage'], settings, idIssuer());
    expect(result).toMatchObject({ bought: true, cost: { wood: 38, stone: 12 } });
    const train = result.bought ? result.train : null;
    train?.cargo.push({ resource: 'wood', amount: 5, destinationStationId: 'railwayStation-9' });
    const removed = removeTrain(railway, train?.id ?? '', settings);
    expect(removed?.refund).toEqual({ wood: 38, stone: 12 });
    expect(removed?.train.cargo).toHaveLength(1);
    expect(Object.keys(railway.trains)).toHaveLength(0);
  });

  it('more wagons carry more; capacity follows wagon kinds and the passenger-only or freight-only setting', () => {
    const railway = lay(flatGround(20, 4), {}, path([1, 1], [18, 1]));
    const train = boughtTrain(railway, ['goodsWagon', 'goodsWagon', 'passengerCarriage']);
    expect(cargoCapacityOf(train, settings)).toBe(20);
    expect(passengerCapacityOf(train, settings)).toBe(8);
    train.overrides.service = 'freightOnly';
    expect(passengerCapacityOf(train, settings)).toBe(0);
    train.overrides.service = 'passengersOnly';
    expect(cargoCapacityOf(train, settings)).toBe(0);
  });

  it('refuses a train when the railway has no room for every train to keep moving, or too many wagons', () => {
    const railway = lay(flatGround(14, 4), {}, path([1, 1], [9, 1]));
    const issueId = idIssuer();
    boughtTrain(railway, ['goodsWagon', 'goodsWagon'], issueId);
    expect(buyTrain(railway, ['goodsWagon', 'goodsWagon'], settings, issueId)).toEqual({ bought: false, refusal: 'railwayFull' });
    expect(buyTrain(railway, new Array(7).fill('goodsWagon'), settings, issueId)).toEqual({ bought: false, refusal: 'tooManyWagons' });
    expect(buyTrain(createEmptyRailway('island-home'), [], settings, issueId)).toEqual({ bought: false, refusal: 'noTrack' });
  });
});

describe('hills: speed depends on slope, bridges and weight', () => {
  it('runs at full speed on the flat', () => {
    const railway = lay(flatGround(30, 4), {}, path([1, 1], [28, 1]));
    const train = boughtTrain(railway, [], idIssuer(), at(4, 1));
    runRailway(railway, 2);
    expect(train.odometerTiles).toBeCloseTo(settings.trains.flatSpeedTilesPerSecond * 2, 5);
  });

  it('climbs more slowly, and more slowly still the heavier the train', () => {
    const climb = '0'.repeat(12) + '1234' + '4'.repeat(20);
    const ground = groundFromRows([climb, '0'.repeat(climb.length)]);
    const distanceUphill = (wagons: Train['wagons']) => {
      const railway = lay(ground, {}, path([0, 0], [climb.length - 1, 0]));
      const train = boughtTrain(railway, wagons, idIssuer(), at(12, 0));
      expect(train.trail.tiles[0]).toEqual(at(12, 0));
      runRailway(railway, 0.75);
      return train.odometerTiles;
    };
    const light = distanceUphill([]);
    const heavy = distanceUphill(new Array(6).fill('goodsWagon'));
    expect(light).toBeLessThan(settings.trains.flatSpeedTilesPerSecond * 0.75);
    expect(heavy).toBeLessThan(light);
  });

  it('runs at full speed downhill and a little slower on bridges', () => {
    const downhill = groundFromRows(['44443210000000000000']);
    const railwayDown = lay(downhill, {}, path([0, 0], [19, 0]));
    const trainDown = boughtTrain(railwayDown, [], idIssuer(), at(4, 0));
    runRailway(railwayDown, 1);
    expect(trainDown.odometerTiles).toBeCloseTo(settings.trains.flatSpeedTilesPerSecond, 5);
    const water = groundFromRows(['00000~~~~0000000']);
    const railwayBridge = lay(water, {}, path([0, 0], [15, 0]));
    const trainBridge = boughtTrain(railwayBridge, [], idIssuer(), at(5, 0));
    runRailway(railwayBridge, 0.5);
    expect(trainBridge.odometerTiles).toBeCloseTo(settings.trains.flatSpeedTilesPerSecond * settings.trains.bridgeSpeedFraction * 0.5, 5);
  });
});

describe('stations: a train stops at every station it passes unless told to skip it', () => {
  it('stops with its front at the platform, stands for the dwell time, then leaves', () => {
    const railway = lay(flatGround(30, 4), {}, path([1, 1], [28, 1]));
    const placed = placeStation(railway, at(12, 1), settings, idIssuer());
    const train = boughtTrain(railway, [], idIssuer(), at(4, 1));
    // Eight tiles to the platform, and a tick to spare.
    const events = runRailway(railway, 8 / settings.trains.flatSpeedTilesPerSecond + 0.1);
    expect(events).toEqual([{ kind: 'trainArrived', trainId: train.id, stationId: placed.placed ? placed.station.id : '' }]);
    expect(train.activity).toMatchObject({ kind: 'atStation' });
    expect(train.trail.tiles[0]).toEqual(at(12, 1));
    const later = runRailway(railway, settings.trains.stationDwellSeconds);
    expect(later.map((event) => event.kind)).toEqual(['trainDeparting']);
    runRailway(railway, 0.5);
    expect(train.trail.tiles[0]?.column).toBeGreaterThan(12);
  });

  it('skips a station the player told it to skip', () => {
    const railway = lay(flatGround(30, 4), {}, path([1, 1], [28, 1]));
    const placed = placeStation(railway, at(12, 1), settings, idIssuer());
    const train = boughtTrain(railway, [], idIssuer(), at(4, 1));
    train.overrides.skippedStationIds.push(placed.placed ? placed.station.id : '');
    expect(runRailway(railway, 4)).toEqual([]);
  });

  it('keeps per-station cargo orders: what to load, never load, or leave aboard', () => {
    const railway = lay(flatGround(30, 4), {}, path([1, 1], [28, 1]));
    const train = boughtTrain(railway, ['goodsWagon']);
    train.overrides.stationCargoOrders['railwayStation-1'] = { mustLoad: ['stone'], mustNotLoad: ['wood'], leaveAboard: ['food'] };
    expect(cargoOrdersAt(train, 'railwayStation-1').mustLoad).toEqual(['stone']);
    expect(mayLoadAt(train, 'railwayStation-1', 'wood')).toBe(false);
    expect(mayUnloadAt(train, 'railwayStation-1', 'food')).toBe(false);
    expect(mayLoadAt(train, 'railwayStation-2', 'wood')).toBe(true);
  });
});

describe('on an open line trains run as a convoy', () => {
  it('all travel the same way, keeping their distance, and the convoy turns round once gathered at the end', () => {
    const railway = lay(flatGround(40, 4), {}, path([1, 1], [38, 1]));
    const issueId = idIssuer();
    const first = boughtTrain(railway, ['goodsWagon'], issueId, at(20, 1));
    const second = boughtTrain(railway, ['goodsWagon'], issueId, at(12, 1));
    let leaderWaitedForConvoy = false;
    let gapWhenTurning: number | null = null;
    runRailwayChecked(railway, 0.1);
    runRailway(railway, 12, () => {
      if (first.holdReason === 'endOfLine' && second.holdReason === null) {
        leaderWaitedForConvoy = true;
      }
      if (gapWhenTurning === null && railway.mainLineDirection === 'againstTileOrder') {
        gapWhenTurning = (first.trail.tiles[first.trail.tiles.length - 1]?.column ?? 0) - (second.trail.tiles[second.trail.tiles.length - 1]?.column ?? 0);
      }
    });
    expect(leaderWaitedForConvoy).toBe(true);
    expect(gapWhenTurning).not.toBeNull();
    expect(gapWhenTurning ?? 99).toBeLessThanOrEqual(trainLengthTiles(1, settings.trains) + 3);
    expect(second.trail.tiles[0]?.column).toBeLessThan(first.trail.tiles[0]?.column ?? 0);
  });

  it('a lone train shuttles from end to end', () => {
    const railway = lay(flatGround(20, 4), {}, path([1, 1], [12, 1]));
    const train = boughtTrain(railway, []);
    const columnsVisited = new Set<number>();
    runRailway(railway, 12, () => columnsVisited.add(train.trail.tiles[0]?.column ?? 0));
    expect(columnsVisited.has(1)).toBe(true);
    expect(columnsVisited.has(12)).toBe(true);
  });
});

describe('on a loop every train runs round the same way, keeping its distance', () => {
  it('runs one way round and never needs to turn', () => {
    const railway = lay(flatGround(14, 12), {}, rectangleLoop(1, 1, 11, 9));
    const issueId = idIssuer();
    const trains = [boughtTrain(railway, ['goodsWagon'], issueId), boughtTrain(railway, ['goodsWagon', 'goodsWagon'], issueId), boughtTrain(railway, [], issueId)];
    const direction = railway.mainLineDirection;
    runRailwayChecked(railway, 60);
    expect(railway.mainLineDirection).toBe(direction);
    expect(trains.every((train) => train.odometerTiles > 100)).toBe(true);
    expect(trains.every((train) => train.locomotiveAtFront)).toBe(true);
  });

  it('keeps clear track between each train and the one ahead', () => {
    const railway = lay(flatGround(14, 12), {}, rectangleLoop(1, 1, 8, 6));
    const issueId = idIssuer();
    const slow = boughtTrain(railway, new Array(4).fill('goodsWagon'), issueId);
    const fast = boughtTrain(railway, [], issueId);
    placeStation(railway, at(4, 1), settings, issueId);
    runRailwayChecked(railway, 40);
    expect(fast.timeSpent.behindTrainSeconds + slow.timeSpent.behindTrainSeconds).toBeGreaterThan(0);
  });

  it('the player chooses which way: clockwise or anticlockwise, and every train turns', () => {
    const railway = lay(flatGround(14, 12), {}, rectangleLoop(1, 1, 8, 6));
    const train = boughtTrain(railway, ['goodsWagon']);
    expect(circulationOf(railway)).toBe('clockwise');
    expect(setCirculation(railway, 'anticlockwise', settings)).toBe(true);
    expect(circulationOf(railway)).toBe('anticlockwise');
    expect(train.locomotiveAtFront).toBe(false);
    runRailwayChecked(railway, 20);
    expect(train.odometerTiles).toBeGreaterThan(40);
  });

  it('an open line has no circulation to choose', () => {
    const railway = lay(flatGround(14, 4), {}, path([1, 1], [10, 1]));
    expect(circulationOf(railway)).toBeNull();
    expect(setCirculation(railway, 'clockwise', settings)).toBe(false);
  });
});

describe('branches hold one train at a time', () => {
  function loopWithBranch(): { railway: Railway; branchEnd: { column: number; row: number } } {
    const ground = flatGround(24, 22);
    const railways: Record<string, Railway> = {};
    const issueId = idIssuer();
    const railway = lay(ground, railways, rectangleLoop(1, 1, 20, 8), issueId);
    lay(ground, railways, path([10, 8], [10, 18]), issueId);
    placeStation(railway, at(10, 18), settings, issueId);
    return { railway, branchEnd: at(10, 18) };
  }

  it('a train reaching the junction runs up the branch to its end and back if it is free', () => {
    const { railway, branchEnd } = loopWithBranch();
    const train = boughtTrain(railway, ['goodsWagon']);
    let reachedEnd = false;
    let rejoinedMainLine = false;
    runRailwayChecked(railway, 60);
    runRailway(railway, 60, () => {
      reachedEnd ||= train.trail.tiles[0]?.column === branchEnd.column && train.trail.tiles[0]?.row === branchEnd.row;
      rejoinedMainLine ||= reachedEnd && train.branchTrip === null;
    });
    expect(reachedEnd).toBe(true);
    expect(rejoinedMainLine).toBe(true);
  });

  it('comes back out still running the same way round the loop', () => {
    const { railway } = loopWithBranch();
    const train = boughtTrain(railway, ['goodsWagon']);
    const direction = railway.mainLineDirection;
    runRailwayChecked(railway, 120);
    expect(railway.mainLineDirection).toBe(direction);
    expect(train.odometerTiles).toBeGreaterThan(200);
  });

  it('never lets a second train onto a busy branch: it carries on round the main line instead', () => {
    const { railway } = loopWithBranch();
    const issueId = idIssuer();
    const trains = [boughtTrain(railway, ['goodsWagon'], issueId), boughtTrain(railway, ['goodsWagon'], issueId), boughtTrain(railway, [], issueId)];
    let mostOnBranch = 0;
    runRailway(railway, 200, () => {
      mostOnBranch = Math.max(mostOnBranch, trains.filter((train) => train.branchTrip !== null).length);
    });
    expect(mostOnBranch).toBe(1);
    expect(trains.every((train) => train.odometerTiles > 150)).toBe(true);
  });

  it('a train that does not serve branches never enters one', () => {
    const { railway } = loopWithBranch();
    const train = boughtTrain(railway, ['goodsWagon']);
    train.overrides.servesBranches = false;
    runRailway(railway, 120, () => expect(train.branchTrip).toBeNull());
  });

  it('skips a branch too short to hold the whole train, or with no station it calls at', () => {
    const { railway } = loopWithBranch();
    const longTrain = boughtTrain(railway, new Array(6).fill('goodsWagon'));
    expect(trainLengthTiles(6, settings.trains)).toBeLessThan(10);
    const stationId = Object.keys(railway.stations)[0] ?? '';
    longTrain.overrides.skippedStationIds.push(stationId);
    runRailway(railway, 120, () => expect(longTrain.branchTrip).toBeNull());
  });
});
