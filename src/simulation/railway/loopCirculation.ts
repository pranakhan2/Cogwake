// Which way trains run round a loop, as the player sees it on the map with
// north at the top: clockwise or anticlockwise. The player chooses; changing
// it turns every train on the main line round where it stands.

import type { RailwaySettings } from '../../game-data/railway';
import { describeLayout } from './railwayLayout';
import type { Railway } from './railwayState';
import { turnMainLineTrainsRound } from './turningRound';

export type Circulation = 'clockwise' | 'anticlockwise';

/** The way trains run round the loop, or null while the main line is open. */
export function circulationOf(railway: Railway): Circulation | null {
  if (!railway.mainLine.isLoop) {
    return null;
  }
  const tileOrderIsClockwise = signedTwiceArea(railway) > 0;
  const runsAlongTileOrder = railway.mainLineDirection === 'alongTileOrder';
  return tileOrderIsClockwise === runsAlongTileOrder ? 'clockwise' : 'anticlockwise';
}

/** Sets the way trains run round the loop. Returns false (changing nothing) on an open line. */
export function setCirculation(railway: Railway, circulation: Circulation, settings: RailwaySettings): boolean {
  const current = circulationOf(railway);
  if (current === null) {
    return false;
  }
  if (current !== circulation) {
    turnMainLineTrainsRound(railway, describeLayout(railway), settings);
  }
  return true;
}

/**
 * The shoelace sum over the loop's tile centres in tile order. With rows
 * counting southwards (down the screen), a positive sum means the tiles run
 * clockwise as seen on the map.
 */
function signedTwiceArea(railway: Railway): number {
  const tiles = railway.mainLine.tiles;
  return tiles.reduce((sum, trackTile, index) => {
    const next = tiles[(index + 1) % tiles.length] ?? trackTile;
    return sum + trackTile.tile.column * next.tile.row - next.tile.column * trackTile.tile.row;
  }, 0);
}
