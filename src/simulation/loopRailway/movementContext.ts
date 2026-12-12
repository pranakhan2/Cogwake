// What every step of a loop railway tick shares: the railway and settings,
// the route tables, which train holds each tile, which train is first in
// line at each junction, the clock and the events being reported.

import type { LoopRailwaySettings } from '../../game-data/loopRailway';
import type { LoopRailwayEvent } from './loopRailwayEvents';
import type { LoopRailway, LoopTrainId } from './loopRailwayState';
import type { RouteTables } from './routeTables';
import type { TrackHolding } from './trackHolding';

export interface MovementContext {
  readonly railway: LoopRailway;
  readonly settings: LoopRailwaySettings;
  readonly tables: RouteTables;
  readonly holding: TrackHolding;
  /** The train waiting longest for each junction (by network index); only it may take a run from there. */
  readonly firstInLineAt: ReadonlyMap<number, LoopTrainId>;
  readonly tick: number;
  readonly seconds: number;
  readonly events: LoopRailwayEvent[];
}
