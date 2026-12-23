// The ground under the track meets it exactly: on a slope as on the flat,
// and under a line that is not a loop yet as under one in service. Where it
// did not, the rails sank into the hillside.

import { describe, expect, it } from 'vitest';
import { gameData } from '../../src/game-data';
import { groundFormationsFor } from '../../src/presentation/entities/groundGrading';
import { gradeGround } from '../../src/presentation/world/groundFormations';
import { createGroundSampleGrid, forEachSample } from '../../src/presentation/world/groundSampleGrid';
import { heightOfLevel } from '../../src/presentation/world/levelHeights';
import { executeCommand, layStretchCommandFor, planDrawnStretch } from '../../src/simulation';
import { finishAllWorks, straightRun } from '../helpers/railwayWorld';
import { build, createSmallWorld, homeIslandId } from '../helpers/smallWorld';
import { requireValue } from '../helpers/testWorld';

const samplesPerTile = 3;

describe('ground graded for the railway', () => {
  it('follows the line up a slope, whichever way the line runs', () => {
    const grid = createGroundSampleGrid({ widthTiles: 8, heightTiles: 5 }, 1, samplesPerTile);
    const uphill = Array.from({ length: 41 }, (_unused, index) => ({ x: 1 + index / 10, z: 2, height: index / 40 }));
    for (const points of [uphill, [...uphill].reverse()]) {
      const graded = gradeGround(grid, { strokes: [{ points, coreHalfWidthTiles: 0.3, shoulderWidthTiles: 0.4 }], pads: [] }, () => false);
      forEachSample(grid, (index, x, z) => {
        if (z === 2 && x >= 1 && x <= 5) {
          // Within half the distance between two points of the line.
          expect(Math.abs((graded.height[index] ?? 0) - (x - 1) / 4)).toBeLessThan(0.015);
        }
      });
    }
  });

  it('is levelled under track that is not a loop yet', () => {
    const state = createSmallWorld();
    const line = straightRun({ column: 4, row: 4 }, { column: 9, row: 4 });
    build(state, 'depot', 1, 1, { wood: 100, stone: 100, iron: 100 });
    expect(executeCommand(state, gameData, layStretchCommandFor(planDrawnStretch(state, gameData, line))).succeeded).toBe(true);
    finishAllWorks(state);
    const railway = requireValue(state.railways[homeIslandId], 'railway');
    expect(Object.keys(railway.track)).toHaveLength(0);
    const { strokes } = groundFormationsFor({ heights: state.heights, railways: [railway], trackWorks: [], roads: state.roads, roadWorks: [], buildingTiles: [] });
    for (const tile of line) {
      const points = strokes.flatMap((stroke) => stroke.points).filter((point) => point.x === tile.column && point.z === tile.row);
      expect(points.map((point) => point.height)).toContain(heightOfLevel(0));
    }
  });
});
