// When the track has no room for the first line's other station (a small
// loop with no straight stretch far enough from the first), a side loop out
// from it and back makes room. The goal card suggests the first side loop
// off the track that would hold a station far enough from every station
// standing, checked on a copy of the railway with the side loop laid
// (stationTilesOnceLaid).

import type { GameData } from '../../game-data';
import { chebyshevDistanceTiles, everyTrackTile, stationTilesOnceLaid, type Building, type CircuitPlan, type GameState, type LoopRailway, type TileCoordinate } from '../../simulation';
import { guidanceText } from '../text';
import type { Advice } from './adviceTypes';
import { adviceToLayCircuit } from './railwaySteps';
import { sideLoopOffTheTrack } from './sideLoopsOffTheTrack';

/** Stations closer than this leave a train nothing to carry. */
const fewestTilesFromAStation = 6;

export function adviceToMakeRoomForAStation(state: GameState, data: GameData, railway: LoopRailway, depot: Building): Advice | null {
  const stationTiles = Object.values(railway.stations).map((station) => station.tile);
  const isFarFromStations = (tile: TileCoordinate) => stationTiles.every((station) => chebyshevDistanceTiles(station, tile) >= fewestTilesFromAStation);
  const trackTiles = everyTrackTile(railway).map((trackTile) => trackTile.tile);
  const makesRoom = (plan: CircuitPlan) => stationTilesOnceLaid(state, data, plan).some(isFarFromStations);
  const plan = sideLoopOffTheTrack(state, data, trackTiles, depot.tile, isFarFromStations, makesRoom);
  return plan === null ? null : adviceToLayCircuit(state, data, 'laySideLoopForStation', guidanceText.laySideLoopForStation, plan.routeTiles);
}
