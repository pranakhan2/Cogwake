// Taking up track: whole stretches between junctions, and with them whatever
// would be cut off, so what remains still has every piece on a circuit (or
// nothing remains). Stations on it go, circuits being built from it are
// cancelled, and trains on it are set down elsewhere or refunded.

import { describe, expect, it } from 'vitest';
import { layCircuit } from '../../src/simulation/loopRailway/circuitWorks';
import { routeCircuit } from '../../src/simulation/loopRailway/circuitRouting';
import { inputOfPlan } from '../../src/simulation/loopRailway/circuitWorks';
import { placeLoopStation } from '../../src/simulation/loopRailway/loopStations';
import { findNetworkProblems } from '../../src/simulation/loopRailway/networkInvariant';
import { previewTrackRemoval, removeTrackStretch } from '../../src/simulation/loopRailway/trackRemoval';
import { networkOf, shapeOf } from '../../src/simulation/loopRailway/trackNetwork';
import { tileKey } from '../../src/simulation/railway/tileSteps';
import { drawFinishedCircuit, flatGround, idIssuer, rectangleRailway, settings, tile, tilesHeldTwice } from './loopTestGround';

const ground = flatGround(32, 22);

function loopWithNorthSideLoop() {
  const issueId = idIssuer();
  const railway = rectangleRailway(ground, 5, 5, 25, 15, issueId);
  const north = drawFinishedCircuit(ground, railway, { from: tile(12, 5), to: tile(12, 1) }, issueId);
  return { railway, issueId, north };
}

describe('taking up the only loop', () => {
  it('takes up all of it, refunds three quarters of the track and the train, and leaves nothing', () => {
    const issueId = idIssuer();
    const railway = rectangleRailway(ground, 5, 5, 25, 15, issueId);
    const station = placeLoopStation(railway, tile(10, 5), settings, issueId);
    const preview = previewTrackRemoval(railway, tile(10, 15), settings);
    expect(preview?.stretch).toHaveLength(60);
    expect(preview?.removesEverything).toBe(true);
    expect(preview?.stationIds).toEqual([station.placed ? station.station.id : '']);
    expect(preview?.refund).toEqual({ wood: 60 * 2 * 0.75 + 10, stone: 5 });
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
    const { railway, north } = loopWithNorthSideLoop();
    const midPiece = north.pieces[Math.floor(north.pieces.length / 2)]?.tile ?? tile(0, 0);
    const preview = previewTrackRemoval(railway, midPiece, settings);
    expect(new Set(preview?.stretch.map(tileKey))).toEqual(new Set(north.pieces.map((piece) => tileKey(piece.tile))));
    expect(preview?.cutOff).toEqual([]);
    removeTrackStretch(railway, midPiece, settings);
    expect(Object.keys(railway.track)).toHaveLength(60);
    expect(findNetworkProblems(railway)).toEqual([]);
    const network = networkOf(railway);
    expect(network.tiles.every((_trackTile, index) => shapeOf(network, index) === 'straight' || shapeOf(network, index) === 'curve')).toBe(true);
  });

  it('picks the side loop when a junction is picked', () => {
    const { railway, north } = loopWithNorthSideLoop();
    const preview = previewTrackRemoval(railway, north.leavesFrom ?? tile(0, 0), settings);
    expect(new Set(preview?.stretch.map(tileKey))).toEqual(new Set(north.pieces.map((piece) => tileKey(piece.tile))));
  });

  it('may take up the main-loop stretch the side loop bypasses: trains then run round the side loop', () => {
    const { railway, north } = loopWithNorthSideLoop();
    const leaves = north.leavesFrom ?? tile(0, 0);
    const rejoins = north.rejoinsAt ?? tile(0, 0);
    const between = tile(Math.round((leaves.column + rejoins.column) / 2), 5);
    const preview = previewTrackRemoval(railway, between, settings);
    expect(preview?.cutOff).toEqual([]);
    expect(preview?.removesEverything).toBe(false);
    removeTrackStretch(railway, between, settings);
    expect(findNetworkProblems(railway)).toEqual([]);
    expect(railway.track[tileKey(between)]).toBeUndefined();
  });

  it('moves trains off the stretch to the nearest track left, never onto another train', () => {
    const { railway, issueId, north } = loopWithNorthSideLoop();
    const [train] = Object.values(railway.trains);
    const sideTile = north.pieces[3]?.tile ?? tile(0, 0);
    if (train === undefined) {
      throw new Error('no free train');
    }
    train.trail = { tiles: [north.pieces[4]?.tile ?? tile(0, 0), north.pieces[3]?.tile ?? tile(0, 0), north.pieces[2]?.tile ?? tile(0, 0), north.pieces[1]?.tile ?? tile(0, 0)], frontProgressTiles: 1 };
    expect(previewTrackRemoval(railway, sideTile, settings)?.trainIdsToMove).toEqual([train.id]);
    const result = removeTrackStretch(railway, sideTile, settings);
    expect(result?.movedTrainIds).toEqual([train.id]);
    expect(train.trail.tiles.every((trailTile) => railway.track[tileKey(trailTile)] !== undefined)).toBe(true);
    expect(tilesHeldTwice(railway)).toEqual([]);
    expect(issueId).toBeDefined();
  });

  it('cancels a circuit being built from the stretch, refunding it in full', () => {
    const { railway, issueId, north } = loopWithNorthSideLoop();
    const westColumn = Math.min(...north.pieces.map((piece) => piece.tile.column));
    const from = tile(westColumn, 3);
    const route = routeCircuit(ground, railway, { from, to: tile(westColumn - 4, 2) }, settings);
    const works = layCircuit(ground, railway, inputOfPlan(route.plan), settings, issueId);
    expect(works.laid).toBe(true);
    const preview = previewTrackRemoval(railway, from, settings);
    expect(preview?.cancelledCircuitIds).toHaveLength(1);
    expect(preview?.refund.wood).toBe(Math.floor(north.pieces.length * 2 * 0.75) + route.plan.pieces.length * 2);
    removeTrackStretch(railway, from, settings);
    expect(Object.keys(railway.unfinishedCircuits)).toHaveLength(0);
  });
});

describe('what must come up with a stretch', () => {
  it('takes up what would be left with no way back: here, everything', () => {
    // The side loop and the stretch it bypasses both run from where it leaves
    // to where it rejoins; without the rest of the main loop no train could
    // get back, so they must come up too.
    const { railway, north } = loopWithNorthSideLoop();
    const preview = previewTrackRemoval(railway, tile(15, 15), settings);
    expect(preview?.removesEverything).toBe(true);
    const cutOffKeys = new Set(preview?.cutOff.map(tileKey));
    expect(north.pieces.every((piece) => cutOffKeys.has(tileKey(piece.tile)))).toBe(true);
    removeTrackStretch(railway, tile(15, 15), settings);
    expect(Object.keys(railway.track)).toHaveLength(0);
    expect(findNetworkProblems(railway)).toEqual([]);
  });

  it('keeps the biggest circuit left when a crossing side loop is cut', () => {
    const issueId = idIssuer();
    const railway = rectangleRailway(ground, 5, 5, 25, 15, issueId);
    const across = drawFinishedCircuit(ground, railway, { from: tile(10, 5), to: tile(10, 15), through: [tile(10, 10)] }, issueId);
    const before = Object.keys(railway.track).length;
    // The stretch of the main loop from where the crossing line rejoins round to where it leaves.
    const preview = previewTrackRemoval(railway, tile(5, 10), settings);
    expect(preview?.removesEverything).toBe(false);
    removeTrackStretch(railway, tile(5, 10), settings);
    expect(findNetworkProblems(railway)).toEqual([]);
    expect(Object.keys(railway.track).length).toBeLessThan(before);
    expect(across.pieces.every((piece) => railway.track[tileKey(piece.tile)] !== undefined)).toBe(true);
  });
});
