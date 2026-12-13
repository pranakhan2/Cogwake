// Development only. A world for judging railways and roads, built straight
// from the rules modules on a new game: the home island's producers placed
// near their terrain, a first loop of track found by the loop survey and
// laid as one stretch, a side loop drawn by hand (over the river if it can
// be), a dormant spur with its end open, four
// stations, six trains of mixed wagons and carriages, roads laid with layRoad
// from every producer to the depot, with a level crossing and a road bridge,
// and one more side loop left as works for the builders. The real Simulation then runs it,
// so trains, carts and works move exactly as they will in play.

import type { BuildingKind, GameData, TerrainKind } from '../../game-data';
import {
  createEmptyLoopRailway,
  createNewGame,
  findLoopNearSites,
  islandIdFor,
  placeLoopStation,
  buyLoopTrain,
  tileAt,
  type StretchPlan,
  type GameState,
  type IslandId,
  type IssueLoopRailwayId,
  type SurveySite,
  type TileCoordinate,
  type TrackGround,
} from '../../simulation';
import { allCoordinatesOf } from '../../simulation/world/tileMap';
import { addBuilding } from './showcaseState';
import { findSite } from './showcaseSites';
import { layFinishedStretch, layScenarioSideLoop, stationTilesAlong, wagonsOfScenarioTrains } from './railwayScenarioTrack';
import { layScenarioRoads } from './railwayScenarioRoads';

/** Every storehouse and station runs this many carts here, so the roads are busy. */
export const scenarioCartsPerStorehouse = 10;
export const scenarioCartsPerStation = 5;
const scenarioStationCount = 4;

export interface RailwayScenario {
  readonly state: GameState;
  readonly homeIslandId: IslandId;
  /** Tiles worth looking at, for screenshots. */
  readonly sights: Readonly<Record<string, TileCoordinate>>;
  /** The side loop to submit as track works once the Simulation runs. */
  readonly worksPlan: StretchPlan | null;
}

/** The game data with more carts per hub, as the scenario runs it. */
export function railwayScenarioData(data: GameData): GameData {
  return { ...data, roads: { ...data.roads, carts: { ...data.roads.carts, cartsPerStorehouse: scenarioCartsPerStorehouse, cartsPerStation: scenarioCartsPerStation } } };
}

export function createRailwayScenario(seed: number, data: GameData): RailwayScenario {
  const state = createNewGame(seed, data);
  state.progression.completedMilestoneIds.push(...data.milestones.map((milestone) => milestone.id));
  const home = islandIdFor('home');
  const depot = Object.values(state.buildings)[0];
  if (depot === undefined) {
    throw new Error('A new game always has its home depot');
  }
  depot.storage = { wood: 60, stone: 60, food: 60, iron: 40, ironOre: 20 };
  const place = (kind: BuildingKind, minimumDistance: number) => addBuilding(state, data, kind, findSite(state, data, kind, home, depot.tile, minimumDistance));
  const producers = [place('lumberCamp', 3), place('quarry', 3), place('farm', 3), place('cottage', 2), place('cottage', 2)];

  const issueId: IssueLoopRailwayId = (category) => `${category}-${state.nextEntityNumber++}`;
  const ground = (): TrackGround => ({ map: state.map, heights: state.heights });
  const closedLoop = findLoopNearSites(ground(), home, [
    { name: 'depot', tiles: [depot.tile] },
    terrainSite(state, home, 'forest'),
    terrainSite(state, home, 'rock'),
    terrainSite(state, home, 'fertileSoil'),
  ], data.railway);
  // The survey closes the loop on its first tile, as a stretch that comes back round to its start does.
  const loop = closedLoop?.slice(0, -1) ?? null;
  const railway = createEmptyLoopRailway(home);
  state.railways[home] = railway;
  if (loop === null || closedLoop === null || !layFinishedStretch(ground(), railway, closedLoop, data, issueId)) {
    throw new Error('The railway scenario needs a loop on the home island');
  }
  const sideLoop = layScenarioSideLoop(state, data, home, issueId);
  const stations = stationTilesAlong(railway, data, scenarioStationCount);
  for (const tile of stations) {
    placeLoopStation(railway, tile, data.railway, issueId);
  }
  // The first loop brought a free train; the scenario's own come on top.
  for (const wagons of wagonsOfScenarioTrains) {
    buyLoopTrain(railway, wagons, data.railway, issueId);
  }
  const roads = layScenarioRoads(state, data, home, [depot, ...producers]);
  return {
    state,
    homeIslandId: home,
    sights: {
      depot: depot.tile,
      ...(stations[0] === undefined ? {} : { station: stations[0] }),
      ...(sideLoop.junction === null ? {} : { junction: sideLoop.junction }),
      ...(sideLoop.bridge === null ? {} : { bridge: sideLoop.bridge }),
      ...(sideLoop.openEnd === null ? {} : { openEnd: sideLoop.openEnd }),
      ...(roads.levelCrossing === null ? {} : { levelCrossing: roads.levelCrossing }),
      ...(roads.roadBridge === null ? {} : { roadBridge: roads.roadBridge }),
      ...(roads.busiest === null ? {} : { carts: roads.busiest }),
      ...(loop[Math.floor(loop.length / 2)] === undefined ? {} : { slope: steepestPointOf(state, loop) }),
    },
    worksPlan: sideLoop.worksPlan,
  };
}

function terrainSite(state: GameState, islandId: IslandId, terrain: TerrainKind): SurveySite {
  return {
    name: terrain,
    tiles: allCoordinatesOf(state.map).filter((tile) => tileAt(state.map, tile)?.islandId === islandId && tileAt(state.map, tile)?.terrain === terrain),
  };
}

/** The tile of the loop where the rails climb most between neighbours. */
function steepestPointOf(state: GameState, loop: readonly TileCoordinate[]): TileCoordinate {
  const railway = Object.values(state.railways)[0];
  const levelAt = (tile: TileCoordinate) => railway?.track[`${tile.column},${tile.row}`]?.railLevel ?? 0;
  let best = loop[0] ?? { column: 0, row: 0 };
  let bestClimb = -1;
  for (let index = 1; index < loop.length; index += 1) {
    const before = loop[index - 1];
    const tile = loop[index];
    if (before !== undefined && tile !== undefined && Math.abs(levelAt(tile) - levelAt(before)) > bestClimb) {
      bestClimb = Math.abs(levelAt(tile) - levelAt(before));
      best = tile;
    }
  }
  return best;
}
