// How long and heavy a loop-railway train is and how fast it may run over
// each step of track: cruising on the flat and downhill, slower uphill the
// heavier it is, a little slower on bridges (the hand-drawn railway's hill
// rules, at the loop railway's unhurried cruising speed). Also the time a
// reference train takes over a step, which previews and the dispatcher use.

import type { LoopRailwaySettings } from '../../game-data/loopRailway';
import { emptyTrainWeightTonnes, trainLengthTiles, uphillSpeedFraction } from '../railway/trainPhysics';
import type { LoopTrackTile, LoopTrain } from './loopRailwayState';

export function loopTrainLengthTiles(train: Pick<LoopTrain, 'wagons'>, settings: LoopRailwaySettings): number {
  return trainLengthTiles(train.wagons.length, settings.track.trains);
}

export function loopTrainWeightTonnes(train: Pick<LoopTrain, 'wagons' | 'goods'>, settings: LoopRailwaySettings): number {
  const goodsUnits = train.goods.reduce((total, load) => total + load.amount, 0);
  return emptyTrainWeightTonnes(train.wagons, settings.track) + goodsUnits * settings.track.trains.cargoWeightTonnesPerUnit;
}

/** A locomotive and the reference number of empty goods wagons, as route previews quote times for. */
function referenceWeightTonnes(settings: LoopRailwaySettings): number {
  const wagons = Array.from({ length: settings.track.trains.referenceWagonCount }, () => 'goodsWagon' as const);
  return emptyTrainWeightTonnes(wagons, settings.track);
}

/** What the train's locomotive pulls uphill: a steel one pulls more. */
function climbingPullTonnesOf(train: Pick<LoopTrain, 'hasSteelLocomotive'>, settings: LoopRailwaySettings): number {
  const trains = settings.track.trains;
  return train.hasSteelLocomotive === true ? trains.steelLocomotive.climbingPullTonnes : trains.climbingPullTonnes;
}

/** Top speed of this train, as it is loaded now, over the step from one tile's centre to the next. */
export function trainStepSpeedTilesPerSecond(from: LoopTrackTile, to: LoopTrackTile, train: LoopTrain, settings: LoopRailwaySettings): number {
  return stepSpeedTilesPerSecond(from, to, loopTrainWeightTonnes(train, settings), settings, climbingPullTonnesOf(train, settings));
}

/** Top speed over the step from one tile's centre to the next, with an ordinary locomotive unless told otherwise. */
export function stepSpeedTilesPerSecond(
  from: LoopTrackTile,
  to: LoopTrackTile,
  weightTonnes: number,
  settings: LoopRailwaySettings,
  climbingPullTonnes: number = settings.track.trains.climbingPullTonnes,
): number {
  const climbFraction = to.railLevel > from.railLevel ? uphillSpeedFraction(weightTonnes, { ...settings.track.trains, climbingPullTonnes }) : 1;
  const bridgeFraction = from.isBridge || to.isBridge ? settings.track.trains.bridgeSpeedFraction : 1;
  return settings.trains.cruiseTilesPerSecond * climbFraction * bridgeFraction;
}

export function referenceStepSeconds(from: LoopTrackTile, to: LoopTrackTile, settings: LoopRailwaySettings): number {
  return 1 / stepSpeedTilesPerSecond(from, to, referenceWeightTonnes(settings), settings);
}

/** Goods units and passenger seats the train's wagons offer. */
export function loopTrainCapacity(train: Pick<LoopTrain, 'wagons'>, settings: LoopRailwaySettings): { readonly goodsUnits: number; readonly seats: number } {
  return train.wagons.reduce(
    (total, wagon) => ({
      goodsUnits: total.goodsUnits + settings.track.wagons[wagon].cargoCapacityUnits,
      seats: total.seats + settings.track.wagons[wagon].passengerCapacity,
    }),
    { goodsUnits: 0, seats: 0 },
  );
}
