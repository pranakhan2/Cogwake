// Laying a hand-drawn stretch as works, and finishing it. layStretch plans
// the line again against the railway as it is now, so a plan confirmed a
// while ago cannot be laid if something has changed, and puts its tiles
// into the dormant track at once, marked as still to be laid. Builders lay
// them in the order they were drawn: one tile a step, a bridge with its far
// bank, a level crossing with the tile after it. When the last is laid the
// line it belongs to wakes if it is closed (waking.ts). Cancelling the works
// takes the whole stretch up again and refunds it in full: the line it was
// drawn from is left open where it was.

import type { ResourceAmounts } from '../../game-data';
import type { LoopRailwaySettings } from '../../game-data/loopRailway';
import { addAmounts } from '../economy/resourceAmounts';
import type { TrackGround } from '../railway/trackGround';
import { tileKey } from '../railway/tileSteps';
import type { TileCoordinate } from '../world/worldState';
import { addStretchTiles, withoutLooseLinks } from './dormantJoining';
import type { LoopRailwayEvent } from './loopRailwayEvents';
import type { IssueLoopRailwayId, LoopRailway, LoopStation, StretchBeingBuilt, TrackStretchId } from './loopRailwayState';
import type { PlannedTrackTile, StretchPlan, StretchRefusal } from './stretchPlan';
import { costOfTrackTiles, planStretch } from './stretchPlanning';
import { wakeReadyTrack } from './waking';

export interface StretchBuildStep {
  /** The tiles this step lays, in order. */
  readonly tiles: readonly PlannedTrackTile[];
  readonly buildSeconds: number;
  readonly cost: ResourceAmounts;
}

export type LayStretchResult =
  | { readonly laid: true; readonly plan: StretchPlan; readonly stretch: StretchBeingBuilt; readonly steps: readonly StretchBuildStep[] }
  | { readonly laid: false; readonly plan: StretchPlan; readonly refusal: StretchRefusal };

/** Starts the stretch's works if it is still buildable. Paying is the caller's business. */
export function layStretch(ground: TrackGround, railway: LoopRailway, lineTiles: readonly TileCoordinate[], settings: LoopRailwaySettings, issueId: IssueLoopRailwayId): LayStretchResult {
  const plan = planStretch(ground, railway, lineTiles, settings);
  const [refusal] = plan.refusals;
  if (refusal !== undefined || !plan.isBuildable) {
    return { laid: false, plan, refusal: refusal ?? { reason: 'dragTooShort', tile: lineTiles[0] ?? { column: 0, row: 0 } } };
  }
  const stretch: StretchBeingBuilt = { id: issueId('trackStretch'), tiles: plan.newTiles.map((planned) => ({ ...planned.tile })) };
  const dormantTrack = { ...railway.dormantTrack };
  addStretchTiles(dormantTrack, plan.lineTiles, plan.newTiles, stretch.id);
  railway.dormantTrack = dormantTrack;
  railway.stretchesBeingBuilt[stretch.id] = stretch;
  railway.trackRevision += 1;
  return { laid: true, plan, stretch, steps: stretchBuildSteps(plan.newTiles, settings) };
}

/** The steps builders lay the tiles in, in the order given. */
export function stretchBuildSteps(tiles: readonly PlannedTrackTile[], settings: LoopRailwaySettings): StretchBuildStep[] {
  const groups: PlannedTrackTile[][] = [];
  let pending: PlannedTrackTile[] = [];
  for (const trackTile of tiles) {
    pending.push(trackTile);
    if (!trackTile.isBridge && !trackTile.hasLevelCrossing) {
      groups.push(pending);
      pending = [];
    }
  }
  if (pending.length > 0) {
    groups.push(pending);
  }
  return groups.map((group) => ({
    tiles: group,
    buildSeconds: group.reduce((total, trackTile) => total + (trackTile.isBridge ? settings.track.buildSecondsPerBridgeTile : settings.track.buildSecondsPerTile), 0),
    cost: costOfTrackTiles(group, settings),
  }));
}

/** Builders laid these tiles of the stretch; when they were its last, its line wakes if it is closed. */
export function finishStretchStep(
  railway: LoopRailway,
  stretchId: TrackStretchId,
  laidTiles: readonly TileCoordinate[],
  settings: LoopRailwaySettings,
  issueId: IssueLoopRailwayId,
  tick: number,
): LoopRailwayEvent[] {
  const stretch = railway.stretchesBeingBuilt[stretchId];
  if (stretch === undefined) {
    return [];
  }
  const dormantTrack = { ...railway.dormantTrack };
  for (const tile of laidTiles) {
    const trackTile = dormantTrack[tileKey(tile)];
    if (trackTile?.stretchId === stretchId) {
      dormantTrack[tileKey(tile)] = { ...trackTile, stretchId: null };
    }
  }
  railway.dormantTrack = dormantTrack;
  railway.trackRevision += 1;
  if (stretch.tiles.some((tile) => dormantTrack[tileKey(tile)]?.stretchId === stretchId)) {
    return [];
  }
  delete railway.stretchesBeingBuilt[stretchId];
  return wakeReadyTrack(railway, settings, issueId, tick, stretch.tiles);
}

export interface CancelledStretch {
  /** The stretch and any closed stations on it (which hold nothing), in full. */
  readonly refund: ResourceAmounts;
}

/** Takes the whole stretch up again, laid tiles too, refunding it in full; null if it is not being built. */
export function cancelStretch(railway: LoopRailway, stretchId: TrackStretchId, settings: LoopRailwaySettings): CancelledStretch | null {
  const stretch = railway.stretchesBeingBuilt[stretchId];
  if (stretch === undefined) {
    return null;
  }
  const keys = new Set(stretch.tiles.map(tileKey));
  const going = stretch.tiles.map((tile) => railway.dormantTrack[tileKey(tile)]).filter((trackTile) => trackTile !== undefined);
  delete railway.stretchesBeingBuilt[stretchId];
  const removedStations = takeUpDormantTiles(railway, keys);
  return { refund: addStationRefund(costOfTrackTiles(going, settings), removedStations, settings) };
}

/** Removes dormant tiles, the closed stations on them and the links to them; returns the stations. */
export function takeUpDormantTiles(railway: LoopRailway, keys: ReadonlySet<string>): LoopStation[] {
  const dormantTrack = { ...railway.dormantTrack };
  keys.forEach((key) => delete dormantTrack[key]);
  railway.dormantTrack = dormantTrack;
  railway.dormantTrack = withoutLooseLinks(railway);
  railway.trackRevision += 1;
  const removedStations = Object.values(railway.closedStations).filter((station) => keys.has(tileKey(station.tile)));
  removedStations.forEach((station) => delete railway.closedStations[station.id]);
  return removedStations;
}

function addStationRefund(refund: ResourceAmounts, stations: readonly LoopStation[], settings: LoopRailwaySettings): ResourceAmounts {
  return stations.reduce<ResourceAmounts>((total) => addAmounts(total, settings.track.stationCost), refund);
}
