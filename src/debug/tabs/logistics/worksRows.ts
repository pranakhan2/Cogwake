// One row per works under way for the logistics tab: what is being built,
// how far it has got, how fast, who is building it, and what it is waiting for.

import type { GameData } from '../../../game-data';
import type { GameState, TileCoordinate, Works } from '../../../simulation';
import { buildersOnWorks, worksNeedBuilders, worksProgress, worksSiteTile, worksWorkRate } from '../../state/simulationQueries';
import { islandNameOf } from '../../state/stateAccess';
import { worksLabel, worksOf } from '../../state/transportAccess';

export interface WorksRow {
  readonly worksId: string;
  readonly siteTile: TileCoordinate | null;
  readonly works: string;
  readonly island: string;
  readonly what: string;
  readonly progress: string;
  readonly builders: string;
  readonly waitingFor: string;
  readonly isStuck: boolean;
}

export function worksRows(state: GameState, data: GameData, islandFilter: string): WorksRow[] {
  return worksOf(state)
    .filter((works) => islandFilter === 'all' || works.islandId === islandFilter)
    .map((works) => {
      const rate = worksWorkRate(state, data, works);
      const siteTile = worksSiteTile(state, works);
      return {
        worksId: works.id,
        siteTile,
        works: worksLabel(works),
        island: islandNameOf(state, works.islandId),
        what: whatText(works),
        progress: `${works.stepsFinished}/${works.stepsFinished + works.remainingSteps.length} steps, ${(100 * worksProgress(works)).toFixed(0)}%, ${rate.toFixed(2)} work-s per s`,
        builders: `${works.builderWorkerIds.length} in crew, ${buildersOnWorks(state, works).length} on site`,
        waitingFor: waitingForText(state, data, works, siteTile),
        isStuck: siteTile === null || rate <= 0,
      };
    });
}

/** "track, 14 tiles left" or "station". */
function whatText(works: Works): string {
  const tilesLeft = works.remainingSteps.reduce((total, step) => total + step.tiles.length, 0);
  return works.kind === 'station' ? 'station' : `${works.kind}, ${tilesLeft} tiles left`;
}

/** The company crew always works, so works wait only for somewhere to stand, or go slowly for want of builders. */
function waitingForText(state: GameState, data: GameData, works: Works, siteTile: TileCoordinate | null): string {
  if (siteTile === null) {
    return 'somewhere for builders to stand';
  }
  if (buildersOnWorks(state, works).length === 0) {
    return works.builderWorkerIds.length === 0 ? 'builders: only the company crew is at work' : 'its builders to walk there';
  }
  return worksNeedBuilders(data, works) ? 'nothing (more builders would help)' : 'nothing';
}
