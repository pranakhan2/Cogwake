// What makes drawing track different from drawing a road, for the route
// drawing tool: how to ask the router, how to plan a route the game
// suggests, what to ring on the map, how to show the ghost and how to lay it.

import type { RouteRequest, RouteStop, TileCoordinate } from '../../../simulation';
import type { TransportCommandResult } from '../../transportWorld';
import type { RouteNote, RouteStage, RouteToolKind, TransportPreview } from './transportTools';

/** A route ready to show: the rules' plan with what it snaps onto and why it stops short. */
export interface OfferedRoute<Plan> {
  readonly plan: Plan;
  readonly routeTiles: readonly TileCoordinate[];
  readonly stop: RouteStop | null;
  readonly notes: readonly RouteNote[];
  /** Tiles of new track or road the route would lay. */
  readonly lengthTiles: number;
  readonly isBuildable: boolean;
}

/** Everything a route preview says besides the plan itself. */
export interface RoutePreviewFields {
  readonly stage: RouteStage;
  readonly start: TileCoordinate;
  readonly finger: TileCoordinate | null;
  readonly willBuild: boolean;
}

export interface RouteRules<Plan> {
  readonly tool: RouteToolKind;
  /** The router's answer for a drag or a pair of taps. */
  route(request: RouteRequest): OfferedRoute<Plan>;
  /** A route the game suggests, planned exactly as drawn. */
  planDrawn(drawnTiles: readonly TileCoordinate[]): OfferedRoute<Plan>;
  /** Good places to put a finger down, ringed while the tool is in use. */
  startingPoints(): TileCoordinate[];
  previewOf(fields: RoutePreviewFields, route: OfferedRoute<Plan> | null): TransportPreview;
  /** Draws the route's ghost, its slope chevrons and where it stops. */
  show(route: OfferedRoute<Plan>): void;
  clear(): void;
  lay(routeTiles: readonly TileCoordinate[]): TransportCommandResult;
  dispose(): void;
}
