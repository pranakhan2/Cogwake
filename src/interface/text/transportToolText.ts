// Words for the transport tools: their cards in the build menu, and the
// drawing bar that shows the live plan while the player drags track or a
// road, places a station or marks track or road for removal.

/** The transport cards the build menu offers: the map's drawing tools, and buying a train. */
export type OfferedTransportTool = 'drawTrack' | 'placeStation' | 'drawRoad' | 'buyTrain' | 'removeTrack' | 'removeRoad';

export interface TransportToolWords {
  readonly name: string;
  /** One line on the build card. */
  readonly purpose: string;
  /** What the drawing bar is titled while the tool is in use. */
  readonly inUse: string;
  /** What to do, shown until there is a plan to describe. */
  readonly howTo: string;
}

export const transportToolWords: Readonly<Record<OfferedTransportTool, TransportToolWords>> = {
  drawTrack: {
    name: 'Track',
    purpose: 'Drag along the ground to lay rails. Hills slow trains; water needs a bridge.',
    inUse: 'Drawing track',
    howTo: 'Drag along the ground from an end of the line, or from a straight piece to branch.',
  },
  placeStation: {
    name: 'Station',
    purpose: 'A platform on straight track. Its carts serve what they reach.',
    inUse: 'Placing a station',
    howTo: 'Tap a straight piece of finished track.',
  },
  drawRoad: {
    name: 'Road',
    purpose: 'Carts and walkers go much faster on roads.',
    inUse: 'Drawing a road',
    howTo: 'Drag along the ground where carts and walkers should go.',
  },
  buyTrain: {
    name: 'Train',
    purpose: 'Choose its wagons and it runs the railway by itself.',
    inUse: 'Buying a train',
    howTo: '',
  },
  removeTrack: {
    name: 'Take up track',
    purpose: 'Drag along track to remove it. Most of its cost comes back.',
    inUse: 'Taking up track',
    howTo: 'Drag along the track to take up, from an end of the line.',
  },
  removeRoad: {
    name: 'Take up road',
    purpose: 'Drag along a road to remove it. Most of its stone comes back.',
    inUse: 'Taking up road',
    howTo: 'Drag along the road to take up.',
  },
};

export const toolCardText = {
  perTile: 'a tile',
  from: 'from',
  refund: 'Most of the cost comes back',
  needsTrack: 'Lay some track first',
  needsWorldView: 'Needs the 3D map',
} as const;

export const drawingBarText = {
  confirm: 'Build it',
  confirmRemoval: 'Take it up',
  cancel: 'Cancel',
  done: 'Done',
  lengthTiles: (tiles: number) => (tiles === 1 ? '1 tile' : `${tiles} tiles`),
  bridges: (count: number) => (count === 1 ? '1 bridge' : `${count} bridges`),
  steepestClimb: (levels: number) => (levels === 0 ? 'flat all the way' : `climbs ${levels} level${levels === 1 ? '' : 's'} a tile`),
  levelCrossings: (count: number) => (count === 1 ? '1 level crossing' : `${count} level crossings`),
  lap: (seconds: number) => `lap ${seconds} s`,
  endToEnd: (seconds: number) => `end to end ${seconds} s`,
  timeChange: (before: string, afterSeconds: number) => `${before} → ${afterSeconds} s`,
  buildSeconds: (seconds: number) => `up to ${seconds} s to build`,
  refund: 'refund',
  readyToConfirm: 'Looks good. Let go, then build it.',
  pendingReady: 'Ready when you are: build it, or drag on from its end to carry on.',
  pendingRemoval: 'Take it up, or cancel.',
  nothingToRemove: 'Nothing there to take up.',
  closesLoop: 'This closes the loop. Round and round they will go.',
  startsBranch: 'This starts a branch off the main line.',
  stationReady: 'A fine spot. Tap to put the station here.',
  firstUseHint: 'Drag along the ground with one finger; the ghost shows the route, its cost and anything in the way.',
  panByTouch: 'Two fingers pan, pinch and turn the map while you draw.',
  panByMouse: 'Middle button (or Shift with the right button) pans while you draw; hold near an edge to scroll.',
  panWhilePlacing: 'Drag to pan as usual; tap to place.',
} as const;
