// Removing track stretch by stretch, with most of its cost refunded
// (docs/GAME_DESIGN.md section 8, "Laying track"). The player drags along the
// track to remove. The railway must stay one connected piece, so a stretch
// may be:
// - the far part of a branch, out to its end, or the whole branch;
// - a stretch at either end of an open main line, or all of it;
// - any stretch of a loop, which opens the loop there.
// Stations must be removed first, and a junction may neither be removed nor
// be left at the end of the line while its branch remains. The trains must
// still fit on what is left; trains standing on the removed stretch are
// lifted off and set down elsewhere (trackChangeRecovery).

import type { ResourceAmounts } from '../../game-data';
import type { RailwaySettings } from '../../game-data/railway';
import type { TileCoordinate } from '../world/worldState';
import { mainLineHolds, wagonCountsOf } from './railwayCapacity';
import { describeLayout, type RailwayLayout, type TrackPlace } from './railwayLayout';
import type { Railway, TrackTile } from './railwayState';
import { keepTrainsOnTrack, type TrackChangeOutcome } from './trackChangeRecovery';
import { costOf } from './trackPlanning';
import { scaledDown } from './trainPurchase';
import { tileKey } from './tileSteps';

export type TrackRemovalRefusal =
  | { readonly reason: 'noTrackHere'; readonly tile: TileCoordinate }
  | { readonly reason: 'notOneStretch'; readonly tile: TileCoordinate } // Remove main line and branch separately.
  | { readonly reason: 'wouldSplitRailway'; readonly tile: TileCoordinate } // Remove from an end, or open the loop.
  | { readonly reason: 'stationInTheWay'; readonly tile: TileCoordinate }
  | { readonly reason: 'branchInTheWay'; readonly tile: TileCoordinate } // Remove the branch first.
  | { readonly reason: 'trainsWouldNotFit'; readonly tile: TileCoordinate }; // Remove a train first.

export interface TrackRemovalPlan {
  readonly tilesToRemove: readonly TileCoordinate[];
  readonly refund: ResourceAmounts;
  readonly refusal: TrackRemovalRefusal | null;
}

interface Selection {
  readonly line: 'main' | string;
  readonly indices: number[];
}

export function planTrackRemoval(railway: Railway, draggedTiles: readonly TileCoordinate[], settings: RailwaySettings): TrackRemovalPlan {
  const layout = describeLayout(railway);
  const uniqueTiles = [...new Map(draggedTiles.map((tile) => [tileKey(tile), tile])).values()];
  const places = uniqueTiles.map((tile) => ({ tile, place: layout.placeByKey.get(tileKey(tile)) }));
  const offTrack = places.find((entry) => entry.place === undefined);
  const firstTile = uniqueTiles[0] ?? { column: 0, row: 0 };
  if (offTrack !== undefined || places.length === 0) {
    return refused({ reason: 'noTrackHere', tile: offTrack?.tile ?? firstTile });
  }
  const lineOf = (place: TrackPlace | undefined) => (place?.line === 'branch' ? place.branchId : 'main');
  const line = lineOf(places[0]?.place);
  const otherLine = places.find((entry) => lineOf(entry.place) !== line);
  if (otherLine !== undefined) {
    return refused({ reason: 'notOneStretch', tile: otherLine.tile });
  }
  const selection: Selection = { line, indices: places.map((entry) => entry.place?.index ?? 0).sort((first, second) => first - second) };
  const removed = removedTrackTiles(railway, selection);
  const refusal = findRemovalRefusal(railway, layout, selection, removed, settings);
  const refund = scaledDown(costOf(removed, settings), settings.trackRefundFraction);
  return { tilesToRemove: removed.map((trackTile) => trackTile.tile), refund, refusal };
}

export type TrackRemovalResult =
  | { readonly removed: true; readonly refund: ResourceAmounts; readonly trains: TrackChangeOutcome }
  | { readonly removed: false; readonly refusal: TrackRemovalRefusal };

export function removeTrack(railway: Railway, draggedTiles: readonly TileCoordinate[], settings: RailwaySettings): TrackRemovalResult {
  const plan = planTrackRemoval(railway, draggedTiles, settings);
  if (plan.refusal !== null) {
    return { removed: false, refusal: plan.refusal };
  }
  const removedKeys = new Set(plan.tilesToRemove.map(tileKey));
  const layout = describeLayout(railway);
  const firstRemovedPlace = layout.placeByKey.get(tileKey(plan.tilesToRemove[0] ?? { column: -1, row: -1 }));
  if (firstRemovedPlace?.line === 'branch') {
    removeFromBranch(railway, firstRemovedPlace.branchId, removedKeys);
  } else {
    removeFromMainLine(railway, removedKeys);
  }
  return { removed: true, refund: plan.refund, trains: keepTrainsOnTrack(railway, settings) };
}

function removedTrackTiles(railway: Railway, selection: Selection): TrackTile[] {
  const tiles = selection.line === 'main' ? railway.mainLine.tiles : (railway.branches[selection.line]?.tiles ?? []);
  return selection.indices.map((index) => tiles[index]).filter((trackTile): trackTile is TrackTile => trackTile !== undefined);
}

function findRemovalRefusal(
  railway: Railway,
  layout: RailwayLayout,
  selection: Selection,
  removed: readonly TrackTile[],
  settings: RailwaySettings,
): TrackRemovalRefusal | null {
  const firstTile = removed[0]?.tile ?? { column: 0, row: 0 };
  const station = removed.find((trackTile) => layout.stationByKey.has(tileKey(trackTile.tile)));
  if (station !== undefined) {
    return { reason: 'stationInTheWay', tile: station.tile };
  }
  const junction = removed.find((trackTile) => layout.branchByJunctionKey.has(tileKey(trackTile.tile)));
  if (junction !== undefined) {
    return { reason: 'branchInTheWay', tile: junction.tile };
  }
  if (!keepsRailwayInOnePiece(railway, selection)) {
    return { reason: 'wouldSplitRailway', tile: firstTile };
  }
  const newEnds = selection.line === 'main' ? endsLeftOnMainLine(railway, selection.indices) : [];
  const junctionAtEnd = newEnds.find((end) => layout.branchByJunctionKey.has(tileKey(end)));
  if (junctionAtEnd !== undefined) {
    return { reason: 'branchInTheWay', tile: junctionAtEnd };
  }
  if (selection.line === 'main' && !mainLineHolds(railway, wagonCountsOf(railway), settings, railway.mainLine.tiles.length - removed.length, false, 0)) {
    return { reason: 'trainsWouldNotFit', tile: firstTile };
  }
  return null;
}

function keepsRailwayInOnePiece(railway: Railway, selection: Selection): boolean {
  const indices = selection.indices;
  const count = selection.line === 'main' ? railway.mainLine.tiles.length : (railway.branches[selection.line]?.tiles.length ?? 0);
  const isRun = indices.every((index, position) => position === 0 || index === (indices[position - 1] ?? 0) + 1);
  const first = indices[0] ?? 0;
  const last = indices[indices.length - 1] ?? 0;
  if (selection.line !== 'main') {
    return isRun && last === count - 1;
  }
  if (railway.mainLine.isLoop) {
    return isRun || isRunWrappingRound(indices, count);
  }
  return isRun && (first === 0 || last === count - 1);
}

/** On a loop a stretch may run over the join between the last tile and the first. */
function isRunWrappingRound(sortedIndices: readonly number[], count: number): boolean {
  const gaps = sortedIndices.filter((index, position) => position > 0 && index !== (sortedIndices[position - 1] ?? 0) + 1);
  return gaps.length === 1 && sortedIndices[0] === 0 && sortedIndices[sortedIndices.length - 1] === count - 1;
}

/** The main line's end tiles once the stretch is gone. */
function endsLeftOnMainLine(railway: Railway, removedIndices: readonly number[]): TileCoordinate[] {
  const removed = new Set(removedIndices);
  const kept = railway.mainLine.tiles.filter((_tile, index) => !removed.has(index));
  if (kept.length === 0) {
    return [];
  }
  return remainingLineInOrder(railway, removed).filter((_tile, index, line) => index === 0 || index === line.length - 1).map((trackTile) => trackTile.tile);
}

/** What is left of the main line, in order from one end to the other. */
function remainingLineInOrder(railway: Railway, removed: ReadonlySet<number>): TrackTile[] {
  const tiles = railway.mainLine.tiles;
  if (!railway.mainLine.isLoop) {
    return tiles.filter((_tile, index) => !removed.has(index));
  }
  const firstKeptAfterGap = tiles.findIndex((_tile, index) => !removed.has(index) && removed.has((index - 1 + tiles.length) % tiles.length));
  const start = firstKeptAfterGap === -1 ? 0 : firstKeptAfterGap;
  const rotated = [...tiles.slice(start), ...tiles.slice(0, start)];
  const rotatedRemoved = (position: number) => removed.has((position + start) % tiles.length);
  return rotated.filter((_tile, position) => !rotatedRemoved(position));
}

function removeFromMainLine(railway: Railway, removedKeys: ReadonlySet<string>): void {
  const removedIndices = new Set(
    railway.mainLine.tiles.flatMap((trackTile, index) => (removedKeys.has(tileKey(trackTile.tile)) ? [index] : [])),
  );
  railway.mainLine = { tiles: remainingLineInOrder(railway, removedIndices), isLoop: false };
}

function removeFromBranch(railway: Railway, branchId: string, removedKeys: ReadonlySet<string>): void {
  const branch = railway.branches[branchId];
  if (branch === undefined) {
    return;
  }
  branch.tiles = branch.tiles.filter((trackTile) => !removedKeys.has(tileKey(trackTile.tile)));
  if (branch.tiles.length === 0) {
    delete railway.branches[branchId];
  }
}

function refused(refusal: TrackRemovalRefusal): TrackRemovalPlan {
  return { tilesToRemove: [], refund: {}, refusal };
}
