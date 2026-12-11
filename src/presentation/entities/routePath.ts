// Smooth paths along a run of edge-adjacent tiles, as track and sea routes
// are laid. Straight tiles run edge to edge through the centre; where the
// path turns, it follows a quarter circle from one edge's midpoint to the
// next, so corners are rounded rather than sharp. Distances are counted in
// tiles from the first tile's centre, exactly as the simulation counts a
// train's distance along its route, so a train drawn here sits on the track.

import type { TileCoordinate } from '../../simulation';

export interface PathPoint {
  readonly x: number;
  readonly z: number;
  /** Unit direction of travel towards increasing distance. */
  readonly headingX: number;
  readonly headingZ: number;
}

export function pathLengthTiles(tiles: readonly TileCoordinate[]): number {
  return Math.max(tiles.length - 1, 0);
}

export function pointAlongPath(tiles: readonly TileCoordinate[], distanceTiles: number): PathPoint {
  const lastIndex = tiles.length - 1;
  if (lastIndex < 1) {
    const only = tiles[0] ?? { column: 0, row: 0 };
    return { x: only.column, z: only.row, headingX: 0, headingZ: 1 };
  }
  const distance = Math.min(Math.max(distanceTiles, 0), lastIndex);
  const tileIndex = Math.min(Math.max(Math.round(distance), 0), lastIndex);
  const offsetFromCentre = distance - tileIndex;
  const centre = tiles[tileIndex] ?? { column: 0, row: 0 };
  const incoming = stepBetween(tiles[tileIndex - 1], centre) ?? stepBetween(centre, tiles[tileIndex + 1]);
  const outgoing = stepBetween(centre, tiles[tileIndex + 1]) ?? incoming;
  if (incoming === null || outgoing === null) {
    return { x: centre.column, z: centre.row, headingX: 0, headingZ: 1 };
  }
  const isStraight = incoming.column === outgoing.column && incoming.row === outgoing.row;
  return isStraight
    ? straightPoint(centre, incoming, offsetFromCentre)
    : cornerPoint(centre, incoming, outgoing, offsetFromCentre + 0.5);
}

function stepBetween(from: TileCoordinate | undefined, to: TileCoordinate | undefined): TileCoordinate | null {
  if (from === undefined || to === undefined) {
    return null;
  }
  return { column: to.column - from.column, row: to.row - from.row };
}

function straightPoint(centre: TileCoordinate, step: TileCoordinate, offsetFromCentre: number): PathPoint {
  return {
    x: centre.column + step.column * offsetFromCentre,
    z: centre.row + step.row * offsetFromCentre,
    headingX: step.column,
    headingZ: step.row,
  };
}

/**
 * A quarter circle of radius half a tile, centred on the tile corner between
 * the entry and exit edges. `progress` runs from 0 at the entry edge to 1 at the exit.
 */
function cornerPoint(centre: TileCoordinate, incoming: TileCoordinate, outgoing: TileCoordinate, progress: number): PathPoint {
  const halfTile = 0.5;
  const angle = (progress * Math.PI) / 2;
  const pivotX = centre.column + (outgoing.column - incoming.column) * halfTile;
  const pivotZ = centre.row + (outgoing.row - incoming.row) * halfTile;
  return {
    x: pivotX - outgoing.column * halfTile * Math.cos(angle) + incoming.column * halfTile * Math.sin(angle),
    z: pivotZ - outgoing.row * halfTile * Math.cos(angle) + incoming.row * halfTile * Math.sin(angle),
    headingX: outgoing.column * Math.sin(angle) + incoming.column * Math.cos(angle),
    headingZ: outgoing.row * Math.sin(angle) + incoming.row * Math.cos(angle),
  };
}

/** Points every `stepTiles` along the whole path, both ends included. */
export function samplePath(tiles: readonly TileCoordinate[], stepTiles: number): PathPoint[] {
  const length = pathLengthTiles(tiles);
  const stepCount = Math.max(1, Math.ceil(length / stepTiles));
  return Array.from({ length: stepCount + 1 }, (_unused, index) => pointAlongPath(tiles, (index / stepCount) * length));
}
