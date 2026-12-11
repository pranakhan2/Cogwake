// Catchment as the inspection panel describes it, answered with the
// simulation's own rules: which buildings a station, depot or harbour
// reaches, and what collects a producer's goods.

import type { GameData } from '../../game-data';
import {
  buildingsServing,
  chebyshevDistanceTiles,
  isStationWithTrainService,
  type Building,
  type GameState,
} from '../../simulation';

/** The buildings whose goods `server` (a station, depot or harbour) can collect or supply. */
export function buildingsWithinCatchmentOf(state: GameState, data: GameData, server: Building): Building[] {
  if (data.buildings[server.kind].catchmentRadiusTiles === null) {
    return [];
  }
  return Object.values(state.buildings).filter((other) =>
    buildingsServing(state, data, other).some((serving) => serving.id === server.id),
  );
}

/**
 * What takes a producer's finished goods away, nearest first: storehouses in
 * reach, and stations in reach that a train calls at. A station no line
 * stops at collects nothing.
 */
export function collectorsOf(state: GameState, data: GameData, producer: Building): Building[] {
  return buildingsServing(state, data, producer).filter(
    (server) => data.buildings[server.kind].isStorehouse || isStationWithTrainService(state, server),
  );
}

/** Stations whose catchment covers the building, nearest first. */
export function stationsServing(state: GameState, data: GameData, building: Building): Building[] {
  return buildingsServing(state, data, building).filter((server) => server.kind === 'station');
}

/**
 * Stations whose catchment would cover the building, finished or still being
 * built, nearest first: a station under construction already has its place
 * in the plan, so the guidance waits for it rather than asking for another.
 */
export function stationsCovering(state: GameState, data: GameData, building: Building): Building[] {
  const radiusTiles = data.buildings.station.catchmentRadiusTiles ?? 0;
  const distanceTo = (station: Building) => chebyshevDistanceTiles(station.tile, building.tile);
  return Object.values(state.buildings)
    .filter(
      (station) =>
        station.kind === 'station' &&
        station.id !== building.id &&
        station.islandId === building.islandId &&
        distanceTo(station) <= radiusTiles,
    )
    .sort((first, second) => distanceTo(first) - distanceTo(second));
}
