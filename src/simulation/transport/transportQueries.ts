// Questions other parts of the simulation ask about the transport network.

import type { ResourceKind } from '../../game-data';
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

/** The goods ships load at this harbour: each route's manifest for the direction that leaves from it. */
export function resourcesShippedFrom(state: GameState, harbourId: BuildingId): ResourceKind[] {
  const shipped = seaRoutesUsingHarbour(state, harbourId).flatMap((route) =>
    route.originHarbourId === harbourId ? route.manifests.outbound : route.manifests.return,
  );
  return [...new Set(shipped)];
}

/** True if the line stops at both stations (in either order). */
export function trainLineStopsAtBoth(
  line: TrainLine,
  firstStationId: BuildingId,
  secondStationId: BuildingId,
): boolean {
  return line.stopStationIds.includes(firstStationId) && line.stopStationIds.includes(secondStationId);
}

/**
 * How far a train travels along the line's track between two of its stops,
 * in tiles. Null if the line does not stop at both or its track between them is missing.
 */
export function trackDistanceBetweenStopsTiles(
  state: GameState,
  line: TrainLine,
  fromStationId: BuildingId,
  toStationId: BuildingId,
): number | null {
  const fromStopIndex = line.stopStationIds.indexOf(fromStationId);
  const toStopIndex = line.stopStationIds.indexOf(toStationId);
  if (fromStopIndex < 0 || toStopIndex < 0) {
    return null;
  }
  const firstSegmentIndex = Math.min(fromStopIndex, toStopIndex);
  const segmentIndexAfterLast = Math.max(fromStopIndex, toStopIndex);
  let distanceTiles = 0;
  for (let segmentIndex = firstSegmentIndex; segmentIndex < segmentIndexAfterLast; segmentIndex += 1) {
    const segment = state.trackSegments[line.trackSegmentIds[segmentIndex] ?? ''];
    if (segment === undefined) {
      return null;
    }
    // Track takes edge steps only, so each step between consecutive tiles is one tile long.
    distanceTiles += Math.max(0, segment.tiles.length - 1);
  }
  return distanceTiles;
}

/** True if any train line's track crosses the tile, station tiles at the ends included. */
export function isTileUnderTrack(state: GameState, coordinate: TileCoordinate): boolean {
  return Object.values(state.trackSegments).some((segment) =>
    segment.tiles.some((trackTile) => isSameTile(trackTile, coordinate)),
  );
}
