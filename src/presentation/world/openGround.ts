// What an island's open ground is like: green meadow on most, thin dry scrub
// on the coal island where the seams show through, wet reedy marsh on the
// clay shoals, and rust-red rock streaked with green on the copper island.

import type { IslandRole } from '../../game-data';
import { islandIdFor, type Tile } from '../../simulation';

export type OpenGround = 'meadow' | 'scrub' | 'marsh' | 'redRock';

/** Islands not listed here are meadow. */
const openGroundByRole: readonly (readonly [IslandRole, OpenGround])[] = [
  ['coal', 'scrub'],
  ['clay', 'marsh'],
  ['copper', 'redRock'],
];
const openGroundByIslandId: ReadonlyMap<string, OpenGround> = new Map(openGroundByRole.map(([role, ground]) => [islandIdFor(role), ground]));

export function openGroundOf(tile: Tile): OpenGround {
  return (tile.islandId === null ? undefined : openGroundByIslandId.get(tile.islandId)) ?? 'meadow';
}
