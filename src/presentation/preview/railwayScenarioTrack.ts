// Development only. The railway parts of the railway scenario: the first
// loop laid and finished at once, a side loop off it (one that bridges the
// river if any can), stations spread along the loop, the trains, and one
// more side loop planned for the builders to lay while the preview watches.

import type { GameData } from '../../game-data';
import type { WagonKind } from '../../game-data/railway';
import {
  finishCircuitStep,
  inputOfPlan,
  layCircuit,
  legalStationTiles,
  routeCircuit,
  type CircuitPlan,
  type CircuitRouteInput,
  type GameState,
  type IslandId,
  type IssueLoopRailwayId,
  type LoopRailway,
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

/** How far out a scenario side loop reaches from the track, tried longest first. */
const sideLoopReachesToTry = [7, 6, 5, 4];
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
  /** Another side loop for the builders, laid as works once the Simulation runs. */
  readonly worksPlan: CircuitPlan | null;
}

/** Lays the circuit and finishes every build step at once; false if the rules refuse it. */
export function layFinishedCircuit(ground: TrackGround, railway: LoopRailway, input: CircuitRouteInput, data: GameData, issueId: IssueLoopRailwayId): boolean {
  const result = layCircuit(ground, railway, input, data.railway, issueId);
  if (!result.laid) {
    return false;
  }
  for (let step = 0; step < result.circuit.stepCount; step += 1) {
    finishCircuitStep(railway, result.circuit.id, data.railway, issueId, 0);
  }
  return true;
}

export function layScenarioSideLoop(state: GameState, data: GameData, islandId: IslandId, issueId: IssueLoopRailwayId): ScenarioSideLoop {
  const ground = { map: state.map, heights: state.heights };
  const railway = state.railways[islandId];
  const best = railway === undefined ? null : bestSideLoop(ground, railway, data, (plan) => plan.bridges.length * 100 + plan.pieces.length);
  if (railway === undefined || best === null || !layFinishedCircuit(ground, railway, inputOfPlan(best), data, issueId)) {
    return { junction: null, bridge: null, worksPlan: null };
  }
  const bridgeTile = best.pieces.find((piece) => piece.isBridge)?.tile ?? null;
  // A short one, so it is built while the preview watches.
  const worksPlan = bestSideLoop(ground, railway, data, (plan) => -plan.pieces.length);
  return { junction: best.leavesFrom, bridge: bridgeTile, worksPlan };
}

/** The buildable side loop that scores best, dragged straight out from every other tile of track. */
function bestSideLoop(ground: TrackGround, railway: LoopRailway, data: GameData, score: (plan: CircuitPlan) => number): CircuitPlan | null {
  let best: { plan: CircuitPlan; score: number } | null = null;
  for (const [index, trackTile] of Object.values(railway.track).entries()) {
    if (index % 4 !== 0) {
      continue;
    }
    for (const step of sideSteps) {
      for (const reach of sideLoopReachesToTry) {
        const to = { column: trackTile.tile.column + step.column * reach, row: trackTile.tile.row + step.row * reach };
        const plan = routeCircuit(ground, railway, { from: trackTile.tile, to }, data.railway).plan;
        if (plan.isBuildable && plan.kind === 'sideLoop') {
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
