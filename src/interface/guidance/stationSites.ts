// Where the guidance suggests stations: the two of the first loop (beside
// the depot, and some way round) and one out on the side loop that reaches
// towards the harbour. The planned loop's station tiles are used while a
// station could go there; otherwise the legal station tile nearest the
// depot, and the one farthest from it, on track the player drew themselves.

import type { GameData } from '../../game-data';
import { everyTrackTile, legalStationTiles, type Building, type GameState, type LoopRailway, type LoopStation, type TileCoordinate } from '../../simulation';
import { tileKeyOf } from './buildingSites';
import { homeLoopPlanOf, type HomeLoopPlan } from './homeLoopPlan';

/** Stations closer than this leave a train nothing to carry. */
const fewestTilesBetweenStations = 6;

/** The first loop's station tiles, depot end first, that have no station yet and could take one. */
export function firstLineStationTiles(data: GameData, railway: LoopRailway, plan: HomeLoopPlan | null, depot: Building): TileCoordinate[] {
  const legalKeys = new Set(legalStationTiles(railway, data.railway).map(tileKeyOf));
  const stationKeys = new Set(Object.values(railway.stations).map((station) => tileKeyOf(station.tile)));
  const isUsable = (tile: TileCoordinate) => legalKeys.has(tileKeyOf(tile)) || stationKeys.has(tileKeyOf(tile));
  const planned = plan === null ? [] : [plan.depotStationTile, plan.distantStationTile];
  const chosen = planned.length > 0 && planned.every(isUsable) ? planned : chosenOnTheTrack(data, railway, depot);
  return chosen.filter((tile) => !stationKeys.has(tileKeyOf(tile)));
}

/**
 * Track off the planned home loop is a side loop the player (or the goal
 * card) laid; its station goes on the legal tile there farthest from every
 * standing station, the far end out towards whatever it was laid to reach.
 * Null once a station stands off the planned loop, or where there is no
 * side loop track to take one.
 */
export function sideLoopStationTile(state: GameState, data: GameData, railway: LoopRailway): TileCoordinate | null {
  if (sideLoopStation(state, data, railway) !== null) {
    return null;
  }
  const loopKeys = plannedLoopKeys(state, data);
  const stations = Object.values(railway.stations);
  const distanceToNearestStation = (tile: TileCoordinate) => Math.min(...stations.map((station) => Math.hypot(station.tile.column - tile.column, station.tile.row - tile.row)));
  const candidates = legalStationTiles(railway, data.railway).filter((tile) => !loopKeys.has(tileKeyOf(tile)));
  return candidates.sort((first, second) => distanceToNearestStation(second) - distanceToNearestStation(first))[0] ?? null;
}

/** The first station standing off the planned home loop, if any. */
export function sideLoopStation(state: GameState, data: GameData, railway: LoopRailway): LoopStation | null {
  const loopKeys = plannedLoopKeys(state, data);
  return Object.values(railway.stations).find((station) => !loopKeys.has(tileKeyOf(station.tile))) ?? null;
}

/** Whether any track, finished or being built, lies off the planned home loop. */
export function hasSideLoopTrack(state: GameState, data: GameData, railway: LoopRailway): boolean {
  const loopKeys = plannedLoopKeys(state, data);
  return everyTrackTile(railway).some((trackTile) => !loopKeys.has(tileKeyOf(trackTile.tile)));
}

function plannedLoopKeys(state: GameState, data: GameData): ReadonlySet<string> {
  return new Set((homeLoopPlanOf(state, data)?.tiles ?? []).map(tileKeyOf));
}

/** Tiles that have a station already count, so the choice stays put as stations go up. */
function chosenOnTheTrack(data: GameData, railway: LoopRailway, depot: Building): TileCoordinate[] {
  const candidates = [...Object.values(railway.stations).map((station) => station.tile), ...legalStationTiles(railway, data.railway)];
  const apart = (first: TileCoordinate, second: TileCoordinate) => Math.hypot(first.column - second.column, first.row - second.row);
  const [nearDepot] = [...candidates].sort((first, second) => apart(first, depot.tile) - apart(second, depot.tile));
  if (nearDepot === undefined) {
    return [];
  }
  const [farEnd] = candidates.filter((tile) => apart(tile, nearDepot) >= fewestTilesBetweenStations).sort((first, second) => apart(second, nearDepot) - apart(first, nearDepot));
  return farEnd === undefined ? [nearDepot] : [nearDepot, farEnd];
}
