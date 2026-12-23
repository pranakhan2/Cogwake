// Every player action as a command, the typed reasons a command can be
// refused, and the result a command returns. The interface and presentation
// change the world only by submitting these to the Simulation.
//
// Every command that builds something has a pure preview with the same
// rules (see works/worksPreviews and commands/railwayPreviews), so the
// interface can show the cost and the reason for a refusal before the player
// commits. Track (a hand-drawn stretch at a time), roads and stations are paid for at once
// and built over time as works; trains are bought and refitted at once.
// Trains take no orders: they route themselves by supply and demand.

import type { BuildingKind, ResourceAmounts, ResourceKind, WagonKind } from '../../game-data';
import type { BuildingId, IslandId, SeaRouteId, WorksId } from '../entityIds';
import type { LoopStationId, LoopTrainId, LoopTrainPurchaseRefusal, LoopTrainRefitRefusal, StretchRefusal } from '../loopRailway';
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

/** Remove a building. Its whole construction cost and stored goods go back into the island's other storehouses. */
export interface DemolishBuildingCommand {
  readonly kind: 'demolishBuilding';
  readonly buildingId: BuildingId;
}

/** Rebuild a finished building in place as the better kind made from it, for the difference in cost. Nobody moves out. */
export interface RebuildBuildingCommand {
  readonly kind: 'rebuildBuilding';
  readonly buildingId: BuildingId;
  readonly buildingKind: BuildingKind;
}

/**
 * Lay a hand-drawn stretch of track as works: the line the router offered
 * while the player drew (StretchPlan.lineTiles), handed back unchanged. It
 * is dormant until its line is closed. Succeeds with the works' id.
 */
export interface LayStretchCommand {
  readonly kind: 'layStretch';
  readonly lineTiles: readonly TileCoordinate[];
}

/**
 * Take up the track through the tile: a dormant line whole, or a stretch
 * in service from junction to junction, leaving whatever it cuts off
 * dormant; its whole cost comes back at once.
 */
export interface RemoveTrackCommand {
  readonly kind: 'removeTrack';
  readonly tile: TileCoordinate;
}

/** Put a station on plain straight track, clear of junctions, as works (closed until dormant track wakes). Succeeds with the works' id. */
export interface PlaceStationCommand {
  readonly kind: 'placeStation';
  readonly tile: TileCoordinate;
}

/** Remove a station: its whole cost and the goods on its platform go back into island storage. */
export interface RemoveStationCommand {
  readonly kind: 'removeStation';
  readonly stationId: LoopStationId;
}

/**
 * Buy a train with these wagons for the island's railway, set down near
 * `nearTile`, or at the first gap if there is no clear place. Succeeds with
 * the train's id.
 */
export interface BuyTrainCommand {
  readonly kind: 'buyTrain';
  readonly islandId: IslandId;
  readonly wagons: readonly WagonKind[];
  readonly nearTile: TileCoordinate | null;
}

/** Take a train off its railway for a full refund; goods aboard go into island storage, passengers are set down. */
export interface RemoveTrainCommand {
  readonly kind: 'removeTrain';
  readonly trainId: LoopTrainId;
}

/** Change a train's wagons: new ones are paid for, dropped ones refunded. A longer train is set down afresh near where it was. */
export interface SetTrainWagonsCommand {
  readonly kind: 'setTrainWagons';
  readonly trainId: LoopTrainId;
  readonly wagons: readonly WagonKind[];
}

/** Swap a train's engine for a steel locomotive, which pulls more wagons and climbs better. Removing the train gives the steel back. */
export interface FitSteelLocomotiveCommand {
  readonly kind: 'fitSteelLocomotive';
  readonly trainId: LoopTrainId;
}

/** Lay the road the player drew as works. Succeeds with the works' id. */
export interface LayRoadCommand {
  readonly kind: 'layRoad';
  readonly drawnTiles: readonly TileCoordinate[];
}

/** Remove the road dragged over (a bridge goes whole); its whole cost comes back at once. */
export interface RemoveRoadCommand {
  readonly kind: 'removeRoad';
  readonly drawnTiles: readonly TileCoordinate[];
}

/** Stop works: every step not yet built is refunded in full; what is built stays. */
export interface CancelWorksCommand {
  readonly kind: 'cancelWorks';
  readonly worksId: WorksId;
}

/** The player dragged from one harbour (or airship dock) to another. Creates a route with one vessel, paid for by the origin's island; succeeds with its id. */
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
  | RebuildBuildingCommand
  | LayStretchCommand
  | RemoveTrackCommand
  | PlaceStationCommand
  | RemoveStationCommand
  | BuyTrainCommand
  | RemoveTrainCommand
  | SetTrainWagonsCommand
  | FitSteelLocomotiveCommand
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
  | 'islandHasOneAlready' // One landmark of a kind to an island.
  // Demolishing
  | 'buildingNotFound'
  | 'harbourServesSeaRoute' // Remove the sea route first.
  | 'lastStorehouseOnIsland' // An island must keep at least one depot or harbour.
  // Rebuilding
  | 'cannotBeRebuilt' // Not a finished building this kind is made from.
  | 'alreadyBeingRebuilt'
  // Railway and roads
  | 'noRailwayOnIsland'
  | 'noTrackHere'
  | 'stationNotFound'
  | 'trainNotFound'
  | 'alreadyASteelLocomotive'
  | 'noRoadHere'
  | 'worksNotFound'
  // Sea routes
  | 'notAHarbour' // Both ends must be docks for the same kind of vessel.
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
  /** The stretch breaks a track rule; the railway's reason names the tile at fault. */
  | { readonly reason: 'trackNotBuildable'; readonly trackRefusal: StretchRefusal }
  | { readonly reason: 'roadNotBuildable'; readonly roadRefusal: RoadRefusal }
  | { readonly reason: 'stationNotPlaceable'; readonly stationRefusal: StationPlacementRefusal }
  | { readonly reason: 'trainNotBought'; readonly purchaseRefusal: LoopTrainPurchaseRefusal }
  | { readonly reason: 'trainNotRefitted'; readonly refitRefusal: LoopTrainRefitRefusal };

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
