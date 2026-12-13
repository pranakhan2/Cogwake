// Converting old hand-drawn railways: a closed main line wakes as it is, an
// open line and dead-end branches are kept as dormant track for the player
// to bring round; stations and trains are carried over where they can be.

import { describe, expect, it } from 'vitest';
import { convertOldRailway } from '../../src/simulation/loopRailway/oldRailwayConversion';
import { findNetworkProblems } from '../../src/simulation/loopRailway/networkInvariant';
import { createEmptyRailway, type Railway, type Train, type TrackTile } from '../../src/simulation/loopRailway/oldRailwayState';
import { stepFrom, tileKey } from '../../src/simulation/railway/tileSteps';
import type { TileCoordinate } from '../../src/simulation/world/worldState';
import { homeIslandId, rectangleRing, settings, tile } from './loopTestGround';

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
    const converted = convertOldRailway(old, settings);
    expect(old).toEqual(before);
    const railway = converted.railway;
    expect(Object.keys(railway.track)).toHaveLength(60);
    expect(Object.keys(railway.dormantTrack)).toHaveLength(0);
    expect(findNetworkProblems(railway)).toEqual([]);
    expect(tileKey(stepFrom(tile(10, 5), railway.track['10,5']?.exitEdges[0] ?? 'north'))).toBe('11,5');
    expect(railway.stations['railwayStation-1']?.storage).toEqual({ wood: 6 });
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
    const railway = convertOldRailway(old, settings).railway;
    expect(tileKey(stepFrom(tile(10, 5), railway.track['10,5']?.exitEdges[0] ?? 'north'))).toBe('9,5');
  });

  it('keeps a dead-end branch as dormant track joined to the loop, waiting to be carried back', () => {
    const old = oldLoopRailway();
    old.branches['branch-1'] = { id: 'branch-1', junctionTile: tile(15, 5), tiles: trackTiles([tile(15, 4), tile(15, 3), tile(15, 2)]) };
    const railway = convertOldRailway(old, settings).railway;
    expect(Object.keys(railway.track)).toHaveLength(60);
    expect(Object.keys(railway.dormantTrack).sort()).toEqual(['15,2', '15,3', '15,4']);
    expect(railway.dormantTrack['15,4']?.links).toContain('south');
    expect(railway.dormantTrack['15,2']?.stretchId).toBeNull();
    expect(findNetworkProblems(railway)).toEqual([]);
  });

  it('keeps an open main line as dormant track, its station closed and its trains back in store', () => {
    const old = createEmptyRailway(homeIslandId);
    old.mainLine = { tiles: trackTiles(Array.from({ length: 12 }, (_unused, index) => tile(6 + index, 10))), isLoop: false };
    old.stations['railwayStation-1'] = { id: 'railwayStation-1', tile: tile(10, 10), storage: { stone: 3 } };
    old.trains['train-1'] = oldTrain('train-1', [tile(14, 10), tile(13, 10), tile(12, 10), tile(11, 10)]);
    const converted = convertOldRailway(old, settings);
    const railway = converted.railway;
    expect(Object.keys(railway.track)).toHaveLength(0);
    expect(Object.keys(railway.dormantTrack)).toHaveLength(12);
    expect(railway.closedStations['railwayStation-1']).toBeDefined();
    expect(converted.removedStationIds).toEqual([]);
    expect(converted.removedTrainIds).toEqual(['train-1']);
    expect(converted.goodsToHandBack).toEqual({ stone: 3, wood: 4 });
    expect(converted.workersToHandBack).toEqual(['worker-1']);
    expect(converted.refund.wood).toBe((settings.track.trains.locomotiveCost.wood ?? 0) + (settings.track.wagons.goodsWagon.cost.wood ?? 0));
  });
});
