// Why a road cannot be laid, in the company's voice: shown live in the
// drawing bar and as a toast when a command is refused.

import type { RoadRefusal } from '../../simulation';

type RoadRefusalReason = RoadRefusal['reason'];
type RoadRefusalOf<Reason extends RoadRefusalReason> = Extract<RoadRefusal, { reason: Reason }>;

/** `missing` is the shortfall already in words, such as "4 stone". */
export const roadRefusalText: { readonly [Reason in RoadRefusalReason]: (refusal: RoadRefusalOf<Reason>, missing: string) => string } = {
  dragTooShort: () => 'Keep dragging: a road needs at least two tiles.',
  nothingNew: () => 'There is road all along there already.',
  offTheIsland: () => 'That runs off the island. Roads stay on dry land, bar a short bridge.',
  tooSteep: (refusal) =>
    `Too steep for carts: level ${refusal.fromLevel} to ${refusal.toLevel} in one step. Roads climb one level a tile.`,
  throughBuilding: () => 'A building stands in the way. Roads go round buildings.',
  tileReserved: () => 'The builders have staked that tile out for other works. Go round it.',
  bridgeTooLong: (refusal) =>
    `A road bridge spans at most ${refusal.longestSpanTiles} tiles of water; this one needs ${refusal.spanTiles}.`,
  bridgeNotStraight: () => 'Road bridges run straight across the water.',
  bridgeNotLevel: () => 'The banks are at different heights. A bridge needs level banks.',
  bridgeHasNoFarBank: () => 'The bridge needs dry land at the far side.',
  trackCrossingNotSquare: () => 'Roads cross track only straight over, at right angles.',
  trackCrossingNotOnPlainTrack: () => 'Cross the line on plain straight track: not at a station, bridge, junction or end of the line.',
  trackCrossingNextToCrossing: () => 'There is a level crossing right beside this one. Cross a little farther along.',
  cannotAfford: (_refusal, missing) => `The stores are short for this road: ${missing} more needed.`,
};
