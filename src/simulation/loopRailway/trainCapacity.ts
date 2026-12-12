// How many trains a network holds without ever jamming.
//
// Why a cap proves there is no gridlock: a train only ever stands still at
// the end of the track it holds, wanting the next tile (or, before a
// junction, the junction and enough track beyond it to clear it), and that
// tile is held by another train. If every train stood still, following
// "wants a tile held by" from train to train would come back round to a
// train already met, tracing a closed way round the track. That way is no
// longer than the track those trains hold and want, and any closed way is
// at least as long as the shortest circuit. So if all trains together hold
// and want less than the shortest circuit, they can never all stand still:
// someone always moves, stops end, and every train gets on. Buying trains,
// refitting them and laying or removing track all keep to this cap.

import type { LoopRailwaySettings } from '../../game-data/loopRailway';
import { trainLengthTiles } from '../railway/trainPhysics';
import type { LoopRailway } from './loopRailwayState';
import { shortestCircuitTiles } from './networkMeasures';
import { isJunction, networkOf, type TrackNetwork } from './trackNetwork';

/**
 * The most track one standing train can hold and want: the tiles it
 * touches and the one its front is heading into, its following gap and the
 * next tile, and with junctions about, a junction and the run beyond it.
 */
export function trainFootprintTiles(wagonCount: number, settings: LoopRailwaySettings, networkHasJunctions: boolean): number {
  const lengthTiles = Math.ceil(trainLengthTiles(wagonCount, settings.track.trains));
  const held = lengthTiles + 2 + Math.ceil(settings.trains.followingGapTiles);
  const wanted = networkHasJunctions ? junctionClearanceTiles(wagonCount, settings) + 1 : 1;
  return held + wanted;
}

/** Tiles beyond a junction a train must hold before it enters it, so its tail can clear the junction. */
export function junctionClearanceTiles(wagonCount: number, settings: LoopRailwaySettings): number {
  return Math.ceil(trainLengthTiles(wagonCount, settings.track.trains)) + 1;
}

export function hasJunctions(network: TrackNetwork): boolean {
  return network.tiles.some((_tile, index) => isJunction(network, index));
}

/** True if trains of these wagon counts can share the network under the cap. */
export function networkHoldsTrains(network: TrackNetwork, wagonCounts: readonly number[], settings: LoopRailwaySettings): boolean {
  return wagonCounts.length === 0 || trackNeededByTrains(network, wagonCounts, settings) < shortestCircuitTiles(network);
}

export function trackNeededByTrains(network: TrackNetwork, wagonCounts: readonly number[], settings: LoopRailwaySettings): number {
  const junctions = hasJunctions(network);
  return wagonCounts.reduce((total, wagonCount) => total + trainFootprintTiles(wagonCount, settings, junctions), 0);
}

export function wagonCountsOf(railway: LoopRailway): number[] {
  return Object.values(railway.trains)
    .sort((first, second) => first.id.localeCompare(second.id))
    .map((train) => train.wagons.length);
}

/** True if the railway's trains, plus one more with this many wagons, fit under the cap. */
export function roomForAnotherTrain(railway: LoopRailway, wagonCount: number, settings: LoopRailwaySettings): boolean {
  return networkHoldsTrains(networkOf(railway), [...wagonCountsOf(railway), wagonCount], settings);
}
