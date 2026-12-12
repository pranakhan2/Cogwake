// Converting old hand-drawn railways: a closed main line converts as it is,
// an open line and dead-end branches are closed where a legal way back
// exists and otherwise come up with a full refund; stations and trains are
// carried over.

import { describe, expect, it } from 'vitest';
import { convertOldRailway } from '../../src/simulation/loopRailway/oldRailwayConversion';
import { findNetworkProblems } from '../../src/simulation/loopRailway/networkInvariant';
import { networkOf, indexOfTile, shapeOf } from '../../src/simulation/loopRailway/trackNetwork';
import { createEmptyRailway, type Railway, type Train, type TrackTile } from '../../src/simulation/railway/railwayState';
import { stepFrom, tileKey } from '../../src/simulation/railway/tileSteps';
import type { TileCoordinate } from '../../src/simulation/world/worldState';
import { flatGround, groundFromRows, homeIslandId, rectangleRing, settings, tile } from './loopTestGround';

const ground = flatGround(32, 22);

function trackTiles(tiles: readonly TileCoordinate[]): TrackTile[] {
  return tiles.map((at) => ({ tile: at, railLevel: 0, isBridge: false, hasLevelCrossing: false }));
}

function oldTrain(id: string, trail: TileCoordinate[]): Train {
  return {
    id,
    wagons: ['goodsWagon'],
    trail: { tiles: trail, frontProgressTiles: 0.5 },
    locomotiveAtFront: true,
    activity: { kind: 'running' },
    branchTrip: null,
    holdReason: null,
    overrides: { skippedStationIds: [], servesBranches: true, service: 'passengersAndFreight', stationCargoOrders: {} },
    cargo: [{ resource: 'wood', amount: 4, destinationStationId: 'railwayStation-1' }],
    passengerWorkerIds: ['worker-1'],
    odometerTiles: 123,
    timeSpent: { movingSeconds: 10, atStationSeconds: 5, behindTrainSeconds: 0, atJunctionSeconds: 0, atEndOfLineSeconds: 0 },
  };
}

function oldLoopRailway(): Railway {
  const old = createEmptyRailway(homeIslandId);
  old.mainLine = { tiles: trackTiles(rectangleRing(5, 5, 25, 15)), isLoop: true };
  old.stations['railwayStation-1'] = { id: 'railwayStation-1', tile: tile(10, 5), storage: { wood: 6 } };
  old.trains['train-1'] = oldTrain('train-1', [tile(14, 5), tile(13, 5), tile(12, 5), tile(11, 5)]);
  old.firstTrainGrant = { freeTrainId: 'train-1', grantedAtTick: 50 };
  return old;
}

describe('converting an old railway', () => {
  it('turns a closed main line into the first loop, running the way trains ran', () => {
    const old = oldLoopRailway();
    const before = structuredClone(old);
    const converted = convertOldRailway(ground, old, settings, 1000);
    expect(old).toEqual(before);
    const railway = converted.railway;
    expect(Object.keys(railway.track)).toHaveLength(60);
    expect(findNetworkProblems(railway)).toEqual([]);
    expect(tileKey(stepFrom(tile(10, 5), railway.track['10,5']?.exitEdges[0] ?? 'north'))).toBe('11,5');
    expect(converted.removedTrackTiles).toEqual([]);
    expect(converted.addedTrackTiles).toEqual([]);
    expect(railway.stations['railwayStation-1']?.goods).toEqual([expect.objectContaining({ resource: 'wood', amount: 6, destination: { kind: 'anyStationWanting' } })]);
    const train = railway.trains['train-1'];
    expect(train?.goods).toEqual([{ resource: 'wood', amount: 4, toStationId: 'railwayStation-1' }]);
    expect(train?.passengers).toEqual([{ toStationId: null, workerIds: ['worker-1'], count: 1 }]);
    expect(train?.odometerTiles).toBe(123);
    expect(railway.firstTrainGrant).toEqual({ freeTrainId: 'train-1', grantedAtTick: 50 });
    expect(converted.refund).toEqual({});
  });

  it('keeps the other way round when trains ran against the tile order', () => {
    const old = oldLoopRailway();
    old.mainLineDirection = 'againstTileOrder';
    const railway = convertOldRailway(ground, old, settings, 0).railway;
    expect(tileKey(stepFrom(tile(10, 5), railway.track['10,5']?.exitEdges[0] ?? 'north'))).toBe('9,5');
  });

  it('closes a dead-end branch into a side loop back to the track', () => {
    const old = oldLoopRailway();
    old.branches['branch-1'] = { id: 'branch-1', junctionTile: tile(15, 5), tiles: trackTiles([tile(15, 4), tile(15, 3), tile(15, 2)]) };
    const converted = convertOldRailway(ground, old, settings, 0);
    const railway = converted.railway;
    expect(converted.removedBranchIds).toEqual([]);
    expect(['15,4', '15,3', '15,2'].every((key) => railway.track[key] !== undefined)).toBe(true);
    expect(converted.addedTrackTiles.length).toBeGreaterThan(0);
    expect(findNetworkProblems(railway)).toEqual([]);
    const network = networkOf(railway);
    expect(shapeOf(network, indexOfTile(network, tile(15, 5)) ?? -1)).toMatch(/diverge|merge/);
  });

  it('closes an open main line by a way back to its start', () => {
    const old = createEmptyRailway(homeIslandId);
    old.mainLine = { tiles: trackTiles(Array.from({ length: 12 }, (_unused, index) => tile(6 + index, 10))), isLoop: false };
    const converted = convertOldRailway(ground, old, settings, 0);
    expect(findNetworkProblems(converted.railway)).toEqual([]);
    expect(Object.keys(converted.railway.track).length).toBeGreaterThan(12);
    expect(converted.removedTrackTiles).toEqual([]);
  });

  it('takes up a line with no legal way back, refunding track, stations and trains in full', () => {
    // A one-tile-wide strip of land: no room for any loop.
    const strip = groundFromRows(['~~~~~~~~~~~~~~~~', '~00000000000000~', '~~~~~~~~~~~~~~~~']);
    const old = createEmptyRailway(homeIslandId);
    old.mainLine = { tiles: trackTiles(Array.from({ length: 10 }, (_unused, index) => tile(2 + index, 1))), isLoop: false };
    old.stations['railwayStation-1'] = { id: 'railwayStation-1', tile: tile(5, 1), storage: { stone: 3 } };
    old.trains['train-1'] = oldTrain('train-1', [tile(9, 1), tile(8, 1), tile(7, 1), tile(6, 1)]);
    const converted = convertOldRailway(strip, old, settings, 0);
    expect(Object.keys(converted.railway.track)).toHaveLength(0);
    expect(converted.removedTrackTiles).toHaveLength(10);
    expect(converted.removedStationIds).toEqual(['railwayStation-1']);
    expect(converted.removedTrainIds).toEqual(['train-1']);
    expect(converted.goodsToHandBack).toEqual({ stone: 3, wood: 4 });
    expect(converted.workersToHandBack).toEqual(['worker-1']);
    expect(converted.refund.wood).toBe(10 * 2 + 10 + (settings.track.trains.locomotiveCost.wood ?? 0) + (settings.track.wagons.goodsWagon.cost.wood ?? 0));
  });
});
