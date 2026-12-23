// A friendly sentence for every reason the simulation can refuse a command.
// Shown as a brief toast, so each says what went wrong and, where it helps,
// what to do instead. Refusals that carry details (track, roads, stations,
// trains) are worded in railwayRefusalText and roadRefusalText.

import type { RefusalReason } from '../../simulation';

/** The detailed reasons are listed for completeness; their toasts use the details instead. */
export const refusalMessages: Readonly<Record<RefusalReason, string>> = {
  buildingLocked: 'Not unlocked yet. The build menu says which goal opens it.',
  tileOutsideMap: 'That spot is off the edge of the map. Here be nothing.',
  terrainNotAllowed: 'That building cannot stand on this kind of ground.',
  tileOccupied: 'Something is already built there. Pick a free tile.',
  tileHasTrack: 'Track runs across that tile. Pick a spot beside the line.',
  tileHasRoad: 'A road runs across that tile. Pick a spot beside it.',
  tileReserved: 'The builders have staked that tile out for works under way. Pick another.',
  requiredTerrainNotNearby: 'Wrong neighbourhood: it needs the right ground on or next to its tile.',
  mustTouchOcean: 'A harbour belongs on the shore, with open sea beside it.',
  islandHasOneAlready: 'One is enough: two clocks would only disagree. This island has its own.',
  cannotAfford: 'The stores are a little short for that.',
  cannotBeRebuilt: 'Only a finished cottage can be rebuilt as that.',
  alreadyBeingRebuilt: 'The bricklayers are at it already. Mind the ladder.',
  buildingNotFound: 'That building is no longer there.',
  harbourServesSeaRoute: 'A ship still calls here. Close its route first.',
  lastStorehouseOnIsland: 'Every island needs at least one depot or harbour, so this one stays.',
  noRailwayOnIsland: 'There is no track on this island yet. Draw some first.',
  stationNotFound: 'That station is no longer there.',
  trainNotFound: 'That train is no longer there.',
  alreadyASteelLocomotive: 'That train has a steel locomotive already, and is rather proud of it.',
  noTrackHere: 'There is no finished track there to take up.',
  noRoadHere: 'There is no road there to take up.',
  worksNotFound: 'Those works are already finished.',
  notAHarbour: 'Ships sail from harbour to harbour, airships from dock to dock. Tap one of the same kind.',
  harboursOnSameIsland: 'Both ends are on the same island. Pick one across the sea.',
  stillUnderConstruction: 'Still under scaffolding. Chart the route once the crew has finished it.',
  seaRouteAlreadyExists: 'A route already joins those two.',
  noSeaPath: 'No ship can find open water between those harbours.',
  seaRouteNotFound: 'That route is no longer there.',
  trackNotBuildable: 'The track cannot go that way.',
  roadNotBuildable: 'The road cannot go that way.',
  stationNotPlaceable: 'A station cannot stand there.',
  trainNotBought: 'The railway cannot take that train just now.',
  trainNotRefitted: 'That train cannot be refitted just now.',
};
