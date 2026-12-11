// The run of a lone train over the railway, with no other train in its way:
// tile by tile, the branches it visits, where it turns round and which
// stations it calls at, and how long each step takes. Lap times, section
// times, "stations next" and travel times between stations all follow from it.
//
// A train turns round at the end of a branch, and on an open line at each end
// (where the convoy turns). On turning round its front becomes what was its
// rear, so it does not run back over the length of track it is standing on,
// and it does not call again at a station beneath it.

import type { RailwaySettings } from '../../game-data/railway';
import type { TileCoordinate } from '../world/worldState';
import { type RailwayLayout, upstreamMainNeighbour } from './railwayLayout';
import type { MainLineDirection, RailwayStationId, TrackTile } from './railwayState';
import { branchSuitsTrain, nextTileFrom } from './routeChoice';
import { stepSpeedTilesPerSecond } from './trainPhysics';
import { sameTile, tileKey } from './tileSteps';

export interface SoloRunOptions {
  readonly trainLengthTiles: number;
  readonly weightTonnes: number;
  readonly servesBranches: boolean;
  readonly skippedStationIds: readonly RailwayStationId[];
}

export interface SoloStep {
  readonly from: TrackTile;
  readonly to: TrackTile;
  /** The train turned round before this step. */
  readonly turnedRoundFirst: boolean;
  /** Seconds the train's front takes over this step (0 while it is still running back over its own length after turning). */
  readonly seconds: number;
  /** The station the train calls at on reaching `to`, if any. */
  readonly callsAt: RailwayStationId | null;
}

export interface SoloStart {
  readonly tile: TileCoordinate;
  readonly previous: TileCoordinate | null;
  readonly direction: MainLineDirection;
  /** Set to the train's length when the train has just turned round here. */
  readonly runBackTiles: number;
}

/**
 * Walks from `start` until `isFinished` says so (checked after each step,
 * with the tile just reached and the one before), at most `maximumSteps`.
 */
export function soloRunFrom(
  layout: RailwayLayout,
  start: SoloStart,
  options: SoloRunOptions,
  settings: RailwaySettings,
  isFinished: (reached: TileCoordinate, cameFrom: TileCoordinate, stepsTaken: number) => boolean,
  maximumSteps = 4 * layout.trackTileByKey.size + 8,
): SoloStep[] {
  const steps: SoloStep[] = [];
  let current = start.tile;
  let previous = start.previous;
  let direction = start.direction;
  let runBackLeftTiles = start.runBackTiles;
  const takesBranch = (branch: Parameters<typeof branchSuitsTrain>[1]) =>
    options.servesBranches && branchSuitsTrain(layout, branch, options.trainLengthTiles, options.skippedStationIds);
  while (steps.length < maximumSteps) {
    let next = nextTileFrom(layout, current, previous, direction, takesBranch);
    let turnedRound = false;
    if (next === null) {
      if (previous === null) {
        return steps;
      }
      turnedRound = true;
      next = previous;
      runBackLeftTiles = options.trainLengthTiles;
      if (layout.placeByKey.get(tileKey(current))?.line === 'main') {
        direction = direction === 'alongTileOrder' ? 'againstTileOrder' : 'alongTileOrder';
      }
    }
    const from = layout.trackTileByKey.get(tileKey(current));
    const to = layout.trackTileByKey.get(tileKey(next));
    if (from === undefined || to === undefined) {
      return steps;
    }
    const share = Math.max(0, Math.min(1, 1 - runBackLeftTiles));
    const stillUnderTrain = runBackLeftTiles >= 1 - 1e-9;
    runBackLeftTiles = Math.max(0, runBackLeftTiles - 1);
    const station = layout.stationByKey.get(tileKey(next));
    const callsAt = station !== undefined && !stillUnderTrain && !options.skippedStationIds.includes(station.id) ? station.id : null;
    const seconds = share / stepSpeedTilesPerSecond(from, to, options.weightTonnes, settings.trains);
    steps.push({ from, to, turnedRoundFirst: turnedRound, seconds, callsAt });
    previous = current;
    current = next;
    if (isFinished(current, previous, steps.length)) {
      return steps;
    }
  }
  return steps;
}

/**
 * One full circuit: once round a loop from its first tile, or on an open line
 * from the end trains are leaving to the far end and back. Empty for a
 * railway too short to run on.
 */
export function soloCircuit(layout: RailwayLayout, options: SoloRunOptions, settings: RailwaySettings): SoloStep[] {
  const railway = layout.railway;
  const mainTiles = railway.mainLine.tiles;
  const first = mainTiles[0];
  if (first === undefined || mainTiles.length < 2) {
    return [];
  }
  if (railway.mainLine.isLoop) {
    const cameFrom = upstreamMainNeighbour(railway, 0);
    return soloRunFrom(
      layout,
      { tile: first.tile, previous: cameFrom, direction: railway.mainLineDirection, runBackTiles: 0 },
      options,
      settings,
      (reached, previous) => sameTile(reached, first.tile) && sameTile(previous, cameFrom ?? undefined),
    );
  }
  const start = mainTiles[railway.mainLineDirection === 'alongTileOrder' ? 0 : mainTiles.length - 1] ?? first;
  return soloRunFrom(
    layout,
    { tile: start.tile, previous: null, direction: railway.mainLineDirection, runBackTiles: options.trainLengthTiles },
    options,
    settings,
    (reached) => sameTile(reached, start.tile),
  );
}

export function secondsOfSteps(steps: readonly SoloStep[], settings: RailwaySettings, includeStationStops: boolean): number {
  const travelSeconds = steps.reduce((total, step) => total + step.seconds, 0);
  const calls = steps.filter((step) => step.callsAt !== null).length;
  return travelSeconds + (includeStationStops ? calls * settings.trains.stationDwellSeconds : 0);
}
