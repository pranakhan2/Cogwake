// The figures the game reads from a railway (docs/GAME_DESIGN.md section 8,
// "Trains" and the railway panel): lap time per train weight, section times,
// the stations a train calls at next, travel time between stations, where to
// draw each car, and the live panel figures. No score or rating is computed.

import { describe, expect, it } from 'vitest';
import { recordCargoDelivered } from '../../src/simulation/railway/cargoInterface';
import { trainCarPlacements } from '../../src/simulation/railway/carPlacement';
import { describeLayout } from '../../src/simulation/railway/railwayLayout';
import { railwayThroughput, slowestClimb, trackSummary, trainTimeShares } from '../../src/simulation/railway/railwayPanel';
import { lapSeconds, referenceTrainForTiming, sectionTimes, stationsAhead, timingForTrain } from '../../src/simulation/railway/railwayQueries';
import { travelBetweenStations } from '../../src/simulation/railway/stationTravel';
import type { IssueRailwayId, Railway, RailwayStationId, Train } from '../../src/simulation/railway/railwayState';
import { placeStation } from '../../src/simulation/railway/stations';
import { buyTrain } from '../../src/simulation/railway/trainPurchase';
import { runRailway } from './railwayRunner';
import { at, flatGround, groundFromRows, idIssuer, lay, path, rectangleLoop, settings } from './railwayTestGround';

/** Track cost from the settings, so the tests follow the balance: plain tiles and bridge tiles. */
function trackCost(plainTiles: number, bridgeTiles = 0, share = 1): Record<string, number> {
  const cost: Record<string, number> = {};
  for (const [amounts, tiles] of [[settings.trackCostPerTile, plainTiles], [settings.bridgeCostPerTile, bridgeTiles]] as const) {
    for (const [resource, amount] of Object.entries(amounts)) {
      cost[resource] = (cost[resource] ?? 0) + (amount ?? 0) * tiles * share;
    }
  }
  return Object.fromEntries(Object.entries(cost).map(([resource, amount]) => [resource, Math.floor(amount)]).filter(([, amount]) => amount !== 0));
}

const hillRow = '0012343210000000';
const hillyGround = () => groundFromRows(Array.from({ length: 8 }, () => hillRow));

function stationAt(railway: Railway, column: number, row: number, issueId: IssueRailwayId): RailwayStationId {
  const result = placeStation(railway, at(column, row), settings, issueId);
  if (!result.placed) throw new Error(`station refused: ${result.refusal}`);
  return result.station.id;
}

function trainOn(railway: Railway, issueId: IssueRailwayId, nearTile: { column: number; row: number } | null = null): Train {
  const result = buyTrain(railway, ['goodsWagon', 'goodsWagon'], settings, issueId, nearTile);
  if (!result.bought) throw new Error(`train refused: ${result.refusal}`);
  return result.train;
}

/** Seconds between successive arrivals of the only train at the station, from a real run. */
function simulatedArrivalGaps(railway: Railway, stationId: RailwayStationId, seconds: number): number[] {
  const arrivals: number[] = [];
  runRailway(railway, seconds, (events, tick) => {
    if (events.some((event) => event.kind === 'trainArrived' && event.stationId === stationId)) arrivals.push(tick * 0.1);
  });
  return arrivals.slice(1).map((time, index) => time - (arrivals[index] ?? 0));
}

describe('lap time: one lap of the loop, or one round trip of an open line, for a train of a given weight', () => {
  it('a flat loop at flat speed takes its length over the flat speed, plus standing at stations', () => {
    const issueId = idIssuer();
    const railway = lay(flatGround(16, 12), {}, rectangleLoop(2, 2, 13, 9), issueId);
    stationAt(railway, 7, 2, issueId);
    const timing = referenceTrainForTiming(settings);
    expect(lapSeconds(railway, timing, settings, false)).toBeCloseTo(36 / settings.trains.flatSpeedTilesPerSecond);
    expect(lapSeconds(railway, timing, settings)).toBeCloseTo(36 / settings.trains.flatSpeedTilesPerSecond + settings.trains.stationDwellSeconds);
  });

  it('matches the lap a real train takes on a hilly loop', () => {
    const issueId = idIssuer();
    const railway = lay(hillyGround(), {}, rectangleLoop(1, 1, 14, 6), issueId);
    const stationId = stationAt(railway, 10, 1, issueId);
    const train = trainOn(railway, issueId);
    const predicted = lapSeconds(railway, timingForTrain(train, settings), settings) ?? 0;
    const gaps = simulatedArrivalGaps(railway, stationId, 120);
    expect(gaps.length).toBeGreaterThanOrEqual(3);
    gaps.forEach((gap) => expect(Math.abs(gap - predicted)).toBeLessThan(0.3));
  });

  it('matches the round trip a real train makes on an open line, within half a second per turn-round', () => {
    const issueId = idIssuer();
    const railway = lay(flatGround(20, 3), {}, path([1, 1], [18, 1]), issueId);
    const stationId = stationAt(railway, 10, 1, issueId);
    const train = trainOn(railway, issueId);
    const predicted = lapSeconds(railway, timingForTrain(train, settings), settings) ?? 0;
    const gaps = simulatedArrivalGaps(railway, stationId, 120);
    const roundTrips = gaps.slice(1).map((gap, index) => gap + (gaps[index] ?? 0)).filter((_trip, index) => index % 2 === 0);
    expect(roundTrips.length).toBeGreaterThanOrEqual(2);
    roundTrips.forEach((trip) => expect(Math.abs(trip - predicted)).toBeLessThan(1));
  });

  it('a heavier train takes longer over hills, and the same on the flat', () => {
    const hilly = lay(hillyGround(), {}, rectangleLoop(1, 1, 14, 6));
    const flat = lay(flatGround(16, 8), {}, rectangleLoop(1, 1, 14, 6));
    const light = referenceTrainForTiming(settings);
    const heavy = { ...light, wagonCount: 6, weightTonnes: 60 };
    expect(lapSeconds(hilly, heavy, settings) ?? 0).toBeGreaterThan(lapSeconds(hilly, light, settings) ?? Number.POSITIVE_INFINITY);
    expect(lapSeconds(flat, heavy, settings)).toBeCloseTo(lapSeconds(flat, light, settings) ?? 0);
  });
});

describe('sections, stations ahead and travel time between stations', () => {
  function loopWithTwoStations() {
    const issueId = idIssuer();
    const railway = lay(flatGround(16, 12), {}, rectangleLoop(2, 2, 13, 9), issueId);
    const first = stationAt(railway, 7, 2, issueId);
    const second = stationAt(railway, 13, 6, issueId);
    return { railway, issueId, first, second };
  }

  it('cuts the circuit into sections between calls that add up to the lap', () => {
    const { railway, first, second } = loopWithTwoStations();
    const timing = referenceTrainForTiming(settings);
    const sections = sectionTimes(railway, timing, settings);
    expect(sections.map((section) => [section.fromStationId, section.toStationId]).sort()).toEqual([[first, second], [second, first]].sort());
    expect(sections.reduce((total, section) => total + section.lengthTiles, 0)).toBe(36);
    expect(sections.reduce((total, section) => total + section.seconds, 0)).toBeCloseTo(lapSeconds(railway, timing, settings, false) ?? 0);
  });

  it('lists the stations a train calls at next, nearest first, with arrival times including stops', () => {
    const { railway, issueId } = loopWithTwoStations();
    const train = trainOn(railway, issueId, at(4, 2));
    const calls = stationsAhead(railway, train.id, settings);
    expect(calls).toHaveLength(2);
    const [nearest, next] = calls;
    expect(nearest?.distanceTiles ?? 0).toBeLessThan(next?.distanceTiles ?? 0);
    expect(nearest?.secondsUntilArrival).toBeCloseTo((nearest?.distanceTiles ?? 0) / settings.trains.flatSpeedTilesPerSecond);
    expect((next?.secondsUntilArrival ?? 0) - (nearest?.secondsUntilArrival ?? 0)).toBeCloseTo(((next?.distanceTiles ?? 0) - (nearest?.distanceTiles ?? 0)) / settings.trains.flatSpeedTilesPerSecond + settings.trains.stationDwellSeconds);
  });

  it('times a journey between stations the way trains run round a loop', () => {
    const { railway, first, second } = loopWithTwoStations();
    const timing = referenceTrainForTiming(settings);
    const there = travelBetweenStations(railway, first, second, timing, settings);
    const back = travelBetweenStations(railway, second, first, timing, settings);
    expect((there?.distanceTiles ?? 0) + (back?.distanceTiles ?? 0)).toBe(36);
    expect((there?.seconds ?? 0) + (back?.seconds ?? 0)).toBeCloseTo(36 / settings.trains.flatSpeedTilesPerSecond);
  });

  it('takes the direct way along an open line in either direction, counting stops between', () => {
    const issueId = idIssuer();
    const railway = lay(flatGround(20, 3), {}, path([1, 1], [18, 1]), issueId);
    const west = stationAt(railway, 4, 1, issueId);
    stationAt(railway, 8, 1, issueId);
    const east = stationAt(railway, 12, 1, issueId);
    const timing = referenceTrainForTiming(settings);
    const journey = { seconds: 8 / settings.trains.flatSpeedTilesPerSecond + settings.trains.stationDwellSeconds, distanceTiles: 8, stopsBetween: 1 };
    expect(travelBetweenStations(railway, west, east, timing, settings)).toEqual(journey);
    expect(travelBetweenStations(railway, east, west, timing, settings)).toEqual(journey);
  });
});

describe('car placements for the 3D world', () => {
  it('lists the locomotive first, cars spaced along straight track, facing the way the train runs', () => {
    const issueId = idIssuer();
    const railway = lay(flatGround(16, 12), {}, rectangleLoop(2, 2, 13, 9), issueId);
    const train = trainOn(railway, issueId, at(8, 2));
    const cars = trainCarPlacements(describeLayout(railway), train, settings);
    const front = train.trail.tiles[0] ?? at(0, 0);
    const behind = train.trail.tiles[1] ?? at(0, 0);
    const heading = { column: front.column - behind.column, row: front.row - behind.row };
    expect(cars.map((car) => car.isLocomotive)).toEqual([true, false, false]);
    cars.forEach((car, index) => {
      expect(car.heading).toEqual(heading);
      expect(car.position.column).toBeCloseTo(front.column - heading.column * (index + 0.5) * settings.trains.carSpacingTiles);
      expect(car.position.row).toBeCloseTo(front.row - heading.row * (index + 0.5) * settings.trains.carSpacingTiles);
    });
  });

  it('follows curves with unit headings, and interpolates rail height on slopes', () => {
    const issueId = idIssuer();
    const railway = lay(hillyGround(), {}, rectangleLoop(1, 1, 14, 6), issueId);
    const train = trainOn(railway, issueId);
    const layout = describeLayout(railway);
    let sawCurve = false;
    let sawBetweenLevels = false;
    runRailway(railway, 30, () => {
      for (const car of trainCarPlacements(layout, train, settings)) {
        expect(Math.hypot(car.heading.column, car.heading.row)).toBeCloseTo(1);
        sawCurve ||= Math.abs(car.heading.column) > 0.1 && Math.abs(car.heading.row) > 0.1;
        sawBetweenLevels ||= car.heightLevel > 0.1 && Math.abs(car.heightLevel - Math.round(car.heightLevel)) > 0.1;
        expect(car.heightLevel).toBeGreaterThanOrEqual(0);
        expect(car.heightLevel).toBeLessThanOrEqual(4);
      }
    });
    expect(sawCurve).toBe(true);
    expect(sawBetweenLevels).toBe(true);
  });
});

describe('railway panel figures', () => {
  it('reports track length, what the track cost and the bridges', () => {
    const railway = lay(groundFromRows(['000~~000']), {}, path([0, 0], [7, 0]));
    const summary = trackSummary(railway, settings);
    expect(summary).toMatchObject({ trackLengthTiles: 8, mainLineTiles: 8, isLoop: false, branchCount: 0, stationCount: 0 });
    expect(summary.trackCost).toEqual(trackCost(6, 2));
    expect(summary.bridges).toEqual([{ tiles: [at(3, 0), at(4, 0)], spanTiles: 2 }]);
  });

  it('finds the slowest climb, where it is and how long it takes', () => {
    const railway = lay(hillyGround(), {}, rectangleLoop(1, 1, 14, 6));
    const timing = referenceTrainForTiming(settings);
    const climb = slowestClimb(railway, timing, settings);
    expect(climb).toMatchObject({ climbLevels: 4, lengthTiles: 4 });
    expect(climb?.toTile.column).toBe(5);
    expect(climb?.seconds).toBeCloseTo(4 / (settings.trains.flatSpeedTilesPerSecond * settings.trains.uphillSpeedCeilingFraction));
    expect(slowestClimb(lay(flatGround(16, 8), {}, rectangleLoop(1, 1, 14, 6)), timing, settings)).toBeNull();
  });

  it('splits each train’s time into moving, standing at stations and waiting', () => {
    const issueId = idIssuer();
    const railway = lay(flatGround(16, 12), {}, rectangleLoop(2, 2, 13, 9), issueId);
    stationAt(railway, 7, 2, issueId);
    const trains = [trainOn(railway, issueId, at(4, 9)), trainOn(railway, issueId, at(10, 9))];
    expect(trains.map(trainTimeShares)[0]).toEqual({ moving: 0, atStations: 0, behindAnotherTrain: 0, atJunctions: 0, atEndOfLine: 0 });
    runRailway(railway, 60);
    for (const train of trains) {
      const shares = trainTimeShares(train);
      expect(shares.moving + shares.atStations + shares.behindAnotherTrain + shares.atJunctions + shares.atEndOfLine).toBeCloseTo(1);
      expect(shares.moving).toBeGreaterThan(0.5);
      expect(shares.atStations).toBeGreaterThan(0);
    }
  });

  it('counts goods moved per minute through the integration hooks, and the wagon space running empty', () => {
    const issueId = idIssuer();
    const railway = lay(flatGround(16, 12), {}, rectangleLoop(2, 2, 13, 9), issueId);
    const train = trainOn(railway, issueId);
    train.cargo.push({ resource: 'stone', amount: 5, destinationStationId: 'railwayStation-elsewhere' });
    recordCargoDelivered(railway, 10);
    runRailway(railway, 30);
    expect(railwayThroughput(railway, settings).cargoUnitsPerMinute).toBeCloseTo(20);
    runRailway(railway, 40);
    const figures = railwayThroughput(railway, settings);
    expect(figures.cargoUnitsPerMinute).toBe(10);
    expect(figures.passengersPerMinute).toBe(0);
    expect(figures.idleCargoCapacityUnits).toBe(15);
    expect(figures.idleCargoCapacityShare).toBeCloseTo(0.75);
  });
});
