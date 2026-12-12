// What planning a circuit produces, for the preview and for laying it: the
// whole circuit that will be built (including the way back the game found,
// flagged as such), the travel direction of every piece for the arrows,
// length, cost, climbs, bridges, the time round it, and either "buildable"
// or typed reasons it cannot be built, each naming the tile at fault.

import type { ResourceAmounts } from '../../game-data';
import type { IslandId } from '../entityIds';
import type { TrackRefusal, BridgeSpan } from '../railway/trackPlan';
import type { TileEdge } from '../railway/tileSteps';
import type { RouteStop, RouteStopReason } from '../routing/routeTypes';
import type { TileCoordinate } from '../world/worldState';

/** The island's first loop, or a side loop leaving and rejoining existing track. */
export type CircuitKind = 'firstLoop' | 'sideLoop';

export interface PlannedPiece {
  readonly tile: TileCoordinate;
  readonly railLevel: number;
  readonly isBridge: boolean;
  readonly hasLevelCrossing: boolean;
  /** The edge trains come in by and the edge they leave by: the arrow runs from one to the other. */
  readonly entryEdge: TileEdge;
  readonly exitEdge: TileEdge;
  /** Part of the way back the game found, rather than of the leg the player drew. */
  readonly isReturnLeg: boolean;
}

/** The hand-drawn railway's tile rules that still apply to circuits. */
type TileRuleRefusal = Extract<
  TrackRefusal,
  {
    reason:
      | 'dragTooShort'
      | 'offTheIsland'
      | 'tooSteep'
      | 'throughBuilding'
      | 'tileReserved'
      | 'crossesTrack'
      | 'crossesItself'
      | 'roadCrossingNotSquare'
      | 'bridgeTooLong'
      | 'bridgeNotStraight'
      | 'bridgeNotLevel'
      | 'bridgeHasNoFarBank'
      | 'cannotAfford';
  }
>;

export type CircuitRefusal =
  | TileRuleRefusal
  | { readonly reason: 'notACircuit'; readonly tile: TileCoordinate } // The route does not close on itself or on track.
  | { readonly reason: 'firstLoopAlreadyLaid'; readonly tile: TileCoordinate } // New track on this island is a side loop.
  | { readonly reason: 'junctionNotAllowedHere'; readonly tile: TileCoordinate } // Junctions go on plain straight track, square to the side, clear of stations.
  | { readonly reason: 'circuitTooShort'; readonly tile: TileCoordinate; readonly lengthTiles: number; readonly shortestTiles: number }
  | { readonly reason: 'trainsWouldNotFit'; readonly tile: TileCoordinate } // A shorter circuit would leave too little room for the trains.
  | { readonly reason: 'wouldBreakNetwork'; readonly tile: TileCoordinate }; // A safeguard: the network would lose its circuits.

export type CircuitRefusalReason = CircuitRefusal['reason'];

export interface CircuitPlan {
  readonly islandId: IslandId | null;
  readonly kind: CircuitKind | null;
  /**
   * The circuit's route in travel order. A side loop runs from the tile it
   * leaves to the tile it rejoins (both existing track); the first loop
   * lists its tiles once round. Hand it back to layCircuit to confirm.
   */
  readonly routeTiles: readonly TileCoordinate[];
  /** The new pieces in travel order (in laying order too, from where the circuit leaves the track). */
  readonly pieces: readonly PlannedPiece[];
  readonly leavesFrom: TileCoordinate | null;
  readonly rejoinsAt: TileCoordinate | null;
  readonly lengthTiles: number;
  readonly cost: ResourceAmounts;
  readonly steepestClimbLevels: number;
  readonly slopeCount: number;
  readonly bridges: readonly BridgeSpan[];
  /** Seconds a reference train takes round the shortest circuit through the new track; null if not buildable. */
  readonly secondsRound: number | null;
  /** Every reason found, in route order; empty when buildable. The first is the one to show. */
  readonly refusals: readonly CircuitRefusal[];
  readonly isBuildable: boolean;
}

/** Why a circuit route is not the one the player aimed for (see docs/LOOP_RAILWAY.md for wording). */
export type CircuitStopReason =
  | RouteStopReason
  | 'noWayBack' // No legal way back to the track (or to the start) from where the drawn leg ends.
  | 'circuitTooShort' // The circuit found is shorter than allowed.
  | 'startOnTrack' // A side loop must start on (or beside) the track.
  | 'trainsWouldNotFit' // It would make a circuit too short for the island's trains.
  | 'cannotAffordCircuit'; // The island cannot pay for the whole circuit.

export interface CircuitStop extends Omit<RouteStop, 'reason'> {
  readonly reason: CircuitStopReason;
}

export interface CircuitRoute {
  /** The whole circuit offered: buildable unless nothing at all can be built. */
  readonly plan: CircuitPlan;
  /** True when the circuit goes where the player aimed and the island can pay for it. */
  readonly reachesTarget: boolean;
  readonly stop: CircuitStop | null;
  /** What the island lacks to pay for the whole circuit; null when it can pay (or nothing was asked). */
  readonly shortfall: ResourceAmounts | null;
  /** When it cannot pay: a smaller whole circuit, from the same start, that it can; null if there is none. */
  readonly affordableAlternative: CircuitPlan | null;
}
