// The one place the 3D world reads railways, roads, carts, heights and works
// out of the GameState, and turns the player's drawing into commands. All
// transport views take a TransportWorld; this adapter builds it from the
// session's state each frame, and a development preview may pass its own.
//
// Works become drawn works: steps already done are shown finished, the
// first unfinished step as far along as its builders have got, later steps
// as staked out. A stretch of track being built carries its own planned
// tiles and rail levels in the railway's dormant track; a road's levels are
// planned once per change of the works, with the same rules that will lay it.

import type { GameData } from '../game-data';
import type { Command, GameState, IslandId, TileCoordinate, Works } from '../simulation';
import {
  islandStorageTotals,
  layStretchCommandFor,
  planDrawnStretch,
  previewRoad,
  removalCommandFor,
  routeRoadFor,
  routeStretchFor,
} from '../simulation';
import type { LoopRailway, StretchBeingBuilt } from '../simulation/loopRailway';
import { neighbourAcross, tileKeyOf } from './entities/railway/drawnTrackPieces';
import { planRoad, type RoadTile } from '../simulation/roads';
import { heightLevelAt } from '../simulation/terrain';
import { tileAt } from '../simulation';
import { roadGroundOf } from '../simulation/works/worksGround';
import type { GameSession } from '../session/GameSession';
import type { RoadWork, TrackWork, TransportCommandResult, TransportSource, TransportWorld } from './transportWorld';

export function transportSourceOf(session: GameSession): TransportSource {
  const plannedWorks = new PlannedWorksCache();
  return {
    world: () => transportWorldOf(session.state, session.gameData, plannedWorks),
    commands: {
      layStretch: (plan) => submit(session, layStretchCommandFor(plan)),
      layRoad: (drawnTiles) => submit(session, { kind: 'layRoad', drawnTiles }),
      removeRoad: (drawnTiles) => submit(session, { kind: 'removeRoad', drawnTiles }),
      placeStation: (tile) => submit(session, { kind: 'placeStation', tile }),
      cancelWorks: (worksId) => submit(session, { kind: 'cancelWorks', worksId }),
      remove: (target) => submit(session, removalCommandFor(target)),
    },
    planner: {
      routeStretch: (request) => routeStretchFor(session.state, session.gameData, request),
      routeRoad: (request) => routeRoadFor(session.state, session.gameData, request),
      planStretch: (drawnTiles) => planDrawnStretch(session.state, session.gameData, drawnTiles),
      planRoad: (drawnTiles) => previewRoad(session.state, session.gameData, drawnTiles).plan,
    },
  };
}

function submit(session: GameSession, command: Command): TransportCommandResult {
  const result = session.submit(command);
  return result.succeeded ? { done: true, createdId: result.createdId } : { done: false, reason: result.refusal.reason };
}

function transportWorldOf(state: GameState, data: GameData, plannedWorks: PlannedWorksCache): TransportWorld {
  const works = Object.values(state.works);
  return {
    tick: state.tick,
    map: state.map,
    heights: state.heights,
    railways: state.railways,
    roads: state.roads,
    carts: state.carts,
    trackWorks: works.flatMap((each) => {
      const railway = state.railways[each.islandId];
      const stretch = each.kind === 'track' && each.stretchId !== undefined ? railway?.stretchesBeingBuilt[each.stretchId] : undefined;
      return railway === undefined || stretch === undefined ? [] : [trackWorkOf(each, railway, stretch)];
    }),
    roadWorks: works.filter((each) => each.kind === 'road').map((each) => plannedWorks.roadWorkOf(state, data, each)),
    reservedTileKeys: new Set(works.flatMap((each) => each.remainingSteps.flatMap((step) => step.tiles.map((tile) => `${tile.column},${tile.row}`)))),
    buildingTiles: Object.values(state.buildings).map((building) => building.tile),
    railwaySettings: data.railway,
    roadSettings: data.roads,
    availableResourcesOn: (islandId: IslandId) => islandStorageTotals(state, data, islandId),
  };
}

/** A stretch being built: its tiles as drawn, joined to whatever its two ends are linked to; tiles already built are drawn with the dormant track. */
function trackWorkOf(works: Works, railway: LoopRailway, stretch: StretchBeingBuilt): TrackWork {
  const newTiles = stretch.tiles.flatMap((tile) => {
    const trackTile = railway.dormantTrack[tileKeyOf(tile)];
    return trackTile === undefined || trackTile.stretchId !== stretch.id ? [] : [trackTile];
  });
  const routeTiles = [linkedBeyond(railway, stretch.tiles[0], stretch.tiles[1]), ...stretch.tiles, linkedBeyond(railway, stretch.tiles.at(-1), stretch.tiles.at(-2))];
  return {
    islandId: works.islandId,
    routeTiles: routeTiles.filter((tile): tile is TileCoordinate => tile !== undefined),
    newTiles,
    builtFractionByTileKey: builtFractionsOf(works),
  };
}

/** The tile an end of the stretch is linked to, other than the stretch's own next tile. */
function linkedBeyond(railway: LoopRailway, end: TileCoordinate | undefined, inward: TileCoordinate | undefined): TileCoordinate | undefined {
  if (end === undefined) {
    return undefined;
  }
  const links = railway.dormantTrack[tileKeyOf(end)]?.links ?? [];
  return links.map((edge) => neighbourAcross(end, edge)).find((tile) => inward === undefined || tileKeyOf(tile) !== tileKeyOf(inward));
}

/** Road works' levels, planned when their steps change and remembered until they change again. */
class PlannedWorksCache {
  private readonly roadTiles = new Map<string, { readonly key: string; readonly routeTiles: TileCoordinate[]; readonly newTiles: readonly RoadTile[] }>();

  roadWorkOf(state: GameState, data: GameData, works: Works): RoadWork {
    const key = `${works.stepsFinished}/${works.remainingSteps.length}`;
    let planned = this.roadTiles.get(works.id);
    if (planned === undefined || planned.key !== key) {
      const routeTiles = routeOf(works);
      const plan = planRoad(roadGroundOf(state, works.id), state.roads, routeTiles, data.roads);
      const newTiles = plan.newTiles.length > 0 ? plan.newTiles : unplannedTiles(state, works).map((tile) => ({ tile, islandId: works.islandId, level: levelOf(state, tile), isBridge: isWater(state, tile) }));
      planned = { key, routeTiles, newTiles };
      this.roadTiles.set(works.id, planned);
    }
    return { routeTiles: planned.routeTiles, newTiles: planned.newTiles, builtFractionByTileKey: builtFractionsOf(works) };
  }
}

/** The first step's route (it joins work already built), then each later step's tiles outwards. */
function routeOf(works: Works): TileCoordinate[] {
  const [first, ...later] = works.remainingSteps;
  const route: TileCoordinate[] = [...(first?.routeTiles ?? [])];
  for (const step of later) {
    for (const tile of step.tiles) {
      const last = route[route.length - 1];
      if (last === undefined || last.column !== tile.column || last.row !== tile.row) {
        route.push(tile);
      }
    }
  }
  return route;
}

function unplannedTiles(state: GameState, works: Works): TileCoordinate[] {
  return works.remainingSteps.flatMap((step) => step.tiles).filter((tile) => tileAt(state.map, tile) !== null);
}

/** The first step left is as far along as its builders have got; the rest are staked out. */
function builtFractionsOf(works: Works): Record<string, number> {
  const fractions: Record<string, number> = {};
  const [first] = works.remainingSteps;
  if (first !== undefined && first.workRequiredSeconds > 0) {
    const fraction = Math.min(works.workDoneOnStepSeconds / first.workRequiredSeconds, 1);
    for (const tile of first.tiles) {
      fractions[`${tile.column},${tile.row}`] = fraction;
    }
  }
  return fractions;
}

function levelOf(state: GameState, tile: TileCoordinate): number {
  return heightLevelAt(state.heights, tile);
}

function isWater(state: GameState, tile: TileCoordinate): boolean {
  return tileAt(state.map, tile)?.terrain === 'ocean';
}
