// How a running train claims the track ahead of it. It reserves tiles along
// its way (choosing at each diverge the exit towards its next call) as far
// as it could need to brake, plus its following gap. A tile held by another
// train stops the reservation there. A junction is reserved only together
// with its clearance run (clearanceRuns), all at once, or not at all.
// Junctions serve trains in turn: the train waiting longest for a junction is
// first in line there, and no other may take a run from it meanwhile. A train
// kept waiting a while (detourAfterWaitingSeconds) by a train that is itself
// held up, or by its own tail where a short circuit brings the way on back
// round to it, takes any free run on, not only the one towards its call, and
// finds its way from wherever that leads; that is what keeps trains from
// holding each other up for good (trainCapacity). It does not turn aside for
// a train that is only calling at a station or passing.

import { tileKey } from '../railway/tileSteps';
import type { TileCoordinate } from '../world/worldState';
import { freeClearanceRun } from './clearanceRuns';
import type { LoopStationId, LoopTrain, LoopTrainId } from './loopRailwayState';
import type { MovementContext } from './movementContext';
import { exitsByPreference, nextTileTowards } from './routeTables';
import { isHeldByAnother } from './trackHolding';
import { isJunction, type TrackNetwork } from './trackNetwork';
import { junctionClearanceTiles } from './trainCapacity';

export type ReservationOutcome =
  | { readonly kind: 'enough' }
  | { readonly kind: 'blockedByTrain' }
  | { readonly kind: 'waitingForJunction'; readonly junction: TileCoordinate };

export function extendReservation(context: MovementContext, train: LoopTrain, towardsStationId: LoopStationId | null, wantedAheadTiles: number): ReservationOutcome {
  const { tables, settings } = context;
  const network = tables.network;
  const clearTiles = junctionClearanceTiles(train.wagons.length, settings);
  const ownTrail = new Set(train.trail.tiles.slice(1).map(tileKey));
  const isFree = (index: number) => {
    const tile = network.tiles[index]?.tile;
    return tile !== undefined && !isHeldByAnother(context.holding, tile, train.id) && !ownTrail.has(tileKey(tile));
  };
  const waitedLong = train.waitingSinceTick !== null && (context.tick - train.waitingSinceTick) * context.seconds >= settings.trains.detourAfterWaitingSeconds;
  const bestOnly = (from: number) => exitsByPreference(tables, from, towardsStationId, settings).slice(0, 1);
  const allWays = (from: number) => exitsByPreference(tables, from, towardsStationId, settings);
  while (1 - train.trail.frontProgressTiles + train.reservedTiles.length < wantedAheadTiles) {
    const lastIndex = lastHeldIndex(network, train);
    const next = lastIndex === undefined ? null : nextTileTowards(tables, lastIndex, towardsStationId, settings);
    if (next === null) {
      return { kind: 'blockedByTrain' };
    }
    if (!isJunction(network, next)) {
      if (!isFree(next)) {
        return { kind: 'blockedByTrain' };
      }
      reserve(context, train, [next]);
      continue;
    }
    const run = isOthersTurn(context.firstInLineAt, next, train.id)
      ? null
      : (freeClearanceRun(network, next, clearTiles, bestOnly, isFree) ??
        (waitedLong && bestRunHeldUp(context, train, next, clearTiles, bestOnly) ? freeClearanceRun(network, next, clearTiles, allWays, isFree) : null));
    if (run === null) {
      return { kind: 'waitingForJunction', junction: network.tiles[next]?.tile ?? { column: 0, row: 0 } };
    }
    reserve(context, train, run);
  }
  return { kind: 'enough' };
}

/** The network index of the last tile the train holds ahead: its last reserved tile, or the tile its front is heading into. */
export function lastHeldIndex(network: TrackNetwork, train: LoopTrain): number | undefined {
  const last = train.reservedTiles[train.reservedTiles.length - 1] ?? train.trail.tiles[0];
  return last === undefined ? undefined : network.indexByKey.get(tileKey(last));
}

/** Whether the best run on from the junction is blocked by a train that is itself held up, this one included. */
function bestRunHeldUp(context: MovementContext, train: LoopTrain, junction: number, clearTiles: number, bestOnly: (from: number) => readonly number[]): boolean {
  const network = context.tables.network;
  const run = freeClearanceRun(network, junction, clearTiles, bestOnly, () => true) ?? [];
  return run.some((index) => {
    const holder = context.holding.get(tileKey(network.tiles[index]?.tile ?? { column: -1, row: -1 }));
    return holder !== undefined && (holder === train.id || (context.railway.trains[holder]?.holdReason ?? null) !== null);
  });
}

function isOthersTurn(firstInLineAt: ReadonlyMap<number, LoopTrainId>, junction: number, trainId: LoopTrainId): boolean {
  const first = firstInLineAt.get(junction);
  return first !== undefined && first !== trainId;
}

function reserve(context: MovementContext, train: LoopTrain, indices: readonly number[]): void {
  for (const index of indices) {
    const tile = context.tables.network.tiles[index]?.tile;
    if (tile !== undefined) {
      train.reservedTiles.push({ ...tile });
      context.holding.set(tileKey(tile), train.id);
    }
  }
}

/** How far a train needs to see ahead: its braking distance at this speed, its following gap, and a tile to spare. */
export function wantedAheadTiles(speedTilesPerSecond: number, context: MovementContext): number {
  const trains = context.settings.trains;
  return (speedTilesPerSecond * speedTilesPerSecond) / (2 * trains.brakingTilesPerSecondSquared) + trains.followingGapTiles + 2;
}
