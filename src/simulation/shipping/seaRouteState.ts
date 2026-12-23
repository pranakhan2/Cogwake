// GameState types for sea routes and their ships (GAME_DESIGN.md section 8,
// "Ships"). A sea route joins two harbours on different islands; its one
// ship sails back and forth carrying the goods the player chose. A route
// between two airship docks is the same thing in the air, with an airship for
// its ship: which it is follows from the docks it joins (see vessels.ts), so
// "harbour" below means either kind of dock.

import type { ResourceAmounts, ResourceKind } from '../../game-data';
import type { BuildingId, SeaRouteId } from '../entityIds';
import type { TileCoordinate, WorldPosition } from '../world/worldState';

/**
 * The two directions of a sea route. Outbound runs from the harbour the
 * player dragged from (the origin) to the other (the destination).
 */
export type SeaRouteDirection = 'outbound' | 'return';

export interface Ship {
  /** How far along the water path the ship is, in tiles, measured from its origin end. */
  distanceAlongPathTiles: number;
  travelDirection: SeaRouteDirection;
  /** Set while the ship is docked loading and unloading; null while at sea. */
  dockedAt: { readonly harbourId: BuildingId; secondsUntilDeparture: number } | null;
  /** Everything in the hold is bound for the harbour the ship is sailing towards. */
  cargo: ResourceAmounts;
  /** Set on a trip out and back that burns a quickening fuel (see vesselFuel), from setting out until home again. */
  burnsFuel?: true;
  /** Map position as of the latest tick, derived from `distanceAlongPathTiles`. */
  position: WorldPosition;
  /** Map position one tick earlier, for smooth drawing between ticks. */
  previousPosition: WorldPosition;
}

export interface SeaRoute {
  readonly id: SeaRouteId;
  readonly originHarbourId: BuildingId;
  readonly destinationHarbourId: BuildingId;
  /**
   * By sea, ocean tiles from the one beside the origin harbour to the one
   * beside the destination harbour inclusive; consecutive tiles are neighbours.
   * By air, evenly spaced points about a tile apart on the straight line from
   * dock to dock, which need not fall on tile centres (see airPath.ts).
   */
  readonly waterPath: readonly TileCoordinate[];
  /** Which goods the ship loads when leaving in each direction, chosen by the player. */
  manifests: Record<SeaRouteDirection, ResourceKind[]>;
  ship: Ship;
}
