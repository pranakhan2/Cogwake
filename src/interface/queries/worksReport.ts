// Works under way (track, roads and stations being built) as the player sees
// them: what is on a tile, how far along the works are, who is building
// them and roughly how long they have left. Like construction sites, the
// estimate counts the company crew and the builders on the crew now.

import type { GameData } from '../../game-data';
import { buildersOnWorks, worksProgress, worksWorkRate, type GameState, type IslandId, type TileCoordinate, type Works } from '../../simulation';

export interface WorksReport {
  readonly works: Works;
  /** From 0 to 1, the piece under way included. */
  readonly progress: number;
  readonly stepsDone: number;
  readonly stepsTotal: number;
  readonly secondsToGo: number;
  readonly builderCount: number;
}

export function worksReportOf(state: GameState, data: GameData, works: Works): WorksReport {
  const workLeft = works.remainingSteps.reduce((total, step) => total + step.workRequiredSeconds, 0) - works.workDoneOnStepSeconds;
  const rate = worksWorkRate(state, data, works);
  return {
    works,
    progress: worksProgress(works),
    stepsDone: works.stepsFinished,
    stepsTotal: works.stepsFinished + works.remainingSteps.length,
    secondsToGo: rate > 0 ? Math.max(0, workLeft) / rate : Number.POSITIVE_INFINITY,
    builderCount: buildersOnWorks(state, works).length,
  };
}

/** The works still to build this tile, if any. */
export function worksAt(state: GameState, tile: TileCoordinate): Works | null {
  return (
    Object.values(state.works).find((works) =>
      works.remainingSteps.some((step) => step.tiles.some((stepTile) => stepTile.column === tile.column && stepTile.row === tile.row)),
    ) ?? null
  );
}

export function worksOnIsland(state: GameState, islandId: IslandId): Works[] {
  return Object.values(state.works).filter((works) => works.islandId === islandId);
}

/** The first tile still to be built, for the camera to show. */
export function worksFocusTile(works: Works): TileCoordinate | null {
  return works.remainingSteps[0]?.tiles[0] ?? null;
}
