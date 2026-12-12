// The island's first track is always a closed one-way loop: from a drag that
// comes back near its start, or from an open drag the game closes by a way
// back of its own (docs/LOOP_RAILWAY.md, "Laying track").

import { describe, expect, it } from 'vitest';
import type { CircuitPlan } from '../../src/simulation/loopRailway/circuitPlan';
import { planCircuit } from '../../src/simulation/loopRailway/circuitPlanning';
import { routeCircuit } from '../../src/simulation/loopRailway/circuitRouting';
import { finishCircuitStep, inputOfPlan, layCircuit } from '../../src/simulation/loopRailway/circuitWorks';
import { circuitBuildSteps } from '../../src/simulation/loopRailway/circuitBuildSteps';
import { findNetworkProblems } from '../../src/simulation/loopRailway/networkInvariant';
import { stepFrom, tileKey } from '../../src/simulation/railway/tileSteps';
import { emptyHomeRailway, flatGround, groundFromRows, idIssuer, rectangleRing, settings, tile } from './loopTestGround';

/** Every piece leads into the next and the last into the first, and no tile repeats. */
function expectClosedRing(plan: CircuitPlan): void {
  const keys = plan.pieces.map((piece) => tileKey(piece.tile));
  expect(new Set(keys).size).toBe(keys.length);
  plan.pieces.forEach((piece, index) => {
    const next = plan.pieces[(index + 1) % plan.pieces.length];
    expect(tileKey(stepFrom(piece.tile, piece.exitEdge))).toBe(tileKey(next?.tile ?? piece.tile));
  });
}

/** Twice the signed area of the ring in map coordinates: positive when clockwise on screen (rows run down). */
function twiceSignedArea(plan: CircuitPlan): number {
  return plan.pieces.reduce((total, piece, index) => {
    const next = plan.pieces[(index + 1) % plan.pieces.length]?.tile ?? piece.tile;
    return total + piece.tile.column * next.row - next.column * piece.tile.row;
  }, 0);
}

describe('the first loop from an open drag', () => {
  const ground = flatGround(30, 20);

  it('follows the drag out and finds a way back by a different path, clockwise and round-ish', () => {
    const route = routeCircuit(ground, emptyHomeRailway(), { from: tile(5, 10), to: tile(20, 10) }, settings);
    expect(route.plan.isBuildable).toBe(true);
    expect(route.reachesTarget).toBe(true);
    expect(route.plan.kind).toBe('firstLoop');
    expectClosedRing(route.plan);
    expect(twiceSignedArea(route.plan)).toBeGreaterThan(0);
    const returnLeg = route.plan.pieces.filter((piece) => piece.isReturnLeg);
    expect(returnLeg.length).toBeGreaterThan(0);
    expect(returnLeg.every((piece) => piece.tile.row !== 10)).toBe(true);
    const rows = route.plan.pieces.map((piece) => piece.tile.row);
    expect(Math.max(...rows) - Math.min(...rows)).toBeGreaterThanOrEqual(settings.circuits.returnLegApartLeastTiles);
  });

  it('makes even a very short drag into a loop of at least the shortest size', () => {
    const route = routeCircuit(ground, emptyHomeRailway(), { from: tile(10, 10), to: tile(12, 10) }, settings);
    expect(route.plan.isBuildable).toBe(true);
    expectClosedRing(route.plan);
    expect(route.plan.lengthTiles).toBeGreaterThanOrEqual(settings.circuits.shortestFirstLoopTiles);
  });

  it('closes an L-shaped drag', () => {
    const route = routeCircuit(ground, emptyHomeRailway(), { from: tile(5, 5), to: tile(15, 14), through: [tile(15, 5)] }, settings);
    expect(route.plan.isBuildable).toBe(true);
    expectClosedRing(route.plan);
  });

  it('never lays track on another island', () => {
    const rows = ['~~~~~~~~~~~~', '~0000000000~', '~0000000000~', '~0000000000~', '~0000000000~', '~~~~~~~~~~~~', '~~~~~~~~~~~~', '~~~~~~~~~~~~', '~iiiiiiiiii~', '~iiiiiiiiii~', '~~~~~~~~~~~~'];
    const ground = groundFromRows(rows);
    const fromHome = routeCircuit(ground, emptyHomeRailway(), { from: tile(2, 2), to: tile(8, 9) }, settings);
    expect(fromHome.reachesTarget).toBe(false);
    expect(fromHome.plan.pieces.every((piece) => piece.tile.row <= 4)).toBe(true);
    const onOther = routeCircuit(ground, emptyHomeRailway(), { from: tile(2, 9), to: tile(8, 9) }, settings);
    expect(onOther.plan.isBuildable).toBe(false);
  });
});

describe('the first loop from a closing drag', () => {
  it('follows a drag that goes round and comes back near its start, with no return leg', () => {
    const ground = flatGround(30, 20);
    const request = { from: tile(5, 5), to: tile(5, 6), through: [tile(15, 5), tile(15, 12), tile(5, 12)] };
    const route = routeCircuit(ground, emptyHomeRailway(), request, settings);
    expect(route.plan.isBuildable).toBe(true);
    expectClosedRing(route.plan);
    expect(route.plan.pieces.some((piece) => piece.isReturnLeg)).toBe(false);
    const keys = new Set(route.plan.pieces.map((piece) => tileKey(piece.tile)));
    expect(keys.has('15,5') && keys.has('15,12') && keys.has('5,12')).toBe(true);
    expect(twiceSignedArea(route.plan)).toBeGreaterThan(0);
  });
});

describe('laying the first loop', () => {
  it('is no use to trains until the last step is built, then brings the free first train once', () => {
    const ground = flatGround(30, 20);
    const railway = emptyHomeRailway();
    const issueId = idIssuer();
    const result = layCircuit(ground, railway, { kind: 'firstLoop', routeTiles: rectangleRing(3, 3, 12, 9), returnLegTileKeys: new Set() }, settings, issueId);
    if (!result.laid) {
      throw new Error('refused');
    }
    expect(result.steps.length).toBe(circuitBuildSteps(result.plan, settings).length);
    for (let step = 1; step < result.circuit.stepCount; step += 1) {
      expect(finishCircuitStep(railway, result.circuit.id, settings, issueId, step)).toEqual([]);
      expect(Object.keys(railway.track)).toHaveLength(0);
      expect(Object.keys(railway.trains)).toHaveLength(0);
    }
    const events = finishCircuitStep(railway, result.circuit.id, settings, issueId, 99);
    expect(events.map((event) => event.kind)).toEqual(['circuitCompleted', 'firstTrainGranted']);
    expect(Object.keys(railway.track)).toHaveLength(30);
    expect(findNetworkProblems(railway)).toEqual([]);
    expect(Object.keys(railway.trains)).toHaveLength(1);
    expect(railway.firstTrainGrant?.grantedAtTick).toBe(99);
    const again = routeCircuit(ground, railway, { from: tile(15, 15), to: tile(25, 15) }, settings);
    expect(again.plan.kind).not.toBe('firstLoop');
  });

  it('refuses a loop shorter than the shortest allowed', () => {
    const plan = planCircuit(flatGround(10, 10), emptyHomeRailway(), { kind: 'firstLoop', routeTiles: rectangleRing(2, 2, 4, 4), returnLegTileKeys: new Set() }, settings);
    expect(plan.isBuildable).toBe(false);
    expect(plan.refusals[0]?.reason).toBe('circuitTooShort');
  });

  it('offers the smallest affordable circuit when the whole one cannot be paid for', () => {
    const route = routeCircuit(flatGround(40, 20), emptyHomeRailway(), { from: tile(3, 10), to: tile(35, 10) }, settings, { availableResources: { wood: 40, stone: 20 } });
    expect(route.reachesTarget).toBe(false);
    expect(route.stop?.reason).toBe('cannotAffordCircuit');
    expect(route.shortfall).not.toBeNull();
    expect(route.affordableAlternative?.isBuildable).toBe(true);
    expect((route.affordableAlternative?.lengthTiles ?? 99) * settings.track.trackCostPerTile.wood!).toBeLessThanOrEqual(40);
  });
});

describe('bridges, climbs and level crossings in circuits', () => {
  // A ring round rows 2 to 7 crosses a two-wide channel, a road running down
  // column 13 and a hill one level up.
  const rows = [
    '~~~~~~~~~~~~~~~~~~~~',
    '~000000~~00000|0000~',
    '~000000~~00000|0000~',
    '~000000~~00000|0000~',
    '~000000~~00000|0000~',
    '~011110~~00000|0000~',
    '~011110~~00000|0000~',
    '~000000~~00000|0000~',
    '~000000~~00000|0000~',
    '~~~~~~~~~~~~~~~~~~~~',
  ];
  const ground = groundFromRows(rows);

  it('bridges straight over water, climbs one level and crosses a road square-on', () => {
    const plan = planCircuit(ground, emptyHomeRailway(), { kind: 'firstLoop', routeTiles: rectangleRing(2, 2, 17, 6), returnLegTileKeys: new Set() }, settings);
    expect(plan.refusals).toEqual([]);
    expect(plan.bridges.length).toBe(2);
    expect(plan.pieces.filter((piece) => piece.isBridge).map((piece) => tileKey(piece.tile)).sort()).toEqual(['7,2', '7,6', '8,2', '8,6']);
    expect(plan.pieces.filter((piece) => piece.hasLevelCrossing).map((piece) => tileKey(piece.tile)).sort()).toEqual(['14,2', '14,6']);
    expect(plan.steepestClimbLevels).toBe(1);
  });

  it('refuses a ring that runs along the road', () => {
    const plan = planCircuit(ground, emptyHomeRailway(), { kind: 'firstLoop', routeTiles: rectangleRing(10, 2, 14, 7), returnLegTileKeys: new Set() }, settings);
    expect(plan.isBuildable).toBe(false);
    expect(plan.refusals.some((refusal) => refusal.reason === 'roadCrossingNotSquare')).toBe(true);
  });

  it('refuses a climb of two levels between tiles', () => {
    const steep = groundFromRows(['~~~~~~~~~~', '~00000000~', '~00000000~', '~00000000~', '~00002000~', '~00002000~', '~00000000~', '~~~~~~~~~~']);
    const plan = planCircuit(steep, emptyHomeRailway(), { kind: 'firstLoop', routeTiles: rectangleRing(1, 1, 5, 5), returnLegTileKeys: new Set() }, settings);
    expect(plan.refusals.some((refusal) => refusal.reason === 'tooSteep')).toBe(true);
  });

  it('routes a dragged first loop over the channel with a bridge', () => {
    const route = routeCircuit(ground, emptyHomeRailway(), { from: tile(2, 3), to: tile(12, 3) }, settings);
    expect(route.plan.isBuildable).toBe(true);
    expect(route.plan.bridges.length).toBeGreaterThan(0);
    expect(inputOfPlan(route.plan).kind).toBe('firstLoop');
  });
});
