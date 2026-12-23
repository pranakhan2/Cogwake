// A safety net under the goal card. When the goal has not moved for a good
// while and the card only says to wait, or keeps giving the advice it gave
// when the goal stopped, the card names the likeliest hitch in how goods
// move instead: the same findings the debug window's Logistics tab lists
// (see transportHitches), worded for the player. Only a hitch that holds up
// the goal counts: one on an island the goal is played on, with goods the
// goal waits on (see goalNeeds), so a station full of wood is not blamed for
// food that never reaches the ship. Before any of them comes a station by
// the stores where no platform is in their carts' reach. Where none is found the advice stands.
//
// The card is worked out afresh from the state each time, so how long the
// goal has stood still is remembered alongside each state.

import type { GameData, MilestoneId } from '../../game-data';
import { cartViewOf, type GameState, type IslandId } from '../../simulation';
import { buildingName, stationName } from '../queries/names';
import { cartHitches, stationHitches, type CartHitch, type StationHitch } from '../queries/transportHitches';
import { resourceListWords, resourceWords, stalledGoalText } from '../text';
import { problem } from './adviceTones';
import type { Advice, AdviceId } from './adviceTypes';
import { adviceToLinkTheStores } from './trainFreight';
import { goalNeedsOf, holdsUpGoal, type GoalNeeds } from './goalNeeds';

/** The goal has stalled once its progress has stood still this long, in game seconds. */
const stalledAfterSeconds = 180;

interface GoalWatch {
  readonly milestoneId: MilestoneId;
  readonly achieved: number;
  /** When the progress last changed. */
  readonly sinceTick: number;
  /** The advice given when it did: given again and again since, it is not helping. */
  readonly adviceIdThen: AdviceId;
}

const watchByState = new WeakMap<GameState, GoalWatch>();

/** The advice, or, if the goal has stalled while it keeps being given, the likeliest hitch. */
export function adviceUnlessStalled(state: GameState, data: GameData, milestoneId: MilestoneId, achieved: number, advice: Advice): Advice {
  const watch = watchFor(state, milestoneId, achieved, advice.id);
  const stalledSeconds = (state.tick - watch.sinceTick) / data.simulation.ticksPerSecond;
  const isRepeating = advice.tone === 'waiting' || advice.id === watch.adviceIdThen;
  if (stalledSeconds < stalledAfterSeconds || !isRepeating) {
    return advice;
  }
  // A later side loop can cut the stores off from every platform: a station they reach mends most other hitches.
  return adviceToLinkTheStores(state, data) ?? hitchHoldingUp(state, data, goalNeedsOf(state, data, milestoneId)) ?? advice;
}

function watchFor(state: GameState, milestoneId: MilestoneId, achieved: number, adviceId: AdviceId): GoalWatch {
  const known = watchByState.get(state);
  if (known !== undefined && known.milestoneId === milestoneId && known.achieved === achieved && state.tick >= known.sinceTick) {
    return known;
  }
  const fresh = { milestoneId, achieved, sinceTick: state.tick, adviceIdThen: adviceId };
  watchByState.set(state, fresh);
  return fresh;
}

/**
 * The first hitch that holds up the goal: goods no cart fetches first, then
 * stations. A station without trains counts only where the island has a
 * train, as before the first train none has any.
 */
function hitchHoldingUp(state: GameState, data: GameData, needs: GoalNeeds): Advice | null {
  const view = cartViewOf(state, data);
  const goodsOf = (hitch: CartHitch) => (hitch.kind === 'producerUnreachable' ? hitch.resources : [hitch.resource]);
  const carts = cartHitches(state, data, view).filter((hitch) => hitch.kind !== 'cartsIdleWhileGoodsWait' && holdsUpGoal(needs, hitch.islandId, goodsOf(hitch)));
  const hasTrains = (islandId: IslandId) => Object.keys(state.railways[islandId]?.trains ?? {}).length > 0;
  const stations = stationHitches(state, data, view).filter(
    (hitch) => hasTrains(hitch.islandId) && holdsUpGoal(needs, hitch.islandId, hitch.kind === 'platformFull' ? hitch.resources : []),
  );
  const [firstCart] = carts;
  if (firstCart !== undefined) {
    return cartHitchAdvice(state, data, firstCart);
  }
  const [firstStation] = stations;
  return firstStation === undefined ? null : stationHitchAdvice(state, data, firstStation);
}

function cartHitchAdvice(state: GameState, data: GameData, hitch: CartHitch): Advice {
  const name = buildingName(state, data, hitch.producerId);
  const text =
    hitch.kind === 'producerUnreachable'
      ? stalledGoalText.producerUnreachable(name, resourceListWords(data, hitch.resources))
      : stalledGoalText.outputWithNowhereToGo(name, resourceWords(data, hitch.resource));
  return problem('goalStalled', text, null, hitch.producerId);
}

function stationHitchAdvice(state: GameState, data: GameData, hitch: StationHitch): Advice {
  const name = stationName(state, hitch.stationId);
  switch (hitch.kind) {
    case 'platformFull':
      return problem('goalStalled', stalledGoalText.platformFull(name, resourceListWords(data, hitch.resources)), null, null);
    case 'stationUnreachable':
      return problem('goalStalled', stalledGoalText.stationUnreachable(name), null, null);
    case 'stationWithoutTrains':
      return problem('goalStalled', stalledGoalText.stationWithoutTrains(name), null, null);
  }
}
