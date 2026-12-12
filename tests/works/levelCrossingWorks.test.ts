// Track drawn across a road square-on is built as works like any track: the
// crossing tile goes down with the tile beyond it, so each step can see the
// track runs straight over the road, and the works finish with a level
// crossing instead of stopping at the road (docs/GAME_DESIGN.md section 8).

import { describe, expect, it } from 'vitest';
import { gameData } from '../../src/game-data';
import { executeCommand, roadAt } from '../../src/simulation';
import { finishAllWorks, straightRun } from '../helpers/railwayWorld';
import { build, createSmallWorld, homeIslandId } from '../helpers/smallWorld';

const row = 10;
const crossingColumn = 15;

describe('track works across a road', () => {
  it('finish, leaving a level crossing where the track crosses the road', () => {
    const state = createSmallWorld();
    build(state, 'depot', 2, 2, { wood: 200, stone: 200 });
    const roadTiles = straightRun({ column: crossingColumn, row: row - 4 }, { column: crossingColumn, row: row + 4 });
    expect(executeCommand(state, gameData, { kind: 'layRoad', drawnTiles: roadTiles }).succeeded).toBe(true);
    finishAllWorks(state);
    const trackTiles = straightRun({ column: 4, row }, { column: 26, row });
    expect(executeCommand(state, gameData, { kind: 'layTrack', drawnTiles: trackTiles }).succeeded).toBe(true);
    finishAllWorks(state);
    const laid = state.railways[homeIslandId]?.mainLine.tiles ?? [];
    expect(laid).toHaveLength(trackTiles.length);
    expect(laid.find((trackTile) => trackTile.tile.column === crossingColumn)?.hasLevelCrossing).toBe(true);
    expect(roadAt(state.roads, { column: crossingColumn, row })).not.toBeNull();
  });
});
