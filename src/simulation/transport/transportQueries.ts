// Questions other parts of the simulation ask about the transport network.

import type { BuildingId } from '../entityIds';
import type { GameState } from '../GameState';
import { isSameTile } from '../world/tileMap';
import type { TileCoordinate } from '../world/worldState';
import type { SeaRoute, TrainLine } from './transportState';

export function trainLinesStoppingAt(state: GameState, stationId: BuildingId): TrainLine[] {
  return Object.values(state.trainLines).filter((line) => line.stopStationIds.includes(stationId));
}

export function seaRoutesUsingHarbour(state: GameState, harbourId: BuildingId): SeaRoute[] {
  return Object.values(state.seaRoutes).filter(
    (route) => route.originHarbourId === harbourId || route.destinationHarbourId === harbourId,
  );
}

/** True if any train line's track crosses the tile, station tiles at the ends included. */
export function isTileUnderTrack(state: GameState, coordinate: TileCoordinate): boolean {
  return Object.values(state.trackSegments).some((segment) =>
    segment.tiles.some((trackTile) => isSameTile(trackTile, coordinate)),
  );
}
