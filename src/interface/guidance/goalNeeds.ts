// What each goal waits on, for naming the hitch that holds it up (see
// stuckGoalAdvice): the goods whose moving advances it, and the islands where
// they must move. A goal that any goods move (deliveries by train or road)
// lists none, so every good counts. Once the iron island has the wood and
// stone for its first buildings, only food holds up the goals over the sea.

import type { GameData, MilestoneId, ResourceKind } from '../../game-data';
import type { GameState, IslandId } from '../../simulation';
import { clayShoalsId, coalIslandId, copperIslandId, homeIslandId, ironIslandId, skyIslandId } from './islandFacts';
import { ironIslandHasMaterials } from './seaVoyage';

export interface GoalNeeds {
  /** The goods that advance the goal; null when any good does. */
  readonly goods: readonly ResourceKind[] | null;
  readonly islandIds: readonly IslandId[];
}

const home = [homeIslandId];
const bothIslands = [homeIslandId, ironIslandId];
/** Building goes on with wood and stone. */
const buildingGoods: readonly ResourceKind[] = ['wood', 'stone'];

const dockGoods: readonly ResourceKind[] = ['steel', 'iron', 'bricks', 'clay', 'brass', 'copper', 'coal'];

const neededFor: Readonly<Record<MilestoneId, GoalNeeds>> = {
  firstLine: { goods: null, islandIds: home },
  ironHorse: { goods: null, islandIds: home },
  roadInland: { goods: null, islandIds: home },
  reachFarther: { goods: buildingGoods, islandIds: home },
  harbourBuilt: { goods: buildingGoods, islandIds: home },
  // The ship lands food, wood and stone, all gathered at home first.
  setSail: { goods: ['food', 'wood', 'stone'], islandIds: bothIslands },
  // Miners need food shipped from home; the mine and its cottage need wood and stone.
  foothold: { goods: ['food', 'wood', 'stone'], islandIds: bothIslands },
  // Ore from the mine, wood for the smelter, and food for both crews.
  firstPour: { goods: ['ironOre', 'wood', 'food', 'iron'], islandIds: bothIslands },
  castANet: { goods: ['fish'], islandIds: home },
  blackIsle: { goods: buildingGoods, islandIds: home },
  // The coal, and what the island is built with; stores at home too full of grain hold nothing up, and hunger has advice of its own.
  coalHome: { goods: ['coal', 'wood', 'stone'], islandIds: [homeIslandId, coalIslandId] },
  // Steel from iron and coal, all at home; what each needs on its way there has advice of its own.
  firstSteel: { goods: ['steel', 'iron', 'coal'], islandIds: home },
  reedShoals: { goods: buildingGoods, islandIds: home },
  // As with the coal: the clay, and what its island is built with.
  clayHome: { goods: ['clay', 'wood', 'stone'], islandIds: [homeIslandId, clayShoalsId] },
  // Bricks from clay and coal, all at home, as with the steel.
  firstBricks: { goods: ['bricks', 'clay', 'coal'], islandIds: home },
  brickStreet: { goods: ['bricks', 'clay', 'coal'], islandIds: home },
  greenIsle: { goods: buildingGoods, islandIds: home },
  // As with the coal and the clay.
  copperHome: { goods: ['copper', 'wood', 'stone'], islandIds: [homeIslandId, copperIslandId] },
  // Brass from copper and coal, all at home, and bricks besides for the clock tower.
  firstBrass: { goods: ['brass', 'copper', 'coal'], islandIds: home },
  townClock: { goods: ['brass', 'copper', 'bricks', 'clay', 'coal'], islandIds: home },
  // Docks and the airship take steel, bricks and brass, and what goes into them.
  raiseTheDock: { goods: dockGoods, islandIds: home },
  firstFlight: { goods: [...dockGoods, 'food', 'wood', 'stone'], islandIds: [homeIslandId, skyIslandId] },
  // As with the coal, the clay and the copper.
  crystalHome: { goods: ['aether', 'wood', 'stone'], islandIds: [homeIslandId, skyIslandId] },
};

export function goalNeedsOf(state: GameState, data: GameData, milestoneId: MilestoneId): GoalNeeds {
  const needs = neededFor[milestoneId];
  const isOverseasGoal = milestoneId === 'setSail' || milestoneId === 'foothold';
  return isOverseasGoal && ironIslandHasMaterials(state, data) ? { ...needs, goods: ['food'] } : needs;
}

/** Whether a hitch on this island, with these goods (none: it holds up any good), holds up the goal. */
export function holdsUpGoal(needs: GoalNeeds, islandId: IslandId, goods: readonly ResourceKind[]): boolean {
  const wanted = needs.goods;
  return needs.islandIds.includes(islandId) && (wanted === null || goods.length === 0 || goods.some((resource) => wanted.includes(resource)));
}
