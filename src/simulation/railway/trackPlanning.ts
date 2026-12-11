// planTrack: turns the tiles of a drag into a plan the interface can draw
// and the player can confirm (docs/GAME_DESIGN.md section 8, "Laying track").
// The drag is tidied (dragCleaning), fitted to the island's railway
// (planAttachment) and checked tile by tile (planChecks); the plan reports
// length, cost, steepest climb, slopes, bridges, lap time before and after,
// and every refusal in route order. Nothing is changed.

import type { ResourceAmounts } from '../../game-data';
import type { RailwaySettings } from '../../game-data/railway';
import { addAmounts, covers, shortfallBetween } from '../economy/resourceAmounts';
import type { IslandId } from '../entityIds';
import type { TileCoordinate } from '../world/worldState';
import { cleanDrag } from './dragCleaning';
import { attachRoute } from './planAttachment';
import { checkRoute } from './planChecks';
import { describeLayout } from './railwayLayout';
import { lapSeconds, referenceTrainForTiming } from './railwayQueries';
import type { Railway, TrackTile } from './railwayState';
import { applyTrackPlan } from './trackApplication';
import { islandOfLand, type TrackGround } from './trackGround';
import type { TrackPlan, TrackRefusal } from './trackPlan';

export interface TrackPlanningOptions {
  /** What the island's storehouses hold; if given, a plan costing more is refused. */
  readonly availableResources?: ResourceAmounts;
}

export function planTrack(
  ground: TrackGround,
  railways: Readonly<Record<IslandId, Railway>>,
  drawnTiles: readonly TileCoordinate[],
  settings: RailwaySettings,
  options: TrackPlanningOptions = {},
): TrackPlan {
  const cleaned = cleanDrag(drawnTiles, settings.longestWiggleTiles);
  const islandId = cleaned.map((tile) => islandOfLand(ground, tile)).find((island) => island !== null) ?? null;
  if (islandId === null) {
    return refusedPlan(cleaned, { reason: 'offTheIsland', tile: cleaned[0] ?? { column: 0, row: 0 } });
  }
  const railway = railways[islandId];
  const layout = railway === undefined ? null : describeLayout(railway);
  const attachment = attachRoute(layout, cleaned);
  const checked = checkRoute(ground, layout, attachment, islandId, settings);
  const cost = costOf(checked.newTiles, settings);
  const refusals = [...checked.refusals, ...affordabilityRefusals(cost, options)];
  const climbs = climbsAlong(attachment.route, checked.railLevels, checked.newTiles);
  const plan: TrackPlan = {
    islandId,
    kind: attachment.kind,
    routeTiles: attachment.route,
    newTiles: checked.newTiles,
    startsFrom: attachment.startsFrom,
    joinsOnto: attachment.joinsOnto,
    lengthTiles: checked.newTiles.length,
    cost,
    steepestClimbLevels: climbs.steepest,
    slopeCount: climbs.slopes,
    bridges: checked.bridges,
    lapSecondsBefore: null,
    lapSecondsAfter: null,
    refusals,
    isBuildable: refusals.length === 0,
  };
  return { ...plan, ...lapSecondsBeforeAndAfter(railway, plan, settings) };
}

export function costOf(trackTiles: readonly TrackTile[], settings: RailwaySettings): ResourceAmounts {
  return trackTiles.reduce<ResourceAmounts>(
    (total, trackTile) => addAmounts(total, trackTile.isBridge ? settings.bridgeCostPerTile : settings.trackCostPerTile),
    {},
  );
}

function affordabilityRefusals(cost: ResourceAmounts, options: TrackPlanningOptions): TrackRefusal[] {
  if (options.availableResources === undefined || covers(options.availableResources, cost)) {
    return [];
  }
  return [{ reason: 'cannotAfford', missingResources: shortfallBetween(options.availableResources, cost) }];
}

/** Steepest step and number of slopes along the route, leaving out bridges (which are level). */
function climbsAlong(
  route: readonly TileCoordinate[],
  railLevels: readonly number[],
  newTiles: readonly TrackTile[],
): { steepest: number; slopes: number } {
  const bridgeKeys = new Set(newTiles.filter((trackTile) => trackTile.isBridge).map((trackTile) => `${trackTile.tile.column},${trackTile.tile.row}`));
  let steepest = 0;
  let slopes = 0;
  for (let index = 1; index < route.length; index += 1) {
    const before = route[index - 1];
    const here = route[index];
    if (before === undefined || here === undefined || bridgeKeys.has(`${before.column},${before.row}`) || bridgeKeys.has(`${here.column},${here.row}`)) {
      continue;
    }
    const climb = Math.abs((railLevels[index] ?? 0) - (railLevels[index - 1] ?? 0));
    steepest = Math.max(steepest, climb);
    slopes += climb > 0 ? 1 : 0;
  }
  return { steepest, slopes };
}

/** Lap time of the reference train now and with the plan laid (worked out on a copy), so the player can compare. */
function lapSecondsBeforeAndAfter(
  railway: Railway | undefined,
  plan: TrackPlan,
  settings: RailwaySettings,
): Pick<TrackPlan, 'lapSecondsBefore' | 'lapSecondsAfter'> {
  const timing = referenceTrainForTiming(settings);
  const lapSecondsBefore = railway === undefined ? null : lapSeconds(railway, timing, settings);
  if (!plan.isBuildable || plan.islandId === null) {
    return { lapSecondsBefore, lapSecondsAfter: null };
  }
  const copies: Record<IslandId, Railway> = railway === undefined ? {} : { [plan.islandId]: structuredClone(railway) };
  const applied = applyTrackPlan(copies, plan, (category) => `${category}-planned`);
  return { lapSecondsBefore, lapSecondsAfter: applied === null ? null : lapSeconds(applied.railway, timing, settings) };
}

function refusedPlan(routeTiles: readonly TileCoordinate[], refusal: TrackRefusal): TrackPlan {
  return {
    islandId: null,
    kind: null,
    routeTiles,
    newTiles: [],
    startsFrom: null,
    joinsOnto: null,
    lengthTiles: 0,
    cost: {},
    steepestClimbLevels: 0,
    slopeCount: 0,
    bridges: [],
    lapSecondsBefore: null,
    lapSecondsAfter: null,
    refusals: [refusal],
    isBuildable: false,
  };
}
