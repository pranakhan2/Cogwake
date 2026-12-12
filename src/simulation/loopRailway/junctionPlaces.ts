// Where a side loop may leave or rejoin the track. A junction goes only on
// plain straight track (not a curve, another junction, a station, a bridge
// or a level crossing, nor so near a station that a train standing there
// would reach it), and the side loop leaves or arrives square to one
// side of it: trains run straight through and turn off, or turn in, at the
// side. Which of the two a place becomes (diverge or merge) follows from
// which end of the side loop it is.

import type { LoopRailwaySettings } from '../../game-data/loopRailway';
import { headingOf } from '../routing/routeGrid';
import { tileKey, type TileEdge } from '../railway/tileSteps';
import type { TileCoordinate } from '../world/worldState';
import type { LoopStation } from './loopRailwayState';
import { newJunctionsLeaveStationsRoom } from './plainStretches';
import { exitEdgesOf, shapeOf, type TrackNetwork } from './trackNetwork';

export interface JunctionPlace {
  readonly networkIndex: number;
  readonly tile: TileCoordinate;
  /** The route headings (see routing/routeGrid) of the two sides a side loop may use. */
  readonly sideHeadings: readonly number[];
}

const placesCache = new WeakMap<TrackNetwork, { readonly stationsKey: string; readonly places: readonly JunctionPlace[] }>();

/** Every place a side loop may leave or rejoin, in map order; kept while the network and stations stay as they are. */
export function junctionPlacesOf(network: TrackNetwork, stations: readonly LoopStation[], settings: LoopRailwaySettings): readonly JunctionPlace[] {
  const stationKeys = new Set(stations.map((station) => tileKey(station.tile)));
  const stationsKey = [...stationKeys].sort().join('|');
  const cached = placesCache.get(network);
  if (cached !== undefined && cached.stationsKey === stationsKey) {
    return cached.places;
  }
  const stationIndices = [...stationKeys].map((key) => network.indexByKey.get(key)).filter((index) => index !== undefined);
  const places = findJunctionPlaces(network, stationKeys).filter((place) => newJunctionsLeaveStationsRoom(network, [place.networkIndex], stationIndices, settings));
  placesCache.set(network, { stationsKey, places });
  return places;
}

function findJunctionPlaces(network: TrackNetwork, stationKeys: ReadonlySet<string>): JunctionPlace[] {
  const places: JunctionPlace[] = [];
  network.tiles.forEach((trackTile, index) => {
    const exit = exitEdgesOf(network, index)[0];
    const isPlainStraight = shapeOf(network, index) === 'straight' && !trackTile.isBridge && !trackTile.hasLevelCrossing;
    if (exit !== undefined && isPlainStraight && !stationKeys.has(tileKey(trackTile.tile))) {
      places.push({ networkIndex: index, tile: trackTile.tile, sideHeadings: sideEdgesOf(exit).map(headingOf) });
    }
  });
  return places;
}

function sideEdgesOf(edge: TileEdge): TileEdge[] {
  return edge === 'north' || edge === 'south' ? ['east', 'west'] : ['north', 'south'];
}

/** The places a side loop leaving from `leaving` may rejoin at without, between its two ends, crowding a station. */
export function rejoinPlacesFor(network: TrackNetwork, places: readonly JunctionPlace[], leaving: number, stations: readonly LoopStation[], settings: LoopRailwaySettings): JunctionPlace[] {
  const stationIndices = stations.map((station) => network.indexByKey.get(tileKey(station.tile))).filter((index) => index !== undefined);
  return places.filter((place) => newJunctionsLeaveStationsRoom(network, [leaving, place.networkIndex], stationIndices, settings));
}
