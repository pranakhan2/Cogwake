// Identifiers by which entities in the GameState refer to each other, and
// how new ones are issued. Ids are strings such as "building-12" so that
// saved games stay readable.

import type { GameState } from './GameState';

/** Islands are named after their role ("island-home"), as the slice has one of each. */
export type IslandId = string;
export type BuildingId = string;
export type WorkerId = string;
export type TrackSegmentId = string;
export type TrainLineId = string;
export type SeaRouteId = string;

export type EntityCategory = 'island' | 'building' | 'worker' | 'trackSegment' | 'trainLine' | 'seaRoute';

/** Returns a new id never used before in this game, and records that it is used. */
export function issueEntityId(state: GameState, category: EntityCategory): string {
  const entityNumber = state.nextEntityNumber;
  state.nextEntityNumber += 1;
  return `${category}-${entityNumber}`;
}
