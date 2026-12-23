// When the track has no room for the first line's other station (a small
// loop with no straight stretch far enough from the first), a side loop out
// from it and back makes room. The goal card nudges the player to draw the
// first side loop off the track that would hold a station far enough from
// every station standing, checked on a copy of the railway with the side
// loop laid (stationTilesOnceLaid).

import type { GameData } from '../../game-data';
import { chebyshevDistanceTiles, stationTilesOnceLaid, type Building, type GameState, type StretchPlan, type LoopRailway, type TileCoordinate } from '../../simulation';
import { guidanceText } from '../text';
import type { Advice } from './adviceTypes';
import { adviceToDrawTrack } from './railwaySteps';
import { rememberedWhileGroundStands } from './rememberedSearches';
import { sideLoopOffTheTrack } from './sideLoopsOffTheTrack';

/** Stations closer than this leave a train nothing to carry. */
const fewestTilesFromAStation = 6;

export function adviceToMakeRoomForAStation(state: GameState, data: GameData, railway: LoopRailway, depot: Building): Advice | null {
  const stationTiles = Object.values(railway.stations).map((station) => station.tile);
  const isFarFromStations = (tile: TileCoordinate) => stationTiles.every((station) => chebyshevDistanceTiles(station, tile) >= fewestTilesFromAStation);
  const trackTiles = Object.values(railway.track).map((trackTile) => trackTile.tile);
  const makesRoom = (plan: StretchPlan) => stationTilesOnceLaid(state, data, plan).some(isFarFromStations);
  const sideLoop = rememberedWhileGroundStands(state, 'roomForAStation', () => sideLoopOffTheTrack(state, data, trackTiles, depot.tile, isFarFromStations, makesRoom));
  return sideLoop === null ? null : adviceToDrawTrack(state, data, 'laySideLoopForStation', guidanceText.laySideLoopForStation, sideLoop.plan, sideLoop.towards);
}
