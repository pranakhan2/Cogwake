// The one place the 3D world reads railways, roads, carts, heights and works
// out of the GameState, and turns the player's drawing into commands. All
// transport views take a TransportWorld; this adapter builds it from the
// session's state each frame, and a development preview may pass its own.
//
// Works become drawn works: the first unfinished step is shown as far along
// as its builders have got, later steps as staked out. The rail and road
// levels of tiles not yet built are planned once per change of the works,
// with the same rules that will lay them.

import type { GameData } from '../game-data';
import type { Command, GameState, IslandId, TileCoordinate, Works } from '../simulation';
import { islandStorageTotals, previewRoad, removalCommandFor, previewTrack, routeRoadFor, routeTrackFor } from '../simulation';
import { planTrack, type TrackTile } from '../simulation/railway';
import { planRoad, type RoadTile } from '../simulation/roads';
import { heightLevelAt } from '../simulation/terrain';
import { tileAt } from '../simulation';
import { roadGroundOf, trackGroundOf } from '../simulation/works/worksGround';
import type { GameSession } from '../session/GameSession';
import type { RoadWork, TrackWork, TransportCommandResult, TransportSource, TransportWorld } from './transportWorld';

export function transportSourceOf(session: GameSession): TransportSource {
  const plannedWorks = new PlannedWorksCache();
  return {
    world: () => transportWorldOf(session.state, session.gameData, plannedWorks),
    commands: {
      layTrack: (drawnTiles) => submit(session, { kind: 'layTrack', drawnTiles }),
      layRoad: (drawnTiles) => submit(session, { kind: 'layRoad', drawnTiles }),
      removeTrack: (drawnTiles) => submit(session, { kind: 'removeTrack', drawnTiles }),
      removeRoad: (drawnTiles) => submit(session, { kind: 'removeRoad', drawnTiles }),
      placeStation: (tile) => submit(session, { kind: 'placeStation', tile }),
      cancelWorks: (worksId) => submit(session, { kind: 'cancelWorks', worksId }),
      remove: (target) => submit(session, removalCommandFor(target)),
    },
    planner: {
      routeTrack: (request) => routeTrackFor(session.state, session.gameData, request),
      routeRoad: (request) => routeRoadFor(session.state, session.gameData, request),
      planTrack: (drawnTiles) => previewTrack(session.state, session.gameData, drawnTiles).plan,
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
    trackWorks: works.filter((each) => each.kind === 'track').map((each) => plannedWorks.trackWorkOf(state, data, each)),
    roadWorks: works.filter((each) => each.kind === 'road').map((each) => plannedWorks.roadWorkOf(state, data, each)),
    reservedTileKeys: new Set(works.flatMap((each) => each.remainingSteps.flatMap((step) => step.tiles.map((tile) => `${tile.column},${tile.row}`)))),
    buildingTiles: Object.values(state.buildings).map((building) => building.tile),
    railwaySettings: data.railway,
    roadSettings: data.roads,
    availableResourcesOn: (islandId: IslandId) => islandStorageTotals(state, data, islandId),
  };
}

/** Works' rail and road levels, planned when their steps change and remembered until they change again. */
class PlannedWorksCache {
  private readonly trackTiles = new Map<string, { readonly key: string; readonly routeTiles: TileCoordinate[]; readonly newTiles: readonly TrackTile[] }>();
  private readonly roadTiles = new Map<string, { readonly key: string; readonly routeTiles: TileCoordinate[]; readonly newTiles: readonly RoadTile[] }>();

  trackWorkOf(state: GameState, data: GameData, works: Works): TrackWork {
    const key = `${works.stepsFinished}/${works.remainingSteps.length}`;
    let planned = this.trackTiles.get(works.id);
    if (planned === undefined || planned.key !== key) {
      const routeTiles = routeOf(works);
      const plan = planTrack(trackGroundOf(state, works.id), state.railways, routeTiles, data.railway);
      const newTiles = plan.newTiles.length > 0 ? plan.newTiles : unplannedTiles(state, works).map((tile) => ({ tile, railLevel: levelOf(state, tile), isBridge: isWater(state, tile), hasLevelCrossing: false }));
      planned = { key, routeTiles, newTiles };
      this.trackTiles.set(works.id, planned);
    }
    return { islandId: works.islandId, routeTiles: planned.routeTiles, newTiles: planned.newTiles, builtFractionByTileKey: builtFractionsOf(works) };
  }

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

/** The first step is as far along as its builders have got; the rest are staked out. */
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
