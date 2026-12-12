// Turning a circuit's route into the answer a preview shows. A circuit
// cannot be cut back to what the island can pay for, as a stretch of open
// track could: half a circuit is a dead end. So when the island cannot pay,
// the answer says what the whole circuit costs and what is missing, and
// offers the largest smaller circuit from the same start that it can pay
// for, if there is one. Too short a circuit, or one too short for the
// island's trains, is named as the stop reason.

import type { LoopRailwaySettings } from '../../game-data/loopRailway';
import type { TrackGround } from '../railway/trackGround';
import type { CircuitPlan, CircuitRoute, CircuitStop } from './circuitPlan';
import { planCircuit, type CircuitPlanningOptions, type CircuitRouteInput } from './circuitPlanning';
import type { LoopRailway } from './loopRailwayState';

export interface SettleRequest {
  readonly ground: TrackGround;
  readonly railway: LoopRailway;
  readonly input: CircuitRouteInput;
  readonly stop: CircuitStop | null;
  readonly settings: LoopRailwaySettings;
  readonly options: CircuitPlanningOptions;
  /** Smaller whole circuits from the same start, largest first; worked out only when the island cannot pay. */
  readonly smallerCircuits: () => Iterable<CircuitRouteInput>;
}

export function settleCircuit(request: SettleRequest): CircuitRoute {
  const { ground, railway, input, settings, options } = request;
  const plan = planCircuit(ground, railway, input, settings, options);
  const lastTile = input.routeTiles[input.routeTiles.length - 1] ?? { column: 0, row: 0 };
  const [firstRefusal] = plan.refusals;
  if (firstRefusal?.reason === 'cannotAfford' && plan.refusals.length === 1) {
    return {
      plan,
      reachesTarget: false,
      stop: request.stop ?? { reason: 'cannotAffordCircuit', tile: lastTile },
      shortfall: firstRefusal.missingResources,
      affordableAlternative: largestAffordable(request),
    };
  }
  const stop = request.stop ?? stopForRefusal(plan);
  return { plan, reachesTarget: plan.isBuildable && stop === null, stop, shortfall: null, affordableAlternative: null };
}

function stopForRefusal(plan: CircuitPlan): CircuitStop | null {
  const refusal = plan.refusals[0];
  if (refusal?.reason === 'circuitTooShort') {
    return { reason: 'circuitTooShort', tile: refusal.tile };
  }
  if (refusal?.reason === 'trainsWouldNotFit') {
    return { reason: 'trainsWouldNotFit', tile: refusal.tile };
  }
  return null;
}

function largestAffordable(request: SettleRequest): CircuitPlan | null {
  for (const smaller of request.smallerCircuits()) {
    const plan = planCircuit(request.ground, request.railway, smaller, request.settings, request.options);
    if (plan.isBuildable) {
      return plan;
    }
  }
  return null;
}

/** How far along the drawn leg each smaller circuit is cut, largest first. */
export const smallerCircuitShares: readonly number[] = [0.75, 0.5, 0.25];
