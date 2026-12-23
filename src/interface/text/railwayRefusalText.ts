// Why track, a station or a train cannot be had, in the company's voice:
// shown live in the drawing bar while the player drags, and as a toast when
// a command is refused. Each names what is wrong first, then what to try.
// The player draws track by hand; it lies dormant until its line is a loop,
// and wakes then (docs/LOOP_RAILWAY.md). The words for a line that is closed
// but cannot wake say what to change.

import type { LoopTrainPurchaseRefusal, LoopTrainRefitRefusal, StationPlacementRefusal, StretchRefusal, StretchRefusalReason, WakingRefusal, WakingRefusalReason } from '../../simulation';

type StretchRefusalOf<Reason extends StretchRefusalReason> = Extract<StretchRefusal, { reason: Reason }>;
type WakingRefusalOf<Reason extends WakingRefusalReason> = Extract<WakingRefusal, { reason: Reason }>;

/** `missing` is the shortfall already in words, such as "12 wood and 3 stone". */
export const trackRefusalText: { readonly [Reason in StretchRefusalReason]: (refusal: StretchRefusalOf<Reason>, missing: string) => string } = {
  dragTooShort: () => 'Keep dragging: draw out where the track should go.',
  offTheIsland: () => 'That runs off the island. Trains are poor swimmers, and bridges need a far bank.',
  tooSteep: (refusal) =>
    `Too steep: the ground climbs from level ${refusal.fromLevel} to ${refusal.toLevel} in one step. Track climbs one level a tile; go round the hill.`,
  throughBuilding: () => 'A building stands in the way. Track goes round buildings, never through them.',
  tileReserved: () => 'The builders have staked that tile out for other works. Go round it.',
  wallsInBuilding: () => 'That would wall a building in with track. Leave it a side open, so carts can come and go.',
  crossesTrack: () => 'Track may not cross track. Join the line at its end, or on a plain straight piece.',
  crossesItself: () => 'The track runs over itself. Trains dislike knots.',
  roadCrossingNotSquare: () => 'Track crosses a road only straight over, at right angles.',
  bridgeTooLong: (refusal) =>
    `That bridge would span ${refusal.spanTiles} tiles of water; the longest the crew can manage is ${refusal.longestSpanTiles}. Cross somewhere narrower.`,
  bridgeNotStraight: () => 'Bridges run dead straight. Cross the water square on, and turn on dry land.',
  bridgeNotLevel: () => 'The banks are at different heights. A bridge needs level banks on both sides.',
  bridgeHasNoFarBank: () => 'The bridge needs dry land to land on at the far side.',
  cannotAfford: (_refusal, missing) => `The stores are short for this stretch: ${missing} more needed.`,
  cannotJoinHere: () => 'Unfinished track can only be carried on from its open end.',
  notALine: () => 'Those tiles do not follow on from one another. Draw again.',
};

/** Why a line that is closed still cannot wake: said before the finger lifts. The track is built all the same, and stays dormant. */
export const wakingRefusalText: { readonly [Reason in WakingRefusalReason]: (refusal: WakingRefusalOf<Reason>) => string } = {
  junctionNotAllowedHere: () => 'It cannot wake: lines join the railway on a plain straight piece, clear of stations.',
  loopTooShort: (refusal) => `It cannot wake: a loop needs ${refusal.shortestTiles} tiles for a train, this one has ${refusal.lengthTiles}. Make it bigger.`,
  trainsWouldNotFit: () => 'It cannot wake: your trains would have too little room.',
  notJoinedToTheRailway: () => 'It cannot wake on its own: join it to the railway you have.',
  wouldBreakNetwork: () => 'It cannot wake: it would leave track with no way round.',
};

/** What a stretch being drawn will do once it is built, in a few words. */
export const wakingOutlookText = {
  wakesFirstLoop: 'Round and back: the loop wakes once built.',
  wakesSideLoop: 'Back on the line: it wakes once built.',
  staysDormant: 'Not a loop yet: bring it back round to wake it.',
} as const;

/** What a tap on dormant track says. */
export const dormantTrackText = {
  title: 'Unfinished line',
  subtitle: 'Dormant: no trains run here yet',
  notALoopYet: 'This line is not a loop yet. Bring it back round to wake it.',
  stationOpensOnWaking: 'The station here opens once the line wakes.',
} as const;

export const stationRefusalText: Readonly<Record<StationPlacementRefusal, string>> = {
  noTrackHere: 'Stations go on built track. Tap a straight piece of the line.',
  needsStraightTrack: 'Platforms need straight track: not a curve or a junction.',
  notOnBridge: 'No platforms on bridges: passengers like dry feet.',
  notOnLevelCrossing: 'Not on a level crossing: the carts would never get by.',
  alreadyAStation: 'There is a station here already.',
  tooCloseToJunction: 'A long train standing here would block the junction. Try further along.',
  tileReserved: 'The builders are still working on that tile. Try again once it is finished.',
};

export const trainPurchaseRefusalText: Readonly<Record<LoopTrainPurchaseRefusal, string>> = {
  noTrack: 'A train needs a loop of track that has woken to run on.',
  tooManyWagons: 'That is more wagons than one locomotive can pull.',
  networkFull: 'Lay more track before adding trains: another could leave nobody room to move.',
};

export const trainRefitRefusalText: Readonly<Record<LoopTrainRefitRefusal, string>> = {
  noSuchTrain: 'That train is no longer there.',
  tooManyWagons: trainPurchaseRefusalText.tooManyWagons,
  platformsTooShort: 'So long a train would block a junction at one of your stations. Every platform needs a longer clear stretch of track.',
  networkFull: 'A longer train would leave too little room on the track. Lay more track first.',
  goodsWouldNotFit: 'The train carries more than those wagons would hold. Try again once it has unloaded.',
  noRoomRightNow: 'Waiting for a clear spot on the line… try again in a moment.',
};
