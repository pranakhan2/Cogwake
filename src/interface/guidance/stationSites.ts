// Where the guidance suggests stations: the two of the first line (beside
// the depot, and at the far end) and the one at the end of a branch. The
// planned loop's tiles are used while the track runs through them; on track
// the player drew themselves, the nearest straight piece to the depot and
// the one farthest along the line from it.

import type { GameData } from '../../game-data';
import { previewStation, type Building, type GameState, type Railway, type RailwayStation, type TileCoordinate } from '../../simulation';
import { sameTile, tileKeyOf } from './buildingSites';
import type { HomeLoopPlan } from './homeLoopPlan';

/** Stations closer than this along the line leave a train nothing to carry. */
const fewestTilesBetweenStations = 6;

/** The first line's station tiles, depot end first, that have no station yet and could take one. */
export function firstLineStationTiles(state: GameState, data: GameData, railway: Railway, plan: HomeLoopPlan | null, depot: Building): TileCoordinate[] {
  const mainTiles = railway.mainLine.tiles.map((trackTile) => trackTile.tile);
  const trackKeys = new Set(mainTiles.map(tileKeyOf));
  const stationKeys = new Set(Object.values(railway.stations).map((station) => tileKeyOf(station.tile)));
  const planned = plan === null ? [] : [plan.depotStationTile, plan.distantStationTile];
  const chosen = planned.length > 0 && planned.every((tile) => trackKeys.has(tileKeyOf(tile))) ? planned : chosenOnTheLine(state, data, mainTiles, railway.mainLine.isLoop, stationKeys, depot);
  return chosen.filter((tile) => !stationKeys.has(tileKeyOf(tile)));
}

/** The branch's last tile, where a station serves whatever the branch was laid to reach. */
export function branchEndTile(railway: Railway): TileCoordinate | null {
  const [branch] = Object.values(railway.branches);
  return branch?.tiles[branch.tiles.length - 1]?.tile ?? null;
}

export function stationAt(railway: Railway, tile: TileCoordinate): RailwayStation | null {
  return Object.values(railway.stations).find((station) => sameTile(station.tile, tile)) ?? null;
}

/** Tiles that have a station already count, so the choice stays put as stations go up. */
function chosenOnTheLine(
  state: GameState,
  data: GameData,
  mainTiles: readonly TileCoordinate[],
  isLoop: boolean,
  stationKeys: ReadonlySet<string>,
  depot: Building,
): TileCoordinate[] {
  const takesAStation = (index: number) => {
    const tile = mainTiles[index] ?? depot.tile;
    return stationKeys.has(tileKeyOf(tile)) || previewStation(state, data, tile).refusal === null;
  };
  const candidates = mainTiles.map((_tile, index) => index).filter(takesAStation);
  const tilesApart = (first: number, second: number) =>
    isLoop ? Math.min(Math.abs(first - second), mainTiles.length - Math.abs(first - second)) : Math.abs(first - second);
  const distanceToDepot = (index: number) => Math.hypot((mainTiles[index]?.column ?? 0) - depot.tile.column, (mainTiles[index]?.row ?? 0) - depot.tile.row);
  const [nearDepot] = [...candidates].sort((first, second) => distanceToDepot(first) - distanceToDepot(second));
  if (nearDepot === undefined) {
    return [];
  }
  const farEnd = [...candidates]
    .filter((index) => tilesApart(index, nearDepot) >= fewestTilesBetweenStations)
    .sort((first, second) => tilesApart(second, nearDepot) - tilesApart(first, nearDepot))[0];
  return [nearDepot, farEnd].filter((index): index is number => index !== undefined).map((index) => mainTiles[index] ?? depot.tile);
}
