// How many trains a network holds without ever jamming.
//
// The rules trains keep: a junction is entered only together with its
// clearance run, so a train that has moved through stands clear of it; a
// train at a platform stands clear of junctions too (stations need a long
// enough stretch, loopStations); the train waiting longest goes first through
// every junction on its way (junctionTurns); and a train kept waiting a while
// tries every way on, not only its best. So a train that stands for good
// stands on a plain stretch, at most ceil(length + gap) + 1 tiles held, either
// behind another train or, at the end of the stretch, waiting for every
// clearance run on.
//
// Why the cap below rules out a jam. Suppose some trains stood for good,
// each held up only by the others' track. On each stretch they are packed up
// to its end, so its free tiles are the first ones after the junction it
// starts at. Call a stretch open if a run long enough to clear any of the
// trains could pass into it: at least that many tiles free, or all its tiles
// free when it is shorter. A junction leading into an open stretch has a free
// run on; so does a junction leading through a short free stretch to such a
// junction. No standing train can be waiting at one of these: it would take
// that run, or if it is the turn of a train that has waited longer, that one
// would, whose way there is free by the same reasoning. So the stretches into
// them hold no standing train and are free: the set spreads backwards, and as
// every tile reaches every other, over the whole network, which then holds no
// standing train at all. So with trains
// standing, no stretch is open: a stretch of at least `clear` tiles has fewer
// than `clear` free, a shorter one is free at most in full, and junctions are
// free. The standing trains then hold at least
//   track tiles - sum over stretches of min(length, clear - 1) - junctions,
// which the cap keeps them from ever doing (it counts each train for more
// than it can hold standing, leaving room to run). With no junctions the trains
// would have to hold the whole loop. Buying trains, refitting them and laying
// circuits keep to the cap; taking track up queues any trains beyond it.

import type { LoopRailwaySettings } from '../../game-data/loopRailway';
import { trainLengthTiles } from '../railway/trainPhysics';
import { longestClearanceRunTiles } from './clearanceRuns';
import type { LoopRailway } from './loopRailwayState';
import { plainStretchesOf } from './plainStretches';
import type { TrackNetwork } from './trackNetwork';

/** Plain tiles a train must hold beyond a junction before it enters it, so its tail clears the junction once it has moved up. */
export function junctionClearanceTiles(wagonCount: number, settings: LoopRailwaySettings): number {
  return Math.floor(trainLengthTiles(wagonCount, settings.track.trains) + settings.trains.followingGapTiles) + 1;
}

/**
 * The track counted for each train: the most it can hold standing for good
 * (its length and following gap, over whole tiles), which is all the proof
 * needs, and room to brake from cruising speed, so a network at the cap
 * still flows instead of crawling from queue to queue.
 */
function trackPerTrain(wagonCount: number, settings: LoopRailwaySettings): number {
  const trains = settings.trains;
  const standing = Math.ceil(trainLengthTiles(wagonCount, settings.track.trains) + trains.followingGapTiles) + 1;
  return standing + Math.ceil((trains.cruiseTilesPerSecond * trains.cruiseTilesPerSecond) / (2 * trains.brakingTilesPerSecondSquared));
}

/** True if trains of these wagon counts can share the network under the cap. */
export function networkHoldsTrains(network: TrackNetwork, wagonCounts: readonly number[], settings: LoopRailwaySettings): boolean {
  if (wagonCounts.length === 0) {
    return true;
  }
  const clearTiles = junctionClearanceTiles(Math.max(...wagonCounts), settings);
  // Where clearance runs could go round for ever (junctions too close all the way), no train may run.
  if (!Number.isFinite(longestClearanceRunTiles(network, clearTiles))) {
    return false;
  }
  return trackNeededByTrains(wagonCounts, settings) < trackTrainsMayHold(network, clearTiles);
}

/** The track counted for the trains, all together. */
export function trackNeededByTrains(wagonCounts: readonly number[], settings: LoopRailwaySettings): number {
  return wagonCounts.reduce((total, wagonCount) => total + trackPerTrain(wagonCount, settings), 0);
}

/** Track tiles less what may lie free while trains stand: the junctions and up to `clearTiles - 1` tiles of every stretch. */
export function trackTrainsMayHold(network: TrackNetwork, clearTiles: number): number {
  const stretches = plainStretchesOf(network);
  if (stretches.junctionCount === 0) {
    return network.tiles.length;
  }
  const mayLieFree = stretches.lengths.reduce((total, length) => total + Math.min(length, clearTiles - 1), stretches.junctionCount);
  return network.tiles.length - mayLieFree;
}

/** Wagon counts of every train on the railway and on its way to it, in id order. */
export function wagonCountsOf(railway: LoopRailway): number[] {
  const trains = [...Object.values(railway.trains), ...railway.trainsOnTheWay.map((delivery) => delivery.train)];
  return trains.sort((first, second) => first.id.localeCompare(second.id)).map((train) => train.wagons.length);
}
