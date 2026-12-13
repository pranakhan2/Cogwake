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
  trackInTheWay: 'Track in the way: rails cross rails only at a junction.',
  cannotJoinHere: 'Cannot join the line here (the middle of the line, or a second loop).',
  loopTooShort: 'Too short to close the loop.',
  cannotAffordMore: 'The stores pay for this much.',
  otherIsland: 'That is another island.',
};

/** What the route will do where it snaps on or crosses something, beside the ring on the map. */
export const routeNoteText = {
  joinsLine: 'joins the line',
  closesLoop: 'closes the loop',
  newBranch: 'new branch',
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
