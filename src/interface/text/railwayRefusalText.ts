// Why track, a station or a train cannot be had, in the company's voice:
// shown live in the drawing bar while the player drags, and as a toast when
// a command is refused. Each names what is wrong first, then what to try.
// All track runs in one-way circuits (docs/LOOP_RAILWAY.md): the player
// draws one leg and the game finds the way back.

import type {
  CircuitRefusal,
  CircuitRefusalReason,
  CircuitStopReason,
  LoopTrainPurchaseRefusal,
  LoopTrainRefitRefusal,
  RouteStopReason,
  StationPlacementRefusal,
} from '../../simulation';
import { routeStopText } from './routeDrawingText';

type CircuitRefusalOf<Reason extends CircuitRefusalReason> = Extract<CircuitRefusal, { reason: Reason }>;

/** `missing` is the shortfall already in words, such as "12 wood and 3 stone". */
export const trackRefusalText: { readonly [Reason in CircuitRefusalReason]: (refusal: CircuitRefusalOf<Reason>, missing: string) => string } = {
  dragTooShort: () => 'Keep dragging: draw out where the track should go.',
  offTheIsland: () => 'That runs off the island. Trains are poor swimmers, and bridges need a far bank.',
  tooSteep: (refusal) =>
    `Too steep: the ground climbs from level ${refusal.fromLevel} to ${refusal.toLevel} in one step. Track climbs one level a tile; go round the hill.`,
  throughBuilding: () => 'A building stands in the way. Track goes round buildings, never through them.',
  tileReserved: () => 'The builders have staked that tile out for other works. Go round it.',
  crossesTrack: () => 'Track may not cross track. Start and end new track on the line instead.',
  crossesItself: () => 'The track runs over itself. Trains dislike knots.',
  roadCrossingNotSquare: () => 'Track crosses a road only straight over, at right angles.',
  bridgeTooLong: (refusal) =>
    `That bridge would span ${refusal.spanTiles} tiles of water; the longest the crew can manage is ${refusal.longestSpanTiles}. Cross somewhere narrower.`,
  bridgeNotStraight: () => 'Bridges run dead straight. Cross the water square on, and turn on dry land.',
  bridgeNotLevel: () => 'The banks are at different heights. A bridge needs level banks on both sides.',
  bridgeHasNoFarBank: () => 'The bridge needs dry land to land on at the far side.',
  cannotAfford: (_refusal, missing) => `The stores are short for the whole loop: ${missing} more needed.`,
  notACircuit: () => 'There is no way back to the track from here. Try ending nearer the line.',
  firstLoopAlreadyLaid: () => 'This island has its first loop. New track leaves the line and rejoins it.',
  junctionNotAllowedHere: () => 'New track leaves and rejoins the line on a plain straight piece, clear of stations. Try further along.',
  circuitTooShort: (refusal) => `That loop would be too small for a train: it needs ${refusal.shortestTiles} tiles, this one has ${refusal.lengthTiles}. Drag a little further.`,
  trainsWouldNotFit: () => 'That would leave too little room for your trains.',
  wouldBreakNetwork: () => 'That would leave track with no way round. Try another way.',
};

type CircuitOnlyStopReason = Exclude<CircuitStopReason, RouteStopReason>;

/** Why the offered circuit is not quite where the finger aimed, beyond the reasons any drawn route has (routeStopText). */
export const circuitStopText: Readonly<Record<CircuitOnlyStopReason, string>> = {
  noWayBack: 'There is no way back to the track from here. Try ending nearer the line.',
  circuitTooShort: 'That loop would be too small for a train. Drag a little further.',
  startOnTrack: 'Start new track on the railway.',
  trainsWouldNotFit: 'That would leave too little room for your trains.',
  cannotAffordCircuit: 'Not enough in the stores for the whole loop. A smaller loop is possible.',
};

export function circuitStopWords(reason: CircuitStopReason): string {
  return reason in circuitStopText ? circuitStopText[reason as CircuitOnlyStopReason] : routeStopText[reason as RouteStopReason];
}

export const stationRefusalText: Readonly<Record<StationPlacementRefusal, string>> = {
  noTrackHere: 'Stations go on finished track. Tap a straight piece of the line.',
  needsStraightTrack: 'Platforms need straight track: not a curve or a junction.',
  notOnBridge: 'No platforms on bridges: passengers like dry feet.',
  notOnLevelCrossing: 'Not on a level crossing: the carts would never get by.',
  alreadyAStation: 'There is a station here already.',
  tooCloseToJunction: 'A long train standing here would block the junction. Try further along.',
  tileReserved: 'The builders are still working on that tile. Try again once it is finished.',
};

export const trainPurchaseRefusalText: Readonly<Record<LoopTrainPurchaseRefusal, string>> = {
  noTrack: 'A train needs a finished loop of track to run on.',
  tooManyWagons: 'That is more wagons than one locomotive can pull.',
  networkFull: 'Lay more track before adding trains: another could leave nobody room to move.',
};

export const trainRefitRefusalText: Readonly<Record<LoopTrainRefitRefusal, string>> = {
  noSuchTrain: 'That train is no longer there.',
  tooManyWagons: trainPurchaseRefusalText.tooManyWagons,
  networkFull: 'A longer train would leave too little room on the track. Lay more track first.',
  goodsWouldNotFit: 'The train carries more than those wagons would hold. Try again once it has unloaded.',
  noRoomRightNow: 'Waiting for a clear spot on the line… try again in a moment.',
};
