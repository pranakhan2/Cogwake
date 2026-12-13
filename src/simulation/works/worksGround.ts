// The ground track and roads are planned on, as the GameState has it: the
// map and heights, the roads (for level crossings), the railways (for roads
// crossing track), and every tile promised to works still being built.
// Dormant track is the railway's own business when track is planned (it
// plans on it), but roads keep off it until it is in service.
// Works laying one of their own steps leave out their own tiles, since
// those are the tiles they are about to build on, and those of works queued
// behind them, which were planned to join or cross what they build.

import type { WorksId } from '../entityIds';
import type { GameState } from '../GameState';
import type { TrackGround } from '../railway/trackGround';
import { roadAlignmentLookup } from '../roads/roadAlignment';
import type { RoadGround } from '../roads/roadPlan';

export function trackGroundOf(state: GameState, laidByWorksId: WorksId | null = null): TrackGround {
  return { map: state.map, heights: state.heights, roadAt: roadAlignmentLookup(state.roads), reservedTileKeys: reservedTileKeysExcept(state, laidByWorksId) };
}

/**
 * Roads also keep off dormant track: they cross track only once it is in
 * service. A road being laid leaves out the stretches queued behind it,
 * which were planned to cross it and are built after it.
 */
export function roadGroundOf(state: GameState, laidByWorksId: WorksId | null = null): RoadGround {
  const reservedTileKeys = reservedTileKeysExcept(state, laidByWorksId);
  const queuedBehind = laidByWorksId === null ? new Set<WorksId>() : worksQueuedBehind(state, laidByWorksId);
  const stretchesQueuedBehind = new Set([...queuedBehind].map((worksId) => state.works[worksId]?.stretchId));
  for (const railway of Object.values(state.railways)) {
    for (const [key, trackTile] of Object.entries(railway.dormantTrack)) {
      if (trackTile.stretchId === null || !stretchesQueuedBehind.has(trackTile.stretchId)) {
        reservedTileKeys.add(key);
      }
    }
  }
  return { map: state.map, heights: state.heights, railways: state.railways, reservedTileKeys };
}

/** Tiles of unfinished steps of every works but the one given (and those queued behind it), as tileKey strings ("column,row"). */
export function reservedTileKeysExcept(state: GameState, exceptWorksId: WorksId | null): Set<string> {
  const keys = new Set<string>();
  const leftOut = exceptWorksId === null ? new Set<WorksId>() : worksQueuedBehind(state, exceptWorksId);
  for (const works of Object.values(state.works)) {
    if (leftOut.has(works.id)) {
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

/** The works itself and every works queued behind it, directly or through others. */
function worksQueuedBehind(state: GameState, worksId: WorksId): Set<WorksId> {
  const found = new Set<WorksId>([worksId]);
  let grew = true;
  while (grew) {
    grew = false;
    for (const works of Object.values(state.works)) {
      if (!found.has(works.id) && (works.waitsForWorksIds ?? []).some((id) => found.has(id))) {
        found.add(works.id);
        grew = true;
      }
    }
  }
  return found;
}
