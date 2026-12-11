// Broad hills with a gentle side and a steep side. A hill is a cone whose
// reach depends on direction: long on the gentle side, so track can wind up
// it, and short on the steep side, where the land drops two levels a tile and
// no track can climb.

import type { HillSettings } from '../../game-data/terrainHeights';
import type { SeededRandom } from '../world/SeededRandom';
import type { TileCoordinate } from '../world/worldState';

export interface Hill {
  readonly crest: TileCoordinate;
  /** The way the steep side faces, as an angle in radians on the map (column east, row south). */
  readonly steepSideAngleRadians: number;
  readonly settings: HillSettings;
}

/**
 * Chooses crests for an island's hills: rock where there is some (rock is
 * high ground), keeping hills apart so each has room for its gentle side.
 */
export function chooseHills(
  candidateCrests: readonly TileCoordinate[],
  rockCandidateCrests: readonly TileCoordinate[],
  settings: HillSettings,
  random: SeededRandom,
): Hill[] {
  const hills: Hill[] = [];
  for (let hillNumber = 0; hillNumber < settings.hillCount; hillNumber += 1) {
    const apart = (candidate: TileCoordinate) =>
      hills.every((hill) => distanceTiles(hill.crest, candidate) >= settings.gentleSideReachTiles);
    const rockChoices = rockCandidateCrests.filter(apart);
    const choices = rockChoices.length > 0 ? rockChoices : candidateCrests.filter(apart);
    if (choices.length === 0) {
      return hills;
    }
    hills.push({
      crest: random.pickFrom(choices),
      steepSideAngleRadians: random.nextBetween(0, 2 * Math.PI),
      settings,
    });
  }
  return hills;
}

/** How many levels (fractional) the hill raises a tile. */
export function hillRiseAt(hill: Hill, coordinate: TileCoordinate): number {
  const eastward = coordinate.column - hill.crest.column;
  const southward = coordinate.row - hill.crest.row;
  const distance = Math.hypot(eastward, southward);
  if (distance === 0) {
    return hill.settings.crestRiseLevels;
  }
  const facingSteepSide =
    (eastward * Math.cos(hill.steepSideAngleRadians) + southward * Math.sin(hill.steepSideAngleRadians)) / distance;
  // Squared so the steep side is a narrow face, not half the hill.
  const steepness = ((1 + facingSteepSide) / 2) ** 2;
  const reach =
    hill.settings.gentleSideReachTiles +
    (hill.settings.steepSideReachTiles - hill.settings.gentleSideReachTiles) * steepness;
  return hill.settings.crestRiseLevels * Math.max(0, 1 - distance / reach);
}

function distanceTiles(first: TileCoordinate, second: TileCoordinate): number {
  return Math.hypot(first.column - second.column, first.row - second.row);
}
