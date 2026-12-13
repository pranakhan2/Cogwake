// Hand-drawn ground for road and cart tests. Each character of a row is one
// tile: a digit is home-island land at that height level, '~' water, 'B'
// home land with a building on it, 'i' iron-island land. Also helpers for
// routes, loops of track, places and a view of the world.

import { roadSettings, type RoadSettings } from '../../src/game-data/roads';
import type { ResourceAmounts, ResourceKind } from '../../src/game-data';
import { gameData } from '../../src/game-data';
import type { Tile } from '../../src/simulation/GameState';
import { finishStretchStep, layStretch } from '../../src/simulation/loopRailway/stretchWorks';
import { createEmptyLoopRailway, type IssueLoopRailwayId, type LoopRailway } from '../../src/simulation/loopRailway/loopRailwayState';
import type { TrackGround } from '../../src/simulation/railway/trackGround';
import type { HeightField } from '../../src/simulation/terrain/heightField';
import { layRoad } from '../../src/simulation/roads/layRoad';
import type { CartPlace, CartPlaceRole } from '../../src/simulation/roads/cartPlaces';
import { CartReachCache, type CartView } from '../../src/simulation/roads/cartReach';
import { advanceCarts, type CartTickReport } from '../../src/simulation/roads/cartMovement';
import type { CartFleet } from '../../src/simulation/roads/cartState';
import type { RoadGround } from '../../src/simulation/roads/roadPlan';
import { createEmptyRoadNetwork, type RoadNetwork } from '../../src/simulation/roads/roadState';
import type { TileCoordinate } from '../../src/simulation/world/worldState';

export const settings: RoadSettings = roadSettings;

export const homeIslandId = 'island-home';
export const ironIslandId = 'island-iron';

export function groundFromRows(rows: readonly string[]): TrackGround {
  const heightTiles = rows.length;
  const widthTiles = Math.max(...rows.map((row) => row.length));
  const tiles: Tile[] = [];
  const levels: number[] = [];
  for (let row = 0; row < heightTiles; row += 1) {
    for (let column = 0; column < widthTiles; column += 1) {
      const character = rows[row]?.[column] ?? '~';
      tiles.push(tileFor(character, column, row));
      levels.push(/[0-9]/.test(character) ? Number(character) : 0);
    }
  }
  const heights: HeightField = { widthTiles, heightTiles, levels };
  return { map: { widthTiles, heightTiles, tiles }, heights };
}

function tileFor(character: string, column: number, row: number): Tile {
  if (character === '~') {
    return { terrain: 'ocean', islandId: null, buildingId: null };
  }
  if (character === 'i') {
    return { terrain: 'grass', islandId: ironIslandId, buildingId: null };
  }
  if (character === 'B') {
    return { terrain: 'grass', islandId: homeIslandId, buildingId: `building-${column}-${row}` };
  }
  return { terrain: 'grass', islandId: homeIslandId, buildingId: null };
}

export function at(column: number, row: number): TileCoordinate {
  return { column, row };
}

/** The tiles of straight runs joining the corners in turn, each corner listed once. */
export function path(...corners: readonly [number, number][]): TileCoordinate[] {
  const tiles: TileCoordinate[] = [];
  corners.forEach(([column, row], index) => {
    const previous = corners[index - 1];
    if (previous === undefined) {
      tiles.push(at(column, row));
      return;
    }
    const steps = Math.abs(column - previous[0]) + Math.abs(row - previous[1]);
    for (let step = 1; step <= steps; step += 1) {
      tiles.push(at(previous[0] + Math.sign(column - previous[0]) * step, previous[1] + Math.sign(row - previous[1]) * step));
    }
  });
  return tiles;
}

/** A rectangle of track in travel order round from (left, top) to (right, bottom), each tile once. */
export function rectangleLoop(left: number, top: number, right: number, bottom: number): TileCoordinate[] {
  return path([left, top], [right, top], [right, bottom], [left, bottom], [left, top + 1]);
}

export function idIssuer(): IssueLoopRailwayId {
  let next = 1;
  return (category) => `${category}-${next++}`;
}

export interface RoadWorld {
  readonly ground: RoadGround;
  readonly roads: RoadNetwork;
  readonly railways: Record<string, LoopRailway>;
}

/**
 * Lays a finished first loop of track on the home island of a road world
 * (a ring drawn round and back onto its first tile), or a side loop from
 * track back to track when there is track already, through the railway's
 * own rules but with no works or payment. Fails the test if the rules
 * refuse it.
 */
export function layLoop(world: Pick<RoadWorld, 'ground' | 'railways'>, routeTiles: readonly TileCoordinate[], issueId: IssueLoopRailwayId = idIssuer()): LoopRailway {
  const railway = world.railways[homeIslandId] ?? createEmptyLoopRailway(homeIslandId);
  world.railways[homeIslandId] = railway;
  const first = routeTiles[0];
  const lineTiles = Object.keys(railway.track).length > 0 || first === undefined ? routeTiles : [...routeTiles, first];
  const result = layStretch(world.ground, railway, lineTiles, gameData.railway, issueId);
  if (!result.laid) {
    throw new Error(`Test track was refused: ${JSON.stringify(result.refusal)}`);
  }
  finishStretchStep(railway, result.stretch.id, result.stretch.tiles, gameData.railway, issueId, 0);
  return railway;
}

export function roadWorld(rows: readonly string[], railways: Record<string, LoopRailway> = {}): RoadWorld {
  const { map, heights } = groundFromRows(rows);
  return { ground: { map, heights, railways }, roads: createEmptyRoadNetwork(), railways };
}

export function flatRows(widthTiles: number, heightTiles: number): string[] {
  return Array.from({ length: heightTiles }, () => '0'.repeat(widthTiles));
}

/** Lays a road that must be buildable. */
export function road(world: RoadWorld, tiles: readonly TileCoordinate[]): void {
  const result = layRoad(world.ground, world.roads, tiles, settings);
  if (!result.laid) {
    throw new Error(`road refused: ${JSON.stringify(result.plan.refusals)}`);
  }
}

export interface PlaceOptions {
  readonly storage?: ResourceAmounts;
  readonly capacityPerResource?: number;
  readonly offers?: readonly ResourceKind[];
  readonly wants?: ResourceAmounts;
  readonly hasTrainService?: boolean;
  readonly islandId?: string;
}

/** A place, with a building marked on the map tile (stations are on track, so leave them unmarked). */
export function place(world: RoadWorld, id: string, role: CartPlaceRole, tile: TileCoordinate, options: PlaceOptions = {}): CartPlace {
  const index = tile.row * world.ground.map.widthTiles + tile.column;
  const mapTile = world.ground.map.tiles[index];
  if (mapTile !== undefined && role !== 'station') {
    world.ground.map.tiles[index] = { ...mapTile, buildingId: id };
  }
  return {
    id,
    islandId: options.islandId ?? homeIslandId,
    tile,
    role,
    storage: { ...(options.storage ?? {}) },
    capacityPerResource: options.capacityPerResource ?? (role === 'storehouse' ? 200 : role === 'station' ? 30 : 10),
    offers: options.offers ?? [],
    wants: options.wants ?? {},
    hasTrainService: options.hasTrainService ?? false,
  };
}

/** Takes a place's building off the map, as demolishing it would. */
export function demolish(world: RoadWorld, removed: CartPlace): void {
  const index = removed.tile.row * world.ground.map.widthTiles + removed.tile.column;
  const mapTile = world.ground.map.tiles[index];
  if (mapTile !== undefined) {
    world.ground.map.tiles[index] = { ...mapTile, buildingId: null };
  }
}

export function viewOf(world: RoadWorld, places: readonly CartPlace[], cache = new CartReachCache(settings)): CartView {
  return cache.view({ map: world.ground.map, heights: world.ground.heights, roads: world.roads, railways: world.railways }, places);
}

/** Runs the cart system for a while in fixed ticks, rebuilding the view each tick as integration would. */
export function runCarts(
  world: RoadWorld,
  places: () => readonly CartPlace[],
  fleet: CartFleet,
  seconds: number,
  cache: CartReachCache,
  onTick: (report: CartTickReport, tick: number) => void = () => {},
): void {
  const ticks = Math.round(seconds / cartTickSeconds);
  for (let tick = 1; tick <= ticks; tick += 1) {
    onTick(advanceCarts(viewOf(world, places(), cache), fleet, cartTickSeconds), tick);
  }
}

export const cartTickSeconds = 0.5;
