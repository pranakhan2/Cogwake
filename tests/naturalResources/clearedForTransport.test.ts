// Track and roads laid over forest, rock or soil clear the tiles under them:
// a producer beside the line no longer counts those tiles as its harvest.

import { describe, expect, it } from 'vitest';
import { gameData } from '../../src/game-data';
import { layRoad } from '../../src/simulation/roads/layRoad';
import { roadGroundOf } from '../../src/simulation/works/worksGround';
import { groundHarvestedBy } from '../../src/simulation/naturalResources/groundRules';
import { workedTilesOf } from '../../src/simulation/naturalResources/workingArea';
import { layFinishedTrack, straightRun } from '../helpers/railwayWorld';
import { build } from '../helpers/smallWorld';
import { requireValue } from '../helpers/testWorld';
import { worldWithGround } from './landTestGround';

const forest = requireValue(groundHarvestedBy(gameData, 'lumberCamp'), 'forest rule');

describe('ground cleared for track and roads', () => {
  it('leaves the tiles under track and roads out of a producer’s working area', () => {
    const state = worldWithGround('forest', [{ fromColumn: 4, toColumn: 10, fromRow: 3, toRow: 9 }]);
    const camp = build(state, 'lumberCamp', 7, 6);
    const before = workedTilesOf(state, forest, camp).length;
    layFinishedTrack(state, straightRun({ column: 2, row: 5 }, { column: 12, row: 5 }));
    const afterTrack = workedTilesOf(state, forest, camp).length;
    expect(afterTrack).toBe(before - (2 * forest.workingRadiusTiles + 1));
    const road = layRoad(roadGroundOf(state), state.roads, straightRun({ column: 2, row: 7 }, { column: 12, row: 7 }), gameData.roads);
    expect(road.laid).toBe(true);
    expect(workedTilesOf(state, forest, camp).length).toBeLessThan(afterTrack);
  });
});
