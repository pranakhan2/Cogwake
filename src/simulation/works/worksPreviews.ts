// The plan step of every building job: pure previews the interface draws
// while the player drags or hovers, and the commands use to decide. Nothing
// is changed. Each preview says what would be built, in which steps, what it
// costs and who pays, or the first reason it cannot be, with the island's
// storage taken into account. Track and roads are planned on the world as
// it will be once the works under way are finished (see plannedWorld); a
// stretch that joins or crosses unfinished works says which works it would
// be queued behind.

import type { GameData, ResourceAmounts } from '../../game-data';
import { islandStorageTotals } from '../economy/islandStorage';
import { covers, shortfallBetween } from '../economy/resourceAmounts';
import type { IslandId, WorksId } from '../entityIds';
import type { GameState } from '../GameState';
import { trackBuildSteps } from '../railway/layTrack';
import { findStationRefusal, type StationRefusal } from '../railway/stations';
import type { TrackPlan } from '../railway/trackPlan';
import { planTrack } from '../railway/trackPlanning';
import { tileKey } from '../railway/tileSteps';
import { roadBuildSteps } from '../roads/layRoad';
import type { RoadPlan } from '../roads/roadPlan';
import type { RoadTile } from '../roads/roadState';
import { planRoad, roadCostOf } from '../roads/roadPlanning';
import { tileAt } from '../world/tileMap';
import type { TileCoordinate } from '../world/worldState';
import { plannedWorldOf, worksTouchedBy } from './plannedWorld';
import { reservedTileKeysExcept } from './worksGround';
import type { WorksStep } from './worksState';

export interface TrackWorksPreview {
  /** The railway module's plan: route, length, cost, climbs, bridges, lap times and refusals (cost checked against island storage). */
  readonly plan: TrackPlan;
  /** The steps builders would lay it in, from the end nearest existing track. Empty when the plan is not buildable. */
  readonly steps: readonly WorksStep[];
  /** Unfinished works the stretch joins, branches from or crosses: it would wait for them to be finished. */
  readonly waitsForWorksIds: readonly WorksId[];
}

export function previewTrack(state: GameState, data: GameData, drawnTiles: readonly TileCoordinate[]): TrackWorksPreview {
  const islandId = islandOfDrag(state, drawnTiles);
  const availableResources = islandId === null ? {} : islandStorageTotals(state, data, islandId);
  const world = plannedWorldOf(state, data);
  const plan = planTrack(world.trackGround, world.railways, drawnTiles, data.railway, { availableResources });
  if (!plan.isBuildable) {
    return { plan, steps: [], waitsForWorksIds: [] };
  }
  const isBranch = plan.kind === 'newBranch' || plan.kind === 'extendBranch';
  const steps = trackBuildSteps(plan, data.railway).map((step) => ({
    tiles: step.tiles.map((trackTile) => trackTile.tile),
    routeTiles: step.routeTiles,
    workRequiredSeconds: step.buildSeconds,
    cost: step.cost,
    branchOrBridgeTiles: step.tiles.filter((trackTile) => isBranch || trackTile.isBridge).length,
  }));
  return { plan, steps, waitsForWorksIds: worksTouchedBy(world, plan.routeTiles) };
}

export interface RoadWorksPreview {
  /** The roads module's plan: route, new tiles, cost, climb, bridges, level crossings and refusals. */
  readonly plan: RoadPlan;
  readonly steps: readonly WorksStep[];
  /** Unfinished works the road runs over or crosses: it would wait for them to be finished. */
  readonly waitsForWorksIds: readonly WorksId[];
}

export function previewRoad(state: GameState, data: GameData, drawnTiles: readonly TileCoordinate[]): RoadWorksPreview {
  const islandId = islandOfDrag(state, drawnTiles);
  const availableResources = islandId === null ? {} : islandStorageTotals(state, data, islandId);
  const world = plannedWorldOf(state, data);
  const plan = planRoad(world.roadGround, world.roads, drawnTiles, data.roads, { availableResources });
  if (!plan.isBuildable) {
    return { plan, steps: [], waitsForWorksIds: [] };
  }
  const newTileByKey = new Map(plan.newTiles.map((road) => [tileKey(road.tile), road]));
  const steps = roadBuildSteps(plan, world.roads, data.roads).map((step) => {
    const newTiles = step.tiles.map((tile) => newTileByKey.get(tileKey(tile))).filter((road): road is RoadTile => road !== undefined);
    return {
      tiles: step.tiles,
      routeTiles: step.routeTiles,
      workRequiredSeconds: step.buildSeconds,
      cost: roadCostOf(newTiles, data.roads),
      branchOrBridgeTiles: 0,
    };
  });
  return { plan, steps, waitsForWorksIds: worksTouchedBy(world, plan.routeTiles) };
}

/** Why a station cannot go on a tile: the railway's own reasons, or that the tile is promised to other works. */
export type StationPlacementRefusal = StationRefusal | 'tileReserved';

export interface StationWorksPreview {
  readonly islandId: IslandId | null;
  readonly cost: ResourceAmounts;
  readonly refusal: StationPlacementRefusal | null;
  /** What the island still lacks, when it cannot afford the station. */
  readonly missingResources: ResourceAmounts;
  readonly step: WorksStep;
}

/** A station goes on finished, straight track; it is built as works of one step. */
export function previewStation(state: GameState, data: GameData, tile: TileCoordinate): StationWorksPreview {
  const islandId = tileAt(state.map, tile)?.islandId ?? null;
  const railway = islandId === null ? undefined : state.railways[islandId];
  const cost = { ...data.railway.stationCost };
  const step: WorksStep = { tiles: [tile], routeTiles: [tile], workRequiredSeconds: data.railway.buildSecondsPerStation, cost, branchOrBridgeTiles: 0 };
  const refusal: StationPlacementRefusal | null =
    railway === undefined ? 'noTrackHere' : reservedTileKeysExcept(state, null).has(tileKey(tile)) ? 'tileReserved' : findStationRefusal(railway, tile);
  const available = islandId === null ? {} : islandStorageTotals(state, data, islandId);
  const missingResources = covers(available, cost) ? {} : shortfallBetween(available, cost);
  return { islandId, cost, refusal, missingResources, step };
}

/** The island of the first land tile of a drag, which pays for what is built. */
export function islandOfDrag(state: GameState, drawnTiles: readonly TileCoordinate[]): IslandId | null {
  for (const tile of drawnTiles) {
    const mapTile = tileAt(state.map, tile);
    if (mapTile !== null && mapTile.islandId !== null && mapTile.terrain !== 'ocean') {
      return mapTile.islandId;
    }
  }
  return null;
}
