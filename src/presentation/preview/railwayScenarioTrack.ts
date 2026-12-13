// Development only. The railway parts of the railway scenario: the first
// loop laid and finished at once, a side loop off it drawn by hand (one that
// bridges the river if any can), a dormant spur left with its end open,
// stations spread along the loop, the trains, and one more side loop drawn
// for the builders to lay while the preview watches.

import type { GameData } from '../../game-data';
import type { WagonKind } from '../../game-data/railway';
import {
  chebyshevDistanceTiles,
  finishStretchStep,
  layStretch,
  legalStationTiles,
  routeStretch,
  type GameState,
  type IslandId,
  type IssueLoopRailwayId,
  type LoopRailway,
  type RouteRequest,
  type StretchPlan,
  type TileCoordinate,
  type TrackGround,
} from '../../simulation';

export const wagonsOfScenarioTrains: readonly (readonly WagonKind[])[] = [
  ['goodsWagon', 'goodsWagon'],
  ['passengerCarriage', 'passengerCarriage'],
  ['goodsWagon', 'passengerCarriage'],
  ['goodsWagon', 'goodsWagon', 'goodsWagon'],
  ['passengerCarriage'],
  ['goodsWagon'],
];

/** How far out a scenario side loop reaches from the track, tried longest first, and how far along the track it rejoins. */
const sideLoopReachesToTry = [7, 6, 5, 4];
const sideLoopSpanTiles = 6;
const spurLengthTiles = 5;
/** How far the spur keeps from every building, in tiles. */
const spurClearanceTiles = 9;
const sideSteps: readonly TileCoordinate[] = [
  { column: 0, row: -1 },
  { column: 1, row: 0 },
  { column: 0, row: 1 },
  { column: -1, row: 0 },
];

export interface ScenarioSideLoop {
  /** Where the side loop leaves the first loop. */
  readonly junction: TileCoordinate | null;
  /** A bridge tile of the side loop, if it crosses water. */
  readonly bridge: TileCoordinate | null;
  /** The open end of a dormant spur off the track, for judging unfinished track. */
  readonly openEnd: TileCoordinate | null;
  /** Another side loop for the builders, laid as works once the Simulation runs. */
  readonly worksPlan: StretchPlan | null;
}

/** Lays the line and finishes it at once (so it wakes if it closes a loop); false if the rules refuse it. */
export function layFinishedStretch(ground: TrackGround, railway: LoopRailway, lineTiles: readonly TileCoordinate[], data: GameData, issueId: IssueLoopRailwayId): boolean {
  const result = layStretch(ground, railway, lineTiles, data.railway, issueId);
  if (!result.laid) {
    return false;
  }
  finishStretchStep(railway, result.stretch.id, result.stretch.tiles, data.railway, issueId, 0);
  return true;
}

export function layScenarioSideLoop(state: GameState, data: GameData, islandId: IslandId, issueId: IssueLoopRailwayId): ScenarioSideLoop {
  const ground = { map: state.map, heights: state.heights };
  const railway = state.railways[islandId];
  const best = railway === undefined ? null : bestSideLoop(ground, railway, data, (plan) => plan.bridges.length * 100 + plan.newTiles.length);
  if (railway === undefined || best === null || !layFinishedStretch(ground, railway, best.lineTiles, data, issueId)) {
    return { junction: null, bridge: null, openEnd: null, worksPlan: null };
  }
  const bridgeTile = best.newTiles.find((trackTile) => trackTile.isBridge)?.tile ?? null;
  const spur = layDormantSpur(ground, railway, data, issueId, Object.values(state.buildings).map((building) => building.tile));
  // A short one, so it is built while the preview watches.
  const worksPlan = bestSideLoop(ground, railway, data, (plan) => -plan.newTiles.length);
  return { junction: best.startsOn?.tile ?? null, bridge: bridgeTile, openEnd: spur, worksPlan };
}

/**
 * The buildable side loop that scores best, drawn the way a player would:
 * straight out from a tile of track, along beside it, and straight back in
 * a few tiles further on.
 */
function bestSideLoop(ground: TrackGround, railway: LoopRailway, data: GameData, score: (plan: StretchPlan) => number): StretchPlan | null {
  let best: { plan: StretchPlan; score: number } | null = null;
  for (const [index, trackTile] of Object.values(railway.track).entries()) {
    if (index % 4 !== 0) {
      continue;
    }
    for (const outward of sideSteps) {
      const along = { column: outward.row, row: -outward.column };
      const rejoins = { column: trackTile.tile.column + along.column * sideLoopSpanTiles, row: trackTile.tile.row + along.row * sideLoopSpanTiles };
      if (railway.track[`${rejoins.column},${rejoins.row}`] === undefined) {
        continue;
      }
      for (const reach of sideLoopReachesToTry) {
        const out = (tile: TileCoordinate) => ({ column: tile.column + outward.column * reach, row: tile.row + outward.row * reach });
        const request: RouteRequest = { from: trackTile.tile, through: [out(trackTile.tile), out(rejoins)], to: rejoins };
        const plan = routeStretch(ground, railway, request, data.railway).plan;
        if (plan.isBuildable && plan.outlook?.kind === 'wakes') {
          if (best === null || score(plan) > best.score) {
            best = { plan, score: score(plan) };
          }
          break;
        }
      }
    }
  }
  return best?.plan ?? null;
}

/** A short stretch drawn straight out from the track and left there: dormant, with an open end. */
function layDormantSpur(ground: TrackGround, railway: LoopRailway, data: GameData, issueId: IssueLoopRailwayId, buildingTiles: readonly TileCoordinate[]): TileCoordinate | null {
  for (const trackTile of Object.values(railway.track)) {
    for (const outward of sideSteps) {
      const to = { column: trackTile.tile.column + outward.column * spurLengthTiles, row: trackTile.tile.row + outward.row * spurLengthTiles };
      const plan = routeStretch(ground, railway, { from: trackTile.tile, to }, data.railway).plan;
      // Straight out and away from the buildings: track there would stand in the way of the roads the scenario lays to them.
      const isStraightOut = plan.newTiles.length <= spurLengthTiles;
      const isClearOfBuildings = plan.newTiles.every((planned) => buildingTiles.every((building) => chebyshevDistanceTiles(planned.tile, building) > spurClearanceTiles));
      if (plan.isBuildable && isStraightOut && isClearOfBuildings && plan.outlook?.kind === 'staysDormant' && layFinishedStretch(ground, railway, plan.lineTiles, data, issueId)) {
        return plan.lineTiles[plan.lineTiles.length - 1] ?? null;
      }
    }
  }
  return null;
}

/** Tiles where a station may stand, spread evenly along the track. */
export function stationTilesAlong(railway: LoopRailway, data: GameData, count: number): TileCoordinate[] {
  const tiles = legalStationTiles(railway, data.railway);
  const chosen: TileCoordinate[] = [];
  for (let station = 0; station < count; station += 1) {
    const start = Math.floor((tiles.length * (station + 0.3)) / count);
    for (let offset = 0; offset < tiles.length; offset += 1) {
      const candidate = tiles[(start + offset) % tiles.length];
      if (candidate !== undefined && chosen.every((tile) => Math.abs(tile.column - candidate.column) + Math.abs(tile.row - candidate.row) > 4)) {
        chosen.push(candidate);
        break;
      }
    }
  }
  return chosen;
}
