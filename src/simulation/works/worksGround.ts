// The ground track and roads are planned on, as the GameState has it: the
// map and heights, the roads (for level crossings), the railways (for roads
// crossing track), and every tile promised to works still being built.
// Works laying one of their own steps leave their own tiles out, since
// those are the tiles they are about to build on.

import type { WorksId } from '../entityIds';
import type { GameState } from '../GameState';
import type { TrackGround } from '../railway/trackGround';
import { roadAlignmentLookup } from '../roads/roadAlignment';
import type { RoadGround } from '../roads/roadPlan';

export function trackGroundOf(state: GameState, laidByWorksId: WorksId | null = null): TrackGround {
  return { map: state.map, heights: state.heights, roadAt: roadAlignmentLookup(state.roads), reservedTileKeys: reservedTileKeysExcept(state, laidByWorksId) };
}

export function roadGroundOf(state: GameState, laidByWorksId: WorksId | null = null): RoadGround {
  return { map: state.map, heights: state.heights, railways: state.railways, reservedTileKeys: reservedTileKeysExcept(state, laidByWorksId) };
}

/** Tiles of unfinished steps of every works but the one given, as tileKey strings ("column,row"). */
export function reservedTileKeysExcept(state: GameState, exceptWorksId: WorksId | null): Set<string> {
  const keys = new Set<string>();
  for (const works of Object.values(state.works)) {
    if (works.id === exceptWorksId) {
      continue;
    }
    for (const step of works.remainingSteps) {
      for (const tile of step.tiles) {
        keys.add(`${tile.column},${tile.row}`);
      }
    }
  }
  return keys;
}
