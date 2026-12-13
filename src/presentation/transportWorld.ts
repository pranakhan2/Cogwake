// Everything the 3D world draws of the land's heights, the railways, roads
// and hand carts, and every change the player can ask of them, passed in
// explicitly rather than read out of the GameState. The game supplies it
// through one adapter (gameStateTransport.ts); the development preview
// builds its own world straight from the rules modules.

import type { LoopRailwaySettings } from '../game-data/loopRailway';
import type { RoadSettings } from '../game-data/roads';
import type { ResourceAmounts } from '../game-data';
import type { IslandId, RemovalTarget, RouteRequest, TileCoordinate, TileMap } from '../simulation';
import type { LoopRailway, StretchPlan, StretchRoute } from '../simulation/loopRailway';
import type { CartFleet, RoadNetwork, RoadPlan, RoadRoute, RoadTile } from '../simulation/roads';
import type { HeightField } from '../simulation/terrain';

/** A tile of track not laid yet (being built, or in a plan), with the level its rails will lie at. */
export interface PlannedTrackTile {
  readonly tile: TileCoordinate;
  readonly railLevel: number;
  readonly isBridge: boolean;
  readonly hasLevelCrossing: boolean;
}

/** A stretch of track the builders are laying, as drawn and confirmed. */
export interface TrackWork {
  readonly islandId: IslandId;
  /** The stretch in the order it was drawn, joined to the track at either end (or round to its first tile). */
  readonly routeTiles: readonly TileCoordinate[];
  /** The stretch's tiles not built yet, with their rail levels. */
  readonly newTiles: readonly PlannedTrackTile[];
  /** How much of each tile's work is done, 0 to 1, keyed "column,row". Tiles not listed are not started. */
  readonly builtFractionByTileKey: Readonly<Record<string, number>>;
}

/** A stretch of road the builders are laying. */
export interface RoadWork {
  readonly routeTiles: readonly TileCoordinate[];
  readonly newTiles: readonly RoadTile[];
  readonly builtFractionByTileKey: Readonly<Record<string, number>>;
}

export interface TransportWorld {
  /** Ticks run so far; trains and carts are blended between the last two. */
  readonly tick: number;
  /** Must be the same map the GameState's buildings stand on (with its waterways carved). */
  readonly map: TileMap;
  readonly heights: HeightField;
  readonly railways: Readonly<Record<IslandId, LoopRailway>>;
  readonly roads: RoadNetwork;
  readonly carts: CartFleet;
  readonly trackWorks: readonly TrackWork[];
  readonly roadWorks: readonly RoadWork[];
  /** Tiles promised to building jobs (as "column,row"), which new track and roads may not take. */
  readonly reservedTileKeys: ReadonlySet<string>;
  /** Tiles with a building on them; the ground under each is levelled to its tile's height. */
  readonly buildingTiles: readonly TileCoordinate[];
  readonly railwaySettings: LoopRailwaySettings;
  readonly roadSettings: RoadSettings;
  /** What an island's storehouses hold, so plans can say when they cannot be afforded; null skips that check. */
  availableResourcesOn(islandId: IslandId): ResourceAmounts | null;
}

/** The result of asking for a change: done (with the id of what was made, if anything), or why not, in words the interface can show. */
export type TransportCommandResult = { readonly done: true; readonly createdId: string | null } | { readonly done: false; readonly reason: string };

/**
 * The changes drawing and picking on the map may ask for, each given the
 * tiles the player drew or picked. Each is checked again by the rules before
 * it is made; in the game, confirmed track and roads become works.
 */
export interface TransportCommands {
  /** Lays the stretch along the finger, as planned. */
  layStretch(plan: StretchPlan): TransportCommandResult;
  layRoad(drawnTiles: readonly TileCoordinate[]): TransportCommandResult;
  removeRoad(drawnTiles: readonly TileCoordinate[]): TransportCommandResult;
  placeStation(tile: TileCoordinate): TransportCommandResult;
  /** Calls off works under way, paying back what is not yet built (the Undo after a drag). */
  cancelWorks(worksId: string): TransportCommandResult;
  /** Takes away a building, station, train or stretch of track the Remove tool picked, giving back all it cost. */
  remove(target: RemovalTarget): TransportCommandResult;
}

/**
 * The game's route planning for the drawing tools: the router for a drag or
 * a pair of taps (for track, the stretch along the finger's own trail), and
 * the plan of a route drawn out in full. Both plan on the world as it will
 * be once open works finish, so the player can draw on from a stretch still
 * being built.
 */
export interface TransportPlanner {
  routeStretch(request: RouteRequest): StretchRoute;
  routeRoad(request: RouteRequest): RoadRoute;
  /** A stretch of track drawn out in full, planned exactly as drawn. */
  planStretch(drawnTiles: readonly TileCoordinate[]): StretchPlan;
  planRoad(drawnTiles: readonly TileCoordinate[]): RoadPlan;
}

export interface TransportSource {
  /** The transport world as it stands now. Called every frame, so it must be cheap. */
  world(): TransportWorld;
  readonly commands: TransportCommands;
  readonly planner: TransportPlanner;
}
