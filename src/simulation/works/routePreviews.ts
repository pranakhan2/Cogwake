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
import type { IslandId } from '../entityIds';
import type { GameState } from '../GameState';
import { finishStretchStep, layStretch, legalStationTiles, planStretch, routeStretch, stretchGroundOf, type IssueLoopRailwayId, type StretchPlan, type StretchRoute } from '../loopRailway';
import type { TileCoordinate } from '../world/worldState';
import { routeRoad, type RoadRoute } from '../roads/roadRouting';
import type { LayStretchCommand } from '../commands/commandTypes';
import type { RouteRequest } from '../routing/routeTypes';
import { tileKey } from '../railway/tileSteps';
import { plannedWorldOf } from './plannedWorld';
import { islandOfDrag, railwayToPlanOn } from './worksPreviews';

/** The stretch along the finger; `paidFromStorage` false routes it whatever it costs (the goal card prices a line before the stores can pay). */
export function routeStretchFor(state: GameState, data: GameData, request: RouteRequest, paidFromStorage = true): StretchRoute {
  const world = plannedWorldOf(state, data);
  const railway = railwayToPlanOn(world, islandOfDrag(state, [request.from, ...(request.through ?? []), request.to]));
  return routeStretch(world.trackGround, railway, request, data.railway, paidFromStorage ? { availableResources: storageFor(state, data, request) } : {});
}

/**
 * For trying many drags on one island as it stands now, whatever they cost
 * (the goal card looking for a side loop): the ground is read once for all,
 * and a drag asked about again is not routed again.
 */
export function sideLoopRouterFor(state: GameState, data: GameData, islandId: IslandId): (request: RouteRequest) => StretchRoute {
  const world = plannedWorldOf(state, data);
  const { trackGround } = world;
  const railway = railwayToPlanOn(world, islandId);
  const stretchGround = stretchGroundOf(trackGround, railway, data.railway);
  const routes = new Map<string, StretchRoute>();
  return (request) => {
    const key = [request.from, ...(request.through ?? []), request.to].map(tileKey).join(' ');
    const route = routes.get(key) ?? routeStretch(trackGround, railway, request, data.railway, {}, stretchGround);
    routes.set(key, route);
    return route;
  };
}

/** A line drawn out in full, every tile as chosen. */
export function planDrawnStretch(state: GameState, data: GameData, lineTiles: readonly TileCoordinate[]): StretchPlan {
  const islandId = islandOfDrag(state, lineTiles);
  const availableResources = islandId === null ? {} : islandStorageTotals(state, data, islandId);
  const world = plannedWorldOf(state, data);
  return planStretch(world.trackGround, railwayToPlanOn(world, islandId), lineTiles, data.railway, { availableResources });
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
  const world = plannedWorldOf(state, data);
  const railway = structuredClone(railwayToPlanOn(world, plan.islandId));
  let issued = 0;
  const issueId: IssueLoopRailwayId = (category) => `${category}-preview-${(issued += 1)}`;
  const laid = layStretch(world.trackGround, railway, plan.lineTiles, data.railway, issueId);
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
