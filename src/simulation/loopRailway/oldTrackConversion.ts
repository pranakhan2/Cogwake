// Turning an old hand-drawn railway's track into loop track, for saves
// made before the loop rule. A closed main line becomes the first loop as
// it is, trains running the way they ran. An open main line is closed by a
// way back to its start found as for a fresh first loop; each dead-end
// branch is closed into a side loop by a way back to the track. Track that
// cannot be closed legally comes up, refunded in full: the player did
// nothing wrong. New track laid to close a line or branch is free.
// Stations keep their ids and platform goods where their tile is still
// legal for a station (goods may then go to any station that wants them);
// stations on the main line are carried over before branches are closed,
// so no junction is put where one stands.

import type { ResourceAmounts, ResourceKind } from '../../game-data';
import type { LoopRailwaySettings } from '../../game-data/loopRailway';
import { addAmounts } from '../economy/resourceAmounts';
import type { Railway, RailwayStationId, TrackTile } from '../railway/railwayState';
import type { TrackGround } from '../railway/trackGround';
import { copyTile, tileKey } from '../railway/tileSteps';
import type { TileCoordinate } from '../world/worldState';
import { addCircuitToTrack } from './circuitApplication';
import { costOfPieces, planCircuit, trackTilesOfPieces, type CircuitRouteInput } from './circuitPlanning';
import { closeFirstLoopFromTiles } from './firstLoopRouting';
import type { LoopRailway, LoopStation } from './loopRailwayState';
import { addGoodsToPlatform, findLoopStationRefusal } from './loopStations';
import { edgeBetween } from './routeTiles';
import { closeSideLoopFromTiles } from './sideLoopRouting';

export interface ConvertedTrack {
  /** Old track tiles that came up, refunded in full. */
  readonly removedTiles: readonly TileCoordinate[];
  readonly removedBranchIds: readonly string[];
  readonly refund: ResourceAmounts;
  /** New tiles laid free of charge to close the line and its branches. */
  readonly addedTiles: readonly TileCoordinate[];
  readonly removedStationIds: readonly RailwayStationId[];
  /** Goods on removed stations' platforms, and goods a platform had no room for. */
  readonly goodsToHandBack: ResourceAmounts;
}

/** Lays the converted track and stations on the (empty) loop railway. */
export function convertOldTrack(ground: TrackGround, old: Railway, railway: LoopRailway, settings: LoopRailwaySettings, tick: number): ConvertedTrack {
  const removedTiles: TileCoordinate[] = [];
  const removedBranchIds: string[] = [];
  const addedTiles: TileCoordinate[] = [];
  let refund: ResourceAmounts = {};
  const giveUp = (tiles: readonly TrackTile[]) => {
    // A tile the new track runs over anyway stays, and so is not refunded.
    const lifted = tiles.filter((trackTile) => railway.track[tileKey(trackTile.tile)] === undefined);
    removedTiles.push(...lifted.map((trackTile) => trackTile.tile));
    refund = addAmounts(refund, costOfPieces(lifted, settings));
  };
  const lineTiles = old.mainLineDirection === 'againstTileOrder' ? [...old.mainLine.tiles].reverse() : old.mainLine.tiles;
  const firstLoop = firstLoopOf(ground, old, railway, lineTiles, settings);
  if (firstLoop === null || !layConverted(ground, railway, firstLoop, settings, addedTiles)) {
    giveUp(lineTiles);
    Object.values(old.branches).forEach((branch) => giveUp(branch.tiles));
    const stations = carryStations(old, railway, settings, tick);
    return { removedTiles, removedBranchIds: Object.keys(old.branches).sort(), addedTiles, ...stations, refund: addAmounts(refund, stations.refund) };
  }
  const stationsAlreadyCarried = carryStations(old, railway, settings, tick, 'legalOnly');
  for (const branch of Object.values(old.branches).sort((first, second) => first.id.localeCompare(second.id))) {
    const sideLoop = closeSideLoopFromTiles(ground, railway, [branch.junctionTile, ...branch.tiles.map((trackTile) => trackTile.tile)], settings);
    if (sideLoop === null || !layConverted(ground, railway, sideLoop, settings, addedTiles)) {
      giveUp(branch.tiles);
      removedBranchIds.push(branch.id);
    }
  }
  const stations = carryStations(old, railway, settings, tick);
  const oldKeys = new Set([...old.mainLine.tiles, ...Object.values(old.branches).flatMap((branch) => branch.tiles)].map((trackTile) => tileKey(trackTile.tile)));
  return {
    removedTiles,
    removedBranchIds,
    refund: addAmounts(refund, stations.refund),
    addedTiles: addedTiles.filter((tile) => !oldKeys.has(tileKey(tile))),
    removedStationIds: stations.removedStationIds,
    goodsToHandBack: addAmounts(stationsAlreadyCarried.goodsToHandBack, stations.goodsToHandBack),
  };
}

/**
 * Carries over the old stations not yet carried whose tiles are legal for a
 * station now; the rest are removed (refunded in full) unless `legalOnly`,
 * which leaves them for a later pass.
 */
function carryStations(old: Railway, railway: LoopRailway, settings: LoopRailwaySettings, tick: number, pass: 'legalOnly' | 'final' = 'final'): { removedStationIds: RailwayStationId[]; goodsToHandBack: ResourceAmounts; refund: ResourceAmounts } {
  const removedStationIds: RailwayStationId[] = [];
  let goodsToHandBack: ResourceAmounts = {};
  let refund: ResourceAmounts = {};
  const notYetCarried = Object.values(old.stations).filter((station) => railway.stations[station.id] === undefined);
  for (const oldStation of notYetCarried.sort((first, second) => first.id.localeCompare(second.id))) {
    if (findLoopStationRefusal(railway, oldStation.tile, settings) === null) {
      const station: LoopStation = { id: oldStation.id, tile: copyTile(oldStation.tile), goods: [], passengers: [], wants: {} };
      railway.stations[station.id] = station;
      for (const [resource, amount] of Object.entries(oldStation.storage) as [ResourceKind, number | undefined][]) {
        const accepted = addGoodsToPlatform(station, resource, amount ?? 0, { kind: 'anyStationWanting' }, tick, settings);
        goodsToHandBack = addAmounts(goodsToHandBack, { [resource]: (amount ?? 0) - accepted });
      }
    } else if (pass === 'final') {
      removedStationIds.push(oldStation.id);
      refund = addAmounts(refund, settings.track.stationCost);
      goodsToHandBack = addAmounts(goodsToHandBack, oldStation.storage);
    }
  }
  return { removedStationIds, goodsToHandBack, refund };
}

function firstLoopOf(ground: TrackGround, old: Railway, railway: LoopRailway, lineTiles: readonly TrackTile[], settings: LoopRailwaySettings): CircuitRouteInput | null {
  if (lineTiles.length < 2) {
    return null;
  }
  const tiles = lineTiles.map((trackTile) => trackTile.tile);
  if (old.mainLine.isLoop) {
    const asItIs: CircuitRouteInput = { kind: 'firstLoop', routeTiles: tiles, returnLegTileKeys: new Set() };
    if (planCircuit(ground, railway, asItIs, settings).isBuildable) {
      return asItIs;
    }
  }
  return closeFirstLoopFromTiles(ground, railway, tiles, settings);
}

/** Lays the circuit straight into service if it is buildable as planned now. */
function layConverted(ground: TrackGround, railway: LoopRailway, input: CircuitRouteInput, settings: LoopRailwaySettings, addedTiles: TileCoordinate[]): boolean {
  const plan = planCircuit(ground, railway, input, settings);
  const firstPiece = plan.pieces[0];
  if (!plan.isBuildable || firstPiece === undefined) {
    return false;
  }
  const track = { ...railway.track };
  if (plan.leavesFrom !== null) {
    const leaving = track[tileKey(plan.leavesFrom)];
    if (leaving !== undefined) {
      track[tileKey(plan.leavesFrom)] = { ...leaving, exitEdges: [...leaving.exitEdges] };
    }
  }
  addCircuitToTrack(track, { tiles: trackTilesOfPieces(plan.pieces), leavesFrom: plan.leavesFrom, leavingEdge: plan.leavesFrom === null ? null : edgeBetween(plan.leavesFrom, firstPiece.tile) });
  railway.track = track;
  railway.trackRevision += 1;
  addedTiles.push(...plan.pieces.map((piece) => piece.tile));
  return true;
}
