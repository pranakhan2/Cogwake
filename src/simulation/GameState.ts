// The entire world as plain, serialisable data: no classes, no functions, no
// cycles. Entities refer to one another by id. Saving is JSON.stringify.
//
// The concept types live beside the code that works on them and are
// re-exported here, so the rest of the game can import everything from
// this one file.

import type { Building } from './economy/buildingState';
import type { BuildingId, IslandId, SeaRouteId, WorkerId, WorksId } from './entityIds';
import type { NaturalResources } from './naturalResources/naturalResourceState';
import type { Worker } from './population/workerState';
import type { ProgressionState } from './progression/progressionState';
import type { LoopRailway } from './loopRailway/loopRailwayState';
import type { CartFleet } from './roads/cartState';
import type { RoadNetwork } from './roads/roadState';
import type { SeaRoute } from './shipping/seaRouteState';
import type { Statistics } from './statistics';
import type { HeightField } from './terrain/heightField';
import type { Waterway } from './terrain/waterways';
import type { Works } from './works/worksState';
import type { Island, TileMap } from './world/worldState';

export type * from './economy/buildingState';
export type * from './entityIds';
export type * from './naturalResources/naturalResourceState';
export type * from './population/workerState';
export type * from './progression/progressionState';
export type * from './loopRailway/loopRailwayState';
export type * from './roads/cartState';
export type * from './roads/roadState';
export type * from './shipping/seaRouteState';
export type * from './statistics';
export type * from './terrain/heightField';
export type { Waterway } from './terrain/waterways';
export type * from './works/worksState';
export type * from './world/worldState';

export interface GameState {
  /** The seed the world was generated from. */
  readonly seed: number;
  /** Ticks run since the game began. */
  tick: number;
  /** The number in the next id `issueEntityId` hands out. */
  nextEntityNumber: number;
  /**
   * State of the seeded random number generator that systems may draw from
   * during play (see world/SeededRandom). Never use Math.random.
   */
  randomState: number;
  readonly map: TileMap;
  /** The height level of every tile, generated with the map; the 3D world draws the same levels. */
  readonly heights: HeightField;
  /** The river or inlet carved into each island at generation (their tiles are ocean on the map). */
  readonly waterways: readonly Waterway[];
  readonly islands: Record<IslandId, Island>;
  readonly buildings: Record<BuildingId, Building>;
  readonly workers: Record<WorkerId, Worker>;
  /**
   * Each island's one railway of one-way circuits (docs/LOOP_RAILWAY.md):
   * its track, stations and trains. An island where no track was ever
   * drawn has none.
   */
  readonly railways: Record<IslandId, LoopRailway>;
  /** Every road tile on the map. */
  readonly roads: RoadNetwork;
  /** The hand carts of every storehouse and station. */
  readonly carts: CartFleet;
  /** Track, roads and stations paid for and still being built. */
  readonly works: Record<WorksId, Works>;
  readonly seaRoutes: Record<SeaRouteId, SeaRoute>;
  /** What the forest, rock, ore and fertile soil still hold, and what each producer drawing on them measures. */
  readonly naturalResources: NaturalResources;
  readonly progression: ProgressionState;
  readonly statistics: Statistics;
}
