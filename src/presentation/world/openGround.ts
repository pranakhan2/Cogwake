// What an island's open ground is like: green meadow on most, thin dry scrub
// on the coal island where the seams show through, wet reedy marsh on the
// clay shoals, rust-red rock streaked with green on the copper island,
// and windy, flowering heath up on the sky island.

import type { IslandRole } from '../../game-data';
import { islandIdFor, type Tile } from '../../simulation';

export type OpenGround = 'meadow' | 'scrub' | 'marsh' | 'redRock' | 'heath';

/** Islands not listed here are meadow. */
const openGroundByRole: readonly (readonly [IslandRole, OpenGround])[] = [
  ['coal', 'scrub'],
  ['clay', 'marsh'],
  ['copper', 'redRock'],
  ['sky', 'heath'],
];
const openGroundByIslandId: ReadonlyMap<string, OpenGround> = new Map(openGroundByRole.map(([role, ground]) => [islandIdFor(role), ground]));

export function openGroundOf(tile: Tile): OpenGround {
  return (tile.islandId === null ? undefined : openGroundByIslandId.get(tile.islandId)) ?? 'meadow';
}
