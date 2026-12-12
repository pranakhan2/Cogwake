// routeCircuit: the one entry point while the player drags track. On an
// island with no track (in service or being built) the drag becomes the
// island's first loop; on any other it becomes a side loop that leaves and
// rejoins the track. Either way the answer is a whole circuit.

import type { LoopRailwaySettings } from '../../game-data/loopRailway';
import type { TrackGround } from '../railway/trackGround';
import type { RouteRequest } from '../routing/routeTypes';
import type { CircuitRoute } from './circuitPlan';
import type { CircuitPlanningOptions } from './circuitPlanning';
import { routeFirstLoop } from './firstLoopRouting';
import type { LoopRailway } from './loopRailwayState';
import { routeSideLoop } from './sideLoopRouting';

export function routeCircuit(ground: TrackGround, railway: LoopRailway, request: RouteRequest, settings: LoopRailwaySettings, options: CircuitPlanningOptions = {}): CircuitRoute {
  const hasTrack = Object.keys(railway.track).length > 0 || Object.keys(railway.unfinishedCircuits).length > 0;
  return hasTrack ? routeSideLoop(ground, railway, request, settings, options) : routeFirstLoop(ground, railway, request, settings, options);
}
