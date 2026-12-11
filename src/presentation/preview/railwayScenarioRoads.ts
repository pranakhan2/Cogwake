// Development only. The roads of the railway scenario, laid with layRoad:
// the road the rules themselves suggest from each building to the depot,
// a road across the loop on a level crossing, and a road over the river on
// a timber bridge.

import type { GameData } from '../../game-data';
import {
  cartViewOf,
  layRoad,
  planRoad,
  suggestRoad,
  tileAt,
  type Building,
  type GameState,
  type IslandId,
  type RoadGround,
  type TileCoordinate,
} from '../../simulation';
import { findEdgePath } from './showcaseSites';

const crossingArmTiles = 3;
const straightRoadLongestTiles = 5;
const bankTiles = 2;
const steps: readonly TileCoordinate[] = [
  { column: 0, row: -1 },
  { column: 1, row: 0 },
  { column: 0, row: 1 },
  { column: -1, row: 0 },
];

export interface ScenarioRoads {
  readonly levelCrossing: TileCoordinate | null;
  readonly roadBridge: TileCoordinate | null;
  /** A road tile beside the depot, where carts come and go. */
  readonly busiest: TileCoordinate | null;
}

export function layScenarioRoads(state: GameState, data: GameData, islandId: IslandId, buildings: readonly Building[]): ScenarioRoads {
  const ground = (): RoadGround => ({ map: state.map, heights: state.heights, railways: state.railways });
  const [depot, ...others] = buildings;
  if (depot === undefined) {
    return { levelCrossing: null, roadBridge: null, busiest: null };
  }
  for (const building of others) {
    layRoadTowardsDepot(state, data, ground, building, depot);
  }
  for (const station of Object.values(state.railways[islandId]?.stations ?? {})) {
    layRoadBetween(state, data, ground, station.tile, depot.tile);
  }
  for (const building of buildings) {
    layStraightRoadsFrom(state, data, ground, building.tile);
  }
  const levelCrossing = layLevelCrossing(state, data, ground, islandId);
  const roadBridge = layRoadBridge(state, data, ground, islandId, depot.tile);
  const busiest = Object.values(state.roads.tilesByKey).find((road) => Math.abs(road.tile.column - depot.tile.column) + Math.abs(road.tile.row - depot.tile.row) <= 2)?.tile ?? null;
  return { levelCrossing, roadBridge, busiest };
}

/** The rules' own suggested road if they have one, or else the shortest way over free land. */
function layRoadTowardsDepot(state: GameState, data: GameData, ground: () => RoadGround, building: Building, depot: Building): void {
  const view = cartViewOf(state, data);
  const place = view.places.find((candidate) => candidate.id === building.id);
  const suggestion = place === undefined ? null : suggestRoad(view, ground(), place, data.roads);
  if (suggestion !== null && layRoad(ground(), state.roads, suggestion.routeTiles, data.roads).laid) {
    return;
  }
  layRoadBetween(state, data, ground, building.tile, depot.tile);
}

/** The shortest way over free land between the tiles beside two places, if the road rules take it. */
function layRoadBetween(state: GameState, data: GameData, ground: () => RoadGround, from: TileCoordinate, to: TileCoordinate): void {
  const trackKeys = new Set(Object.values(state.railways).flatMap((railway) => [...railway.mainLine.tiles, ...Object.values(railway.branches).flatMap((branch) => branch.tiles)]).map((trackTile) => `${trackTile.tile.column},${trackTile.tile.row}`));
  const isFree = (tile: TileCoordinate) => {
    const mapTile = tileAt(state.map, tile);
    return mapTile !== null && mapTile.terrain !== 'ocean' && mapTile.buildingId === null && !trackKeys.has(`${tile.column},${tile.row}`);
  };
  const path = findEdgePath(state, besideOf(from, isFree), besideOf(to, isFree), isFree);
  if (path !== null) {
    layRoad(ground(), state.roads, path, data.roads);
  }
}

/** Straight roads out from beside a building, as long as the rules allow, so the network spreads. */
function layStraightRoadsFrom(state: GameState, data: GameData, ground: () => RoadGround, tile: TileCoordinate): void {
  for (const step of steps) {
    const start = { column: tile.column + step.column, row: tile.row + step.row };
    for (let length = straightRoadLongestTiles; length >= 2; length -= 1) {
      const route = Array.from({ length: length + 1 }, (_unused, index) => ({ column: start.column + step.column * index, row: start.row + step.row * index }));
      if (layRoad(ground(), state.roads, route, data.roads).laid) {
        break;
      }
    }
  }
}

/** A road straight across a straight piece of the loop, on a level crossing. */
function layLevelCrossing(state: GameState, data: GameData, ground: () => RoadGround, islandId: IslandId): TileCoordinate | null {
  const railway = state.railways[islandId];
  for (const [index, trackTile] of (railway?.mainLine.tiles ?? []).entries()) {
    if (index % 3 !== 0) {
      continue;
    }
    for (const step of steps.slice(0, 2)) {
      const route = Array.from({ length: crossingArmTiles * 2 + 1 }, (_unused, offset) => ({
        column: trackTile.tile.column + step.column * (offset - crossingArmTiles),
        row: trackTile.tile.row + step.row * (offset - crossingArmTiles),
      }));
      const plan = planRoad(ground(), state.roads, route, data.roads);
      if (plan.isBuildable && plan.levelCrossings.length > 0 && layRoad(ground(), state.roads, route, data.roads).laid) {
        return trackTile.tile;
      }
    }
  }
  return null;
}

/** A short straight road over the river, the nearer the depot the better. */
function layRoadBridge(state: GameState, data: GameData, ground: () => RoadGround, islandId: IslandId, near: TileCoordinate): TileCoordinate | null {
  const candidates: { route: TileCoordinate[]; bridgeTile: TileCoordinate; distance: number }[] = [];
  for (let row = 0; row < state.map.heightTiles; row += 1) {
    for (let column = 0; column < state.map.widthTiles; column += 1) {
      const start = { column, row };
      if (tileAt(state.map, start)?.islandId !== islandId || tileAt(state.map, start)?.terrain === 'ocean') {
        continue;
      }
      for (const step of steps.slice(1, 3)) {
        const crossing = riverCrossingFrom(state, start, step, data.roads.longestRoadBridgeSpanTiles);
        if (crossing !== null) {
          candidates.push({ ...crossing, distance: Math.hypot(column - near.column, row - near.row) });
        }
      }
    }
  }
  candidates.sort((first, second) => first.distance - second.distance);
  for (const candidate of candidates.slice(0, 40)) {
    const plan = planRoad(ground(), state.roads, candidate.route, data.roads);
    if (plan.isBuildable && plan.bridges.length > 0 && layRoad(ground(), state.roads, candidate.route, data.roads).laid) {
      return candidate.bridgeTile;
    }
  }
  return null;
}

/** Banks, water, banks: a straight line from `start` over a narrow stretch of water, or null. */
function riverCrossingFrom(state: GameState, start: TileCoordinate, step: TileCoordinate, longestRiverSpanTiles: number): { route: TileCoordinate[]; bridgeTile: TileCoordinate } | null {
  const at = (index: number) => ({ column: start.column + step.column * index, row: start.row + step.row * index });
  const isWater = (index: number) => tileAt(state.map, at(index))?.terrain === 'ocean';
  for (let index = 0; index < bankTiles; index += 1) {
    if (isWater(index) || tileAt(state.map, at(index)) === null) {
      return null;
    }
  }
  let span = 0;
  while (isWater(bankTiles + span) && span <= longestRiverSpanTiles) {
    span += 1;
  }
  if (span === 0 || span > longestRiverSpanTiles) {
    return null;
  }
  for (let index = bankTiles + span; index < bankTiles * 2 + span; index += 1) {
    if (isWater(index) || tileAt(state.map, at(index)) === null) {
      return null;
    }
  }
  return { route: Array.from({ length: bankTiles * 2 + span }, (_unused, index) => at(index)), bridgeTile: at(bankTiles) };
}

function besideOf(tile: TileCoordinate, isFree: (tile: TileCoordinate) => boolean): TileCoordinate {
  return steps.map((step) => ({ column: tile.column + step.column, row: tile.row + step.row })).find(isFree) ?? tile;
}
