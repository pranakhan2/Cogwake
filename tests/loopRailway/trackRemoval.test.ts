// Taking up track. Track in service comes up a stretch at a time, junction
// to junction; whatever it leaves off every circuit is not taken up but
// goes dormant, its stations closing and its trains lifted off. Dormant
// track comes up a whole line at a time, with the stretches still being
// laid on it. Everything that comes up is refunded in full.

import { describe, expect, it } from 'vitest';
import { placeLoopStation } from '../../src/simulation/loopRailway/loopStations';
import { findNetworkProblems } from '../../src/simulation/loopRailway/networkInvariant';
import { previewTrackRemoval, removeTrackStretch } from '../../src/simulation/loopRailway/trackRemoval';
import { layStretch } from '../../src/simulation/loopRailway/stretchWorks';
import { wakeReadyTrack } from '../../src/simulation/loopRailway/waking';
import { networkOf, shapeOf } from '../../src/simulation/loopRailway/trackNetwork';
import { tileKey } from '../../src/simulation/railway/tileSteps';
import { detour, flatGround, idIssuer, layFinishedStretch, rectangleRailway, settings, tile, tilesHeldTwice } from './loopTestGround';

const ground = flatGround(32, 22);
const northLine = detour(tile(12, 5), tile(18, 5), 1);
const northTiles = northLine.slice(1, -1);

function loopWithNorthSideLoop() {
  const issueId = idIssuer();
  const railway = rectangleRailway(ground, 5, 5, 25, 15, issueId);
  layFinishedStretch(ground, railway, northLine, issueId);
  return { railway, issueId };
}

describe('taking up the only loop', () => {
  it('takes up all of it, refunds the whole cost of the track, station and train, and leaves nothing', () => {
    const issueId = idIssuer();
    const railway = rectangleRailway(ground, 5, 5, 25, 15, issueId);
    const station = placeLoopStation(railway, tile(10, 5), settings, issueId);
    const preview = previewTrackRemoval(railway, tile(10, 15), settings);
    expect(preview?.stretch).toHaveLength(60);
    expect(preview?.removesEverything).toBe(true);
    expect(preview?.stationIds).toEqual([station.placed ? station.station.id : '']);
    expect(preview?.refund).toEqual({ wood: 60 * 2 + 10, stone: 5 });
    const result = removeTrackStretch(railway, tile(10, 15), settings);
    expect(Object.keys(railway.track)).toHaveLength(0);
    expect(Object.keys(railway.stations)).toHaveLength(0);
    expect(result?.refundedTrains).toHaveLength(1);
    expect(Object.keys(railway.trains)).toHaveLength(0);
    expect(findNetworkProblems(railway)).toEqual([]);
  });

  it('answers null where there is no track', () => {
    const issueId = idIssuer();
    const railway = rectangleRailway(ground, 5, 5, 25, 15, issueId);
    expect(previewTrackRemoval(railway, tile(10, 10), settings)).toBeNull();
    expect(removeTrackStretch(railway, tile(10, 10), settings)).toBeNull();
  });
});

describe('taking up stretches of a network with a side loop', () => {
  it('takes up a side loop alone, leaving the main loop as it was', () => {
    const { railway } = loopWithNorthSideLoop();
    const preview = previewTrackRemoval(railway, tile(15, 1), settings);
    expect(new Set(preview?.stretch.map(tileKey))).toEqual(new Set(northTiles.map(tileKey)));
    expect(preview?.goesDormant).toEqual([]);
    removeTrackStretch(railway, tile(15, 1), settings);
    expect(Object.keys(railway.track)).toHaveLength(60);
    expect(findNetworkProblems(railway)).toEqual([]);
    const network = networkOf(railway);
    expect(network.tiles.every((_trackTile, index) => shapeOf(network, index) === 'straight' || shapeOf(network, index) === 'curve')).toBe(true);
  });

  it('picks the side loop when a junction is picked', () => {
    const { railway } = loopWithNorthSideLoop();
    const preview = previewTrackRemoval(railway, tile(12, 5), settings);
    expect(new Set(preview?.stretch.map(tileKey))).toEqual(new Set(northTiles.map(tileKey)));
  });

  it('may take up the main-loop stretch the side loop bypasses: trains then run round the side loop', () => {
    const { railway } = loopWithNorthSideLoop();
    const preview = previewTrackRemoval(railway, tile(15, 5), settings);
    expect(preview?.goesDormant).toEqual([]);
    expect(preview?.removesEverything).toBe(false);
    removeTrackStretch(railway, tile(15, 5), settings);
    expect(findNetworkProblems(railway)).toEqual([]);
    expect(railway.track['15,5']).toBeUndefined();
  });

  it('moves trains off the stretch to the nearest track left, never onto another train', () => {
    const { railway } = loopWithNorthSideLoop();
    const [train] = Object.values(railway.trains);
    if (train === undefined) {
      throw new Error('no free train');
    }
    train.trail = { tiles: [northTiles[4] ?? tile(0, 0), northTiles[3] ?? tile(0, 0), northTiles[2] ?? tile(0, 0), northTiles[1] ?? tile(0, 0)], frontProgressTiles: 1 };
    expect(previewTrackRemoval(railway, tile(15, 1), settings)?.trainIdsToMove).toEqual([train.id]);
    const result = removeTrackStretch(railway, tile(15, 1), settings);
    expect(result?.movedTrainIds).toEqual([train.id]);
    expect(train.trail.tiles.every((trailTile) => railway.track[tileKey(trailTile)] !== undefined)).toBe(true);
    expect(tilesHeldTwice(railway)).toEqual([]);
  });
});

describe('what goes dormant', () => {
  it('leaves what would be off every circuit dormant, its stations closed, rather than taking it up', () => {
    // The side loop and the stretch it bypasses both run from where it leaves
    // to where it rejoins; without the rest of the main loop no train could
    // get back, so they go dormant.
    const issueId = idIssuer();
    const railway = rectangleRailway(ground, 5, 5, 25, 15, issueId);
    const station = placeLoopStation(railway, tile(14, 5), settings, issueId);
    const stationId = station.placed ? station.station.id : '';
    const wideLine = detour(tile(8, 5), tile(20, 5), 1);
    layFinishedStretch(ground, railway, wideLine, issueId);
    const preview = previewTrackRemoval(railway, tile(15, 15), settings);
    expect(preview?.removesEverything).toBe(false);
    expect(preview?.closingStationIds).toEqual([stationId]);
    const dormantKeys = new Set(preview?.goesDormant.map(tileKey));
    expect(wideLine.every((lineTile) => dormantKeys.has(tileKey(lineTile)))).toBe(true);
    const result = removeTrackStretch(railway, tile(15, 15), settings);
    expect(Object.keys(railway.track)).toHaveLength(0);
    expect(railway.dormantTrack['15,1']?.links).toHaveLength(2);
    expect(railway.closedStations[stationId]).toBeDefined();
    expect(result?.refundedTrains).toHaveLength(1);
    expect(findNetworkProblems(railway)).toEqual([]);
  });

  it('wakes again as a loop of its own when what is left is a closed line', () => {
    const { railway, issueId } = loopWithNorthSideLoop();
    removeTrackStretch(railway, tile(15, 15), settings);
    // Row 5 between the junctions and the side loop above it close on each other.
    const events = wakeReadyTrack(railway, settings, issueId, 0);
    expect(events.map((event) => event.kind)).toEqual(['trackWoke']);
    expect(Object.keys(railway.track)).toHaveLength(7 + northTiles.length);
    expect(findNetworkProblems(railway)).toEqual([]);
  });
});

describe('taking up dormant track', () => {
  it('takes up the whole dormant line, refunded in full, with the stretch still being laid on it', () => {
    const { railway, issueId } = loopWithNorthSideLoop();
    layFinishedStretch(ground, railway, [tile(20, 5), tile(20, 4), tile(20, 3)], issueId);
    const laying = layStretch(ground, railway, [tile(20, 3), tile(20, 2), tile(21, 2)], settings, issueId);
    expect(laying.laid).toBe(true);
    const preview = previewTrackRemoval(railway, tile(20, 4), settings);
    expect(preview?.stretch.map(tileKey).sort()).toEqual(['20,2', '20,3', '20,4', '21,2']);
    expect(preview?.cancelledStretchIds).toEqual([laying.laid ? laying.stretch.id : '']);
    expect(preview?.refund).toEqual({ wood: 4 * 2 });
    removeTrackStretch(railway, tile(20, 4), settings);
    expect(Object.keys(railway.dormantTrack)).toHaveLength(0);
    expect(Object.keys(railway.stretchesBeingBuilt)).toHaveLength(0);
    expect(Object.keys(railway.track)).toHaveLength(60 + northTiles.length);
  });
});
