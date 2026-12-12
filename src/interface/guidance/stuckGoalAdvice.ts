// A safety net under the goal card. When the goal has not moved for a good
// while and the card only says to wait, or keeps giving the advice it gave
// when the goal stopped, the card names the likeliest hitch in how goods
// move instead: the same findings the debug window's Logistics tab lists
// (see transportHitches), worded for the player. Where none is found the
// advice stands as it is.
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
import { homeIslandId, ironIslandId } from './islandFacts';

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
  return likeliestHitch(state, data) ?? advice;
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
 * The first hitch on the islands the goals are played on: goods no cart
 * fetches first, then stations. A station without trains counts only where
 * the island has a train, as before the first train none has any.
 */
function likeliestHitch(state: GameState, data: GameData): Advice | null {
  const isPlayed = (islandId: IslandId) => islandId === homeIslandId || islandId === ironIslandId;
  const view = cartViewOf(state, data);
  const carts = cartHitches(state, data, view).filter((hitch) => isPlayed(hitch.islandId) && hitch.kind !== 'cartsIdleWhileGoodsWait');
  const hasTrains = (islandId: IslandId) => Object.keys(state.railways[islandId]?.trains ?? {}).length > 0;
  const stations = stationHitches(state, data, view).filter((hitch) => isPlayed(hitch.islandId) && hasTrains(hitch.islandId));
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
