// Turns any refusal the simulation can give into the company's words: the
// plain reasons straight from the catalogue, and the detailed ones (track,
// roads, stations, trains, a shortfall) with their details filled in. Used
// by the refusal toasts and the drawing bar alike.

import type { GameData, ResourceAmounts } from '../../game-data';
import type { Refusal, RoadRefusal, StretchRefusal, StretchRefusalReason, WakingRefusal, WakingRefusalReason } from '../../simulation';
import { amountsAsList, describeAmounts } from '../queries/affordability';
import { buildMenuText, refusalMessages, roadRefusalText, stationRefusalText, trackRefusalText, trainPurchaseRefusalText, trainRefitRefusalText, wakingRefusalText } from '../text';

export function refusalWords(refusal: Refusal, data: GameData): string {
  switch (refusal.reason) {
    case 'cannotAfford': {
      const missing = missingWords(refusal.missingResources, data);
      return missing === '' ? refusalMessages.cannotAfford : buildMenuText.missing(missing);
    }
    case 'trackNotBuildable':
      return trackRefusalWords(refusal.trackRefusal, data);
    case 'roadNotBuildable':
      return roadRefusalWords(refusal.roadRefusal, data);
    case 'stationNotPlaceable':
      return stationRefusalText[refusal.stationRefusal];
    case 'trainNotBought':
      return trainPurchaseRefusalText[refusal.purchaseRefusal];
    case 'trainNotRefitted':
      return trainRefitRefusalText[refusal.refitRefusal];
    default:
      return refusalMessages[refusal.reason];
  }
}

type TrackRefusalByReason = { readonly [Reason in StretchRefusalReason]: Extract<StretchRefusal, { reason: Reason }> };

export function trackRefusalWords(refusal: StretchRefusal, data: GameData): string {
  const missing = refusal.reason === 'cannotAfford' ? missingWords(refusal.missingResources, data) : '';
  return wordsForTrackRefusal(refusal.reason, refusal, missing);
}

/** Taking the reason apart from the refusal lets each reason's words see its own details. */
function wordsForTrackRefusal<Reason extends StretchRefusalReason>(reason: Reason, refusal: TrackRefusalByReason[Reason], missing: string): string {
  return trackRefusalText[reason](refusal, missing);
}

type WakingRefusalByReason = { readonly [Reason in WakingRefusalReason]: Extract<WakingRefusal, { reason: Reason }> };

export function wakingRefusalWords(refusal: WakingRefusal): string {
  return wordsForWakingRefusal(refusal.reason, refusal);
}

function wordsForWakingRefusal<Reason extends WakingRefusalReason>(reason: Reason, refusal: WakingRefusalByReason[Reason]): string {
  return wakingRefusalText[reason](refusal);
}

type RoadRefusalReason = RoadRefusal['reason'];
type RoadRefusalByReason = { readonly [Reason in RoadRefusalReason]: Extract<RoadRefusal, { reason: Reason }> };

export function roadRefusalWords(refusal: RoadRefusal, data: GameData): string {
  const missing = refusal.reason === 'cannotAfford' ? missingWords(refusal.missingResources, data) : '';
  return wordsForRoadRefusal(refusal.reason, refusal, missing);
}

function wordsForRoadRefusal<Reason extends RoadRefusalReason>(reason: Reason, refusal: RoadRefusalByReason[Reason], missing: string): string {
  return roadRefusalText[reason](refusal, missing);
}

function missingWords(amounts: ResourceAmounts, data: GameData): string {
  return describeAmounts(amountsAsList(amounts, data), data);
}
