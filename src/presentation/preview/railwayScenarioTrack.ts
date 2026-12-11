// Development only. The railway parts of the railway scenario: a branch off
// the loop (one that bridges the river if any can), stations spread along
// the loop, the trains, and a stretch beyond the branch left for builders.

import type { GameData } from '../../game-data';
import type { WagonKind } from '../../game-data/railway';
import {
  findStationRefusal,
  layTrack,
  planTrack,
  type GameState,
  type IslandId,
  type IssueRailwayId,
  type Railway,
  type TileCoordinate,
  type TrackPlan,
} from '../../simulation';

export const wagonsOfScenarioTrains: readonly (readonly WagonKind[])[] = [
  ['goodsWagon', 'goodsWagon'],
  ['passengerCarriage', 'passengerCarriage'],
  ['goodsWagon', 'passengerCarriage'],
  ['goodsWagon', 'goodsWagon', 'goodsWagon'],
  ['passengerCarriage'],
  ['goodsWagon'],
];

const branchLengthsToTry = [8, 7, 6, 5, 4];
const worksLengthsToTry = [9, 8, 7, 6, 5, 4, 3];
const sideSteps: readonly TileCoordinate[] = [
  { column: 0, row: -1 },
  { column: 1, row: 0 },
  { column: 0, row: 1 },
  { column: -1, row: 0 },
];

export interface ScenarioBranch {
  readonly junction: TileCoordinate | null;
  /** A bridge tile of the branch, if it crosses water. */
  readonly bridge: TileCoordinate | null;
  readonly worksRoute: readonly TileCoordinate[];
}

export function layScenarioBranch(state: GameState, data: GameData, islandId: IslandId, issueId: IssueRailwayId): ScenarioBranch {
  const ground = { map: state.map, heights: state.heights };
  const railway = state.railways[islandId];
  if (railway === undefined) {
    return { junction: null, bridge: null, worksRoute: [] };
  }
  let best: { route: TileCoordinate[]; plan: TrackPlan; score: number } | null = null;
  for (const [index, trackTile] of railway.mainLine.tiles.entries()) {
    if (index % 2 === 1) {
      continue;
    }
    for (const step of sideSteps) {
      for (const length of branchLengthsToTry) {
        const route = straightRoute(trackTile.tile, step, length);
        const plan = planTrack(ground, state.railways, route, data.railway);
        if (plan.isBuildable && plan.kind === 'newBranch') {
          const score = plan.bridges.length * 100 + length;
          if (best === null || score > best.score) {
            best = { route, plan, score };
          }
          break;
        }
      }
    }
  }
  if (best === null || !layTrack(ground, state.railways, best.route, data.railway, issueId).laid) {
    return { junction: null, bridge: null, worksRoute: [] };
  }
  const bridgeTile = best.plan.newTiles.find((trackTile) => trackTile.isBridge)?.tile ?? null;
  return { junction: best.route[0] ?? null, bridge: bridgeTile, worksRoute: worksBeyond(state, data, best.route) };
}

/** A stretch carrying the branch on in a straight line, short enough to be built while the preview watches. */
function worksBeyond(state: GameState, data: GameData, branchRoute: readonly TileCoordinate[]): TileCoordinate[] {
  const end = branchRoute[branchRoute.length - 1];
  const beforeEnd = branchRoute[branchRoute.length - 2];
  if (end === undefined || beforeEnd === undefined) {
    return [];
  }
  const step = { column: end.column - beforeEnd.column, row: end.row - beforeEnd.row };
  for (const length of worksLengthsToTry) {
    const route = straightRoute(end, step, length);
    const plan = planTrack({ map: state.map, heights: state.heights }, state.railways, route, data.railway);
    if (plan.isBuildable) {
      return route;
    }
  }
  return [];
}

/** Straight main-line tiles where a station may stand, spread evenly along the loop. */
export function stationTilesAlong(railway: Railway, count: number): TileCoordinate[] {
  const tiles = railway.mainLine.tiles;
  const chosen: TileCoordinate[] = [];
  for (let station = 0; station < count; station += 1) {
    const start = Math.floor((tiles.length * (station + 0.3)) / count);
    for (let offset = 0; offset < tiles.length; offset += 1) {
      const candidate = tiles[(start + offset) % tiles.length]?.tile;
      if (candidate !== undefined && findStationRefusal(railway, candidate) === null && chosen.every((tile) => Math.abs(tile.column - candidate.column) + Math.abs(tile.row - candidate.row) > 4)) {
        chosen.push(candidate);
        break;
      }
    }
  }
  return chosen;
}

function straightRoute(start: TileCoordinate, step: TileCoordinate, length: number): TileCoordinate[] {
  return Array.from({ length: length + 1 }, (_unused, index) => ({ column: start.column + step.column * index, row: start.row + step.row * index }));
}
