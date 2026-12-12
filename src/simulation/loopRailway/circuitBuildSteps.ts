// The order builders lay a circuit in (docs/GAME_DESIGN.md section 8, "Built
// over time"): piece by piece in travel order, from where a side loop leaves
// the track (the first loop from its first piece). One tile per step, except
// a bridge, finished in one step with its far bank, and a level crossing,
// laid with the tile after it; the first loop's first step lays two tiles.
// Trains use none of an unfinished circuit: half a circuit is a dead end.

import type { ResourceAmounts } from '../../game-data';
import type { LoopRailwaySettings } from '../../game-data/loopRailway';
import type { CircuitPlan, PlannedPiece } from './circuitPlan';
import { costOfPieces } from './circuitPlanning';
import type { UnfinishedCircuit } from './loopRailwayState';

export interface CircuitBuildStep {
  /** The pieces this step lays, in order. */
  readonly pieces: readonly PlannedPiece[];
  readonly buildSeconds: number;
  readonly cost: ResourceAmounts;
}

export function circuitBuildSteps(plan: Pick<CircuitPlan, 'kind' | 'pieces'>, settings: LoopRailwaySettings): CircuitBuildStep[] {
  return groupPiecesIntoSteps(plan).map((pieces) => ({
    pieces,
    buildSeconds: pieces.reduce((total, piece) => total + (piece.isBridge ? settings.track.buildSecondsPerBridgeTile : settings.track.buildSecondsPerTile), 0),
    cost: costOfPieces(pieces, settings),
  }));
}

/** How many of an unfinished circuit's tiles its finished steps have laid, for drawing. */
export function builtTileCount(circuit: UnfinishedCircuit): number {
  const kind = circuit.leavesFrom === null ? 'firstLoop' : 'sideLoop';
  return groupPiecesIntoSteps({ kind, pieces: circuit.tiles })
    .slice(0, circuit.stepsBuilt)
    .reduce((total, step) => total + step.length, 0);
}

type StepPiece = Pick<PlannedPiece, 'isBridge' | 'hasLevelCrossing'>;

function groupPiecesIntoSteps<Piece extends StepPiece>(plan: { readonly kind: CircuitPlan['kind']; readonly pieces: readonly Piece[] }): Piece[][] {
  const groups: Piece[][] = [];
  let pending: Piece[] = [];
  for (const piece of plan.pieces) {
    pending.push(piece);
    const needsSecondTile = plan.kind === 'firstLoop' && groups.length === 0 && pending.length < 2;
    if (!piece.isBridge && !piece.hasLevelCrossing && !needsSecondTile) {
      groups.push(pending);
      pending = [];
    }
  }
  if (pending.length > 0) {
    groups.push(pending);
  }
  return groups;
}
