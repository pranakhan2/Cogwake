// Finding room for a whole train on the network: for a newly bought train,
// a refitted one, and trains lifted off track that was taken up. A train is
// set down standing still with its front at a tile centre, facing the way
// trains run, on plain track (never across a junction), touching no tile
// another train holds, with a clear tile ahead of it and behind it.

import type { LoopRailwaySettings } from '../../game-data/loopRailway';
import type { TrainTrail } from '../railway/railwayState';
import { trainLengthTiles } from '../railway/trainPhysics';
import type { TileCoordinate } from '../world/worldState';
import { tileKey } from '../railway/tileSteps';
import type { TrackHolding } from './trackHolding';
import { isJunction, type TrackNetwork } from './trackNetwork';

/** Places a train of this many wagons could be set down, nearest `nearTile` first (map order if none). */
export function freePlacesOnNetwork(network: TrackNetwork, wagonCount: number, holding: TrackHolding, settings: LoopRailwaySettings, nearTile: TileCoordinate | null): TrainTrail[] {
  const trailLength = Math.ceil(trainLengthTiles(wagonCount, settings.track.trains)) + 1;
  const places: TrainTrail[] = [];
  network.tiles.forEach((_trackTile, frontIndex) => {
    const trail = trailEndingAt(network, frontIndex, trailLength);
    if (trail !== null && trail.every((index) => !holding.has(tileKey(network.tiles[index]?.tile ?? { column: -1, row: -1 })))) {
      places.push({ tiles: trail.slice(1, -1).map((index) => ({ ...(network.tiles[index]?.tile ?? { column: 0, row: 0 }) })), frontProgressTiles: 1 });
    }
  });
  if (nearTile === null) {
    return places;
  }
  const distance = (trail: TrainTrail) => {
    const front = trail.tiles[0] ?? nearTile;
    return Math.hypot(front.column - nearTile.column, front.row - nearTile.row);
  };
  return places.sort((first, second) => distance(first) - distance(second));
}

/**
 * The tile ahead of the front, the train's tiles front first, and the tile
 * behind, all plain distinct track; null if the run back from this front
 * meets a junction or itself.
 */
function trailEndingAt(network: TrackNetwork, frontIndex: number, trailLength: number): number[] | null {
  const ahead = network.exits[frontIndex]?.[0];
  if (ahead === undefined || isJunction(network, ahead)) {
    return null;
  }
  const run = [ahead, frontIndex];
  while (run.length < trailLength + 2) {
    const current = run[run.length - 1] ?? frontIndex;
    if (isJunction(network, current)) {
      return null;
    }
    const before = network.entries[current]?.[0];
    if (before === undefined || run.includes(before)) {
      return null;
    }
    run.push(before);
  }
  return isJunction(network, run[run.length - 1] ?? frontIndex) ? null : run;
}
