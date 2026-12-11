// A friendly sentence for every reason the simulation can refuse a command.
// Shown as a brief toast, so each says what went wrong and, where it helps,
// what to do instead.

import type { RefusalReason } from '../../simulation';

/** `cannotAfford` is listed for completeness; its toast also names what is missing. */
export const refusalMessages: Readonly<Record<RefusalReason, string>> = {
  buildingLocked: 'That building is not unlocked yet. Keep working on the current milestone.',
  tileOutsideMap: 'That spot is off the edge of the map.',
  terrainNotAllowed: 'That building cannot stand on this kind of ground.',
  tileOccupied: 'Something is already built there.',
  tileHasTrack: 'Track runs across that tile. Pick a spot beside the line.',
  requiredTerrainNotNearby: 'That building needs the right ground on or next to its tile.',
  mustTouchOcean: 'A harbour must sit on the shore with open sea beside it.',
  cannotAfford: 'The stores do not have enough to build that.',
  buildingNotFound: 'That building is no longer there.',
  stationServesTrainLine: 'Trains still stop here. Remove the train line first.',
  harbourServesSeaRoute: 'A ship still calls here. Remove the sea route first.',
  lastStorehouseOnIsland: 'Every island needs at least one depot or harbour, so this one must stay.',
  notAStation: 'Track can only run between two stations.',
  sameStation: 'Pick a different station to lay track to.',
  stationsOnDifferentIslands: 'Trains cannot cross the sea. Use a harbour and a ship instead.',
  stationAlreadyOnLine: 'A train line already joins those two stations.',
  noTrackRoute: 'Track cannot get through: it cannot pass over buildings, so something is probably in the way. Try stations with clear land between them.',
  trainLineNotFound: 'That train line is no longer there.',
  notAHarbour: 'Sea routes run between two harbours.',
  harboursOnSameIsland: 'Both harbours are on the same island. Pick one across the sea.',
  seaRouteAlreadyExists: 'A sea route already joins those two harbours.',
  noSeaPath: 'No ship can find open water between those harbours.',
  seaRouteNotFound: 'That sea route is no longer there.',
  notYetImplemented: 'That is not ready yet in this build of the game.',
};
