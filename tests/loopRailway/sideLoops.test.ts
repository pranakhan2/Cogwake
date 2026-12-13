// Side loops drawn by hand: a line drawn off the track stays dormant until
// it is carried back to the track; then it wakes, leaving the track at one
// end (a diverge) and rejoining it at the other (a merge), running the way
// it was drawn where that keeps the rules. A closure that cannot wake says
// why and stays dormant.

import { describe, expect, it } from 'vitest';
import { placeLoopStation } from '../../src/simulation/loopRailway/loopStations';
import { findNetworkProblems } from '../../src/simulation/loopRailway/networkInvariant';
import { planStretch } from '../../src/simulation/loopRailway/stretchPlanning';
import { routeStretch } from '../../src/simulation/loopRailway/stretchRouting';
import { indexOfTile, networkOf, shapeOf } from '../../src/simulation/loopRailway/trackNetwork';
import { stepFrom, tileKey } from '../../src/simulation/railway/tileSteps';
import type { TileCoordinate } from '../../src/simulation/world/worldState';
import { detour, flatGround, idIssuer, layFinishedStretch, rectangleRailway, settings, tile } from './loopTestGround';
import type { LoopRailway } from '../../src/simulation/loopRailway/loopRailwayState';

const ground = flatGround(32, 22);

/** The main loop runs east along row 5, south down column 25, west along row 15 and north up column 5. */
function mainLoop(): { railway: LoopRailway; issueId: ReturnType<typeof idIssuer> } {
  const issueId = idIssuer();
  return { railway: rectangleRailway(ground, 5, 5, 25, 15, issueId), issueId };
}

function shapeAt(railway: LoopRailway, at: TileCoordinate): string | null {
  const network = networkOf(railway);
  const index = indexOfTile(network, at);
  return index === null ? null : shapeOf(network, index);
}

function exitOf(railway: LoopRailway, at: TileCoordinate): string | null {
  const exits = railway.track[tileKey(at)]?.exitEdges ?? [];
  const last = exits[exits.length - 1];
  return last === undefined ? null : tileKey(stepFrom(at, last));
}

describe('a side loop drawn by hand', () => {
  it('stays dormant while it has an open end', () => {
    const { railway, issueId } = mainLoop();
    const out = detour(tile(12, 5), tile(18, 5), 1).slice(0, 8);
    expect(layFinishedStretch(ground, railway, out, issueId)).toEqual([]);
    expect(Object.keys(railway.dormantTrack)).toHaveLength(7);
    expect(shapeAt(railway, tile(12, 5))).toBe('straight');
    expect(findNetworkProblems(railway)).toEqual([]);
  });

  it('wakes when carried back to the track, running the way it was drawn', () => {
    const { railway, issueId } = mainLoop();
    const line = detour(tile(12, 5), tile(18, 5), 1);
    layFinishedStretch(ground, railway, line.slice(0, 8), issueId);
    const events = layFinishedStretch(ground, railway, line.slice(7), issueId);
    expect(events.map((event) => event.kind)).toEqual(['trackWoke']);
    expect(Object.keys(railway.dormantTrack)).toHaveLength(0);
    expect(findNetworkProblems(railway)).toEqual([]);
    expect(shapeAt(railway, tile(12, 5))).toBe('diverge');
    expect(shapeAt(railway, tile(18, 5))).toBe('merge');
    expect(exitOf(railway, tile(12, 5))).toBe('12,4');
  });

  it('runs the other way when drawn from the other end', () => {
    const { railway, issueId } = mainLoop();
    const line = detour(tile(18, 5), tile(12, 5), 1);
    layFinishedStretch(ground, railway, line, issueId);
    expect(findNetworkProblems(railway)).toEqual([]);
    expect(shapeAt(railway, tile(18, 5))).toBe('diverge');
    expect(shapeAt(railway, tile(12, 5))).toBe('merge');
  });

  it('snaps the finger to a plain straight piece of track near it', () => {
    const { railway } = mainLoop();
    const route = routeStretch(ground, railway, { from: tile(12, 4), to: tile(12, 1), through: [] }, settings);
    expect(route.plan.startsOn).toEqual({ tile: tile(12, 5), isInService: true });
  });

  it('says before the finger lifts when the closure cannot wake, and why', () => {
    const { railway, issueId } = mainLoop();
    placeLoopStation(railway, tile(14, 5), settings, issueId);
    const plan = planStretch(ground, railway, detour(tile(12, 5), tile(16, 5), 1), settings);
    expect(plan.isBuildable).toBe(true);
    expect(plan.outlook).toMatchObject({ kind: 'cannotWake', refusal: { reason: 'junctionNotAllowedHere' } });
    layFinishedStretch(ground, railway, plan.lineTiles, issueId);
    expect(Object.keys(railway.dormantTrack).length).toBeGreaterThan(0);
    expect(findNetworkProblems(railway)).toEqual([]);
  });
});

describe('side loops joining different circuits', () => {
  it('a side loop drawn off a woken side loop wakes too, and the network stays sound', () => {
    const { railway, issueId } = mainLoop();
    layFinishedStretch(ground, railway, detour(tile(10, 5), tile(20, 5), 1), issueId);
    const events = layFinishedStretch(ground, railway, detour(tile(12, 1), tile(17, 1), 3), issueId);
    expect(events.map((event) => event.kind)).toEqual(['trackWoke']);
    expect(findNetworkProblems(railway)).toEqual([]);
    expect(shapeAt(railway, tile(12, 1))).toBe('diverge');
    expect(shapeAt(railway, tile(17, 1))).toBe('merge');
  });
});
