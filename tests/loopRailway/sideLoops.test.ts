// Side loops: new track always begins and ends on track. A drag released in
// open ground is completed by a way back to the track further along; a drag
// ending on track snaps to the nearest legal place; the direction is chosen
// so every diverge and merge agrees with the way trains already run.

import { describe, expect, it } from 'vitest';
import type { CircuitPlan } from '../../src/simulation/loopRailway/circuitPlan';
import { routeCircuit } from '../../src/simulation/loopRailway/circuitRouting';
import { placeLoopStation } from '../../src/simulation/loopRailway/loopStations';
import { findNetworkProblems } from '../../src/simulation/loopRailway/networkInvariant';
import { stepsAlongTrack } from '../../src/simulation/loopRailway/networkMeasures';
import { indexOfTile, networkOf, shapeOf } from '../../src/simulation/loopRailway/trackNetwork';
import { stepFrom, tileKey } from '../../src/simulation/railway/tileSteps';
import type { TileCoordinate } from '../../src/simulation/world/worldState';
import { drawFinishedCircuit, flatGround, idIssuer, rectangleRailway, settings, tile } from './loopTestGround';
import type { LoopRailway } from '../../src/simulation/loopRailway/loopRailwayState';

const ground = flatGround(32, 22);

/** The main loop runs east along row 5, south down column 25, west along row 15 and north up column 5. */
function mainLoop(): { railway: LoopRailway; issueId: ReturnType<typeof idIssuer> } {
  const issueId = idIssuer();
  return { railway: rectangleRailway(ground, 5, 5, 25, 15, issueId), issueId };
}

function shapeAt(railway: LoopRailway, at: TileCoordinate | null): string | null {
  const network = networkOf(railway);
  const index = at === null ? null : indexOfTile(network, at);
  return index === null ? null : shapeOf(network, index);
}

/** The side loop's pieces lead one into the next from where it leaves to where it rejoins. */
function expectJoinedUp(plan: CircuitPlan): void {
  const first = plan.pieces[0];
  expect(plan.leavesFrom).not.toBeNull();
  expect(plan.rejoinsAt).not.toBeNull();
  expect(tileKey(first?.tile ?? tile(-1, -1))).not.toBe(tileKey(plan.leavesFrom ?? tile(-1, -1)));
  plan.pieces.forEach((piece, index) => {
    const next = plan.pieces[index + 1]?.tile ?? plan.rejoinsAt;
    expect(tileKey(stepFrom(piece.tile, piece.exitEdge))).toBe(tileKey(next ?? tile(-1, -1)));
  });
}

/** Steps along the track, the way trains run, from where the side loop leaves to where it rejoins. */
function stepsFromLeavingToRejoining(railway: LoopRailway, plan: CircuitPlan): number {
  const network = networkOf(railway);
  const from = indexOfTile(network, plan.leavesFrom ?? tile(-1, -1)) ?? 0;
  const to = indexOfTile(network, plan.rejoinsAt ?? tile(-1, -1)) ?? 0;
  return stepsAlongTrack(network, from, 'forwards')[to] ?? -1;
}

describe('a side loop released in open ground', () => {
  it('is completed back to the track further along, outside the loop', () => {
    const { railway, issueId } = mainLoop();
    const trackBefore = Object.keys(railway.track).length;
    const route = routeCircuit(ground, railway, { from: tile(12, 5), to: tile(12, 1) }, settings);
    expect(route.plan.isBuildable).toBe(true);
    expect(route.plan.kind).toBe('sideLoop');
    expectJoinedUp(route.plan);
    expect(route.plan.pieces.some((piece) => piece.isReturnLeg)).toBe(true);
    expect(route.plan.pieces.every((piece) => piece.tile.row < 5)).toBe(true);
    const plan = drawFinishedCircuit(ground, railway, { from: tile(12, 5), to: tile(12, 1) }, issueId);
    expect(findNetworkProblems(railway)).toEqual([]);
    expect(Object.keys(railway.track).length).toBe(trackBefore + plan.pieces.length);
    expect(shapeAt(railway, plan.leavesFrom)).toBe('diverge');
    expect(shapeAt(railway, plan.rejoinsAt)).toBe('merge');
    // Rejoining further along: the short way round from leaving to rejoining.
    expect(stepsFromLeavingToRejoining(railway, plan)).toBeLessThan(trackBefore / 2);
  });

  it('is completed inside the loop when drawn inwards', () => {
    const { railway, issueId } = mainLoop();
    const plan = drawFinishedCircuit(ground, railway, { from: tile(15, 15), to: tile(15, 9) }, issueId);
    expectJoinedUp(plan);
    expect(plan.pieces.every((piece) => piece.tile.row > 5 && piece.tile.row < 15 && piece.tile.column > 5 && piece.tile.column < 25)).toBe(true);
    expect(findNetworkProblems(railway)).toEqual([]);
  });
});

describe('a side loop drawn from track to track', () => {
  it('needs no return leg and runs the way that agrees with the track', () => {
    const { railway, issueId } = mainLoop();
    const route = routeCircuit(ground, railway, { from: tile(10, 5), to: tile(10, 15), through: [tile(10, 10)] }, settings);
    expect(route.reachesTarget).toBe(true);
    expect(route.plan.pieces.some((piece) => piece.isReturnLeg)).toBe(false);
    const ends = [route.plan.leavesFrom, route.plan.rejoinsAt].map((end) => tileKey(end ?? tile(-1, -1))).sort();
    expect(ends).toEqual(['10,15', '10,5']);
    const plan = drawFinishedCircuit(ground, railway, { from: tile(10, 5), to: tile(10, 15), through: [tile(10, 10)] }, issueId);
    expect(shapeAt(railway, plan.leavesFrom)).toBe('diverge');
    expect(shapeAt(railway, plan.rejoinsAt)).toBe('merge');
    expect(findNetworkProblems(railway)).toEqual([]);
  });

  it('snaps an end on a corner to the nearest straight place', () => {
    const { railway } = mainLoop();
    const route = routeCircuit(ground, railway, { from: tile(20, 1), to: tile(25, 5) }, settings);
    expect(route.plan.isBuildable).toBe(true);
    const ends = [route.plan.leavesFrom, route.plan.rejoinsAt].filter((end): end is TileCoordinate => end !== null);
    expect(ends.some((end) => tileKey(end) === '25,5')).toBe(false);
    expect(ends.some((end) => Math.abs(end.column - 25) + Math.abs(end.row - 5) <= settings.track.routeDrawing.snapReachTiles + 1)).toBe(true);
  });

  it('never puts a junction on a station', () => {
    const { railway, issueId } = mainLoop();
    const station = placeLoopStation(railway, tile(12, 5), settings, issueId);
    expect(station.placed).toBe(true);
    const route = routeCircuit(ground, railway, { from: tile(12, 5), to: tile(12, 1) }, settings);
    expect(route.plan.isBuildable).toBe(true);
    expect([route.plan.leavesFrom, route.plan.rejoinsAt].map((end) => tileKey(end ?? tile(-1, -1)))).not.toContain('12,5');
  });
});

describe('side loops joining different circuits', () => {
  it('joins a side loop to the main loop, and every change keeps the network sound', () => {
    const { railway, issueId } = mainLoop();
    const north = drawFinishedCircuit(ground, railway, { from: tile(12, 5), to: tile(12, 1) }, issueId);
    expect(findNetworkProblems(railway)).toEqual([]);
    const northKeys = new Set(north.pieces.map((piece) => tileKey(piece.tile)));
    const network = networkOf(railway);
    const startOnNorth = north.pieces.find((piece) => {
      const index = indexOfTile(network, piece.tile);
      return index !== null && shapeOf(network, index) === 'straight' && piece.tile.row === Math.min(...north.pieces.map((other) => other.tile.row));
    });
    expect(startOnNorth).toBeDefined();
    const joining = drawFinishedCircuit(ground, railway, { from: startOnNorth?.tile ?? tile(0, 0), to: tile(5, 10), through: [tile(2, 2), tile(2, 10)] }, issueId);
    const ends = [joining.leavesFrom, joining.rejoinsAt].map((end) => tileKey(end ?? tile(-1, -1)));
    expect(ends.filter((key) => northKeys.has(key))).toHaveLength(1);
    expect(findNetworkProblems(railway)).toEqual([]);
    expect(shapeAt(railway, joining.leavesFrom)).toBe('diverge');
    expect(shapeAt(railway, joining.rejoinsAt)).toBe('merge');
  });
});
