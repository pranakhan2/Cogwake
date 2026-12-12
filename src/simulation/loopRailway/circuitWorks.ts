// Laying a planned circuit as works, and finishing it. layCircuit plans the
// route again against the railway as it is now, so a plan confirmed a while
// ago cannot be laid if something has changed, and keeps it apart as an
// unfinished circuit. Builders finish its steps in order (circuitBuildSteps);
// when the last is done, and the track it leaves and rejoins is in service,
// it joins the network all at once and trains may use it. The island's
// first loop brings its free first train. Cancelling refunds the whole
// circuit, since no part of it was ever of use, and cancels circuits drawn
// on from it.

import type { ResourceAmounts } from '../../game-data';
import type { LoopRailwaySettings } from '../../game-data/loopRailway';
import { addAmounts } from '../economy/resourceAmounts';
import type { TrackGround } from '../railway/trackGround';
import { tileKey } from '../railway/tileSteps';
import { addCircuitToTrack, copyTrack } from './circuitApplication';
import { circuitBuildSteps, type CircuitBuildStep } from './circuitBuildSteps';
import type { CircuitPlan, CircuitRefusal } from './circuitPlan';
import { costOfPieces, planCircuit, trackTilesOfPieces, type CircuitRouteInput } from './circuitPlanning';
import { grantFirstTrainIfDue } from './firstTrainGrant';
import type { LoopRailwayEvent } from './loopRailwayEvents';
import type { CircuitWorksId, IssueLoopRailwayId, LoopRailway, UnfinishedCircuit } from './loopRailwayState';
import { findTrackProblems } from './networkInvariant';
import { edgeBetween } from './routeTiles';

export type LayCircuitResult =
  | { readonly laid: true; readonly plan: CircuitPlan; readonly circuit: UnfinishedCircuit; readonly steps: readonly CircuitBuildStep[] }
  | { readonly laid: false; readonly plan: CircuitPlan; readonly refusal: CircuitRefusal };

/** The route input a plan was made from, to hand back to layCircuit. */
export function inputOfPlan(plan: CircuitPlan): CircuitRouteInput {
  return {
    kind: plan.kind ?? 'sideLoop',
    routeTiles: plan.routeTiles,
    returnLegTileKeys: new Set(plan.pieces.filter((piece) => piece.isReturnLeg).map((piece) => tileKey(piece.tile))),
  };
}

/** Starts the circuit's works if it is still buildable. Paying is the caller's business. */
export function layCircuit(ground: TrackGround, railway: LoopRailway, input: CircuitRouteInput, settings: LoopRailwaySettings, issueId: IssueLoopRailwayId): LayCircuitResult {
  const plan = planCircuit(ground, railway, input, settings);
  const [refusal] = plan.refusals;
  if (refusal !== undefined || !plan.isBuildable) {
    return { laid: false, plan, refusal: refusal ?? { reason: 'notACircuit', tile: input.routeTiles[0] ?? { column: 0, row: 0 } } };
  }
  const steps = circuitBuildSteps(plan, settings);
  const firstPiece = plan.pieces[0];
  const circuit: UnfinishedCircuit = {
    id: issueId('circuitWorks'),
    tiles: trackTilesOfPieces(plan.pieces),
    leavesFrom: plan.leavesFrom,
    rejoinsAt: plan.rejoinsAt,
    leavingEdge: plan.leavesFrom === null || firstPiece === undefined ? null : edgeBetween(plan.leavesFrom, firstPiece.tile),
    stepsBuilt: 0,
    stepCount: steps.length,
  };
  railway.unfinishedCircuits[circuit.id] = circuit;
  return { laid: true, plan, circuit, steps };
}

/** Builders finished the circuit's next step; when it was the last, it joins the network if it can. */
export function finishCircuitStep(railway: LoopRailway, circuitId: CircuitWorksId, settings: LoopRailwaySettings, issueId: IssueLoopRailwayId, tick: number): LoopRailwayEvent[] {
  const circuit = railway.unfinishedCircuits[circuitId];
  if (circuit === undefined) {
    return [];
  }
  circuit.stepsBuilt = Math.min(circuit.stepsBuilt + 1, circuit.stepCount);
  return completeReadyCircuits(railway, settings, issueId, tick);
}

/** Every finished circuit whose ends are in service joins the network, oldest first, until none more can. */
export function completeReadyCircuits(railway: LoopRailway, settings: LoopRailwaySettings, issueId: IssueLoopRailwayId, tick: number): LoopRailwayEvent[] {
  const events: LoopRailwayEvent[] = [];
  let completedOne = true;
  while (completedOne) {
    completedOne = false;
    const ready = Object.values(railway.unfinishedCircuits)
      .filter((circuit) => circuit.stepsBuilt >= circuit.stepCount)
      .sort((first, second) => first.id.localeCompare(second.id));
    for (const circuit of ready) {
      if (joinNetwork(railway, circuit)) {
        events.push({ kind: 'circuitCompleted', circuitId: circuit.id, isFirstLoop: circuit.leavesFrom === null });
        completedOne = true;
      }
    }
  }
  return [...events, ...grantFirstTrainIfDue(railway, settings, issueId, tick)];
}

function joinNetwork(railway: LoopRailway, circuit: UnfinishedCircuit): boolean {
  const endsInService = [circuit.leavesFrom, circuit.rejoinsAt].every((end) => end === null || railway.track[tileKey(end)] !== undefined);
  const isFirstLoop = circuit.leavesFrom === null;
  if (!endsInService || (isFirstLoop && Object.keys(railway.track).length > 0)) {
    return false;
  }
  const track = copyTrack(railway.track);
  addCircuitToTrack(track, circuit);
  if (findTrackProblems(track).length > 0) {
    return false;
  }
  railway.track = track;
  railway.trackRevision += 1;
  delete railway.unfinishedCircuits[circuit.id];
  return true;
}

export interface CancelledCircuits {
  readonly cancelledIds: readonly CircuitWorksId[];
  readonly refund: ResourceAmounts;
}

/** Cancels the circuit and every unfinished circuit that leaves or rejoins its tiles, refunding them in full. */
export function cancelCircuit(railway: LoopRailway, circuitId: CircuitWorksId, settings: LoopRailwaySettings): CancelledCircuits {
  const cancelledIds = circuitsCancelledWith(railway, [circuitId]);
  const refund = circuitsRefund(railway, cancelledIds, settings);
  cancelledIds.forEach((id) => delete railway.unfinishedCircuits[id]);
  return { cancelledIds, refund };
}

/**
 * The unfinished circuits that go if these do: themselves and, in turn,
 * every one leaving or rejoining their tiles, in id order.
 */
export function circuitsCancelledWith(railway: LoopRailway, circuitIds: readonly CircuitWorksId[]): CircuitWorksId[] {
  const cancelled = new Set<CircuitWorksId>();
  const queue = [...circuitIds];
  for (let id = queue.pop(); id !== undefined; id = queue.pop()) {
    const circuit = railway.unfinishedCircuits[id];
    if (circuit === undefined || cancelled.has(id)) {
      continue;
    }
    cancelled.add(id);
    const ownKeys = new Set(circuit.tiles.map((trackTile) => tileKey(trackTile.tile)));
    queue.push(...circuitsEndingOn(railway, ownKeys));
  }
  return [...cancelled].sort();
}

/** The unfinished circuits leaving or rejoining any of these tiles. */
export function circuitsEndingOn(railway: LoopRailway, tileKeys: ReadonlySet<string>): CircuitWorksId[] {
  return Object.values(railway.unfinishedCircuits)
    .filter((circuit) => [circuit.leavesFrom, circuit.rejoinsAt].some((end) => end !== null && tileKeys.has(tileKey(end))))
    .map((circuit) => circuit.id);
}

/** What cancelling these circuits gives back: all they cost, since none of it was ever of use. */
export function circuitsRefund(railway: LoopRailway, circuitIds: readonly CircuitWorksId[], settings: LoopRailwaySettings): ResourceAmounts {
  return circuitIds.reduce<ResourceAmounts>((total, id) => addAmounts(total, costOfPieces(railway.unfinishedCircuits[id]?.tiles ?? [], settings)), {});
}
