// Islands whose open ground is bare and scrubby rather than meadow: the coal
// island, where the seams show through a thin, dry turf.

import type { IslandRole } from '../../game-data';
import { islandIdFor, type Tile } from '../../simulation';

const barrenRoles: readonly IslandRole[] = ['coal'];
const barrenIslandIds: ReadonlySet<string> = new Set(barrenRoles.map(islandIdFor));

export function isOnBarrenIsland(tile: Tile): boolean {
  return tile.islandId !== null && barrenIslandIds.has(tile.islandId);
}
