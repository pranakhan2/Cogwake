// What a tapped tile holds, for the inspection panel to pick an inspector:
// a station, works still to build there, a piece of track (which opens the
// railway panel), or plain ground and roads. Stations, track and works are
// not selectable things of their own, so they come through tile selections.

import { allTrackTiles, type GameState, type IslandId, type RailwayStationId, type TileCoordinate, type WorksId } from '../../simulation';
import { worksAt } from '../queries/worksReport';

export type TileContents =
  | { readonly kind: 'station'; readonly stationId: RailwayStationId }
  | { readonly kind: 'works'; readonly worksId: WorksId }
  | { readonly kind: 'track'; readonly islandId: IslandId }
  | { readonly kind: 'ground' };

export function tileContentsOf(state: GameState, tile: TileCoordinate): TileContents {
  const isHere = (other: TileCoordinate) => other.column === tile.column && other.row === tile.row;
  for (const railway of Object.values(state.railways)) {
    const station = Object.values(railway.stations).find((candidate) => isHere(candidate.tile));
    if (station !== undefined) {
      return { kind: 'station', stationId: station.id };
    }
  }
  const works = worksAt(state, tile);
  if (works !== null) {
    return { kind: 'works', worksId: works.id };
  }
  const railway = Object.values(state.railways).find((candidate) => allTrackTiles(candidate).some((trackTile) => isHere(trackTile.tile)));
  return railway === undefined ? { kind: 'ground' } : { kind: 'track', islandId: railway.islandId };
}

/** A key that changes when the tile's contents change kind, so the panel knows to swap inspectors. */
export function tileContentsKey(contents: TileContents): string {
  switch (contents.kind) {
    case 'station':
      return `station:${contents.stationId}`;
    case 'works':
      return `works:${contents.worksId}`;
    case 'track':
      return `track:${contents.islandId}`;
    case 'ground':
      return 'ground';
  }
}
