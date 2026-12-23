// Where the guidance suggests stations: the two of the first loop (beside
// the depot, and some way round) and one out on the side loop that reaches
// towards the harbour. The planned loop's station tiles are used while a
// station could go there and serve the depot; otherwise, on track the player
// drew themselves, the legal station tile nearest the depot that its carts
// reach (track hugging the depot can wall it off from the platform beside
// it), and the one farthest from that.

import type { GameData } from '../../game-data';
import { isOnDormantTrack, legalStationTiles, type Building, type GameState, type LoopRailway, type LoopStation, type TileCoordinate } from '../../simulation';
import { tileKeyOf } from './buildingSites';
import { homeLoopPlanOf, type HomeLoopPlan } from './homeLoopPlan';
import { isInCartReach } from './travelReach';

/** Stations closer than this leave a train nothing to carry. */
const fewestTilesBetweenStations = 6;

/** Every tile a station could go on and be open at once: track still dormant is left out, as no train calls there. */
export function openStationTiles(railway: LoopRailway, data: GameData): TileCoordinate[] {
  return legalStationTiles(railway, data.railway).filter((tile) => !isOnDormantTrack(railway, tile));
}

/** The first loop's station tiles, depot end first, that have no station yet and could take one. */
export function firstLineStationTiles(state: GameState, data: GameData, railway: LoopRailway, plan: HomeLoopPlan | null, depot: Building): TileCoordinate[] {
  const legalKeys = new Set(openStationTiles(railway, data).map(tileKeyOf));
  const stationKeys = new Set(Object.values(railway.stations).map((station) => tileKeyOf(station.tile)));
  const isUsable = (tile: TileCoordinate) => legalKeys.has(tileKeyOf(tile)) || stationKeys.has(tileKeyOf(tile));
  const planned = plan === null ? [] : [plan.depotStationTile, plan.distantStationTile];
  const planServesDepot = plan !== null && planned.every(isUsable) && isInCartReach(state, data, plan.depotStationTile, depot.tile);
  const chosen = planServesDepot ? planned : chosenOnTheTrack(state, data, railway, depot);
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
  const candidates = openStationTiles(railway, data).filter((tile) => !loopKeys.has(tileKeyOf(tile)));
  return candidates.sort((first, second) => distanceToNearestStation(second) - distanceToNearestStation(first))[0] ?? null;
}

/** The first station standing off the planned home loop, if any. */
export function sideLoopStation(state: GameState, data: GameData, railway: LoopRailway): LoopStation | null {
  const loopKeys = plannedLoopKeys(state, data);
  return Object.values(railway.stations).find((station) => !loopKeys.has(tileKeyOf(station.tile))) ?? null;
}

function plannedLoopKeys(state: GameState, data: GameData): ReadonlySet<string> {
  return new Set((homeLoopPlanOf(state, data)?.tiles ?? []).map(tileKeyOf));
}

/** Tiles that have a station already count, so the choice stays put as stations go up. */
function chosenOnTheTrack(state: GameState, data: GameData, railway: LoopRailway, depot: Building): TileCoordinate[] {
  const candidates = [...Object.values(railway.stations).map((station) => station.tile), ...openStationTiles(railway, data)];
  const apart = (first: TileCoordinate, second: TileCoordinate) => Math.hypot(first.column - second.column, first.row - second.row);
  const nearestDepotFirst = [...candidates].sort((first, second) => apart(first, depot.tile) - apart(second, depot.tile));
  const nearDepot = nearestDepotFirst.find((tile) => isInCartReach(state, data, tile, depot.tile)) ?? nearestDepotFirst[0];
  if (nearDepot === undefined) {
    return [];
  }
  const [farEnd] = candidates.filter((tile) => apart(tile, nearDepot) >= fewestTilesBetweenStations).sort((first, second) => apart(second, nearDepot) - apart(first, nearDepot));
  return farEnd === undefined ? [nearDepot] : [nearDepot, farEnd];
}
