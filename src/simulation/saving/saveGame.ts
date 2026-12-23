// Saving a GameState to JSON text and loading it back. The GameState is
// plain data, so a save is the state itself wrapped with a format version.
// When the GameState shape changes incompatibly, raise the version and add
// an upgrade step here for older saves. Loading needs the game data, since
// converting a version 3 save refunds old track and stations and checks the
// land against the generation rules (see fromVersionThree), and converting a
// version 5 save lays the railway out again as loop track (fromVersionFive).

import type { GameData } from '../../game-data';
import type { GameState } from '../GameState';
import { createUntouchedNaturalResources } from '../naturalResources/naturalResourceState';
import { copyOfStatistics, emptyStatistics } from '../statistics';
import { convertFromVersionFive } from './fromVersionFive';
import { convertFromVersionSix } from './fromVersionSix';
import { convertFromVersionThree } from './fromVersionThree';

/**
 * Version 2 added progression.countsWhenMilestoneBegan, from which counted
 * milestones measure, and statistics.mealsEatenInCottages.
 * Version 3 added building.construction (buildings take time to build) and
 * island.settlerArrivalProgress (cottages fill with settlers over time).
 * Version 4 replaced station buildings, track segments and train lines with
 * hand-drawn railways, and added heights, waterways, roads, carts and works.
 * Version 5 added naturalResources: what the land still holds, drawn down by
 * producers and growing back.
 * Version 6 replaced the two-way railway with the loop railway: one-way
 * circuits, and trains that route themselves (see fromVersionFive).
 * Version 7 lets the player draw track by hand, dormant until it is brought
 * round into a circuit, with closed stations on it (see fromVersionSix).
 */
export const currentSaveFormatVersion = 7;

interface SaveFile {
  readonly saveFormatVersion: number;
  readonly state: GameState;
}

/**
 * Why a save did not load. 'tooOldToConvert': a save from before the
 * hand-drawn railway whose buildings stand where the new land rules would
 * put a river, or leave no room for a loop of track.
 */
export type LoadProblem = 'notJson' | 'notASaveFile' | 'unsupportedVersion' | 'tooOldToConvert';

export type LoadResult =
  | { readonly loaded: true; readonly state: GameState }
  | { readonly loaded: false; readonly problem: LoadProblem };

export function saveGameToJson(state: GameState): string {
  const saveFile: SaveFile = { saveFormatVersion: currentSaveFormatVersion, state };
  return JSON.stringify(saveFile);
}

export function loadGameFromJson(json: string, data: GameData): LoadResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    return { loaded: false, problem: 'notJson' };
  }
  if (!isRecord(parsed) || typeof parsed.saveFormatVersion !== 'number' || !looksLikeGameState(parsed.state)) {
    return { loaded: false, problem: 'notASaveFile' };
  }
  const version = parsed.saveFormatVersion;
  if (!Number.isInteger(version) || version < 1 || version > currentSaveFormatVersion) {
    return { loaded: false, problem: 'unsupportedVersion' };
  }
  const fromVersionTwo = version === 1 ? upgradeFromVersionOne(parsed.state) : parsed.state;
  const fromVersionThree = version <= 2 ? upgradeFromVersionTwo(fromVersionTwo) : fromVersionTwo;
  const fromVersionFour = version <= 3 ? convertFromVersionThree(fromVersionThree, data) : fromVersionThree;
  if (fromVersionFour === null) {
    return { loaded: false, problem: 'tooOldToConvert' };
  }
  if (!hasVersionFourFields(fromVersionFour)) {
    return { loaded: false, problem: 'notASaveFile' };
  }
  const fromVersionFive = version <= 4 ? upgradeFromVersionFour(fromVersionFour) : fromVersionFour;
  if (!isRecord(fromVersionFive.naturalResources)) {
    return { loaded: false, problem: 'notASaveFile' };
  }
  const fromVersionSix = version <= 5 ? convertFromVersionFive(fromVersionFive, data) : fromVersionFive;
  // An older railway converts straight to the current shape; only a version 6 one still has circuits being built.
  const fromVersionSeven = version === 6 ? convertFromVersionSix(fromVersionSix) : fromVersionSix;
  return { loaded: true, state: withNobodyStranded(withEveryStatistic(fromVersionSeven)) };
}

/**
 * A statistic added since the save was written (branchAndBridgeTrackTilesBuilt, say)
 * starts at nought, both in the totals and where the current goal began.
 */
function withEveryStatistic(state: GameState): GameState {
  const progression = { ...state.progression, countsWhenMilestoneBegan: { ...emptyStatistics(), ...state.progression.countsWhenMilestoneBegan } };
  return { ...state, statistics: { ...emptyStatistics(), ...state.statistics }, progression };
}

/**
 * Settlers once stayed on the quay for good when no path led to their
 * cottage, and could not take work from there: anyone who counts as at home
 * is set down at their door.
 */
function withNobodyStranded(state: GameState): GameState {
  const workers = Object.fromEntries(
    Object.entries(state.workers).map(([workerId, worker]) => {
      const door = state.buildings[worker.homeId]?.tile;
      const isStranded = worker.activity.kind === 'atHome' && door !== undefined && (worker.position.column !== door.column || worker.position.row !== door.row);
      return [workerId, isStranded ? { ...worker, position: { ...door }, previousPosition: { ...door } } : worker];
    }),
  );
  return { ...state, workers };
}

/**
 * Before version 5 the land held no count of its resources: every tile is
 * full, as in a new world, and producers are measured from their next tick.
 */
function upgradeFromVersionFour(state: GameState): GameState {
  return { ...state, naturalResources: createUntouchedNaturalResources() };
}

/**
 * A version 1 game counted every milestone from the start of the game. The
 * first milestone still does; a later one starts counting from the moment
 * the save is loaded, which costs the player a little progress at most.
 */
function upgradeFromVersionOne(state: GameState): GameState {
  const statistics = { ...emptyStatistics(), ...state.statistics };
  const isOnFirstMilestone = state.progression.completedMilestoneIds.length === 0;
  const countsWhenMilestoneBegan = isOnFirstMilestone ? emptyStatistics() : copyOfStatistics(statistics);
  return { ...state, statistics, progression: { ...state.progression, countsWhenMilestoneBegan } };
}

/**
 * Before version 3 every building stood complete the moment it was placed,
 * so every one is complete; and cottages filled at once, so no island is
 * part of the way to a settler.
 */
function upgradeFromVersionTwo(state: GameState): GameState {
  const buildings = Object.fromEntries(
    Object.entries(state.buildings).map(([buildingId, building]) => [buildingId, { ...building, construction: null }]),
  );
  const islands = Object.fromEntries(
    Object.entries(state.islands).map(([islandId, island]) => [islandId, { ...island, settlerArrivalProgress: 0 }]),
  );
  return { ...state, buildings, islands };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** A shallow check of the top-level fields every version has; a save written by this game always passes. */
function looksLikeGameState(value: unknown): value is GameState {
  if (!isRecord(value)) {
    return false;
  }
  const numberFields = ['seed', 'tick', 'nextEntityNumber', 'randomState'];
  const recordFields = [
    'map',
    'islands',
    'buildings',
    'workers',
    'seaRoutes',
    'progression',
    'statistics',
  ];
  return (
    numberFields.every((field) => typeof value[field] === 'number') &&
    recordFields.every((field) => isRecord(value[field])) &&
    isRecord(value.map) &&
    Array.isArray(value.map.tiles)
  );
}

/** The fields version 4 added, present once a save is upgraded. */
function hasVersionFourFields(state: GameState): boolean {
  const fields: Record<string, unknown> = { ...state };
  return (
    ['railways', 'roads', 'carts', 'works', 'heights'].every((field) => isRecord(fields[field])) &&
    Array.isArray(fields.waterways)
  );
}
