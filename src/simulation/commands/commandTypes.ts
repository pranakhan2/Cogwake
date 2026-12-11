// Every player action as a command, the typed reasons a command can be
// refused, and the result a command returns. The interface and presentation
// change the world only by submitting these to the Simulation.
//
// Every command that builds something has a pure preview with the same
// rules (see works/worksPreviews and commands/railwayPreviews), so the
// interface can show the cost and the reason for a refusal before the player
// commits. Track, roads and stations are paid for at once and built over time
// as works; trains are bought and refitted at once.

import type { BuildingKind, ResourceAmounts, ResourceKind, WagonKind } from '../../game-data';
import type { BuildingId, IslandId, SeaRouteId, WorksId } from '../entityIds';
import type { Circulation } from '../railway/loopCirculation';
import type { RailwayStationId, TrainId, TrainOverrides } from '../railway/railwayState';
import type { TrackRefusal } from '../railway/trackPlan';
import type { TrackRemovalRefusal } from '../railway/trackRemoval';
import type { TrainPurchaseRefusal } from '../railway/trainPurchase';
import type { RoadRefusal } from '../roads/roadPlan';
import type { SeaRouteDirection } from '../shipping/seaRouteState';
import type { StationPlacementRefusal } from '../works/worksPreviews';
import type { TileCoordinate } from '../world/worldState';

/** Build `buildingKind` on `tile`, paying its construction cost (see economy/constructionPayment). */
export interface PlaceBuildingCommand {
  readonly kind: 'placeBuilding';
  readonly buildingKind: BuildingKind;
  readonly tile: TileCoordinate;
}

/** Remove a building. Its construction cost and stored goods go back into the island's other storehouses, as far as they fit. */
export interface DemolishBuildingCommand {
  readonly kind: 'demolishBuilding';
  readonly buildingId: BuildingId;
}

/** Lay the track the player drew (the tiles of the drag, in order) as works. Succeeds with the works' id. */
export interface LayTrackCommand {
  readonly kind: 'layTrack';
  readonly drawnTiles: readonly TileCoordinate[];
}

/** Remove the stretch of finished track dragged over; most of its cost comes back at once. */
export interface RemoveTrackCommand {
  readonly kind: 'removeTrack';
  readonly drawnTiles: readonly TileCoordinate[];
}

/** Put a station on a straight tile of finished track, as works. Succeeds with the works' id. */
export interface PlaceStationCommand {
  readonly kind: 'placeStation';
  readonly tile: TileCoordinate;
}

/** Remove a station: its cost and the goods on its platform go back into island storage, as far as they fit. */
export interface RemoveStationCommand {
  readonly kind: 'removeStation';
  readonly stationId: RailwayStationId;
}

/** Buy a train with these wagons for the island's railway, set down near `nearTile` if there is room. Succeeds with the train's id. */
export interface BuyTrainCommand {
  readonly kind: 'buyTrain';
  readonly islandId: IslandId;
  readonly wagons: readonly WagonKind[];
  readonly nearTile: TileCoordinate | null;
}

/** Take a train off its railway for a refund; goods aboard go into island storage, passengers are set down. */
export interface RemoveTrainCommand {
  readonly kind: 'removeTrain';
  readonly trainId: TrainId;
}

/** Change a train's wagons: new ones are paid for, dropped ones refunded. The train is set down afresh near where it was. */
export interface SetTrainWagonsCommand {
  readonly kind: 'setTrainWagons';
  readonly trainId: TrainId;
  readonly wagons: readonly WagonKind[];
}

/** Replace a train's overrides: stations to skip, whether it serves branches, its service and per-station cargo orders. */
export interface SetTrainOverridesCommand {
  readonly kind: 'setTrainOverrides';
  readonly trainId: TrainId;
  readonly overrides: TrainOverrides;
}

/** Choose which way trains run round the island's loop. */
export interface SetLoopDirectionCommand {
  readonly kind: 'setLoopDirection';
  readonly islandId: IslandId;
  readonly circulation: Circulation;
}

/** Lay the road the player drew as works. Succeeds with the works' id. */
export interface LayRoadCommand {
  readonly kind: 'layRoad';
  readonly drawnTiles: readonly TileCoordinate[];
}

/** Remove the road dragged over (a bridge goes whole); most of its cost comes back at once. */
export interface RemoveRoadCommand {
  readonly kind: 'removeRoad';
  readonly drawnTiles: readonly TileCoordinate[];
}

/** Stop works: every step not yet built is refunded in full; what is built stays. */
export interface CancelWorksCommand {
  readonly kind: 'cancelWorks';
  readonly worksId: WorksId;
}

/** The player dragged from one harbour to another. Creates a sea route with one ship; succeeds with its id. */
export interface CreateSeaRouteCommand {
  readonly kind: 'createSeaRoute';
  readonly originHarbourId: BuildingId;
  readonly destinationHarbourId: BuildingId;
}

/** Removes the route and its ship. Cargo aboard is lost. */
export interface RemoveSeaRouteCommand {
  readonly kind: 'removeSeaRoute';
  readonly seaRouteId: SeaRouteId;
}

/** Chooses which goods the ship loads when leaving in `direction`. Replaces the previous choice. */
export interface SetSeaRouteManifestCommand {
  readonly kind: 'setSeaRouteManifest';
  readonly seaRouteId: SeaRouteId;
  readonly direction: SeaRouteDirection;
  readonly resources: readonly ResourceKind[];
}

export type Command =
  | PlaceBuildingCommand
  | DemolishBuildingCommand
  | LayTrackCommand
  | RemoveTrackCommand
  | PlaceStationCommand
  | RemoveStationCommand
  | BuyTrainCommand
  | RemoveTrainCommand
  | SetTrainWagonsCommand
  | SetTrainOverridesCommand
  | SetLoopDirectionCommand
  | LayRoadCommand
  | RemoveRoadCommand
  | CancelWorksCommand
  | CreateSeaRouteCommand
  | RemoveSeaRouteCommand
  | SetSeaRouteManifestCommand;

export type CommandKind = Command['kind'];

/** Why a command was refused without further detail, in words the interface can turn into a message. */
export type SimpleRefusalReason =
  // Placing buildings
  | 'buildingLocked' // A milestone has not unlocked this building yet.
  | 'tileOutsideMap'
  | 'terrainNotAllowed' // This building cannot stand on this terrain.
  | 'tileOccupied' // Another building stands here.
  | 'tileHasTrack' // Track runs across this tile.
  | 'tileHasRoad' // A road runs across this tile.
  | 'tileReserved' // Track, a road or a station is being built here.
  | 'requiredTerrainNotNearby' // e.g. a lumber camp must be on or next to forest.
  | 'mustTouchOcean' // Harbours need open ocean along one edge.
  // Demolishing
  | 'buildingNotFound'
  | 'harbourServesSeaRoute' // Remove the sea route first.
  | 'lastStorehouseOnIsland' // An island must keep at least one depot or harbour.
  // Railway and roads
  | 'noRailwayOnIsland'
  | 'stationNotFound'
  | 'trainNotFound'
  | 'notALoop' // Only a closed loop has a direction to choose.
  | 'noRoadHere'
  | 'worksNotFound'
  // Sea routes
  | 'notAHarbour'
  | 'harboursOnSameIsland'
  | 'stillUnderConstruction' // A harbour that is still a construction site cannot be linked yet.
  | 'seaRouteAlreadyExists' // These two harbours are already linked.
  | 'noSeaPath' // No ocean path between the harbours.
  | 'seaRouteNotFound';

/** Every refusal reason, including those that carry details. */
export type RefusalReason = Refusal['reason'];

export type Refusal =
  | { readonly reason: SimpleRefusalReason }
  /** The island's storehouses lack resources. */
  | { readonly reason: 'cannotAfford'; readonly missingResources: ResourceAmounts }
  /** The drawn track breaks a track rule; the railway's reason names the tile at fault. */
  | { readonly reason: 'trackNotBuildable'; readonly trackRefusal: TrackRefusal }
  | { readonly reason: 'trackNotRemovable'; readonly removalRefusal: TrackRemovalRefusal }
  | { readonly reason: 'roadNotBuildable'; readonly roadRefusal: RoadRefusal }
  | { readonly reason: 'stationNotPlaceable'; readonly stationRefusal: StationPlacementRefusal }
  | { readonly reason: 'trainNotBought'; readonly purchaseRefusal: TrainPurchaseRefusal };

export type CommandResult =
  | {
      readonly succeeded: true;
      /** The id of the building, works, train or sea route created; null otherwise. */
      readonly createdId: string | null;
    }
  | { readonly succeeded: false; readonly refusal: Refusal };

export function succeeded(createdId: string | null = null): CommandResult {
  return { succeeded: true, createdId };
}

export function refusedWith(refusal: Refusal): CommandResult {
  return { succeeded: false, refusal };
}

export function refused(reason: SimpleRefusalReason): CommandResult {
  return refusedWith({ reason });
}
