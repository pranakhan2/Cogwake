// Why the leg the player drew stops short of where they aimed, in the
// hand-drawn railway's terms: the leg is searched again with the rules bent
// and the first rule it must break is the true cause, shown where it lies
// (routing/firstRuleBroken); failing that, the first thing on the straight
// line towards the target (routing/whyRouteStops).

import type { RailwaySettings } from '../../game-data/railway';
import { firstRuleBroken } from '../routing/firstRuleBroken';
import { freeCell, tileOfIndexIn, type RouteGrid } from '../routing/routeGrid';
import { whyRouteStops } from '../routing/whyRouteStops';
import type { TileCoordinate } from '../world/worldState';
import type { RouteStop } from '../routing/routeTypes';
import { searchLeg, type LegRequest } from './legSearch';

export function whyLegStops(leg: LegRequest, stoppedAt: TileCoordinate, target: TileCoordinate, targetIsElsewhere: boolean, settings: RailwaySettings): RouteStop {
  const grid: RouteGrid = leg.grid;
  if (!targetIsElsewhere) {
    const bent = searchLeg({ ...leg, bendsRules: true });
    const rules = {
      largestClimbLevels: settings.largestClimbBetweenTrackTilesLevels,
      longestBridgeSpanTiles: settings.longestBridgeSpanTiles,
      mayPassTrack: (before: number | undefined, _track: number, after: number | undefined) => before === undefined || after === undefined,
    };
    const broken = bent.reachedGoal ? firstRuleBroken(grid, bent.tileIndices, rules) : null;
    if (broken !== null) {
      return { reason: broken.reason, tile: target, causeTile: tileOfIndexIn(grid.widthTiles, broken.tileIndex) };
    }
  }
  const largestClimbLevels = settings.largestClimbBetweenTrackTilesLevels;
  return { reason: whyRouteStops({ grid, stoppedAt, target, targetIsElsewhere, largestClimbLevels, mayPass: (cell) => cell === freeCell }), tile: target };
}
