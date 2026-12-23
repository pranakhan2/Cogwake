// The plain stretches of a network: the runs of plain track (no junction)
// from one junction to the next. Trains stand only on plain track, so how
// long the stretches are decides how many trains the network holds
// (trainCapacity) and where a station may go: a train standing at a
// platform must not reach a junction, or it would block the other line
// through it.

import type { LoopRailwaySettings } from '../../game-data/loopRailway';
import { trainLengthTiles } from '../railway/trainPhysics';
import { isJunction, type TrackNetwork } from './trackNetwork';

export interface PlainStretches {
  /** The stretch each tile lies on, by network index; -1 for junctions. */
  readonly stretchOfTile: Int32Array;
  /** How many plain tiles each stretch has; with no junctions the whole loop is one stretch. */
  readonly lengths: readonly number[];
  readonly junctionCount: number;
}

const stretchesCache = new WeakMap<TrackNetwork, PlainStretches>();

export function plainStretchesOf(network: TrackNetwork): PlainStretches {
  const cached = stretchesCache.get(network);
  if (cached !== undefined) {
    return cached;
  }
  const stretchOfTile = new Int32Array(network.tiles.length).fill(-1);
  const lengths: number[] = [];
  const junctions = network.tiles.map((_trackTile, index) => index).filter((index) => isJunction(network, index));
  for (const junction of junctions) {
    for (const first of network.exits[junction] ?? []) {
      lengths.push(markStretch(network, first, lengths.length, stretchOfTile));
    }
  }
  if (junctions.length === 0 && network.tiles.length > 0) {
    stretchOfTile.fill(0);
    lengths.push(network.tiles.length);
  }
  const stretches = { stretchOfTile, lengths, junctionCount: junctions.length };
  stretchesCache.set(network, stretches);
  return stretches;
}

/** Marks the plain tiles from `first` up to the next junction as one stretch; returns how many there are. */
function markStretch(network: TrackNetwork, first: number, stretch: number, stretchOfTile: Int32Array): number {
  let length = 0;
  let current: number | undefined = first;
  while (current !== undefined && !isJunction(network, current) && stretchOfTile[current] === -1) {
    stretchOfTile[current] = stretch;
    length += 1;
    current = network.exits[current]?.[0];
  }
  return length;
}

/** Tiles a train touches standing with its front at a tile centre. */
export function tilesTouchedStanding(lengthTiles: number): number {
  return Math.floor(lengthTiles + 0.5) + 1;
}

/**
 * The plain track a station needs about it: what the longest train touches,
 * standing at the platform. That is the longest an ordinary locomotive pulls,
 * or the longest of the railway's own trains (`wagonCounts`) where a steel
 * locomotive pulls more.
 */
export function stationStretchTiles(settings: LoopRailwaySettings, wagonCounts: readonly number[] = []): number {
  return tilesTouchedStanding(trainLengthTiles(Math.max(settings.track.trains.maximumWagons, ...wagonCounts), settings.track.trains));
}

/** Whether the stretch through this tile is long enough for a station (always, with no junctions). */
export function stretchHoldsStation(network: TrackNetwork, index: number, settings: LoopRailwaySettings, wagonCounts: readonly number[] = []): boolean {
  const stretches = plainStretchesOf(network);
  const stretch = stretches.stretchOfTile[index] ?? -1;
  return stretch !== -1 && (stretches.junctionCount === 0 || (stretches.lengths[stretch] ?? 0) >= stationStretchTiles(settings, wagonCounts));
}

/** Whether junctions added at these tiles would leave every station enough plain track about it. */
export function newJunctionsLeaveStationsRoom(
  network: TrackNetwork,
  newJunctions: readonly number[],
  stationIndices: readonly number[],
  settings: LoopRailwaySettings,
  wagonCounts: readonly number[] = [],
): boolean {
  const added = new Set(newJunctions);
  const needed = stationStretchTiles(settings, wagonCounts);
  const isEnd = (index: number) => isJunction(network, index) || added.has(index);
  // Counts plain tiles from the station one way until a junction, old or new, or until there are enough.
  const plainTilesFrom = (station: number, way: 'exits' | 'entries') => {
    let count = 0;
    let current = network[way][station]?.[0];
    while (current !== undefined && current !== station && !isEnd(current) && count < needed) {
      count += 1;
      current = network[way][current]?.[0];
    }
    return count;
  };
  return stationIndices.every((station) => added.has(station) || isEnd(station) || plainTilesFrom(station, 'entries') + 1 + plainTilesFrom(station, 'exits') >= needed);
}
