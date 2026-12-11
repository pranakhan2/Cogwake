// Removing road by dragging over it. Any road tile may go: roads have no
// rule about staying connected, and carts and walkers simply find another
// way. Removing any tile of a bridge takes the whole bridge, which cannot
// stand half built. A crossing removed from the track is cleared on the
// railway through setLevelCrossing. Most of the cost comes back.

import type { ResourceAmounts } from '../../game-data';
import type { RoadSettings } from '../../game-data/roads';
import type { IslandId } from '../entityIds';
import { setLevelCrossing } from '../railway/levelCrossings';
import type { Railway } from '../railway/railwayState';
import { allTileEdges, stepFrom, tileKey } from '../railway/tileSteps';
import { positiveEntriesOf } from '../economy/resourceAmounts';
import type { TileCoordinate } from '../world/worldState';
import { roadCostOf } from './roadPlanning';
import { roadAt, type RoadNetwork, type RoadTile } from './roadState';

export type RoadRemovalResult =
  | { readonly removed: true; readonly tiles: readonly RoadTile[]; readonly refund: ResourceAmounts }
  | { readonly removed: false; readonly refusal: 'noRoadHere' };

export function planRoadRemoval(roads: RoadNetwork, draggedTiles: readonly TileCoordinate[]): RoadTile[] {
  const chosen = new Map<string, RoadTile>();
  for (const tile of draggedTiles) {
    const road = roadAt(roads, tile);
    if (road !== null) {
      chosen.set(tileKey(tile), road);
      if (road.isBridge) {
        wholeBridgeOf(roads, road).forEach((part) => chosen.set(tileKey(part.tile), part));
      }
    }
  }
  return [...chosen.values()];
}

export function removeRoad(
  roads: RoadNetwork,
  railways: Readonly<Record<IslandId, Railway>>,
  draggedTiles: readonly TileCoordinate[],
  settings: RoadSettings,
): RoadRemovalResult {
  const tiles = planRoadRemoval(roads, draggedTiles);
  if (tiles.length === 0) {
    return { removed: false, refusal: 'noRoadHere' };
  }
  for (const road of tiles) {
    delete roads.tilesByKey[tileKey(road.tile)];
    const railway = railways[road.islandId];
    if (railway !== undefined) {
      setLevelCrossing(railway, road.tile, false);
    }
  }
  roads.revision += 1;
  return { removed: true, tiles, refund: roadRemovalRefund(tiles, settings) };
}

/** The bridge tiles joined to this one through other bridge tiles. */
function wholeBridgeOf(roads: RoadNetwork, start: RoadTile): RoadTile[] {
  const found = new Map<string, RoadTile>([[tileKey(start.tile), start]]);
  const queue = [start];
  for (let index = 0; index < queue.length; index += 1) {
    const current = queue[index];
    for (const edge of allTileEdges) {
      const neighbour = current === undefined ? null : roadAt(roads, stepFrom(current.tile, edge));
      if (neighbour !== null && neighbour.isBridge && !found.has(tileKey(neighbour.tile))) {
        found.set(tileKey(neighbour.tile), neighbour);
        queue.push(neighbour);
      }
    }
  }
  return [...found.values()];
}

/** What removing these road tiles gives back: a share of what they cost, in whole units. */
export function roadRemovalRefund(tiles: readonly RoadTile[], settings: RoadSettings): ResourceAmounts {
  const refund: ResourceAmounts = {};
  for (const [resource, quantity] of positiveEntriesOf(roadCostOf(tiles, settings))) {
    refund[resource] = Math.floor(quantity * settings.roadRefundFraction);
  }
  return refund;
}
