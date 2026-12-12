// Keeping the running totals behind the railway's figures: each tick adds
// the goods space offered and used, and every minute the "this minute"
// counts become "last minute", so the figures show a steady recent rate.

import type { LoopRailwaySettings } from '../../game-data/loopRailway';
import type { LoopRailway } from './loopRailwayState';
import { loopTrainCapacity } from './loopTrainPhysics';

const secondsPerMinute = 60;

export function recordTickInTally(railway: LoopRailway, settings: LoopRailwaySettings, seconds: number): void {
  const tally = railway.tally;
  tally.secondsRunning += seconds;
  tally.secondsIntoMinute += seconds;
  for (const train of Object.values(railway.trains)) {
    if (train.activity.kind === 'running') {
      tally.goodsSpaceUnitSeconds += loopTrainCapacity(train, settings).goodsUnits * seconds;
      tally.goodsAboardUnitSeconds += train.goods.reduce((total, load) => total + load.amount, 0) * seconds;
    }
  }
  if (tally.secondsIntoMinute >= secondsPerMinute) {
    tally.secondsIntoMinute -= secondsPerMinute;
    tally.goodsDeliveredLastMinute = tally.goodsDeliveredThisMinute;
    tally.passengersSetDownLastMinute = tally.passengersSetDownThisMinute;
    tally.goodsDeliveredThisMinute = 0;
    tally.passengersSetDownThisMinute = 0;
    tally.queueSecondsByTileKeyLastMinute = tally.queueSecondsByTileKeyThisMinute;
    tally.queueSecondsByTileKeyThisMinute = {};
    tally.climbSecondsByTileKeyLastMinute = tally.climbSecondsByTileKeyThisMinute;
    tally.climbSecondsByTileKeyThisMinute = {};
  }
}

export function addToCount(counts: Record<string, number>, key: string, amount: number): void {
  counts[key] = (counts[key] ?? 0) + amount;
}
