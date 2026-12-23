// Words for drawing track and roads: why a route stops short of the finger,
// what it snaps onto, the tag that floats beside the finger and the Undo
// chip after a stretch is started. Short and cheerful: they are read while
// the finger is still moving.

import type { RouteStopReason } from '../../simulation';

/** Why the route stops short of the finger, or was cut back to what the island can pay for. */
export const routeStopText: Readonly<Record<RouteStopReason, string>> = {
  waterTooWide: 'Too much water to bridge here.',
  tooSteep: 'Too steep to climb here.',
  blocked: 'Buildings or works in the way.',
  trackInTheWay: 'Track in the way: rails never cross rails.',
  cannotJoinHere: 'New track cannot leave the line here: it needs a plain straight piece clear of stations.',
  cannotAffordMore: 'The stores pay for this much.',
  otherIsland: 'That is another island.',
};

/** Said instead of "the stores pay for this much" where even full stores could not pay for the whole route. */
export const routeBeyondTheStoresText = (wholeCost: string, mostStored: number) =>
  `All of it costs ${wholeCost}, and your stores hold ${mostStored} of each at most. Lay it a stretch at a time, each from the last one’s end.`;

/** What the route will do where it snaps on or crosses something, beside the ring on the map. */
export const routeNoteText = {
  leavesTrack: 'leaves the line',
  rejoinsTrack: 'rejoins the line',
  closesLoop: 'round and back',
  joinsRoad: 'joins the road',
  levelCrossing: 'level crossing',
  bridge: 'bridge',
} as const;

export const dragTagText = {
  tiles: (count: number) => (count === 1 ? '1 tile' : `${count} tiles`),
  tooShort: 'Keep going: two tiles at least.',
  nothingToRemove: 'Nothing there to take up.',
  liftToTakeUp: 'Lift to take it up.',
  tapAgainToRemove: 'Tap it again to remove it.',
} as const;

export const undoChipText = {
  trackStarted: 'Track staked out',
  roadStarted: 'Road staked out',
  undo: 'Undo',
} as const;
