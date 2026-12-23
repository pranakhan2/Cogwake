// The way through the air between two docks: a straight line, given as evenly
// spaced points about a tile apart. Ships measure their progress in steps
// along a path one tile long each (see shipPlacement), so an airship's line
// is divided the same way and everything that follows a ship follows it too.

import type { TileCoordinate } from '../world/worldState';

/** From dock to dock, both included; at least one step even between neighbours. */
export function straightAirPath(from: TileCoordinate, to: TileCoordinate): TileCoordinate[] {
  const acrossColumns = to.column - from.column;
  const acrossRows = to.row - from.row;
  const steps = Math.max(1, Math.round(Math.hypot(acrossColumns, acrossRows)));
  return Array.from({ length: steps + 1 }, (_unused, step) => ({
    column: from.column + (acrossColumns * step) / steps,
    row: from.row + (acrossRows * step) / steps,
  }));
}
