// Words for the transport tools: their cards in the build dock, and the
// slim drawing bar shown while the player draws track or a road, places a
// station or takes up track or road.

/** The transport cards the build dock offers: the map's drawing tools, and buying a train. */
export type OfferedTransportTool = 'drawTrack' | 'placeStation' | 'drawRoad' | 'buyTrain' | 'removeTrack' | 'removeRoad' | 'remove';

export interface TransportToolWords {
  readonly name: string;
  /** One short line on the build dock's card. */
  readonly purpose: string;
  /** What the drawing bar is titled while the tool is in use. */
  readonly inUse: string;
  /** What to do, shown in the drawing bar until the player has a plan going. */
  readonly howTo: string;
}

export const transportToolWords: Readonly<Record<OfferedTransportTool, TransportToolWords>> = {
  drawTrack: {
    name: 'Track',
    purpose: 'Drag to lay rails; hills slow trains.',
    inUse: 'Drawing track',
    howTo: 'Drag from a ringed end of the line, or from the line itself to branch.',
  },
  placeStation: {
    name: 'Station',
    purpose: 'A platform on straight track; its carts serve nearby.',
    inUse: 'Placing a station',
    howTo: 'Tap glowing track, or drag along it.',
  },
  drawRoad: {
    name: 'Road',
    purpose: 'Carts and walkers go much faster.',
    inUse: 'Drawing a road',
    howTo: 'Drag from where the road should start to where it should go.',
  },
  buyTrain: {
    name: 'Train',
    purpose: 'Choose its wagons; it runs by itself.',
    inUse: 'Buying a train',
    howTo: '',
  },
  removeTrack: {
    name: 'Take up track',
    purpose: 'Drag along track to take it up.',
    inUse: 'Taking up track',
    howTo: 'Drag along the track to take up.',
  },
  removeRoad: {
    name: 'Take up road',
    purpose: 'Drag along a road to take it up.',
    inUse: 'Taking up road',
    howTo: 'Drag along the road to take up.',
  },
  remove: {
    name: 'Remove',
    purpose: 'Take away anything built. All of its cost comes back.',
    inUse: 'Removing',
    howTo: 'Tap a building, station or train, or drag along track or road.',
  },
};

export const toolCardText = {
  perTile: 'a tile',
  from: 'from',
  refund: 'All of the cost comes back',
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
  removeIt: 'Remove it',
  waitingPicked: (name: string) => `Remove ${name}? All it cost comes back.`,
  removalNames: {
    namedBuilding: (buildingName: string) => `the ${buildingName.toLowerCase()}`,
    building: 'this building',
    station: 'this station',
    train: 'this train',
  },
  firstUseHint: 'Drag from a ringed end and lift to build, or tap a start and then an end.',
  panByTouch: 'Two fingers pan and turn the map.',
  panByMouse: 'Middle button (or Shift with the right button) pans; hold near an edge to scroll.',
  panWhilePlacing: 'Drag elsewhere to pan as usual.',
} as const;
