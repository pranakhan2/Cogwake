// GameState types for works: building jobs for track, roads and stations
// (GAME_DESIGN.md section 8, "Built over time").
//
// Confirming a circuit of track, a road or a station pays its whole cost and
// opens works. The works hold the job cut into steps (one tile, or a bridge
// with its far bank, or one station), and are raised like a construction
// site: the island's company crew works on them, and jobless workers join
// their crew as builders. A road step goes into the world the moment it is
// finished; a circuit is kept apart by the railway as an unfinished circuit
// and joins the network when its last step is, since half a circuit is a
// dead end (docs/LOOP_RAILWAY.md). Every tile of a step not yet finished is
// reserved: nothing else may be built there meanwhile.
//
// New track or road may be drawn on from works still being built: it is
// planned on the world as it will be once every works is finished (see
// plannedWorld). A road that joins or crosses unfinished works is queued
// behind them: it waits, unbuilt, until they are finished, and is cancelled
// (refunded in full) if they are cancelled. A circuit drawn from one still
// being built waits for it inside the railway, and goes if it goes.

import type { ResourceAmounts } from '../../game-data';
import type { IslandId, WorkerId, WorksId } from '../entityIds';
import type { CircuitWorksId } from '../loopRailway/loopRailwayState';
import type { TileCoordinate } from '../world/worldState';

export type WorksKind = 'track' | 'road' | 'station';

export interface WorksStep {
  /** The tiles this step builds (for a station, its one tile). Reserved until the step is finished. */
  readonly tiles: readonly TileCoordinate[];
  /** What to hand to layRoad when a road step is finished: the step's tiles joined to work already built. */
  readonly routeTiles: readonly TileCoordinate[];
  /** Building work the step needs, in builder-seconds. */
  readonly workRequiredSeconds: number;
  /** What the step cost; given back if the works are cancelled before it is built. */
  readonly cost: ResourceAmounts;
  /** Tiles of this step that are side-loop track or bridge track, for the "reach farther" milestone. */
  readonly branchOrBridgeTiles: number;
}

export interface Works {
  readonly id: WorksId;
  readonly kind: WorksKind;
  readonly islandId: IslandId;
  /** The island whose storehouses paid, and receive any refund. */
  readonly paidByIslandId: IslandId;
  /** For track: the railway's unfinished circuit these works build. */
  readonly circuitId?: CircuitWorksId;
  /** Steps not yet finished, in building order; the first is under way. */
  remainingSteps: WorksStep[];
  stepsFinished: number;
  /** Work done on the first remaining step, in builder-seconds. */
  workDoneOnStepSeconds: number;
  /** Workers whose temporary workplace these works are, whether or not they are on site now. */
  builderWorkerIds: WorkerId[];
  /**
   * Works these are queued behind: they wait while any of them is still
   * open, and are cancelled with them. Absent in saves from before queuing.
   */
  readonly waitsForWorksIds?: readonly WorksId[];
}
