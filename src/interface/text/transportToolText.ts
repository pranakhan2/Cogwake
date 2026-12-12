// Words for the transport tools: their cards in the build menu, and the
// slim drawing bar shown while the player draws track or a road, places a
// station or takes up track or road.

/** The transport cards the build menu offers: the map's drawing tools, and buying a train. */
export type OfferedTransportTool = 'drawTrack' | 'placeStation' | 'drawRoad' | 'buyTrain' | 'removeTrack' | 'removeRoad';

export interface TransportToolWords {
  readonly name: string;
  /** One line on the build card. */
  readonly purpose: string;
  /** What the drawing bar is titled while the tool is in use. */
  readonly inUse: string;
  /** What to do, shown in the drawing bar until the player has a plan going. */
  readonly howTo: string;
}

export const transportToolWords: Readonly<Record<OfferedTransportTool, TransportToolWords>> = {
  drawTrack: {
    name: 'Track',
    purpose: 'Drag where the line should go; it finds its way round. Hills slow trains.',
    inUse: 'Drawing track',
    howTo: 'Drag from a ringed end of the line, or from the line itself to branch.',
  },
  placeStation: {
    name: 'Station',
    purpose: 'A platform on straight track. Its carts serve what they reach.',
    inUse: 'Placing a station',
    howTo: 'Tap glowing track, or drag along it.',
  },
  drawRoad: {
    name: 'Road',
    purpose: 'Carts and walkers go much faster on roads.',
    inUse: 'Drawing a road',
    howTo: 'Drag from where the road should start to where it should go.',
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
    howTo: 'Drag along the track to take up.',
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
  build: 'Build it',
  takeUp: 'Take it up',
  clear: 'Clear',
  done: 'Done',
  chooseEnd: 'Now tap where it should go.',
  waitingToBuild: 'Build it, or drag a route of your own.',
  waitingRemoval: (tiles: number) => `Take up all ${tiles} tiles?`,
  firstUseHint: 'Drag from a ringed end and lift to build, or tap a start and then an end.',
  panByTouch: 'Two fingers pan and turn the map.',
  panByMouse: 'Middle button (or Shift with the right button) pans; hold near an edge to scroll.',
  panWhilePlacing: 'Drag elsewhere to pan as usual.',
} as const;
