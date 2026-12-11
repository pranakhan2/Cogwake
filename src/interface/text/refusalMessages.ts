// A friendly sentence for every reason the simulation can refuse a command.
// Shown as a brief toast, so each says what went wrong and, where it helps,
// what to do instead.

import type { RefusalReason } from '../../simulation';

/** `cannotAfford` is listed for completeness; its toast also names what is missing. */
export const refusalMessages: Readonly<Record<RefusalReason, string>> = {
  buildingLocked: 'Not unlocked yet. The build menu says which goal opens it.',
  tileOutsideMap: 'That spot is off the edge of the map. Here be nothing.',
  terrainNotAllowed: 'That building cannot stand on this kind of ground.',
  tileOccupied: 'Something is already built there. Pick a free tile.',
  tileHasTrack: 'Track runs across that tile. Pick a spot beside the line.',
  requiredTerrainNotNearby: 'Wrong neighbourhood: it needs the right ground on or next to its tile.',
  mustTouchOcean: 'A harbour belongs on the shore, with open sea beside it.',
  cannotAfford: 'The stores are a little short for that.',
  buildingNotFound: 'That building is no longer there.',
  stationServesTrainLine: 'Trains still stop here. Take up the train line first.',
  harbourServesSeaRoute: 'A ship still calls here. Close the sea route first.',
  lastStorehouseOnIsland: 'Every island needs at least one depot or harbour, so this one stays.',
  notAStation: 'Track runs between two stations. Tap a station.',
  sameStation: 'That is the station you started from. Pick a different one.',
  stationsOnDifferentIslands: 'Trains are poor swimmers. Use harbours and a ship to cross the sea.',
  stationAlreadyOnLine: 'A train line already joins those two stations.',
  stillUnderConstruction: 'Still under scaffolding. Lay the link once the crew has finished it.',
  noTrackRoute: 'The rails cannot find a way through: buildings are in the way. Try stations with clear land between them.',
  trainLineNotFound: 'That train line is no longer there.',
  notAHarbour: 'Sea routes run between two harbours. Tap a harbour.',
  harboursOnSameIsland: 'Both harbours are on the same island. Pick one across the sea.',
  seaRouteAlreadyExists: 'A sea route already joins those two harbours.',
  noSeaPath: 'No ship can find open water between those harbours.',
  seaRouteNotFound: 'That sea route is no longer there.',
  notYetImplemented: 'That is still on the drawing board.',
};
