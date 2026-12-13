// What the goal card and the inspector say about a producer beyond every
// hub's cart round, whose goods come in by slow long haul: the goods are
// coming, here is what would speed them up, and never "knock it down" when
// it is the island's only source of a good the stores are out of.

import { describe, expect, it } from 'vitest';
import { gameData } from '../../src/game-data';
import { demolishForRefund } from '../../src/interface/guidance/refundAdvice';
import { adviceForProducer } from '../../src/interface/guidance/producerAdvice';
import { explainFullStore } from '../../src/interface/inspection/problemExplanations';
import { longHaulerOf } from '../../src/interface/queries/cartService';
import { cartHitches } from '../../src/interface/queries/transportHitches';
import { cartViewOf, type Building, type GameState } from '../../src/simulation';
import { addStation, layFinishedLoop, loopAlong, removeAllTrains } from '../helpers/railwayWorld';
import { build, createSmallWorld } from '../helpers/smallWorld';

const cartRangeTiles = Math.floor(gameData.roads.carts.rangeSeconds * gameData.roads.carts.pace.offRoadTilesPerSecond);

/** The reported dead end: wood and food in the depot, no stone, a full and staffed quarry beyond range beside a station no train calls at. */
function quarryBeyondRange(): { state: GameState; depot: Building; quarry: Building } {
  const state = createSmallWorld();
  const depot = build(state, 'depot', 5, 5, { wood: 110, food: 178 });
  const quarryColumn = 5 + 2 * cartRangeTiles;
  removeAllTrains(layFinishedLoop(state, loopAlong({ column: quarryColumn - 6, row: 7 }, { column: quarryColumn + 6, row: 7 }, 3)));
  addStation(state, { column: quarryColumn, row: 7 });
  const quarry = build(state, 'quarry', quarryColumn, 5, { stone: gameData.buildings.quarry.storageCapacityPerResource });
  quarry.assignedWorkerIds.push('worker-quarryman');
  return { state, depot, quarry };
}

describe('a producer whose goods come by long haul', () => {
  it('is long-hauled by the depot', () => {
    const { state, depot, quarry } = quarryBeyondRange();
    expect(longHaulerOf(state, gameData, quarry)?.hub.id).toBe(depot.id);
  });

  it('hears that its goods are coming slowly, not that it should be knocked down', () => {
    const { state, quarry } = quarryBeyondRange();
    const advice = adviceForProducer(state, gameData, quarry);
    expect(advice?.id).toBe('goodsComeByLongHaul');
    expect(advice?.text).toMatch(/long haul/);
    expect(advice?.action?.kind).not.toBe('demolish');
  });

  it('is never the building a refund is advised from while it is the only source of stone and none is in store', () => {
    const { state, quarry } = quarryBeyondRange();
    const advice = demolishForRefund(state, gameData, quarry.islandId, 'quarry');
    expect(advice.subjectId).not.toBe(quarry.id);
  });

  it('explains a full store as the slow long haul, and raises no stranded-goods hitch', () => {
    const { state, quarry } = quarryBeyondRange();
    expect(explainFullStore(state, gameData, quarry)).toMatch(/long haul/);
    const hitches = cartHitches(state, gameData, cartViewOf(state, gameData));
    expect(hitches.filter((hitch) => hitch.producerId === quarry.id)).toEqual([]);
  });
});
