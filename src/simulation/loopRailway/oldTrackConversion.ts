// Turning an old hand-drawn railway's track into loop track, for saves
// made before the loop rule. All the old track is kept. A closed main line
// wakes as the first loop as it is, trains running the way they ran; an
// open one, or one that cannot wake, stays dormant for the player to bring
// round. Each dead-end branch stays dormant too, joined to the main line
// where it left it (while that has room), waiting to be carried back to
// the track. Stations keep their ids and platform goods (in their yard, for
// carts and trains as integration decides) where their tile is still legal
// for one: open on track in service; closed on dormant track, their goods
// handed back; the rest are removed and refunded in full with their goods.

import type { ResourceAmounts } from '../../game-data';
import type { LoopRailwaySettings } from '../../game-data/loopRailway';
import { addAmounts } from '../economy/resourceAmounts';
import type { Railway, RailwayStationId, TrackTile } from './oldRailwayState';
import { tileKey } from '../railway/tileSteps';
import type { TileCoordinate } from '../world/worldState';
import { addStretchTiles } from './dormantJoining';
import { isOpenEnd } from './dormantLines';
import type { LoopRailway } from './loopRailwayState';
import { findLoopStationRefusal, isOnDormantTrack, newLoopStation } from './loopStations';
import { wakeRingInOrder } from './waking';

export interface ConvertedTrack {
  readonly removedStationIds: readonly RailwayStationId[];
  /** Goods on the platforms of removed and closed stations. */
  readonly goodsToHandBack: ResourceAmounts;
  readonly refund: ResourceAmounts;
}

/** Lays the converted track and stations on the (empty) loop railway. */
export function convertOldTrack(old: Railway, railway: LoopRailway, settings: LoopRailwaySettings): ConvertedTrack {
  const lineTiles = old.mainLineDirection === 'againstTileOrder' ? [...old.mainLine.tiles].reverse() : old.mainLine.tiles;
  const ring = lineTiles.map((trackTile) => trackTile.tile);
  const firstTile = ring[0];
  layDormant(railway, old.mainLine.isLoop && firstTile !== undefined ? [...ring, firstTile] : ring, lineTiles);
  if (old.mainLine.isLoop) {
    wakeRingInOrder(railway, ring, settings);
  }
  for (const branch of Object.values(old.branches).sort((first, second) => first.id.localeCompare(second.id))) {
    const junction = railway.dormantTrack[tileKey(branch.junctionTile)];
    const mayJoin = railway.track[tileKey(branch.junctionTile)] !== undefined || (junction !== undefined && isOpenEnd(junction));
    const branchTiles = branch.tiles.map((trackTile) => trackTile.tile);
    layDormant(railway, mayJoin ? [branch.junctionTile, ...branchTiles] : branchTiles, branch.tiles);
  }
  return carryStations(old, railway, settings);
}

function layDormant(railway: LoopRailway, line: readonly TileCoordinate[], tiles: readonly TrackTile[]): void {
  const newTiles = tiles.filter((trackTile) => railway.track[tileKey(trackTile.tile)] === undefined && railway.dormantTrack[tileKey(trackTile.tile)] === undefined);
  const dormantTrack = { ...railway.dormantTrack };
  addStretchTiles(dormantTrack, line, newTiles, null);
  railway.dormantTrack = dormantTrack;
  railway.trackRevision += 1;
}

/** Carries over the old stations whose tiles are legal for a station now; the rest are removed, refunded in full. */
function carryStations(old: Railway, railway: LoopRailway, settings: LoopRailwaySettings): ConvertedTrack {
  const removedStationIds: RailwayStationId[] = [];
  let goodsToHandBack: ResourceAmounts = {};
  let refund: ResourceAmounts = {};
  for (const oldStation of Object.values(old.stations).sort((first, second) => first.id.localeCompare(second.id))) {
    const isLegal = findLoopStationRefusal(railway, oldStation.tile, settings) === null;
    if (isLegal && isOnDormantTrack(railway, oldStation.tile)) {
      railway.closedStations[oldStation.id] = newLoopStation(oldStation.id, oldStation.tile);
      goodsToHandBack = addAmounts(goodsToHandBack, oldStation.storage);
    } else if (isLegal) {
      const station = newLoopStation(oldStation.id, oldStation.tile);
      Object.assign(station.storage, oldStation.storage);
      railway.stations[station.id] = station;
    } else {
      removedStationIds.push(oldStation.id);
      refund = addAmounts(refund, settings.track.stationCost);
      goodsToHandBack = addAmounts(goodsToHandBack, oldStation.storage);
    }
  }
  return { removedStationIds, goodsToHandBack, refund };
}
