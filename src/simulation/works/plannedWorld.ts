// The world as it will be once every works under way is finished: the roads
// with each unfinished step laid, in the order the works were opened. New
// roads and track are planned on it, so the player may draw on from a road
// or cross one that is not finished yet (GAME_DESIGN.md section 8, "Built
// over time"). The railways keep their own dormant track, laid or being laid
// (and plan new track on it); all the planned roads add to them is their
// level crossings. Nothing in the GameState changes, however often a
// preview or the goal card asks: the planned roads are a copy, and so are
// the railways they cross.
//
// `worksIdByTileKey` says which works will build each unfinished tile, so a
// new stretch that touches one can be queued behind those works.
//
// Laying every unfinished step is slow with many works open, and the player
// routes on every finger move, so the planned world is kept per GameState
// until the works, the railways' track or the roads change.

import type { GameData } from '../../game-data';
import type { IslandId, WorksId } from '../entityIds';
import type { GameState } from '../GameState';
import { dormantTileKeys, type LoopRailway } from '../loopRailway';
import { tileKey } from '../railway/tileSteps';
import type { TrackGround } from '../railway/trackGround';
import { layRoad } from '../roads/layRoad';
import { roadAlignmentLookup } from '../roads/roadAlignment';
import type { RoadGround } from '../roads/roadPlan';
import type { RoadNetwork } from '../roads/roadState';
import type { TileCoordinate } from '../world/worldState';

export interface PlannedWorld {
  readonly railways: Readonly<Record<IslandId, LoopRailway>>;
  readonly roads: RoadNetwork;
  readonly trackGround: TrackGround;
  readonly roadGround: RoadGround;
  readonly worksIdByTileKey: ReadonlyMap<string, WorksId>;
}

const plannedByState = new WeakMap<GameState, { readonly key: string; readonly world: PlannedWorld }>();

export function plannedWorldOf(state: GameState, data: GameData): PlannedWorld {
  const key = layoutKeyOf(state);
  const known = plannedByState.get(state);
  if (known !== undefined && known.key === key) {
    return known.world;
  }
  const world = buildPlannedWorld(state, data);
  plannedByState.set(state, { key, world });
  return world;
}

/** Changes whenever the works, the railways' track and stations, or the roads change. */
function layoutKeyOf(state: GameState): string {
  const works = Object.values(state.works).map((works) => `${works.id}:${works.remainingSteps.length}`);
  const railways = Object.values(state.railways).map(
    (railway) => `${railway.islandId}:${railway.trackRevision}:${Object.keys(railway.stations).join(',')}:${Object.keys(railway.closedStations).join(',')}`,
  );
  return `${works.join(';')}|${railways.join(';')}|${state.roads.revision}`;
}

function buildPlannedWorld(state: GameState, data: GameData): PlannedWorld {
  const openWorks = Object.values(state.works).filter((works) => works.remainingSteps.length > 0);
  const worksIdByTileKey = new Map<string, WorksId>();
  for (const works of openWorks) {
    works.remainingSteps.forEach((step) => step.tiles.forEach((tile) => worksIdByTileKey.set(tileKey(tile), works.id)));
  }
  const roadWorks = openWorks.filter((works) => works.kind === 'road');
  if (roadWorks.length === 0) {
    return groundsFor(state, state.railways, state.roads, new Set(), worksIdByTileKey);
  }
  const roads: RoadNetwork = structuredClone(state.roads);
  // Marking a crossing replaces the railway's track record (setLevelCrossing), so a copy of the outer record is enough.
  const railways = Object.fromEntries(Object.entries(state.railways).map(([islandId, railway]) => [islandId, { ...railway }]));
  const stillReserved = new Set<string>();
  for (const works of roadWorks) {
    const ground = groundsFor(state, railways, roads, new Set(), worksIdByTileKey);
    const failedAt = works.remainingSteps.findIndex((step) => !layRoad(ground.roadGround, roads, step.routeTiles, data.roads).laid);
    if (failedAt >= 0) {
      works.remainingSteps.slice(failedAt).forEach((step) => step.tiles.forEach((tile) => stillReserved.add(tileKey(tile))));
    }
  }
  return groundsFor(state, railways, roads, stillReserved, worksIdByTileKey);
}

/** The works a new stretch must wait for: those that will build any tile of its route. */
export function worksTouchedBy(world: PlannedWorld, routeTiles: readonly TileCoordinate[]): WorksId[] {
  const touched = routeTiles.map((tile) => world.worksIdByTileKey.get(tileKey(tile))).filter((id): id is WorksId => id !== undefined);
  return [...new Set(touched)];
}

function groundsFor(
  state: GameState,
  railways: GameState['railways'],
  roads: RoadNetwork,
  reservedTileKeys: ReadonlySet<string>,
  worksIdByTileKey: ReadonlyMap<string, WorksId>,
): PlannedWorld {
  return {
    railways,
    roads,
    trackGround: { map: state.map, heights: state.heights, roadAt: roadAlignmentLookup(roads), reservedTileKeys },
    roadGround: { map: state.map, heights: state.heights, railways, reservedTileKeys: withDormantTrack(state, reservedTileKeys) },
    worksIdByTileKey,
  };
}

/** Roads keep off dormant track: they cross track only once it is in service. */
function withDormantTrack(state: GameState, reservedTileKeys: ReadonlySet<string>): Set<string> {
  const keys = new Set(reservedTileKeys);
  Object.values(state.railways).forEach((railway) => dormantTileKeys(railway).forEach((key) => keys.add(key)));
  return keys;
}
