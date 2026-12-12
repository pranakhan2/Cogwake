// Fetches the interface's pictures while the splash shows, so the guide's
// welcome and the top bar's icons appear at once when a game begins.

import type { GuideExpression } from '../art';
import { buildingPictureUrl, guideFullFigureUrl, guidePortraitUrl, resourceIconUrl, workerIconUrl } from '../art';
import { buildingKinds, resourceKinds } from '../../game-data';

const guideExpressions: readonly GuideExpression[] = ['smirk', 'laugh', 'thinking'];

export function preloadGameArt(): void {
  const urls = [
    guideFullFigureUrl,
    ...guideExpressions.map(guidePortraitUrl),
    ...resourceKinds.map(resourceIconUrl),
    ...buildingKinds.map(buildingPictureUrl),
    workerIconUrl,
  ];
  for (const url of urls) {
    const picture = new Image();
    picture.decoding = 'async';
    picture.src = url;
  }
}
