// Where to draw a ship, for the presentation. Read-only. A ship's place on
// its route is one number, the distance along its water path in tiles; this
// turns it into a map position and the way the ship faces.

import type { TileCoordinate, WorldPosition } from '../world/worldState';
import type { SeaRoute } from './seaRouteState';

/**
 * A map direction as one edge step, such as { column: 1, row: 0 } for east.
 * On screen (see the isometric convention): +column faces south-east,
 * −column north-west, +row south-west, −row north-east.
 */
export interface MapHeading {
  readonly column: number;
  readonly row: number;
}

export interface RoutePlacement {
  readonly position: WorldPosition;
  readonly heading: MapHeading;
}

/** `atDistanceTiles` lets the presentation pass a distance blended between ticks. */
export function shipPlacement(seaRoute: SeaRoute, atDistanceTiles: number = seaRoute.ship.distanceAlongPathTiles): RoutePlacement {
  const along = placementAlongPath(seaRoute.waterPath, atDistanceTiles);
  const travelsTowardsStart = seaRoute.ship.travelDirection === 'return';
  return { position: along.position, heading: headingForTravel(along.heading, travelsTowardsStart) };
}

/**
 * The map position at `distanceTiles` along a path of edge-adjacent tiles,
 * and the heading of the path there in the direction of increasing distance.
 * Distances beyond either end are held at that end.
 */
export function placementAlongPath(tiles: readonly TileCoordinate[], distanceTiles: number): RoutePlacement {
  const lastIndex = tiles.length - 1;
  const clampedDistance = Math.min(Math.max(distanceTiles, 0), Math.max(lastIndex, 0));
  const fromIndex = Math.min(Math.floor(clampedDistance), Math.max(lastIndex - 1, 0));
  const fromTile = tiles[fromIndex] ?? { column: 0, row: 0 };
  const toTile = tiles[fromIndex + 1] ?? fromTile;
  const fraction = clampedDistance - fromIndex;
  return {
    position: {
      column: fromTile.column + (toTile.column - fromTile.column) * fraction,
      row: fromTile.row + (toTile.row - fromTile.row) * fraction,
    },
    heading: { column: toTile.column - fromTile.column, row: toTile.row - fromTile.row },
  };
}

/** The way a ship faces, given the path's heading and whether it sails back towards the start. */
function headingForTravel(heading: MapHeading, travelsTowardsStart: boolean): MapHeading {
  // Subtracting from zero rather than negating keeps a zero component +0, not −0.
  return travelsTowardsStart ? { column: 0 - heading.column, row: 0 - heading.row } : heading;
}
