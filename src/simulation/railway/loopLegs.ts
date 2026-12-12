// One leg of a surveyed loop (see loopSurvey): the gentlest path from one
// waypoint to the next under planTrack's rules (free island land, a climb of
// at most one level between neighbouring tiles, straight level bridges no
// longer than the longest span), with few bends so there are straight tiles
// for stations. A leg reuses no tile of the loop so far and does not run
// right alongside it, except where it joins the loop's ends: track beside
// track would hem in the stations and buildings between.

import type { RailwaySettings } from '../../game-data/railway';
import type { IslandId } from '../entityIds';
import { MinimumPriorityQueue } from '../world/minimumPriorityQueue';
import type { TileCoordinate } from '../world/worldState';
import { groundLevel, hasBuilding, islandOfLand, isWater, type TrackGround } from './trackGround';
import { allTileEdges, stepFrom, tileKey, type TileEdge } from './tileSteps';

/** Extra cost of a bend, in tiles, so legs run in long straights. */
const bendCostTiles = 0.7;

/** Tiles a new leg must not step onto, beyond tiles already used. */
export interface LegBounds {
  readonly used: ReadonlySet<string>;
  /** Edge neighbours of the loop so far, except round the leg's start (and, closing the loop, round its first tiles). */
  readonly besideLoop: ReadonlySet<string>;
}

/** Tiles a leg starts or ends beside: the loop's last two tiles, and its first two when the leg closes the loop. */
const tilesJoinedAtEachEnd = 2;

export function tilesBeside(loop: readonly TileCoordinate[], isClosingLeg: boolean): Set<string> {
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

export function gentlestLeg(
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
