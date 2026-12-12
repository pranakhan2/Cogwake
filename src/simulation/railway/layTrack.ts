// Laying a planned stretch of track, and the order builders would lay it in.
//
// layTrack plans the route again against the railway as it is now, so a plan
// confirmed a while ago cannot be laid if something has changed meanwhile,
// and only then puts the tiles in. Trains are left where they are.
//
// When laying becomes a building job, builders lay track piece by piece from
// the end nearest existing track (docs/GAME_DESIGN.md section 8, "Built over
// time"). trackBuildSteps cuts a plan into those pieces: one tile at a time,
// except a bridge, which is finished as one piece together with its far bank,
// since a bridge that ends over water is no use. Each step carries a route
// that layTrack accepts on its own, so integration lays each step as the
// builders finish it and trains use only finished track.

import type { ResourceAmounts } from '../../game-data';
import type { RailwaySettings } from '../../game-data/railway';
import type { IslandId } from '../entityIds';
import type { TileCoordinate } from '../world/worldState';
import type { IssueRailwayId, Railway, TrackTile } from './railwayState';
import { applyTrackPlan } from './trackApplication';
import { keepTrainsOnTrack } from './trackChangeRecovery';
import type { TrackGround } from './trackGround';
import type { TrackPlan, TrackRefusal } from './trackPlan';
import { costOf, planTrack } from './trackPlanning';

export type LayTrackResult =
  | { readonly laid: true; readonly plan: TrackPlan; readonly railway: Railway; readonly newBranchId: string | null }
  | { readonly laid: false; readonly plan: TrackPlan; readonly refusal: TrackRefusal };

/** Lays the route (normally a plan's routeTiles) if it is still buildable. Paying is the caller's business. */
export function layTrack(
  ground: TrackGround,
  railways: Record<IslandId, Railway>,
  routeTiles: readonly TileCoordinate[],
  settings: RailwaySettings,
  issueId: IssueRailwayId,
): LayTrackResult {
  const plan = planTrack(ground, railways, routeTiles, settings);
  const [refusal] = plan.refusals;
  if (refusal !== undefined || !plan.isBuildable) {
    return { laid: false, plan, refusal: refusal ?? { reason: 'dragTooShort', tile: routeTiles[0] ?? { column: 0, row: 0 } } };
  }
  const applied = applyTrackPlan(railways, plan, issueId);
  if (applied === null) {
    return { laid: false, plan, refusal: { reason: 'offTheIsland', tile: routeTiles[0] ?? { column: 0, row: 0 } } };
  }
  keepTrainsOnTrack(applied.railway, settings);
  return { laid: true, plan, railway: applied.railway, newBranchId: applied.newBranchId };
}

export interface TrackBuildStep {
  /** The tiles this step lays, in order. */
  readonly tiles: readonly TrackTile[];
  /** The route to hand to layTrack once this step is built. */
  readonly routeTiles: readonly TileCoordinate[];
  readonly buildSeconds: number;
  readonly cost: ResourceAmounts;
}

export function trackBuildSteps(plan: TrackPlan, settings: RailwaySettings): TrackBuildStep[] {
  const groups = groupTilesIntoSteps(plan);
  const steps: TrackBuildStep[] = [];
  let laidSoFar: TileCoordinate | null = plan.startsFrom;
  groups.forEach((tiles, index) => {
    const isLast = index === groups.length - 1;
    const closingTile = isLast ? closingTileOf(plan) : null;
    const routeTiles = [
      ...(laidSoFar === null ? [] : [laidSoFar]),
      ...tiles.map((trackTile) => trackTile.tile),
      ...(closingTile === null ? [] : [closingTile]),
    ];
    steps.push({
      tiles,
      routeTiles,
      buildSeconds: tiles.reduce(
        (total, trackTile) => total + (trackTile.isBridge ? settings.buildSecondsPerBridgeTile : settings.buildSecondsPerTile),
        0,
      ),
      cost: costOf(tiles, settings),
    });
    laidSoFar = tiles[tiles.length - 1]?.tile ?? laidSoFar;
  });
  return steps;
}

/** One tile per step; a bridge with its far bank, or a level crossing with the tile beyond, as one step; the island's first track starts with two tiles. */
function groupTilesIntoSteps(plan: TrackPlan): TrackTile[][] {
  const groups: TrackTile[][] = [];
  let pending: TrackTile[] = [];
  const isFirstTrack = plan.kind === 'firstTrack' || plan.kind === 'firstLoop';
  for (const trackTile of plan.newTiles) {
    pending.push(trackTile);
    const needsSecondTile = isFirstTrack && groups.length === 0 && pending.length < 2;
    // A level crossing is laid with the tile after it, so the step can see the track runs straight over the road.
    if (!trackTile.isBridge && !trackTile.hasLevelCrossing && !needsSecondTile) {
      groups.push(pending);
      pending = [];
    }
  }
  if (pending.length > 0) {
    groups.push(pending);
  }
  return groups;
}

/** The tile the last step joins onto: the far end when closing a loop, or the first tile of a first loop. */
function closingTileOf(plan: TrackPlan): TileCoordinate | null {
  if (plan.kind === 'closeLoop') {
    return plan.joinsOnto;
  }
  if (plan.kind === 'firstLoop') {
    return plan.newTiles[0]?.tile ?? null;
  }
  return null;
}
