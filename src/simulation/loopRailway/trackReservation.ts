// How a running train claims the track ahead of it. It reserves tiles along
// its way (choosing at each diverge the exit towards its next call) as far
// as it could need to brake, plus its following gap. A tile held by another
// train stops the reservation there. A junction is reserved only together
// with its clearance run (clearanceRuns), all at once, or not at all, so
// the first train to reserve a merge passes and the other waits short of it;
// a train waiting for a junction notes since when, and the longest waiting
// moves first each tick, so a merge serves both lines in turn.

import { tileKey } from '../railway/tileSteps';
import type { TileCoordinate } from '../world/worldState';
import { clearanceRunFrom } from './clearanceRuns';
import type { LoopStationId, LoopTrain } from './loopRailwayState';
import type { MovementContext } from './movementContext';
import { nextTileTowards } from './routeTables';
import { isHeldByAnother } from './trackHolding';
import { isJunction } from './trackNetwork';
import { junctionClearanceTiles } from './trainCapacity';

export type ReservationOutcome =
  | { readonly kind: 'enough' }
  | { readonly kind: 'blockedByTrain' }
  | { readonly kind: 'waitingForJunction'; readonly junction: TileCoordinate };

export function extendReservation(context: MovementContext, train: LoopTrain, towardsStationId: LoopStationId | null, wantedAheadTiles: number): ReservationOutcome {
  const { tables, settings } = context;
  const network = tables.network;
  const clearTiles = junctionClearanceTiles(train.wagons.length, settings);
  const onwards = (from: number) => nextTileTowards(tables, from, towardsStationId, settings);
  while (1 - train.trail.frontProgressTiles + train.reservedTiles.length < wantedAheadTiles) {
    const last = train.reservedTiles[train.reservedTiles.length - 1] ?? train.trail.tiles[0];
    const lastIndex = last === undefined ? undefined : network.indexByKey.get(tileKey(last));
    const next = lastIndex === undefined ? null : onwards(lastIndex);
    if (next === null) {
      return { kind: 'blockedByTrain' };
    }
    const run = isJunction(network, next) ? clearanceRunFrom(network, next, clearTiles, onwards) : [next];
    const runTiles = (run ?? []).map((index) => network.tiles[index]?.tile ?? { column: -1, row: -1 });
    const ownTrail = new Set(train.trail.tiles.slice(1).map(tileKey));
    const isFree = run !== null && runTiles.every((tile) => !isHeldByAnother(context.holding, tile, train.id) && !ownTrail.has(tileKey(tile)));
    if (!isFree) {
      return run !== null && run.length > 1 ? { kind: 'waitingForJunction', junction: runTiles[0] ?? { column: 0, row: 0 } } : { kind: 'blockedByTrain' };
    }
    for (const tile of runTiles) {
      train.reservedTiles.push({ ...tile });
      context.holding.set(tileKey(tile), train.id);
    }
  }
  return { kind: 'enough' };
}

/** How far a train needs to see ahead: its braking distance at this speed, its following gap, and a tile to spare. */
export function wantedAheadTiles(speedTilesPerSecond: number, context: MovementContext): number {
  const trains = context.settings.trains;
  return (speedTilesPerSecond * speedTilesPerSecond) / (2 * trains.brakingTilesPerSecondSquared) + trains.followingGapTiles + 2;
}
