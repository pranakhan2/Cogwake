import { describe, expect, it } from 'vitest';
import {
  pathLengthTiles,
  positionAlongPath,
  walkingDistanceTo,
  walkingPathTo,
  walkingReachFrom,
} from '../../src/simulation/population/walkingPaths';
import { createSmallWorld, homeIslandId } from '../helpers/smallWorld';

describe('walkingPaths', () => {
  it('workers walk over the land of their own island, a diagonal step being √2 tiles long', () => {
    const state = createSmallWorld();
    const reach = walkingReachFrom(state, homeIslandId, { column: 5, row: 5 }, 10);
    expect(walkingDistanceTo(reach, { column: 8, row: 5 })).toBe(3);
    expect(walkingDistanceTo(reach, { column: 7, row: 7 })).toBeCloseTo(2 * Math.SQRT2);
  });

  it('walking range limits how far the search reaches', () => {
    const state = createSmallWorld();
    const reach = walkingReachFrom(state, homeIslandId, { column: 5, row: 5 }, 8);
    expect(walkingDistanceTo(reach, { column: 13, row: 5 })).toBe(8);
    expect(walkingDistanceTo(reach, { column: 14, row: 5 })).toBeNull();
  });

  it('workers walk round water and never cut a corner past it', () => {
    const state = createSmallWorld({ oceanTiles: ['6,5', '5,6'] });
    const reach = walkingReachFrom(state, homeIslandId, { column: 5, row: 5 }, 10);
    const path = walkingPathTo(reach, { column: 6, row: 6 });
    expect(path?.tiles).not.toContainEqual({ column: 6, row: 5 });
    expect(path?.tiles.length).toBeGreaterThan(2);
    expect(walkingDistanceTo(reach, { column: 6, row: 5 })).toBeNull();
  });

  it('workers stay on their home island', () => {
    const state = createSmallWorld({ oceanColumn: 7 });
    const reach = walkingReachFrom(state, homeIslandId, { column: 5, row: 5 }, 10);
    expect(walkingDistanceTo(reach, { column: 8, row: 5 })).toBeNull();
  });

  it('a position along a path lies between the tiles of the step under way', () => {
    const tiles = [
      { column: 0, row: 0 },
      { column: 1, row: 0 },
      { column: 2, row: 1 },
    ];
    expect(pathLengthTiles(tiles)).toBeCloseTo(1 + Math.SQRT2);
    expect(positionAlongPath(tiles, 0.5)).toEqual({ column: 0.5, row: 0 });
    const midDiagonal = positionAlongPath(tiles, 1 + Math.SQRT2 / 2);
    expect(midDiagonal.column).toBeCloseTo(1.5);
    expect(midDiagonal.row).toBeCloseTo(0.5);
    expect(positionAlongPath(tiles, 10)).toEqual({ column: 2, row: 1 });
  });
});
