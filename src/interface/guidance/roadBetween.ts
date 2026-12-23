// A road from a store that holds goods to a building they cannot get to, over
// a bridge if a river is in the way: the one-tap step for goods that are cut
// off. The road is the one the game would find for a player who dragged from
// the one to the other. The guidance names what is cut off and hands its
// words over; this adds the tap, waits for a road that is already being laid,
// and leaves the words as they are where no road can go.

import type { GameData } from '../../game-data';
import { roadGroundOf, routeRoad, type Building, type GameState, type TileCoordinate } from '../../simulation';
import { guidanceText } from '../text';
import type { Advice } from './adviceTypes';
import { roadGroundKeepingClear } from './keptClear';
import { adviceToLayRoad, adviceWhileWorksUnderWay, worksUnderWay } from './railwaySteps';

/** `cutOff`: what is wrong, said with no step to take. */
export function withARoadBetween(state: GameState, data: GameData, cutOff: Advice, from: Building, to: Building): Advice {
  const roadWorks = adviceWhileWorksUnderWay(state, data, worksUnderWay(state, to.islandId, ['road']), 'waitForRoadGoods', guidanceText.waitForRoad);
  if (roadWorks !== null) {
    return roadWorks;
  }
  const road = roadBetween(state, data, from.tile, to.tile);
  if (road === null) {
    return cutOff;
  }
  const withTheTap: Advice = { ...cutOff, text: `${cutOff.text} ${guidanceText.tapForTheRoad}`, action: { kind: 'layRoad', drawnTiles: road } };
  return adviceToLayRoad(state, data, withTheTap, road) ?? cutOff;
}

/** Round the ground kept clear for track if there is a way, else across it; null if no road gets there. */
function roadBetween(state: GameState, data: GameData, from: TileCoordinate, to: TileCoordinate): readonly TileCoordinate[] | null {
  for (const ground of [roadGroundKeepingClear(state, data), roadGroundOf(state)]) {
    const { plan, reachesTarget } = routeRoad(ground, state.roads, { from, to }, data.roads);
    if (reachesTarget) {
      return plan.routeTiles;
    }
  }
  return null;
}
