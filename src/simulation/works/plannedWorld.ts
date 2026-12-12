// The world as it will be once every works under way is finished: the
// railways and roads with each unfinished step laid, in the order the works
// were opened. New track and roads are planned on it, so the player may draw
// on from track still being built, branch from it, or cross a road that is
// not finished yet (GAME_DESIGN.md section 8, "Built over time"). Nothing in
// the GameState changes: the planned railways and roads are copies.
//
// `worksIdByTileKey` says which works will build each unfinished tile, so a
// new stretch that touches one can be queued behind those works.
//
// Laying every unfinished step is slow with many works open, and the player
// routes on every finger move, so the planned world is kept per GameState
// until the works, railways or roads change.

import type { GameData } from '../../game-data';
import type { IslandId, WorksId } from '../entityIds';
import type { GameState } from '../GameState';
import { layTrack } from '../railway/layTrack';
import type { IssueRailwayId, Railway } from '../railway/railwayState';
import { placeStation } from '../railway/stations';
import { tileKey } from '../railway/tileSteps';
import type { TrackGround } from '../railway/trackGround';
import { layRoad } from '../roads/layRoad';
import { roadAlignmentLookup } from '../roads/roadAlignment';
import type { RoadGround } from '../roads/roadPlan';
import type { RoadNetwork } from '../roads/roadState';
import type { TileCoordinate } from '../world/worldState';
import type { Works } from './worksState';

export interface PlannedWorld {
  readonly railways: Readonly<Record<IslandId, Railway>>;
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
  const railways = Object.values(state.railways).map((railway) => {
    const branches = Object.values(railway.branches).map((branch) => `${branch.id}:${branch.tiles.length}`);
    const tiles = railway.mainLine.tiles;
    const crossings = tiles.filter((trackTile) => trackTile.hasLevelCrossing).length;
    const ends = [tiles[0], tiles[tiles.length - 1]].map((trackTile) => (trackTile === undefined ? '' : tileKey(trackTile.tile))).join('-');
    return `${railway.islandId}:${tiles.length}:${ends}:${railway.mainLine.isLoop}:${crossings}:${branches.join(',')}:${Object.keys(railway.stations).join(',')}`;
  });
  return `${works.join(';')}|${railways.join(';')}|${state.roads.revision}`;
}

function buildPlannedWorld(state: GameState, data: GameData): PlannedWorld {
  const openWorks = Object.values(state.works).filter((works) => works.remainingSteps.length > 0);
  const worksIdByTileKey = new Map<string, WorksId>();
  for (const works of openWorks) {
    works.remainingSteps.forEach((step) => step.tiles.forEach((tile) => worksIdByTileKey.set(tileKey(tile), works.id)));
  }
  if (openWorks.length === 0) {
    return groundsFor(state, state.railways, state.roads, new Set(), worksIdByTileKey);
  }
  const railways: Record<IslandId, Railway> = structuredClone(state.railways);
  const roads: RoadNetwork = structuredClone(state.roads);
  const stillReserved = new Set<string>();
  const issueId = plannedIdIssuer();
  for (const works of openWorks) {
    const ground = groundsFor(state, railways, roads, new Set(), worksIdByTileKey);
    const failedAt = works.remainingSteps.findIndex((step) => !layVirtually(works, step.routeTiles, step.tiles, ground, railways, roads, data, issueId));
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

function layVirtually(
  works: Works,
  routeTiles: readonly TileCoordinate[],
  tiles: readonly TileCoordinate[],
  ground: PlannedWorld,
  railways: Record<IslandId, Railway>,
  roads: RoadNetwork,
  data: GameData,
  issueId: IssueRailwayId,
): boolean {
  switch (works.kind) {
    case 'track':
      return layTrack(ground.trackGround, railways, routeTiles, data.railway, issueId).laid;
    case 'road':
      return layRoad(ground.roadGround, roads, routeTiles, data.roads).laid;
    case 'station': {
      const railway = railways[works.islandId];
      const tile = tiles[0];
      return railway !== undefined && tile !== undefined && placeStation(railway, tile, data.railway, issueId).placed;
    }
  }
}

function groundsFor(
  state: GameState,
  railways: Readonly<Record<IslandId, Railway>>,
  roads: RoadNetwork,
  reservedTileKeys: ReadonlySet<string>,
  worksIdByTileKey: ReadonlyMap<string, WorksId>,
): PlannedWorld {
  return {
    railways,
    roads,
    trackGround: { map: state.map, heights: state.heights, roadAt: roadAlignmentLookup(roads), reservedTileKeys },
    roadGround: { map: state.map, heights: state.heights, railways, reservedTileKeys },
    worksIdByTileKey,
  };
}

/** Ids for things laid only in the planned copy; they never reach the GameState. */
function plannedIdIssuer(): IssueRailwayId {
  let next = 1;
  return (category) => `planned-${category}-${next++}`;
}
