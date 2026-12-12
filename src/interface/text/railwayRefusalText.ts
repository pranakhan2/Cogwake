// Why track, a station or a train cannot be had, in the company's voice:
// shown live in the drawing bar while the player drags, and as a toast when
// a command is refused. Each names what is wrong first, then what to try.

import type { StationPlacementRefusal, TrackRefusal, TrackRefusalReason, TrackRemovalRefusal, TrainPurchaseRefusal } from '../../simulation';

type TrackRefusalOf<Reason extends TrackRefusalReason> = Extract<TrackRefusal, { reason: Reason }>;

/** `missing` is the shortfall already in words, such as "12 wood and 3 stone". */
export const trackRefusalText: { readonly [Reason in TrackRefusalReason]: (refusal: TrackRefusalOf<Reason>, missing: string) => string } = {
  dragTooShort: () => 'Keep dragging: a stretch needs at least two tiles.',
  offTheIsland: () => 'That runs off the island. Trains are poor swimmers, and bridges need a far bank.',
  tooSteep: (refusal) =>
    `Too steep: the ground climbs from level ${refusal.fromLevel} to ${refusal.toLevel} in one step. Track climbs one level a tile; go round the hill.`,
  throughBuilding: () => 'A building stands in the way. Track goes round buildings, never through them.',
  tileReserved: () => 'The builders have staked that tile out for other works. Go round it.',
  crossesTrack: () => 'Track may not cross track. Join it at an end, or branch off a straight piece.',
  crossesItself: () => 'The stretch runs over itself. Trains dislike knots.',
  notConnectedToRailway: () => 'New track must join the railway. Start the drag on an end, or on a straight piece to branch.',
  wouldMakeSecondLoop: () => 'That would make a second loop. Branches end in buffers; they never rejoin the line.',
  joinsMiddleOfLine: () => 'To close the loop, run the track back to the other end of the line.',
  branchNeedsStraightTrack: () => 'A branch leaves from a plain straight piece of the main line, not a curve or a station.',
  branchesOnlyFromMainLine: () => 'Branches grow from the main line only. Extend this branch from its far end instead.',
  stationNeedsStraightTrack: () => 'That would bend the track under a station. Keep it straight past the platform.',
  bridgeTooLong: (refusal) =>
    `That bridge would span ${refusal.spanTiles} tiles of water; the longest the crew can manage is ${refusal.longestSpanTiles}. Cross somewhere narrower.`,
  bridgeNotStraight: () => 'Bridges run dead straight. Cross the water square on, and turn on dry land.',
  bridgeNotLevel: () => 'The banks are at different heights. A bridge needs level banks on both sides.',
  bridgeHasNoFarBank: () => 'The bridge needs dry land to land on at the far side.',
  loopTooShort: (refusal) =>
    `A loop needs at least ${refusal.shortestTiles} tiles to hold a train; this one has ${refusal.lengthTiles}. Swing a little wider.`,
  roadCrossingNotSquare: () => 'Track crosses a road only straight over, at right angles.',
  cannotAfford: (_refusal, missing) => `The stores are short for this stretch: ${missing} more needed.`,
};

export const trackRemovalRefusalText: Readonly<Record<TrackRemovalRefusal['reason'], string>> = {
  noTrackHere: 'There is no finished track there to take up.',
  notOneStretch: 'Take up the main line and a branch separately, one stretch at a time.',
  wouldSplitRailway: 'That would cut the railway in two. Take track up from an end, or open the loop.',
  stationInTheWay: 'A station stands on that stretch. Remove the station first.',
  branchInTheWay: 'A branch leaves from that stretch. Take the branch up first.',
  trainsWouldNotFit: 'The trains would not fit on what is left. Remove a train first.',
};

export const stationRefusalText: Readonly<Record<StationPlacementRefusal, string>> = {
  noTrackHere: 'Stations go on finished track. Tap a straight piece of the line.',
  needsStraightTrack: 'Platforms need straight track: not a curve or a junction.',
  notOnBridge: 'No platforms on bridges: passengers like dry feet.',
  notOnLevelCrossing: 'Not on a level crossing: the carts would never get by.',
  alreadyAStation: 'There is a station here already.',
  tileReserved: 'The builders are still working on that tile. Try again once it is finished.',
};

export const trainPurchaseRefusalText: Readonly<Record<TrainPurchaseRefusal, string>> = {
  noTrack: 'A train needs at least two tiles of finished track to run on.',
  tooManyWagons: 'That is more wagons than one locomotive can pull.',
  railwayFull: 'The railway is full: another train would leave nobody room to move. Lay more track first.',
  noGapForTrain: 'No gap long enough for the train just now. Try again in a moment.',
};
