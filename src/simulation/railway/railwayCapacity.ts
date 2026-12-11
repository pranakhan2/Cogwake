// How many trains a railway can hold without them ever jamming.
//
// Every train needs the tiles it can touch plus its gap (trackNeededTiles).
// All of them must fit on the main line at once, since branch trips end back
// on it. On a loop one spare tile keeps the circle moving, and each branch
// keeps room for one more train's worth, so a train coming back off a branch
// always finds a gap to rejoin into. An open line keeps twice that per
// branch, because the convoy may have gathered on either side of the junction.
// Buying a train, and removing track, are refused when they would break this.

import type { RailwaySettings } from '../../game-data/railway';
import type { Railway } from './railwayState';
import { trackNeededTiles } from './trainPhysics';

/** True if the railway's main line holds trains of these wagon counts, with the room the rules above keep. */
export function mainLineHolds(
  railway: Railway,
  wagonCounts: readonly number[],
  settings: RailwaySettings,
  mainLineTiles = railway.mainLine.tiles.length,
  isLoop = railway.mainLine.isLoop,
  branchCount = Object.keys(railway.branches).length,
): boolean {
  if (wagonCounts.length === 0) {
    return true;
  }
  const needs = wagonCounts.map((wagonCount) => trackNeededTiles(wagonCount, settings.trains));
  const totalNeed = needs.reduce((total, need) => total + need, 0);
  const largestNeed = Math.max(...needs);
  const roomKept = isLoop ? 1 + branchCount * largestNeed : 2 * branchCount * largestNeed;
  return totalNeed + roomKept <= mainLineTiles;
}

export function wagonCountsOf(railway: Railway): number[] {
  return Object.values(railway.trains).map((train) => train.wagons.length);
}
