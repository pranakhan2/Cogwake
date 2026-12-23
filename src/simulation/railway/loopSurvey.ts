// Finds a loop of track that could be built on an island and passes within
// reach of a list of places (the depot, forest, rock, fertile soil, ore, a
// harbour site...), under the same rules planTrack applies: free island land,
// a climb of at most one level between neighbouring tiles, and straight,
// level bridges no longer than the longest span. World generation can use it
// as a guarantee (retry the seed when it finds none); tests use it to prove
// the guarantee holds across many seeds.
//
// Method: choose one waypoint tile near each place, visit them in order of
// bearing round their middle, and join each to the next by the gentlest path
// that neither reuses the loop's tiles nor runs right alongside them
// (loopLegs). Several choices of waypoint are tried in turn.

import type { LoopRailwaySettings } from '../../game-data/loopRailway';
import type { RailwaySettings } from '../../game-data/railway';
import type { IslandId } from '../entityIds';
import { SeededRandom } from '../world/SeededRandom';
import { chebyshevDistanceTiles, tilesOfIslandOn } from '../world/tileMap';
import type { TileCoordinate } from '../world/worldState';
import { gentlestLeg, tilesBeside } from './loopLegs';
import { hasBuilding, islandOfLand, isWater, type TrackGround } from './trackGround';
import { areInStraightLine, tileKey } from './tileSteps';

/** A kind of place the loop must pass near, such as "forest": any one of its tiles will do. */
export interface SurveySite {
  readonly name: string;
  readonly tiles: readonly TileCoordinate[];
}

const waypointChoicesToTry = 12;
const surveyRandomSeed = 7177;

/** A closed route (its last tile repeats its first) ready for planTrack, or null if none was found. */
export function findLoopNearSites(
  ground: TrackGround,
  islandId: IslandId,
  sites: readonly SurveySite[],
  railwaySettings: LoopRailwaySettings,
): TileCoordinate[] | null {
  const settings = railwaySettings.track;
  const reach = settings.loopGuarantee.siteReachTiles;
  const trackable = tilesOfIslandOn(ground.map, islandId).filter((tile) => islandOfLand(ground, tile) === islandId && !hasBuilding(ground, tile));
  const candidatesBySite = sites.map((site) =>
    trackable.filter((tile) => site.tiles.some((siteTile) => chebyshevDistanceTiles(tile, siteTile) <= reach)),
  );
  if (candidatesBySite.some((candidates) => candidates.length === 0)) {
    return null;
  }
  const random = new SeededRandom(surveyRandomSeed);
  for (let attempt = 0; attempt < waypointChoicesToTry; attempt += 1) {
    const waypoints = withRoomToLoop(dedupe(candidatesBySite.map((candidates) => chooseWaypoint(candidates, attempt, random))), trackable, settings);
    const loop = joinWaypoints(ground, islandId, inBearingOrder(waypoints), settings);
    if (loop !== null && passesNearEverySite(loop, sites, reach, ground) && loopLengthIsReasonable(loop, settings)) {
      return [...loop, loop[0] ?? { column: 0, row: 0 }];
    }
  }
  return null;
}

/** Attempt 0 takes each site's middle candidate; later attempts take random ones, which still lie near the site. */
function chooseWaypoint(candidates: readonly TileCoordinate[], attempt: number, random: SeededRandom): TileCoordinate {
  const middle = candidates[Math.floor(candidates.length / 2)];
  return (attempt === 0 ? middle : random.pickFrom(candidates)) ?? random.pickFrom(candidates);
}

function dedupe(tiles: readonly TileCoordinate[]): TileCoordinate[] {
  return [...new Map(tiles.map((tile) => [tileKey(tile), tile])).values()];
}

/** Adds a far waypoint when the sites lie so close together that a loop through them alone would be too short. */
function withRoomToLoop(waypoints: TileCoordinate[], trackable: readonly TileCoordinate[], settings: RailwaySettings): TileCoordinate[] {
  const middle = middleOf(waypoints);
  const wantedRadius = settings.loopGuarantee.shortestLoopTiles / 4 + 1;
  const spread = Math.max(...waypoints.map((tile) => Math.hypot(tile.column - middle.column, tile.row - middle.row)));
  if (waypoints.length >= 3 && spread >= wantedRadius) {
    return waypoints;
  }
  const far = [...trackable].sort(
    (first, second) =>
      Math.abs(Math.hypot(first.column - middle.column, first.row - middle.row) - wantedRadius) -
      Math.abs(Math.hypot(second.column - middle.column, second.row - middle.row) - wantedRadius),
  );
  const extra = far.slice(0, 1);
  const opposite = extra[0] === undefined ? [] : far.filter((tile) => (tile.column - middle.column) * ((extra[0]?.column ?? 0) - middle.column) + (tile.row - middle.row) * ((extra[0]?.row ?? 0) - middle.row) < 0).slice(0, 1);
  return dedupe([...waypoints, ...extra, ...opposite]);
}

function middleOf(tiles: readonly TileCoordinate[]): { column: number; row: number } {
  const count = Math.max(tiles.length, 1);
  return {
    column: tiles.reduce((sum, tile) => sum + tile.column, 0) / count,
    row: tiles.reduce((sum, tile) => sum + tile.row, 0) / count,
  };
}

function inBearingOrder(waypoints: readonly TileCoordinate[]): TileCoordinate[] {
  const middle = middleOf(waypoints);
  const bearing = (tile: TileCoordinate) => Math.atan2(tile.row - middle.row, tile.column - middle.column);
  return [...waypoints].sort((first, second) => bearing(first) - bearing(second));
}

/** The loop's tiles in order (not closed), or null if some leg cannot be laid. */
function joinWaypoints(
  ground: TrackGround,
  islandId: IslandId,
  waypoints: readonly TileCoordinate[],
  settings: RailwaySettings,
): TileCoordinate[] | null {
  const first = waypoints[0];
  if (first === undefined || waypoints.length < 2) {
    return null;
  }
  const loop: TileCoordinate[] = [first];
  const used = new Set<string>(waypoints.map(tileKey));
  for (let index = 0; index < waypoints.length; index += 1) {
    const from = waypoints[index] ?? first;
    const to = waypoints[(index + 1) % waypoints.length] ?? first;
    const previousStep = loop[loop.length - 2];
    used.delete(tileKey(to));
    const isClosingLeg = index === waypoints.length - 1;
    const besideLoop = tilesBeside(loop, isClosingLeg);
    const leg = gentlestLeg(ground, islandId, from, to, { used, besideLoop }, previousStep ?? null, settings);
    if (leg === null) {
      return null;
    }
    leg.slice(1).forEach((tile) => used.add(tileKey(tile)));
    loop.push(...leg.slice(1));
  }
  loop.pop();
  return loop.length >= settings.shortestLoopTiles ? loop : null;
}

/** Each site has a straight, dry loop tile (a place for a station) within reach. */
function passesNearEverySite(loop: readonly TileCoordinate[], sites: readonly SurveySite[], reach: number, ground: TrackGround): boolean {
  const stationable = loop.filter((tile, index) => {
    const before = loop[(index - 1 + loop.length) % loop.length];
    const after = loop[(index + 1) % loop.length];
    return before !== undefined && after !== undefined && areInStraightLine(before, tile, after) && !isWater(ground, tile);
  });
  return sites.every((site) =>
    site.tiles.some((siteTile) => stationable.some((tile) => chebyshevDistanceTiles(tile, siteTile) <= reach)),
  );
}

function loopLengthIsReasonable(loop: readonly TileCoordinate[], settings: RailwaySettings): boolean {
  return loop.length >= settings.loopGuarantee.shortestLoopTiles && loop.length <= settings.loopGuarantee.longestLoopTiles;
}
