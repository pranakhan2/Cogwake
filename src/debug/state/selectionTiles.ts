// Where on the map a selected thing is, so the camera can glide to it when a
// debug table row is tapped.

import type { GameState, TileCoordinate } from '../../simulation';
import type { Selection } from '../../session';
import { buildingWithId } from './stateAccess';
import { trainsOf } from './transportAccess';

export function tileOfSelection(state: GameState, selection: Selection): TileCoordinate | null {
  switch (selection.kind) {
    case 'building':
      return buildingWithId(state, selection.buildingId)?.tile ?? null;
    case 'worker':
      return roundedTile(state.workers?.[selection.workerId]?.position);
    case 'train':
      return frontTileOfTrain(state, selection.trainId);
    case 'ship':
      return roundedTile(state.seaRoutes?.[selection.seaRouteId]?.ship?.position);
    case 'tile':
      return selection.tile;
    default:
      return null;
  }
}

/** The tile the train's front is heading into. */
function frontTileOfTrain(state: GameState, trainId: string): TileCoordinate | null {
  return trainsOf(state).find((entry) => entry.train.id === trainId)?.train.trail.tiles[0] ?? null;
}

function roundedTile(position: { readonly column: number; readonly row: number } | undefined): TileCoordinate | null {
  return position === undefined ? null : { column: Math.round(position.column), row: Math.round(position.row) };
}
