// The routers for the live game: the stretch of track along the finger's
// trail (or a line drawn out in full, tile by tile), and the route for a
// drawn road, on the ground as it is now (works under way counted as
// finished, so the player may draw on from them; see plannedWorld) and paid
// for from the island's storage. The interface calls these while the player
// drags, shows the line and its stop reason, and hands the line back
// unchanged to previewStretch / previewRoad and the layStretch / layRoad
// commands.

import type { GameData, ResourceAmounts } from '../../game-data';
import { islandStorageTotals } from '../economy/islandStorage';
import type { GameState } from '../GameState';
import { finishStretchStep, layStretch, legalStationTiles, planStretch, routeStretch, type IssueLoopRailwayId, type StretchPlan, type StretchRoute } from '../loopRailway';
import type { TileCoordinate } from '../world/worldState';
import { routeRoad, type RoadRoute } from '../roads/roadRouting';
import type { LayStretchCommand } from '../commands/commandTypes';
import type { RouteRequest } from '../routing/routeTypes';
import { plannedWorldOf } from './plannedWorld';
import { islandOfDrag, railwayToPlanOn } from './worksPreviews';

/** The stretch along the finger; `paidFromStorage` false routes it whatever it costs (the goal card prices a line before the stores can pay). */
export function routeStretchFor(state: GameState, data: GameData, request: RouteRequest, paidFromStorage = true): StretchRoute {
  const world = plannedWorldOf(state, data);
  const railway = railwayToPlanOn(state, islandOfDrag(state, [request.from, ...(request.through ?? []), request.to]));
  return routeStretch(world.trackGround, railway, request, data.railway, paidFromStorage ? { availableResources: storageFor(state, data, request) } : {});
}

/** A line drawn out in full, every tile as the player (or a scripted player) chose it. */
export function planDrawnStretch(state: GameState, data: GameData, lineTiles: readonly TileCoordinate[]): StretchPlan {
  const islandId = islandOfDrag(state, lineTiles);
  const availableResources = islandId === null ? {} : islandStorageTotals(state, data, islandId);
  return planStretch(plannedWorldOf(state, data).trackGround, railwayToPlanOn(state, islandId), lineTiles, data.railway, { availableResources });
}

/** The command that lays a stretch exactly as planned. */
export function layStretchCommandFor(plan: StretchPlan): LayStretchCommand {
  return { kind: 'layStretch', lineTiles: plan.lineTiles };
}

/**
 * The tiles a station could go on once the stretch is laid, built and (if
 * it closes its line) woken, worked out on a copy of the railway: the goal
 * card checks a line would make room for a station before suggesting it.
 */
export function stationTilesOnceLaid(state: GameState, data: GameData, plan: StretchPlan): TileCoordinate[] {
  if (plan.islandId === null) {
    return [];
  }
  const railway = structuredClone(railwayToPlanOn(state, plan.islandId));
  let issued = 0;
  const issueId: IssueLoopRailwayId = (category) => `${category}-preview-${(issued += 1)}`;
  const laid = layStretch(plannedWorldOf(state, data).trackGround, railway, plan.lineTiles, data.railway, issueId);
  if (!laid.laid) {
    return [];
  }
  finishStretchStep(railway, laid.stretch.id, laid.stretch.tiles, data.railway, issueId, state.tick);
  return legalStationTiles(railway, data.railway);
}

export function routeRoadFor(state: GameState, data: GameData, request: RouteRequest): RoadRoute {
  const world = plannedWorldOf(state, data);
  return routeRoad(world.roadGround, world.roads, request, data.roads, { availableResources: storageFor(state, data, request) });
}

function storageFor(state: GameState, data: GameData, request: RouteRequest): ResourceAmounts {
  const islandId = islandOfDrag(state, [request.from, ...(request.through ?? []), request.to]);
  return islandId === null ? {} : islandStorageTotals(state, data, islandId);
}
