// What it means for a building to be a construction site. A site has been
// paid for and stands on its tile, but provides nothing until it is
// complete: no storage, catchment, housing, production, worker posts,
// station service or harbour.

import type { Building } from './buildingState';

export function isUnderConstruction(building: Building): boolean {
  return building.construction !== null;
}

export function isComplete(building: Building): boolean {
  return building.construction === null;
}

/** How much of the site's work is done, from 0 to 1; 1 for a complete building. */
export function constructionProgress(building: Building): number {
  const construction = building.construction;
  if (construction === null) {
    return 1;
  }
  return Math.min(1, construction.workDoneSeconds / construction.workRequiredSeconds);
}
