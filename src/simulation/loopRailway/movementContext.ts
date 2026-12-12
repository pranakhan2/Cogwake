// What every step of a loop railway tick shares: the railway and settings,
// the route tables, which train holds each tile, the clock and the events
// being reported.

import type { LoopRailwaySettings } from '../../game-data/loopRailway';
import type { LoopRailwayEvent } from './loopRailwayEvents';
import type { LoopRailway } from './loopRailwayState';
import type { RouteTables } from './routeTables';
import type { TrackHolding } from './trackHolding';

export interface MovementContext {
  readonly railway: LoopRailway;
  readonly settings: LoopRailwaySettings;
  readonly tables: RouteTables;
  readonly holding: TrackHolding;
  readonly tick: number;
  readonly seconds: number;
  readonly events: LoopRailwayEvent[];
}
