// How long and heavy a train is, and how much a climb slows it
// (docs/GAME_DESIGN.md section 8, "Hills"): uphill it runs slower the
// heavier it is. The loop railway's own physics (loopTrainPhysics) build on
// these.

import type { RailwaySettings, TrainSettings, WagonKind } from '../../game-data/railway';

/** From the nose of the first car to the tail of the last. */
export function trainLengthTiles(wagonCount: number, settings: TrainSettings): number {
  return (wagonCount + 1) * settings.carSpacingTiles;
}

export function emptyTrainWeightTonnes(wagons: readonly WagonKind[], settings: RailwaySettings): number {
  return wagons.reduce((total, wagon) => total + settings.wagons[wagon].emptyWeightTonnes, settings.trains.locomotiveWeightTonnes);
}

export function uphillSpeedFraction(weightTonnes: number, settings: TrainSettings): number {
  const pulled = settings.climbingPullTonnes / Math.max(weightTonnes, 1);
  return Math.min(settings.uphillSpeedCeilingFraction, Math.max(settings.uphillSpeedFloorFraction, pulled));
}
