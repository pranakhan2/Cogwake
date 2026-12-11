// Hand-drawn ground for road and cart tests, built on the railway tests'
// rows (a digit is home land at that level, '~' water, 'B' a building, 'i'
// iron-island land), plus helpers for places and a view of the world.

import { roadSettings, type RoadSettings } from '../../src/game-data/roads';
import type { ResourceAmounts, ResourceKind } from '../../src/game-data';
import type { Railway } from '../../src/simulation/railway/railwayState';
import { layRoad } from '../../src/simulation/roads/layRoad';
import type { CartPlace, CartPlaceRole } from '../../src/simulation/roads/cartPlaces';
import { CartReachCache, type CartView } from '../../src/simulation/roads/cartReach';
import { advanceCarts, type CartTickReport } from '../../src/simulation/roads/cartMovement';
import type { CartFleet } from '../../src/simulation/roads/cartState';
import type { RoadGround } from '../../src/simulation/roads/roadPlan';
import { createEmptyRoadNetwork, type RoadNetwork } from '../../src/simulation/roads/roadState';
import type { TileCoordinate } from '../../src/simulation/world/worldState';
import { groundFromRows, homeIslandId } from '../railway/railwayTestGround';

export { at, path, homeIslandId, ironIslandId, groundFromRows } from '../railway/railwayTestGround';

export const settings: RoadSettings = roadSettings;

export interface RoadWorld {
  readonly ground: RoadGround;
  readonly roads: RoadNetwork;
  readonly railways: Record<string, Railway>;
}

export function roadWorld(rows: readonly string[], railways: Record<string, Railway> = {}): RoadWorld {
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
