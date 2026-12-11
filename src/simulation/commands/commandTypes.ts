// Every player action as a command, the typed reasons a command can be
// refused, and the result a command returns. The interface and presentation
// change the world only by submitting these to the Simulation.

import type { BuildingKind, ResourceAmounts, ResourceKind } from '../../game-data';
import type { BuildingId, SeaRouteId, TrainLineId } from '../entityIds';
import type { SeaRouteDirection } from '../transport/transportState';
import type { TileCoordinate } from '../world/worldState';

/** Build `buildingKind` on `tile`, paying its construction cost (see economy/constructionPayment). */
export interface PlaceBuildingCommand {
  readonly kind: 'placeBuilding';
  readonly buildingKind: BuildingKind;
  readonly tile: TileCoordinate;
}

/**
 * Remove a building. Its construction cost and stored goods go back into the
 * island's other storehouses, as far as they fit.
 */
export interface DemolishBuildingCommand {
  readonly kind: 'demolishBuilding';
  readonly buildingId: BuildingId;
}

/**
 * The player dragged from one station to another. If `fromStationId` is the
 * first or last stop of an existing line and `toStationId` is on no line yet,
 * that line is extended to it; otherwise a new line with its own train is
 * created. Track is routed automatically over land. Succeeds with the id of
 * the created or extended train line.
 */
export interface ConnectStationsCommand {
  readonly kind: 'connectStations';
  readonly fromStationId: BuildingId;
  readonly toStationId: BuildingId;
}

/**
 * Removes the line, its track and its train. Cargo aboard goes into the
 * island's storehouses as far as it fits; passengers are set down idle at the
 * nearest stop.
 */
export interface RemoveTrainLineCommand {
  readonly kind: 'removeTrainLine';
  readonly trainLineId: TrainLineId;
}

/**
 * The player dragged from one harbour to another. Creates a sea route with
 * one ship; the harbour dragged from is the origin. Succeeds with the sea route's id.
 */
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
  | ConnectStationsCommand
  | RemoveTrainLineCommand
  | CreateSeaRouteCommand
  | RemoveSeaRouteCommand
  | SetSeaRouteManifestCommand;

export type CommandKind = Command['kind'];

/** Why a command was refused, in words the interface can turn into a message for the player. */
export type RefusalReason =
  // Placing buildings
  | 'buildingLocked' // A milestone has not unlocked this building yet.
  | 'tileOutsideMap'
  | 'terrainNotAllowed' // This building cannot stand on this terrain.
  | 'tileOccupied' // Another building stands here.
  | 'tileHasTrack' // Track runs across this tile.
  | 'requiredTerrainNotNearby' // e.g. a lumber camp must be on or next to forest.
  | 'mustTouchOcean' // Harbours need open ocean along one edge.
  | 'cannotAfford' // The island's storehouses lack resources; see missingResources.
  // Demolishing
  | 'buildingNotFound'
  | 'stationServesTrainLine' // Remove the train line first.
  | 'harbourServesSeaRoute' // Remove the sea route first.
  | 'lastStorehouseOnIsland' // An island must keep at least one depot or harbour.
  // Train lines
  | 'notAStation'
  | 'sameStation'
  | 'stationsOnDifferentIslands'
  | 'stationAlreadyOnLine' // Both stations are already stops of that line.
  | 'stillUnderConstruction' // A station or harbour that is still a construction site cannot be linked yet.
  | 'noTrackRoute' // No land route for track between the stations.
  | 'trainLineNotFound'
  // Sea routes
  | 'notAHarbour'
  | 'harboursOnSameIsland'
  | 'seaRouteAlreadyExists' // These two harbours are already linked.
  | 'noSeaPath' // No ocean path between the harbours.
  | 'seaRouteNotFound'
  // Development
  | 'notYetImplemented';

export type Refusal =
  | { readonly reason: Exclude<RefusalReason, 'cannotAfford'> }
  | {
      readonly reason: 'cannotAfford';
      /** How much more of each resource the island needs. */
      readonly missingResources: ResourceAmounts;
    };

export type CommandResult =
  | {
      readonly succeeded: true;
      /** The id of the building, train line or sea route created or extended; null otherwise. */
      readonly createdId: string | null;
    }
  | { readonly succeeded: false; readonly refusal: Refusal };

export function succeeded(createdId: string | null = null): CommandResult {
  return { succeeded: true, createdId };
}

export function refusedWith(refusal: Refusal): CommandResult {
  return { succeeded: false, refusal };
}

export function refused(reason: Exclude<RefusalReason, 'cannotAfford'>): CommandResult {
  return refusedWith({ reason });
}
