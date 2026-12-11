// Advice while a building is still a construction site: say who is raising
// it and roughly how long it has left, pointing at the site, so the player
// knows the wait is the work going on and not a fault.

import type { GameData } from '../../game-data';
import type { Building, GameState } from '../../simulation';
import { roundedUpToFiveSeconds, siteReportOf } from '../queries/construction';
import { buildingName } from '../queries/names';
import { guidanceText, theBuildingWords } from '../text';
import { waiting } from './adviceTones';
import type { Advice } from './adviceTypes';

/** "The crew is still raising the cottage: about 40 seconds to go", about the site. */
export function adviceWhileUnderConstruction(state: GameState, data: GameData, site: Building): Advice {
  const report = siteReportOf(state, data, site);
  const theBuilding = theBuildingWords(buildingName(state, data, site.id));
  const secondsToGo = roundedUpToFiveSeconds(report.secondsToGo);
  const text = report.isPioneerCrew
    ? guidanceText.constructionByPioneers(theBuilding, secondsToGo)
    : report.isCompanyCrewAlone
      ? guidanceText.constructionByCompanyCrewAlone(theBuilding, secondsToGo)
      : guidanceText.constructionUnderWay(theBuilding, secondsToGo);
  return waiting('waitForConstruction', text, site.id);
}

/** Whether the advice only asks the player to wait for a building to go up. */
export function isWaitForConstruction(advice: Advice | null): advice is Advice {
  return advice?.id === 'waitForConstruction';
}

/**
 * The first advice that asks the player to act, if any; otherwise the first
 * wait for construction. A site going up should not hold back a step the
 * player could take meanwhile.
 */
export function firstStepBeforeWaiting(candidates: readonly (Advice | null)[]): { readonly step: Advice | null; readonly wait: Advice | null } {
  const step = candidates.find((advice): advice is Advice => advice !== null && !isWaitForConstruction(advice)) ?? null;
  const wait = candidates.find(isWaitForConstruction) ?? null;
  return { step, wait };
}
