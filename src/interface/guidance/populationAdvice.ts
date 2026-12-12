// What the population figures say to do. Each figure that points at a hitch
// (people hungry, people with no work, posts nobody fills, long trips to
// work, sites nobody builds, newcomers held back) comes with one line about
// it and the same kind of one-tap step the goal card gives (see
// settlerAdvice and workforceAdvice). The goal card itself raises the
// balance hitches (more posts than people, more people than posts, settlers
// held back for want of food or work) when it would otherwise only be waiting.

import type { GameData } from '../../game-data';
import type { GameState } from '../../simulation';
import { siteReportOf } from '../queries/construction';
import { constructionSitesOn, joblessCount, postsBeyondHands, type PopulationFigures } from '../queries/population';
import { populationText } from '../text';
import type { Advice } from './adviceTypes';
import { adviceWhileUnderConstruction } from './constructionAdvice';
import { adviceWhenSettlersCannotEat } from './hungerAdvice';
import { adviceForHunger, adviceForSettlersHeldBack, adviceToGiveNewcomersWork } from './settlerAdvice';
import { adviceForEmptyPosts, adviceForJoblessOutOfReach, adviceForLongCommutes, adviceForMorePeopleThanPosts } from './workforceAdvice';

/** A cottage's worth of empty posts: fewer fill up from the next cottage anyway. */
const emptyPostsWorthACottage = 2;
/** A cottage's worth of idle hands: fewer find work on the next building site anyway. */
const joblessWorthAWorkplace = 4;
/** Spare beds enough to fill a workplace's posts: worth building one so settlers come. */
const spareBedsWorthAWorkplace = 2;

export type PopulationSignalKind =
  | 'hungry'
  | 'joblessNothingInReach'
  | 'joblessNoFreePosts'
  | 'emptyPosts'
  | 'longCommute'
  | 'sitesWithoutBuilders'
  | 'settlersHeldBack';

/** A figure that points at a hitch: its label, and the advice behind it. */
export interface PopulationSignal {
  readonly kind: PopulationSignalKind;
  readonly label: string;
  readonly advice: Advice;
}

/** Every hitch the island's figures show, most pressing first. */
export function populationSignals(state: GameState, data: GameData, figures: PopulationFigures): PopulationSignal[] {
  const islandId = figures.islandId;
  const signals: PopulationSignal[] = [];
  if (figures.hungry > 0) {
    signals.push({ kind: 'hungry', label: populationText.hungryLabel(figures.hungry), advice: adviceForHunger(state, data, islandId, figures.hungry) });
  }
  const unreachable = adviceForJoblessOutOfReach(state, data, islandId, figures.joblessNothingInReach);
  if (unreachable !== null) {
    signals.push({ kind: 'joblessNothingInReach', label: populationText.joblessNothingInReachLabel(figures.joblessNothingInReach), advice: unreachable });
  }
  const morePeople = figures.joblessNoFreePosts > 0 ? adviceForMorePeopleThanPosts(state, data, islandId, figures.joblessNoFreePosts) : null;
  if (morePeople !== null) {
    signals.push({ kind: 'joblessNoFreePosts', label: populationText.joblessNoFreePostsLabel(figures.joblessNoFreePosts), advice: morePeople });
  }
  const morePosts = figures.emptyPosts > 0 ? adviceForEmptyPosts(state, data, figures) : null;
  if (morePosts !== null) {
    signals.push({ kind: 'emptyPosts', label: populationText.emptyPostsLabel(figures.emptyPosts), advice: morePosts });
  }
  const longTrips = adviceForLongCommutes(state, data, figures);
  if (longTrips !== null && figures.typicalCommuteSeconds !== null) {
    signals.push({ kind: 'longCommute', label: populationText.longCommuteLabel(Math.round(figures.typicalCommuteSeconds)), advice: longTrips });
  }
  const unbuilt = constructionSitesOn(state, islandId).filter((site) => siteReportOf(state, data, site).isCompanyCrewAlone);
  const [slowestUnbuilt] = unbuilt;
  if (slowestUnbuilt !== undefined && joblessCount(figures) === 0) {
    signals.push({
      kind: 'sitesWithoutBuilders',
      label: populationText.siteWithoutBuildersLabel(unbuilt.length),
      advice: adviceWhileUnderConstruction(state, data, slowestUnbuilt),
    });
  }
  const heldBack = adviceForSettlersHeldBack(state, data, figures);
  if (heldBack !== null) {
    signals.push({ kind: 'settlersHeldBack', label: heldBack.label, advice: heldBack.advice });
  }
  return signals;
}

/**
 * For the goal card, while it would otherwise only wait: a hitch in the
 * balance of people and posts big enough to be worth a building.
 */
export function adviceOnPopulationBalance(state: GameState, data: GameData, figures: PopulationFigures): Advice | null {
  if (figures.settlerHoldUp === 'noFoodInReach') {
    return adviceWhenSettlersCannotEat(state, data, figures.islandId);
  }
  if (figures.settlerHoldUp === 'noWorkWaiting' && figures.spareBeds >= spareBedsWorthAWorkplace && figures.sitesUnderConstruction === 0) {
    const advice = adviceToGiveNewcomersWork(state, data, figures.islandId);
    if (advice !== null) {
      return advice;
    }
  }
  if (postsBeyondHands(figures) >= emptyPostsWorthACottage) {
    const advice = adviceForEmptyPosts(state, data, figures);
    if (advice?.tone === 'problem' || advice?.tone === 'step') {
      return advice;
    }
  }
  if (figures.joblessNoFreePosts >= joblessWorthAWorkplace && figures.sitesUnderConstruction === 0) {
    return adviceForMorePeopleThanPosts(state, data, figures.islandId, figures.joblessNoFreePosts);
  }
  return null;
}

