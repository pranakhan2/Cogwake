// The course a vessel is drawn on: where it is, which way it points and how
// high it goes, by the distance the simulation counts along its route. A
// steamship keeps to the sea on a rounded path; an airship climbs from its
// dock's deck to a height that clears every hill and spire, holds a straight
// line, and comes down on the deck at the other end.

import type { SeaRoute, TileCoordinate } from '../../simulation';
import { airshipDeckHeight } from '../models';
import type { PathPoint } from './routePath';
import { smoothStep } from '../world/seededNoise';
import { SmoothedPath } from './SmoothedPath';

export interface VesselCourse {
  readonly lengthTiles: number;
  pointAt(distanceTiles: number): PathPoint;
  /** World height of the vessel's origin: 0 is the sea. */
  heightAt(distanceTiles: number): number;
}

/** The keel's height in full flight, above the sea: over the highest hill of the low islands with a clock tower on it. */
const usualCruisingHeight = 3.3;
/** Over higher ground, such as the sky island, an airship flies higher: this far above the highest it passes. */
const clearanceOverGround = 2;
/** The climb takes this many tiles, or half the way on a short hop. */
const climbTiles = 5;

export function seaCourse(route: SeaRoute): VesselCourse {
  const path = new SmoothedPath(route.waterPath);
  return { lengthTiles: path.lengthTiles, pointAt: (distance) => path.pointAt(distance), heightAt: () => 0 };
}

export function airCourse(route: SeaRoute, groundHeightAt: (x: number, z: number) => number): VesselCourse {
  const start = route.waterPath[0] ?? { column: 0, row: 0 };
  const end = route.waterPath[route.waterPath.length - 1] ?? start;
  const lengthTiles = Math.max(route.waterPath.length - 1, 1);
  const heading = headingBetween(start, end);
  const deckHeightAt = (tile: TileCoordinate) => groundHeightAt(tile.column, tile.row) + airshipDeckHeight;
  const cruisingHeight = Math.max(usualCruisingHeight, ...route.waterPath.map((point) => groundHeightAt(point.column, point.row) + clearanceOverGround));
  const climb = Math.min(climbTiles, lengthTiles / 2);
  return {
    lengthTiles,
    pointAt: (distance) => {
      const fraction = Math.min(Math.max(distance / lengthTiles, 0), 1);
      return { x: start.column + (end.column - start.column) * fraction, z: start.row + (end.row - start.row) * fraction, ...heading };
    },
    heightAt: (distance) => {
      const fromNearestEnd = Math.min(distance, lengthTiles - distance);
      const deck = deckHeightAt(distance < lengthTiles / 2 ? start : end);
      return deck + (cruisingHeight - deck) * smoothStep(0, climb, fromNearestEnd);
    },
  };
}

function headingBetween(from: TileCoordinate, to: TileCoordinate): { readonly headingX: number; readonly headingZ: number } {
  const across = to.column - from.column;
  const down = to.row - from.row;
  const length = Math.hypot(across, down) || 1;
  return { headingX: across / length, headingZ: down / length };
}
