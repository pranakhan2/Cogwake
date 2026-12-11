// Lines up a station's model with the track running through its tile. The
// station model expects its rails along its own x axis, a little in front of
// its platform (the model's stationTrackCentreZ); track always runs through the
// middle of the station tile, so the model is turned to the track and shifted
// back until its platform edge meets the rails. The hall is put on whichever
// side of the track has open land behind it.

import type { GameState, TileCoordinate } from '../../simulation';
import { tileAt } from '../../simulation';
import { stationTrackCentreZ } from '../models';

export interface StationPose {
  readonly yaw: number;
  /** Where the model's origin goes, relative to the tile centre. */
  readonly offsetX: number;
  readonly offsetZ: number;
}

/** Facing the front (+Z) south, east, north or west, preferred in that order. */
const facingsForTrackAlongColumns = [0, Math.PI] as const;
const facingsForTrackAlongRows = [Math.PI / 2, -Math.PI / 2] as const;

export function stationPose(state: GameState, tile: TileCoordinate): StationPose {
  const trackStep = trackDirectionThrough(state, tile);
  if (trackStep === null) {
    return { yaw: 0, offsetX: 0, offsetZ: 0 };
  }
  const facings = trackStep.column !== 0 ? facingsForTrackAlongColumns : facingsForTrackAlongRows;
  const yaw = facings.find((candidate) => hasOpenLandBehind(state, tile, candidate)) ?? facings[0];
  // The model's local point (0, 0, stationTrackCentreZ) must land on the tile centre.
  return { yaw, offsetX: -Math.sin(yaw) * stationTrackCentreZ, offsetZ: -Math.cos(yaw) * stationTrackCentreZ };
}

/** The step from the station tile to the next tile of any track touching it, or null if none does. */
function trackDirectionThrough(state: GameState, tile: TileCoordinate): TileCoordinate | null {
  for (const segment of Object.values(state.trackSegments)) {
    const index = segment.tiles.findIndex((trackTile) => trackTile.column === tile.column && trackTile.row === tile.row);
    const neighbour = segment.tiles[index + 1] ?? segment.tiles[index - 1];
    if (index >= 0 && neighbour !== undefined) {
      return { column: neighbour.column - tile.column, row: neighbour.row - tile.row };
    }
  }
  return null;
}

/** True if the tile behind a station facing `yaw` is land with no building or track on it. */
function hasOpenLandBehind(state: GameState, tile: TileCoordinate, yaw: number): boolean {
  const behind = { column: tile.column - Math.round(Math.sin(yaw)), row: tile.row - Math.round(Math.cos(yaw)) };
  const behindTile = tileAt(state.map, behind);
  const hasTrack = Object.values(state.trackSegments).some((segment) =>
    segment.tiles.some((trackTile) => trackTile.column === behind.column && trackTile.row === behind.row),
  );
  return behindTile !== null && behindTile.terrain !== 'ocean' && behindTile.buildingId === null && !hasTrack;
}
