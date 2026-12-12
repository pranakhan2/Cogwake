// Remembered travel searches for carts, so a hundred buildings cost a table
// lookup each per tick rather than a search. Not game state: integration
// keeps one CartReachCache next to the Simulation (it can always be rebuilt).
//
// Each island's travel grid and each hub's reach (everywhere its carts get
// to within the cart range) are kept until the island's network key
// changes. The key covers what paths depend on: the roads' revision, the
// tiles of every place, and the railway's track and stations. Integration
// must therefore pass every building as a place (role 'other' when carts do
// not serve it), so a new or removed building changes the key.

import type { RoadSettings } from '../../game-data/roads';
import type { IslandId } from '../entityIds';
import { allTrackTiles } from '../railway/railwayLayout';
import type { Railway } from '../railway/railwayState';
import { tileKey } from '../railway/tileSteps';
import type { HeightField } from '../terrain/heightField';
import type { TileMap } from '../world/worldState';
import { isHub, type CartPlace } from './cartPlaces';
import type { RoadNetwork } from './roadState';
import { buildTravelGrid, type TravelGrid } from './travelGrid';
import { secondsTo, travelReachFrom, type TravelReach } from './travelSearch';

/** What travel depends on, all read-only. */
export interface TravelWorld {
  readonly map: TileMap;
  readonly heights: HeightField;
  readonly roads: RoadNetwork;
  readonly railways: Readonly<Record<IslandId, Railway>>;
}

interface IslandEntry {
  readonly key: string;
  readonly grid: TravelGrid;
  readonly reachByHubId: Map<string, TravelReach>;
  /** Everywhere on the island each storehouse's carts can get to at all, for long hauls. */
  readonly longReachByHubId: Map<string, TravelReach>;
}

export class CartReachCache {
  private readonly islands = new Map<IslandId, IslandEntry>();
  readonly settings: RoadSettings;
  /** How many grids have been built, for tests that check the cache is used. */
  gridsBuilt = 0;

  constructor(settings: RoadSettings) {
    this.settings = settings;
  }

  /** The world as carts see it this tick. Make one per tick, after any change to roads, buildings or track. */
  view(world: TravelWorld, places: readonly CartPlace[]): CartView {
    return new CartView(this, world, places);
  }

  /** The island's grid for this network key, rebuilt only when the key has changed. */
  entryFor(world: TravelWorld, islandId: IslandId, key: string): IslandEntry {
    const known = this.islands.get(islandId);
    if (known !== undefined && known.key === key) {
      return known;
    }
    const grid = buildTravelGrid({ map: world.map, heights: world.heights, roads: world.roads, railway: world.railways[islandId] ?? null }, islandId);
    this.gridsBuilt += 1;
    const entry = { key, grid, reachByHubId: new Map<string, TravelReach>(), longReachByHubId: new Map<string, TravelReach>() };
    this.islands.set(islandId, entry);
    return entry;
  }
}

export function networkKeyOf(world: TravelWorld, places: readonly CartPlace[], islandId: IslandId): string {
  const railway = world.railways[islandId];
  const track = railway === undefined ? '' : allTrackTiles(railway).map((trackTile) => tileKey(trackTile.tile)).join(';');
  const stations = railway === undefined ? '' : Object.values(railway.stations).map((station) => tileKey(station.tile)).join(';');
  const placeTiles = places.filter((place) => place.islandId === islandId).map((place) => `${place.id}@${tileKey(place.tile)}`).join(';');
  return `${world.roads.revision}|${placeTiles}|${track}|${stations}`;
}

/** One tick's view: the places, and cached grids and reaches for their islands. */
export class CartView {
  readonly world: TravelWorld;
  readonly places: readonly CartPlace[];
  readonly placeById: ReadonlyMap<string, CartPlace>;
  readonly hubs: readonly CartPlace[];
  private readonly cache: CartReachCache;
  private readonly keyByIsland = new Map<IslandId, string>();

  constructor(cache: CartReachCache, world: TravelWorld, places: readonly CartPlace[]) {
    this.cache = cache;
    this.world = world;
    this.places = places;
    this.placeById = new Map(places.map((place) => [place.id, place]));
    this.hubs = places.filter(isHub);
  }

  get settings(): RoadSettings {
    return this.cache.settings;
  }

  networkKey(islandId: IslandId): string {
    const known = this.keyByIsland.get(islandId);
    if (known !== undefined) {
      return known;
    }
    const key = networkKeyOf(this.world, this.places, islandId);
    this.keyByIsland.set(islandId, key);
    return key;
  }

  grid(islandId: IslandId): TravelGrid {
    return this.cache.entryFor(this.world, islandId, this.networkKey(islandId)).grid;
  }

  /** Everywhere the hub's carts reach within the cart range. */
  reachFrom(hub: CartPlace): TravelReach {
    const entry = this.cache.entryFor(this.world, hub.islandId, this.networkKey(hub.islandId));
    const remembered = entry.reachByHubId.get(hub.id);
    if (remembered !== undefined) {
      return remembered;
    }
    const reach = travelReachFrom(entry.grid, hub.tile, this.settings.carts.pace, this.settings.carts.rangeSeconds);
    entry.reachByHubId.set(hub.id, reach);
    return reach;
  }

  /** Everywhere on the island the hub's carts can get to, however long it takes (see longHaul). */
  longReachFrom(hub: CartPlace): TravelReach {
    const entry = this.cache.entryFor(this.world, hub.islandId, this.networkKey(hub.islandId));
    const remembered = entry.longReachByHubId.get(hub.id);
    if (remembered !== undefined) {
      return remembered;
    }
    const reach = travelReachFrom(entry.grid, hub.tile, this.settings.carts.pace, Number.POSITIVE_INFINITY);
    entry.longReachByHubId.set(hub.id, reach);
    return reach;
  }

  /** One-way cart time from the hub to the place with no range limit, or null if there is no way at all. */
  longTripSeconds(hub: CartPlace, place: CartPlace): number | null {
    return hub.islandId === place.islandId ? secondsTo(this.longReachFrom(hub), place.tile) : null;
  }

  /** One-way cart time from the hub to the place, or null if beyond the cart range. */
  tripSeconds(hub: CartPlace, place: CartPlace): number | null {
    return hub.islandId === place.islandId ? secondsTo(this.reachFrom(hub), place.tile) : null;
  }
}
