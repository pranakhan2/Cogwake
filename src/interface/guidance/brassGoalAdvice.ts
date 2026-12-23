// Advice for chapter 4's last goals. First brass: a brassworks on the home
// island, raised like any works (see worksGoalAdvice), with the copper and
// the coal kept coming by the goals that first brought them. The town clock:
// whatever brass and bricks the tower still lacks, then a site in the
// middle of town, where the most homes will hear it.

import type { GameData, ResourceKind } from '../../game-data';
import type { GameState } from '../../simulation';
import { chapterFourText } from '../text';
import { buildOrSaveUp, step, type BuildAction } from './adviceBuilders';
import type { Advice } from './adviceTypes';
import { adviseOnFirstBricks } from './brickGoalAdvice';
import { adviseOnCoalHome } from './coalGoalAdvice';
import { adviceWhileUnderConstruction } from './constructionAdvice';
import { adviseOnCopperHome } from './copperGoalAdvice';
import type { GoalProgress } from './homeGoalAdvice';
import { adviceOnFood } from './hungerAdvice';
import { buildingsOfKind, homeIslandId, homesOn, mainStorehouseOf, storedOnIsland } from './islandFacts';
import { adviceIfInputCutOff, adviseOnWorksGoal, type WorksGoal } from './worksGoalAdvice';

const words = chapterFourText.brass;

const firstBrass: WorksGoal = {
  kind: 'brassworks',
  output: 'brass',
  inputs: [
    { resource: 'copper', adviceToBring: (state, data, works, stock) => adviceIfInputCutOff(state, data, works, 'copper', 'brassworksCutOff', words.cutOff) ?? adviseOnCopperHome(state, data, stock) },
    { resource: 'coal', adviceToBring: (state, data, works, stock) => adviceIfInputCutOff(state, data, works, 'coal', 'brassworksCutOff', words.cutOff) ?? adviseOnCoalHome(state, data, stock) },
  ],
  buildAdviceId: 'buildBrassworks',
  idleAdviceId: 'brassworksWaitingForInputs',
  waitAdviceId: 'waitForBrass',
  words,
};

export function adviseOnFirstBrass(state: GameState, data: GameData, progress: GoalProgress): Advice {
  return adviseOnWorksGoal(state, data, firstBrass, progress);
}

export function adviseOnTownClock(state: GameState, data: GameData): Advice {
  const [tower] = buildingsOfKind(state, homeIslandId, 'clockTower');
  if (tower !== undefined) {
    return adviceWhileUnderConstruction(state, data, tower);
  }
  return (
    adviceOnFood(state, data, homeIslandId) ??
    adviceIfShort(state, data, 'bricks', adviseOnFirstBricks) ??
    adviceIfShort(state, data, 'brass', adviseOnFirstBrass) ??
    buildOrSaveUp(state, data, step('buildClockTower', words.buildClockTower, siteInTown(state, data)))
  );
}

/** How to have more of the good made, while there is less of it at home than the tower costs. */
function adviceIfShort(
  state: GameState,
  data: GameData,
  resource: ResourceKind,
  adviceToMake: (state: GameState, data: GameData, progress: GoalProgress) => Advice,
): Advice | null {
  const required = data.buildings.clockTower.constructionCost[resource] ?? 0;
  const achieved = storedOnIsland(state, data, homeIslandId, resource);
  return achieved >= required ? null : adviceToMake(state, data, { achieved, required });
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
