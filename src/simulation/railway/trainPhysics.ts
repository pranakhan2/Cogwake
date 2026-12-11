// How long and heavy a train is, and how fast it runs over each step of
// track (docs/GAME_DESIGN.md section 8, "Hills"): full speed on the flat and
// downhill, a little slower on bridges, and uphill slower the heavier it is.

import type { RailwaySettings, TrainSettings, WagonKind } from '../../game-data/railway';
import type { Train, TrackTile } from './railwayState';

/** From the nose of the first car to the tail of the last. */
export function trainLengthTiles(wagonCount: number, settings: TrainSettings): number {
  return (wagonCount + 1) * settings.carSpacingTiles;
}

export function emptyTrainWeightTonnes(wagons: readonly WagonKind[], settings: RailwaySettings): number {
  return wagons.reduce((total, wagon) => total + settings.wagons[wagon].emptyWeightTonnes, settings.trains.locomotiveWeightTonnes);
}

export function trainWeightTonnes(train: Train, settings: RailwaySettings): number {
  const cargoUnits = train.cargo.reduce((total, load) => total + load.amount, 0);
  return emptyTrainWeightTonnes(train.wagons, settings) + cargoUnits * settings.trains.cargoWeightTonnesPerUnit;
}

/** Speed over the step from the centre of one track tile to the centre of the next. */
export function stepSpeedTilesPerSecond(from: TrackTile, to: TrackTile, weightTonnes: number, settings: TrainSettings): number {
  const climbs = to.railLevel > from.railLevel;
  const onBridge = from.isBridge || to.isBridge;
  const climbFraction = climbs ? uphillSpeedFraction(weightTonnes, settings) : 1;
  const bridgeFraction = onBridge ? settings.bridgeSpeedFraction : 1;
  return settings.flatSpeedTilesPerSecond * climbFraction * bridgeFraction;
}

export function uphillSpeedFraction(weightTonnes: number, settings: TrainSettings): number {
  const pulled = settings.climbingPullTonnes / Math.max(weightTonnes, 1);
  return Math.min(settings.uphillSpeedCeilingFraction, Math.max(settings.uphillSpeedFloorFraction, pulled));
}

/** Track a train needs to itself on the main line: the tiles it can touch, plus its gap. */
export function trackNeededTiles(wagonCount: number, settings: TrainSettings): number {
  return Math.ceil(trainLengthTiles(wagonCount, settings)) + 1 + Math.ceil(settings.minimumGapTiles);
}
