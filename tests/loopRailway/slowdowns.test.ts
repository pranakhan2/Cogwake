// The figures name a stretch as a steep climb or a merge as a queue only
// once trains lose at least the set seconds a minute there, and running
// trains do record the time they crawl uphill and queue at merges.

import { describe, expect, it } from 'vitest';
import type { WagonKind } from '../../src/game-data/railway';
import { loopRailwayFigures } from '../../src/simulation/loopRailway/railwayFigures';
import { isJunction, networkOf } from '../../src/simulation/loopRailway/trackNetwork';
import { buyLoopTrain } from '../../src/simulation/loopRailway/trainPurchase';
import { detour, emptyHomeRailway, flatGround, groundFromRows, idIssuer, layFinishedStretch, layFirstLoop, rectangleRailway, rectangleRing, runTicks, settings, tile } from './loopTestGround';

const ground = flatGround(32, 22);
const thresholds = settings.figures;

function railwayAfterAMinute() {
  const railway = rectangleRailway(ground, 5, 5, 25, 15, idIssuer());
  // A full minute run, so the figures read last minute's tallies.
  railway.tally.secondsRunning = 120;
  return railway;
}

describe('slowdown thresholds', () => {
  it('names a steep climb from the set seconds a minute, not below', () => {
    const railway = railwayAfterAMinute();
    railway.tally.climbSecondsByTileKeyLastMinute = { '10,5': thresholds.steepClimbSecondsPerMinute - 0.1, '12,5': thresholds.steepClimbSecondsPerMinute };
    const climbs = loopRailwayFigures(railway, settings, 1200).slowdowns.filter((slowdown) => slowdown.kind === 'steepClimb');
    expect(climbs).toEqual([{ kind: 'steepClimb', tile: tile(12, 5), secondsPerMinute: thresholds.steepClimbSecondsPerMinute }]);
  });

  it('names a merge queue from the set seconds a minute, not below', () => {
    const railway = railwayAfterAMinute();
    railway.tally.queueSecondsByTileKeyLastMinute = { '10,5': thresholds.mergeQueueSecondsPerMinute - 0.1, '12,5': thresholds.mergeQueueSecondsPerMinute };
    const queues = loopRailwayFigures(railway, settings, 1200).slowdowns.filter((slowdown) => slowdown.kind === 'mergeQueue');
    expect(queues).toEqual([{ kind: 'mergeQueue', tile: tile(12, 5), secondsPerMinute: thresholds.mergeQueueSecondsPerMinute }]);
  });

  it('scales the first minute up, so a part minute is judged at its rate', () => {
    const railway = rectangleRailway(ground, 5, 5, 25, 15, idIssuer());
    railway.tally.secondsRunning = 30;
    railway.tally.secondsIntoMinute = 30;
    railway.tally.queueSecondsByTileKeyThisMinute = { '12,5': thresholds.mergeQueueSecondsPerMinute / 2 };
    const queues = loopRailwayFigures(railway, settings, 300).slowdowns.filter((slowdown) => slowdown.kind === 'mergeQueue');
    expect(queues.map((queue) => queue.kind === 'mergeQueue' && queue.secondsPerMinute)).toEqual([thresholds.mergeQueueSecondsPerMinute]);
  });
});

describe('what running trains record', () => {
  it('records seconds crawling up a climb', () => {
    const rows = ['~~~~~~~~~~~~~~~~', '~00000001111110~', '~00000001111110~', '~00000001111110~', '~00000001111110~', '~00000001111110~', '~00000000000000~', '~~~~~~~~~~~~~~~~'];
    const issueId = idIssuer();
    const railway = emptyHomeRailway();
    layFirstLoop(groundFromRows(rows), railway, rectangleRing(1, 1, 14, 6), issueId);
    runTicks(railway, issueId, 1, 900);
    const climbed = { ...railway.tally.climbSecondsByTileKeyLastMinute, ...railway.tally.climbSecondsByTileKeyThisMinute };
    const higher = (key: string) => (railway.track[key]?.railLevel ?? 0) > 0;
    expect(Object.keys(climbed).length).toBeGreaterThan(0);
    expect(Object.keys(climbed).every(higher)).toBe(true);
  });

  it('records seconds queueing at junctions, and only there', () => {
    const issueId = idIssuer();
    const railway = rectangleRailway(ground, 5, 5, 25, 15, issueId);
    layFinishedStretch(ground, railway, detour(tile(12, 5), tile(18, 5), 1), issueId);
    layFinishedStretch(ground, railway, detour(tile(25, 9), tile(25, 13), 29), issueId);
    const wagons: WagonKind[] = ['goodsWagon', 'goodsWagon'];
    for (let bought = 0; bought < 12 && buyLoopTrain(railway, wagons, settings, issueId).bought; bought += 1) {
      runTicks(railway, issueId, bought * 10, 10);
    }
    runTicks(railway, issueId, 200, 1800);
    const network = networkOf(railway);
    const queued = { ...railway.tally.queueSecondsByTileKeyLastMinute, ...railway.tally.queueSecondsByTileKeyThisMinute };
    expect(Object.keys(queued).length).toBeGreaterThan(0);
    expect(Object.keys(queued).every((key) => isJunction(network, network.indexByKey.get(key) ?? -1))).toBe(true);
  });
});
