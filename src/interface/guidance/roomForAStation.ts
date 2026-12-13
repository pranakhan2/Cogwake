// When the track has no room for the first line's other station (a small
// loop with no straight stretch far enough from the first), a side loop out
// from it and back makes room. The goal card suggests the first side loop,
// towards free ground a little way off the track, that would hold a station
// far enough from every station standing, checked on a copy of the railway
// with the side loop laid (stationTilesOnceLaid).

import type { GameData } from '../../game-data';
import { chebyshevDistanceTiles, everyTrackTile, routeCircuitFor, stationTilesOnceLaid, tileAt, type Building, type GameState, type LoopRailway, type TileCoordinate } from '../../simulation';
import { guidanceText } from '../text';
import type { Advice } from './adviceTypes';
import { tilesOfIsland } from './buildingSites';
import { homeIslandId } from './islandFacts';
import { adviceToLayCircuit } from './railwaySteps';

/** Stations closer than this leave a train nothing to carry. */
const fewestTilesFromAStation = 6;
/** The side loop is drawn out to free ground this far from the track. */
const nearestTargetTiles = 3;
const farthestTargetTiles = 6;
/** Routing a side loop takes a moment: only this many targets are tried, nearest the depot first. */
const targetsTried = 8;

export function adviceToMakeRoomForAStation(state: GameState, data: GameData, railway: LoopRailway, depot: Building): Advice | null {
  const stationTiles = Object.values(railway.stations).map((station) => station.tile);
  const isFarFromStations = (tile: TileCoordinate) => stationTiles.every((station) => chebyshevDistanceTiles(station, tile) >= fewestTilesFromAStation);
  const trackTiles = everyTrackTile(railway).map((trackTile) => trackTile.tile);
  if (trackTiles.length === 0) {
    return null;
  }
  const distanceToTrack = (tile: TileCoordinate) => Math.min(...trackTiles.map((trackTile) => chebyshevDistanceTiles(trackTile, tile)));
  const targets = tilesOfIsland(state, homeIslandId)
    .filter((tile) => tileAt(state.map, tile)?.buildingId === null && isFarFromStations(tile))
    .filter((tile) => distanceToTrack(tile) >= nearestTargetTiles && distanceToTrack(tile) <= farthestTargetTiles)
    .sort((first, second) => chebyshevDistanceTiles(first, depot.tile) - chebyshevDistanceTiles(second, depot.tile))
    .slice(0, targetsTried);
  for (const target of targets) {
    const [from] = [...trackTiles].sort((first, second) => chebyshevDistanceTiles(first, target) - chebyshevDistanceTiles(second, target));
    if (from === undefined) {
      continue;
    }
    const { plan } = routeCircuitFor(state, data, { from, to: target });
    const isLayable = plan.kind === 'sideLoop' && plan.refusals.every((refusal) => refusal.reason === 'cannotAfford');
    const makesRoom = isLayable && stationTilesOnceLaid(state, data, plan).some((tile) => isFarFromStations(tile));
    const advice = makesRoom ? adviceToLayCircuit(state, data, 'laySideLoopForStation', guidanceText.laySideLoopForStation, plan.routeTiles) : null;
    if (advice !== null) {
      return advice;
    }
  }
  return null;
}
