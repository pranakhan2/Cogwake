// What the interface and the 3D world read: the island's figures, what each
// train is doing, passenger journeys, track pieces and car placements.

import { describe, expect, it } from 'vitest';
import { finishStretchStep, layStretch } from '../../src/simulation/loopRailway/stretchWorks';
import { loopTrainCarPlacements } from '../../src/simulation/loopRailway/loopCarPlacement';
import { addGoodsToPlatform, addWaitingPassengers, placeLoopStation } from '../../src/simulation/loopRailway/loopStations';
import { loopTrackPiecesOf } from '../../src/simulation/loopRailway/loopTrackPieces';
import { passengerJourney } from '../../src/simulation/loopRailway/passengerJourneys';
import { loopRailwayFigures } from '../../src/simulation/loopRailway/railwayFigures';
import { trainActivityOf } from '../../src/simulation/loopRailway/trainActivity';
import { planRound } from '../../src/simulation/loopRailway/dispatcher';
import { routeTablesOf } from '../../src/simulation/loopRailway/routeTables';
import type { TileCoordinate } from '../../src/simulation/world/worldState';
import { networkOf, shapeOf } from '../../src/simulation/loopRailway/trackNetwork';
import { detour, emptyHomeRailway, flatGround, groundFromRows, idIssuer, layFinishedStretch, layFirstLoop, rectangleRailway, rectangleRing, runTicks, settings, tile } from './loopTestGround';

const ground = flatGround(32, 22);

function stationedRailway() {
  const issueId = idIssuer();
  const railway = rectangleRailway(ground, 5, 5, 25, 15, issueId);
  const place = (at: TileCoordinate) => {
    const result = placeLoopStation(railway, at, settings, issueId);
    if (!result.placed) {
      throw new Error(result.refusal);
    }
    return result.station;
  };
  return { railway, issueId, a: place(tile(10, 5)), b: place(tile(25, 10)), c: place(tile(12, 15)) };
}

describe('the island figures', () => {
  it('count the railway and what it moved', () => {
    const { railway, issueId, a, b } = stationedRailway();
    addGoodsToPlatform(a, 'wood', 10, { kind: 'station', stationId: b.id }, 0, settings);
    let goodsCounted = 0;
    runTicks(railway, issueId, 1, 1800, (tick) => {
      // Each whole minute, the minute just gone.
      goodsCounted += tick % 600 === 0 ? loopRailwayFigures(railway, settings, tick).goodsPerMinute : 0;
    });
    const figures = loopRailwayFigures(railway, settings, 1800);
    expect(goodsCounted).toBe(10);
    expect(figures.trackLengthTiles).toBe(60);
    expect(figures.circuitCount).toBe(1);
    expect(figures.stationCount).toBe(3);
    expect(figures.trainCount).toBe(1);
    expect(figures.averageWaitSeconds).toBeGreaterThan(0);
    expect(figures.emptyGoodsSpaceShare).toBeGreaterThan(0);
    expect(figures.emptyGoodsSpaceShare).toBeLessThan(1);
    expect(figures.busiestStretch?.tiles).toHaveLength(60);
    expect(figures.trains[0]?.errand.kind).toMatch(/circulating|resting/);
  });

  it('name a station nobody has served for a long while, and too few trains', () => {
    const { railway, issueId, a, c } = stationedRailway();
    delete railway.trains[Object.keys(railway.trains)[0] ?? ''];
    addWaitingPassengers(a, c.id, ['worker-1'], 1, 0);
    runTicks(railway, issueId, 1, 10);
    const slowdowns = loopRailwayFigures(railway, settings, 200 * 10).slowdowns.map((slowdown) => slowdown.kind);
    expect(slowdowns).toContain('unservedStation');
    expect(slowdowns).toContain('tooFewTrains');
  });
});

describe('what each train is doing', () => {
  it('reads as fetching, taking passengers, or circulating', () => {
    const { railway, a, b, c } = stationedRailway();
    const [train] = Object.values(railway.trains);
    if (train === undefined) {
      throw new Error('no train');
    }
    expect(trainActivityOf(train).errand).toEqual({ kind: 'circulating' });
    addGoodsToPlatform(a, 'wood', 8, { kind: 'station', stationId: b.id }, 0, settings);
    train.plan = planRound(railway, train, routeTablesOf(railway, settings), 10, settings);
    expect(trainActivityOf(train).errand).toEqual({ kind: 'fetchingGoods', resource: 'wood', amount: 8, fromStationId: a.id, toStationId: b.id });
    train.plan = [{ stationId: c.id, pickUps: [], setDowns: [{ kind: 'passengers', resource: null, amount: 3, toStationId: c.id, lotKey: '' }] }];
    expect(trainActivityOf(train).errand).toEqual({ kind: 'takingPassengers', count: 3, toStationId: c.id });
  });
});

describe('passenger journeys', () => {
  it('say which stations to use and how long the wait and ride are', () => {
    const { railway, a, b } = stationedRailway();
    const answer = passengerJourney(railway, tile(9, 3), tile(27, 10), settings);
    expect(answer.found).toBe(true);
    if (answer.found) {
      expect(answer.journey.boardAtStationId).toBe(a.id);
      expect(answer.journey.alightAtStationId).toBe(b.id);
      expect(answer.journey.rideSeconds).toBeGreaterThan(20 / settings.trains.cruiseTilesPerSecond - 1);
      expect(answer.journey.expectedWaitSeconds).toBeGreaterThanOrEqual(0);
    }
    expect(passengerJourney(railway, tile(18, 10), tile(27, 10), settings)).toEqual({ found: false, refusal: 'noStationNearStart' });
  });
});

describe('drawing', () => {
  it('lists one-way pieces with their travel edges, and dormant pieces with no direction, built or being built', () => {
    const { railway, issueId } = stationedRailway();
    const pieces = loopTrackPiecesOf(railway);
    expect(pieces).toHaveLength(60);
    const top = pieces.find((piece) => piece.tile.column === 10 && piece.tile.row === 5);
    expect(top).toMatchObject({ shape: 'straight', entryEdges: ['west'], exitEdges: ['east'], inService: true, stationId: expect.any(String) });
    expect(pieces.filter((piece) => piece.shape === 'curve')).toHaveLength(4);
    const works = layStretch(ground, railway, detour(tile(15, 5), tile(21, 5), 1), settings, issueId);
    if (!works.laid) {
      throw new Error('refused');
    }
    finishStretchStep(railway, works.stretch.id, works.stretch.tiles.slice(0, 2), settings, issueId, 0);
    const dormant = loopTrackPiecesOf(railway).filter((piece) => !piece.inService);
    expect(dormant).toHaveLength(works.stretch.tiles.length);
    expect(dormant.every((piece) => piece.entryEdges.length === 0 && piece.exitEdges.length === 0 && piece.shape !== null)).toBe(true);
    expect(dormant.filter((piece) => piece.stretchId === null).map((piece) => piece.tile)).toEqual(expect.arrayContaining(works.stretch.tiles.slice(0, 2)));
    expect(dormant.filter((piece) => piece.stretchId === works.stretch.id)).toHaveLength(works.stretch.tiles.length - 2);
  });

  it('places each car on the rails, locomotive first, level on flat ground', () => {
    const { railway } = stationedRailway();
    const [train] = Object.values(railway.trains);
    if (train === undefined) {
      throw new Error('no train');
    }
    train.trail = { tiles: [tile(14, 5), tile(13, 5), tile(12, 5), tile(11, 5)], frontProgressTiles: 0.5 };
    const cars = loopTrainCarPlacements(railway, train, settings);
    expect(cars).toHaveLength(train.wagons.length + 1);
    expect(cars[0]?.isLocomotive).toBe(true);
    expect(cars.every((car) => car.position.row === 5 && car.heading.column === 1 && car.pitchRadians === 0)).toBe(true);
    expect((cars[0]?.position.column ?? 0) - (cars[1]?.position.column ?? 0)).toBeCloseTo(settings.track.trains.carSpacingTiles);
  });

  it('draws a car at the trail\'s end through a merge straight on, not round its side entry', () => {
    const issueId = idIssuer();
    const railway = rectangleRailway(ground, 5, 5, 25, 15, issueId);
    layFinishedStretch(ground, railway, detour(tile(12, 5), tile(18, 5), 1), issueId);
    const network = networkOf(railway);
    const merge = network.tiles.find((trackTile, index) => trackTile.tile.row === 5 && shapeOf(network, index) === 'merge')?.tile ?? tile(0, 0);
    const [train] = Object.values(railway.trains);
    if (train === undefined) {
      throw new Error('no train');
    }
    // A short trail ending on the merge: what lies behind it must come from the track.
    train.trail = { tiles: [tile(merge.column + 2, 5), tile(merge.column + 1, 5), merge], frontProgressTiles: 0.2 };
    const rear = loopTrainCarPlacements(railway, train, settings).at(-1);
    expect(rear?.position.row).toBeCloseTo(5);
    expect(rear?.heading).toEqual({ column: 1, row: 0 });
  });

  it('tilts cars nose up on a climb', () => {
    const rows = ['~~~~~~~~~~~~~~~~', '~00000001111110~', '~00000001111110~', '~00000001111110~', '~00000001111110~', '~00000001111110~', '~00000000000000~', '~~~~~~~~~~~~~~~~'];
    const issueId = idIssuer();
    const railway = emptyHomeRailway();
    layFirstLoop(groundFromRows(rows), railway, rectangleRing(1, 1, 14, 6), issueId);
    const [train] = Object.values(railway.trains);
    if (train === undefined) {
      throw new Error('no train');
    }
    train.trail = { tiles: [tile(8, 1), tile(7, 1), tile(6, 1), tile(5, 1)], frontProgressTiles: 0.9 };
    const [locomotive] = loopTrainCarPlacements(railway, train, settings);
    expect(locomotive?.pitchRadians).toBeGreaterThan(0);
  });
});
