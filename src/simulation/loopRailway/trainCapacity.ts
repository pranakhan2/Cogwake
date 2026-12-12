// How many trains a network holds without ever jamming.
//
// Why a cap proves there is no gridlock: a train only ever stands still at
// the end of the track it holds, wanting the next tile (or, before a
// junction, the junction and the run beyond it that lets it clear it), and
// some tile of that is held by another train. If every train stood still,
// following "wants a tile held by" from train to train would come back round
// to a train already met, tracing a closed way round the track. That way is
// no longer than the track those trains hold and want, and any closed way is
// at least as long as the shortest circuit. So if all trains together hold
// and want less than the shortest circuit, they can never all stand still:
// someone always moves, stops end, and every train gets on. Buying trains,
// refitting them and laying circuits all keep to this cap; taking track up
// lifts off any trains beyond it.

import type { LoopRailwaySettings } from '../../game-data/loopRailway';
import { trainLengthTiles } from '../railway/trainPhysics';
import { longestClearanceRunTiles } from './clearanceRuns';
import type { LoopRailway } from './loopRailwayState';
import { shortestCircuitTiles } from './networkMeasures';
import { isJunction, type TrackNetwork } from './trackNetwork';

/** Plain tiles a train must hold beyond a junction before it enters it, so its tail clears the junction. */
export function junctionClearanceTiles(wagonCount: number, settings: LoopRailwaySettings): number {
  return Math.ceil(trainLengthTiles(wagonCount, settings.track.trains)) + 1;
}

/**
 * The most track one standing train can hold and want: the tiles it touches
 * and the one its front is heading into, its following gap, and the next
 * tile, or with junctions about, the longest junction-and-run it may need.
 */
export function trainFootprintTiles(network: TrackNetwork, wagonCount: number, settings: LoopRailwaySettings): number {
  const held = Math.ceil(trainLengthTiles(wagonCount, settings.track.trains)) + 2 + Math.ceil(settings.trains.followingGapTiles);
  const hasJunctions = network.tiles.some((_trackTile, index) => isJunction(network, index));
  const wanted = hasJunctions ? longestClearanceRunTiles(network, junctionClearanceTiles(wagonCount, settings)) : 1;
  return held + wanted;
}

/** True if trains of these wagon counts can share the network under the cap. */
export function networkHoldsTrains(network: TrackNetwork, wagonCounts: readonly number[], settings: LoopRailwaySettings): boolean {
  return wagonCounts.length === 0 || trackNeededByTrains(network, wagonCounts, settings) < shortestCircuitTiles(network);
}

export function trackNeededByTrains(network: TrackNetwork, wagonCounts: readonly number[], settings: LoopRailwaySettings): number {
  const footprints = new Map<number, number>();
  return wagonCounts.reduce((total, wagonCount) => {
    const footprint = footprints.get(wagonCount) ?? trainFootprintTiles(network, wagonCount, settings);
    footprints.set(wagonCount, footprint);
    return total + footprint;
  }, 0);
}

export function wagonCountsOf(railway: LoopRailway): number[] {
  return Object.values(railway.trains)
    .sort((first, second) => first.id.localeCompare(second.id))
    .map((train) => train.wagons.length);
}
