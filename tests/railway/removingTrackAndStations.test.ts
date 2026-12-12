// Rules from docs/GAME_DESIGN.md section 8: removing track stretch by stretch
// with most of its cost refunded, stations on straight track, and track
// "built over time" piece by piece from the end nearest existing work.

import { describe, expect, it } from 'vitest';
import { layTrack, trackBuildSteps } from '../../src/simulation/railway/layTrack';
import type { Railway } from '../../src/simulation/railway/railwayState';
import { findStationRefusal, placeStation, removeStation } from '../../src/simulation/railway/stations';
import { planTrackRemoval, removeTrack } from '../../src/simulation/railway/trackRemoval';
import { planTrack } from '../../src/simulation/railway/trackPlanning';
import { buyTrain } from '../../src/simulation/railway/trainPurchase';
import { findRailwayProblems } from '../../src/simulation/railway/railwayIntegrity';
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

describe('confirming lays the track', () => {
  it('re-checks the route against the railway as it is now', () => {
    const ground = flatGround(12, 6);
    const railways: Record<string, Railway> = {};
    lay(ground, railways, path([1, 1], [6, 1]));
    const plan = planTrack(ground, railways, path([6, 1], [10, 1]), settings);
    const siteTile = ground.map.tiles[1 * ground.map.widthTiles + 8];
    if (siteTile !== undefined) {
      siteTile.buildingId = 'building-built-meanwhile';
    }
    const stale = layTrack(ground, railways, plan.routeTiles, settings, idIssuer());
    expect(stale).toMatchObject({ laid: false, refusal: { reason: 'throughBuilding', tile: at(8, 1) } });
  });
});

describe('built over time: piece by piece from the end nearest existing work', () => {
  it('cuts a plan into one-tile steps from the existing railway outwards, about two seconds a tile', () => {
    const ground = flatGround(12, 6);
    const railways: Record<string, Railway> = {};
    lay(ground, railways, path([1, 1], [4, 1]));
    const steps = trackBuildSteps(planTrack(ground, railways, path([4, 1], [8, 1]), settings), settings);
    expect(steps.map((step) => step.tiles.map((tile) => tile.tile))).toEqual([[at(5, 1)], [at(6, 1)], [at(7, 1)], [at(8, 1)]]);
    expect(steps.every((step) => step.buildSeconds === settings.buildSecondsPerTile)).toBe(true);
  });

  it('finishes a bridge as one piece with its far bank, since a bridge ending over water is no use', () => {
    const ground = groundFromRows(['000~~00']);
    const steps = trackBuildSteps(planTrack(ground, {}, path([0, 0], [6, 0]), settings), settings);
    expect(steps.map((step) => step.tiles.length)).toEqual([2, 1, 3, 1]);
  });

  it('each step can be laid on its own as builders finish it, ending in a closed loop', () => {
    const ground = flatGround(12, 10);
    const railways: Record<string, Railway> = {};
    const plan = planTrack(ground, railways, rectangleLoop(2, 2, 6, 6), settings);
    for (const step of trackBuildSteps(plan, settings)) {
      const result = layTrack(ground, railways, step.routeTiles, settings, idIssuer());
      expect(result.laid).toBe(true);
    }
    expect(railways['island-home']?.mainLine.isLoop).toBe(true);
    expect(railways['island-home']?.mainLine.tiles).toHaveLength(16);
  });
});

describe('track may be removed stretch by stretch with most of its cost refunded', () => {
  it('removes a stretch from the end of an open line and refunds three quarters of its cost', () => {
    const ground = flatGround(12, 4);
    const railways: Record<string, Railway> = {};
    const railway = lay(ground, railways, path([1, 1], [10, 1]));
    const result = removeTrack(railway, path([7, 1], [10, 1]), settings);
    expect(result).toMatchObject({ removed: true, refund: trackCost(4, 0, settings.trackRefundFraction) });
    expect(railway.mainLine.tiles).toHaveLength(6);
  });

  it('refuses to cut the middle out of an open line: the railway stays one piece', () => {
    const ground = flatGround(12, 4);
    const railway = lay(ground, {}, path([1, 1], [10, 1]));
    expect(planTrackRemoval(railway, path([4, 1], [6, 1]), settings).refusal).toMatchObject({ reason: 'wouldSplitRailway' });
  });

  it('removing a stretch of a loop opens it, its ends at the cut', () => {
    const ground = flatGround(12, 10);
    const railway = lay(ground, {}, rectangleLoop(2, 2, 8, 6));
    expect(removeTrack(railway, path([4, 2], [5, 2]), settings).removed).toBe(true);
    expect(railway.mainLine.isLoop).toBe(false);
    expect(railway.mainLine.tiles[0]?.tile).toEqual(at(6, 2));
    expect(railway.mainLine.tiles[railway.mainLine.tiles.length - 1]?.tile).toEqual(at(3, 2));
  });

  it('removes a branch from its far end, or whole, but not its middle', () => {
    const ground = flatGround(12, 10);
    const railway = lay(ground, {}, path([1, 1], [10, 1]));
    layTrack(ground, { 'island-home': railway }, path([5, 1], [5, 7]), settings, idIssuer());
    expect(planTrackRemoval(railway, path([5, 3], [5, 4]), settings).refusal).toMatchObject({ reason: 'wouldSplitRailway' });
    expect(removeTrack(railway, path([5, 5], [5, 7]), settings).removed).toBe(true);
    expect(removeTrack(railway, path([5, 2], [5, 4]), settings).removed).toBe(true);
    expect(Object.keys(railway.branches)).toHaveLength(0);
  });

  it('refuses to remove a junction, or leave one at the end of the line, while its branch remains', () => {
    const ground = flatGround(12, 10);
    const railway = lay(ground, {}, path([1, 1], [10, 1]));
    layTrack(ground, { 'island-home': railway }, path([5, 1], [5, 5]), settings, idIssuer());
    expect(planTrackRemoval(railway, path([5, 1], [10, 1]), settings).refusal).toEqual({ reason: 'branchInTheWay', tile: at(5, 1) });
    expect(planTrackRemoval(railway, path([6, 1], [10, 1]), settings).refusal).toEqual({ reason: 'branchInTheWay', tile: at(5, 1) });
  });

  it('refuses to remove track under a station: remove the station first', () => {
    const ground = flatGround(12, 4);
    const railway = lay(ground, {}, path([1, 1], [10, 1]));
    placeStation(railway, at(9, 1), settings, idIssuer());
    expect(planTrackRemoval(railway, path([8, 1], [10, 1]), settings).refusal).toEqual({ reason: 'stationInTheWay', tile: at(9, 1) });
  });

  it('refuses a removal that would leave too little track for the trains', () => {
    const ground = flatGround(14, 4);
    const railway = lay(ground, {}, path([1, 1], [12, 1]));
    const issueId = idIssuer();
    buyTrain(railway, ['goodsWagon', 'goodsWagon'], settings, issueId);
    buyTrain(railway, ['goodsWagon', 'goodsWagon'], settings, issueId);
    expect(Object.keys(railway.trains)).toHaveLength(2);
    expect(planTrackRemoval(railway, path([8, 1], [12, 1]), settings).refusal).toMatchObject({ reason: 'trainsWouldNotFit' });
  });

  it('lifts a train off a removed stretch and sets it down in a valid place on what is left', () => {
    const ground = flatGround(30, 4);
    const railway = lay(ground, {}, path([1, 1], [28, 1]));
    const bought = buyTrain(railway, ['goodsWagon'], settings, idIssuer(), at(27, 1));
    const result = removeTrack(railway, path([20, 1], [28, 1]), settings);
    expect(result).toMatchObject({ removed: true });
    expect(bought.bought && result.removed && result.trains.liftedTrainIds).toEqual([bought.bought ? bought.train.id : '']);
    expect(findRailwayProblems(railway, settings)).toEqual([]);
  });
});

describe('stations are platforms on a straight piece of laid track', () => {
  it('may stand on straight track or at a buffer stop', () => {
    const railway = lay(flatGround(12, 8), {}, path([1, 1], [6, 1], [6, 5]));
    expect(placeStation(railway, at(3, 1), settings, idIssuer())).toMatchObject({ placed: true, cost: settings.stationCost });
    expect(findStationRefusal(railway, at(6, 5))).toBeNull();
  });

  it('may not stand on a curve, a junction, a bridge, off the track, or twice on one tile', () => {
    const ground = groundFromRows(['000000000000', '000000000000', '000000~00000', '000000000000']);
    const railways: Record<string, Railway> = {};
    const railway = lay(ground, railways, path([1, 0], [9, 0], [9, 3]));
    lay(ground, railways, path([6, 0], [6, 3]));
    placeStation(railway, at(3, 0), settings, idIssuer());
    expect(findStationRefusal(railway, at(9, 0))).toBe('needsStraightTrack');
    expect(findStationRefusal(railway, at(6, 0))).toBe('needsStraightTrack');
    expect(findStationRefusal(railway, at(6, 2))).toBe('notOnBridge');
    expect(findStationRefusal(railway, at(4, 3))).toBe('noTrackHere');
    expect(findStationRefusal(railway, at(3, 0))).toBe('alreadyAStation');
  });

  it('removing a station refunds it and sends a train standing there on its way', () => {
    const railway = lay(flatGround(16, 4), {}, path([1, 1], [14, 1]));
    const placed = placeStation(railway, at(8, 1), settings, idIssuer());
    const bought = buyTrain(railway, [], settings, idIssuer());
    if (!placed.placed || !bought.bought) {
      throw new Error('setup failed');
    }
    bought.train.activity = { kind: 'atStation', stationId: placed.station.id, secondsUntilDeparture: 2 };
    bought.train.overrides.skippedStationIds.push(placed.station.id);
    expect(removeStation(railway, placed.station.id, settings)).toEqual(settings.stationCost);
    expect(bought.train.activity).toEqual({ kind: 'running' });
    expect(bought.train.overrides.skippedStationIds).toEqual([]);
  });
});
