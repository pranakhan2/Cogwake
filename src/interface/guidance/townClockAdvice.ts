// Advice for chapter 4's last goal, The town clock: whatever brass and bricks
// the tower still lacks, then a site in the middle of town, where the most
// homes will hear it.

import type { GameData } from '../../game-data';
import type { GameState } from '../../simulation';
import { chapterFourText } from '../text';
import { buildOrSaveUp, step, type BuildAction } from './adviceBuilders';
import type { Advice } from './adviceTypes';
import { adviceWhileUnderConstruction } from './constructionAdvice';
import { adviceOnFood } from './hungerAdvice';
import { buildingsOfKind, homeIslandId, homesOn, mainStorehouseOf } from './islandFacts';
import { adviceToMakeUpShortage } from './worksGoods';

export function adviseOnTownClock(state: GameState, data: GameData): Advice {
  const [tower] = buildingsOfKind(state, homeIslandId, 'clockTower');
  if (tower !== undefined) {
    return adviceWhileUnderConstruction(state, data, tower);
  }
  return (
    adviceOnFood(state, data, homeIslandId) ??
    adviceToMakeUpShortage(state, data, data.buildings.clockTower.constructionCost) ??
    buildOrSaveUp(state, data, step('buildClockTower', chapterFourText.brass.buildClockTower, siteInTown(state, data)))
  );
}

/** A short walk from the home with the most others about it. */
function siteInTown(state: GameState, data: GameData): BuildAction {
  const homes = homesOn(state, homeIslandId);
  const hearingTiles = data.buildings.clockTower.landmark?.hearingTiles ?? 0;
  const neighbours = homes.map((home) => ({
    id: home.id,
    count: homes.filter((other) => Math.hypot(other.tile.column - home.tile.column, other.tile.row - home.tile.row) <= hearingTiles).length,
  }));
  const [middle] = neighbours.sort((first, second) => second.count - first.count);
  const townId = middle?.id ?? mainStorehouseOf(state, data, homeIslandId)?.id;
  return { kind: 'build', buildingKind: 'clockTower', islandId: homeIslandId, purpose: { kind: 'withinWalkOf', placeIds: townId === undefined ? [] : [townId] } };
}
