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
// (few bends, so there are straight tiles for stations) that does not reuse
// tiles already on the loop, nor run right alongside them: track beside track
// would hem in the stations and buildings between. Several choices of
// waypoint are tried in turn.

import type { RailwaySettings } from '../../game-data/railway';
import type { IslandId } from '../entityIds';
import { MinimumPriorityQueue } from '../world/minimumPriorityQueue';
import { SeededRandom } from '../world/SeededRandom';
import { allCoordinatesOf, chebyshevDistanceTiles } from '../world/tileMap';
import type { TileCoordinate } from '../world/worldState';
import { groundLevel, hasBuilding, islandOfLand, isWater, type TrackGround } from './trackGround';
import { allTileEdges, areInStraightLine, stepFrom, tileKey, type TileEdge } from './tileSteps';

/** A kind of place the loop must pass near, such as "forest": any one of its tiles will do. */
export interface SurveySite {
  readonly name: string;
  readonly tiles: readonly TileCoordinate[];
}

/** Extra cost of a bend, in tiles, so legs run in long straights. */
const bendCostTiles = 0.7;
const waypointChoicesToTry = 12;
const surveyRandomSeed = 7177;

/** A closed route (its last tile repeats its first) ready for planTrack, or null if none was found. */
export function findLoopNearSites(
  ground: TrackGround,
  islandId: IslandId,
  sites: readonly SurveySite[],
  settings: RailwaySettings,
): TileCoordinate[] | null {
  const reach = settings.loopGuarantee.siteReachTiles;
  const trackable = allCoordinatesOf(ground.map).filter((tile) => islandOfLand(ground, tile) === islandId && !hasBuilding(ground, tile));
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

/** Tiles a new leg must not step onto, beyond tiles already used. */
interface LegBounds {
  readonly used: ReadonlySet<string>;
  /** Edge neighbours of the loop so far, except round the leg's start (and, closing the loop, round its first tiles). */
  readonly besideLoop: ReadonlySet<string>;
}

/** Tiles a leg starts or ends beside: the loop's last two tiles, and its first two when the leg closes the loop. */
const tilesJoinedAtEachEnd = 2;

function tilesBeside(loop: readonly TileCoordinate[], isClosingLeg: boolean): Set<string> {
  const joined = new Set([...loop.slice(-tilesJoinedAtEachEnd), ...(isClosingLeg ? loop.slice(0, tilesJoinedAtEachEnd) : [])].map(tileKey));
  const beside = new Set<string>();
  for (const tile of loop) {
    if (!joined.has(tileKey(tile))) {
      allTileEdges.forEach((edge) => beside.add(tileKey(stepFrom(tile, edge))));
    }
  }
  return beside;
}

interface LegNode {
  readonly tile: TileCoordinate;
  readonly arrivedBy: TileEdge | null;
  readonly cost: number;
  readonly previous: LegNode | null;
  /** Tiles crossed on the way here, for a bridge: the water between the banks. */
  readonly crossed: readonly TileCoordinate[];
}

function gentlestLeg(
  ground: TrackGround,
  islandId: IslandId,
  from: TileCoordinate,
  to: TileCoordinate,
  bounds: LegBounds,
  cameFrom: TileCoordinate | null,
  settings: RailwaySettings,
): TileCoordinate[] | null {
  const frontier = new MinimumPriorityQueue<LegNode>();
  const settled = new Set<string>();
  frontier.add({ tile: from, arrivedBy: null, cost: 0, previous: null, crossed: [] }, 0);
  for (let node = frontier.takeSmallest(); node !== undefined; node = frontier.takeSmallest()) {
    const stateKey = `${tileKey(node.tile)}/${node.arrivedBy ?? ''}`;
    if (settled.has(stateKey)) {
      continue;
    }
    settled.add(stateKey);
    if (tileKey(node.tile) === tileKey(to)) {
      return tilesOfLeg(node);
    }
    for (const edge of allTileEdges) {
      const step = stepOnwards(ground, islandId, node, edge, bounds, to, settings);
      const turnsBack = cameFrom !== null && node.previous === null && tileKey(step?.tile ?? from) === tileKey(cameFrom);
      if (step === null || turnsBack) {
        continue;
      }
      const bends = node.arrivedBy !== null && node.arrivedBy !== edge;
      const cost = node.cost + 1 + step.crossed.length * 2 + (bends ? bendCostTiles : 0);
      frontier.add({ tile: step.tile, arrivedBy: edge, cost, previous: node, crossed: step.crossed }, cost);
    }
  }
  return null;
}

/** One step across `edge`: onto free land within a level's climb, or straight over water to a level far bank. */
function stepOnwards(
  ground: TrackGround,
  islandId: IslandId,
  node: LegNode,
  edge: TileEdge,
  { used, besideLoop }: LegBounds,
  to: TileCoordinate,
  settings: RailwaySettings,
): { tile: TileCoordinate; crossed: TileCoordinate[] } | null {
  const keepsApart = (tile: TileCoordinate) => tileKey(tile) === tileKey(to) || !besideLoop.has(tileKey(tile));
  const isFreeLand = (tile: TileCoordinate) =>
    islandOfLand(ground, tile) === islandId && !hasBuilding(ground, tile) && !used.has(tileKey(tile)) && keepsApart(tile);
  const level = groundLevel(ground, node.tile);
  const next = stepFrom(node.tile, edge);
  if (isFreeLand(next)) {
    return Math.abs(groundLevel(ground, next) - level) <= settings.largestClimbBetweenTrackTilesLevels ? { tile: next, crossed: [] } : null;
  }
  const water: TileCoordinate[] = [];
  for (let tile = next; isWater(ground, tile) && !used.has(tileKey(tile)); tile = stepFrom(tile, edge)) {
    water.push(tile);
    if (water.length > settings.longestBridgeSpanTiles) {
      return null;
    }
  }
  const farBank = stepFrom(water[water.length - 1] ?? node.tile, edge);
  if (water.length === 0 || !isFreeLand(farBank) || groundLevel(ground, farBank) !== level) {
    return null;
  }
  return { tile: farBank, crossed: water };
}

function tilesOfLeg(end: LegNode): TileCoordinate[] {
  const tiles: TileCoordinate[] = [];
  for (let node: LegNode | null = end; node !== null; node = node.previous) {
    tiles.push(node.tile, ...[...node.crossed].reverse());
  }
  return tiles.reverse();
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
