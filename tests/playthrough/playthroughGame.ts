// The game as the scripted player sees it: a Simulation driven one second at
// a time, the commands a player can submit, and the read-only questions a
// player answers by looking at the screen (what stands where, where a
// building may go, how far carts and walkers get, which milestone is showing).
//
// Everything here goes through the simulation's public entry point, so the
// playthrough can do no more than a human could through the interface.

import type { TravelGrid } from '../../src/simulation/roads/travelGrid';
import { gridWithPlacesAt } from './serviceGuard';
import { gameData, type BuildingKind, type MilestoneId, type TerrainKind, type TravelPace, type WagonKind } from '../../src/game-data';
import {
  type Building,
  type CommandResult,
  createNewGame,
  edgeNeighboursOf,
  currentMilestone,
  findPlacementRefusal,
  type GameState,
  type Island,
  islandIdFor,
  loadGameFromJson,
  saveGameToJson,
  secondsTo,
  Simulation,
  stepSeconds,
  tileAt,
  type TileCoordinate,
  travelReachFrom,
  type TravelReach,
} from '../../src/simulation';

export class PlaythroughGame {
  private running: Simulation;
  private readonly reaches = new Map<string, TravelReach>();
  private reachesTick = -1;
  private readonly grids = new Map<string, TravelGrid>();
  /** Tiles where the player means to put a station: buildings stay off them, and site checks treat them as standing (see serviceGuard). */
  readonly plannedStationTiles: TileCoordinate[] = [];

  constructor(seed: number) {
    this.running = new Simulation(createNewGame(seed));
  }

  get simulation(): Simulation {
    return this.running;
  }

  /** The player closes the game and opens it again: the world goes through a save file. */
  saveAndReload(): void {
    const loaded = loadGameFromJson(saveGameToJson(this.state), gameData);
    if (!loaded.loaded) {
      throw new Error(`The game could not load its own save: ${loaded.problem}`);
    }
    this.running = new Simulation(loaded.state);
  }

  get state(): GameState {
    return this.simulation.state;
  }

  get elapsedSeconds(): number {
    return this.state.tick / gameData.simulation.ticksPerSecond;
  }

  /** Lets one second of game time pass at 1× speed. */
  waitOneSecond(): void {
    this.simulation.advance(1);
  }

  homeIsland(): Island {
    return this.islandWithRole('home');
  }

  ironIsland(): Island {
    return this.islandWithRole('iron');
  }

  islandWithId(islandId: string): Island {
    const island = this.state.islands[islandId];
    if (island === undefined) {
      throw new Error(`The world has no island ${islandId}`);
    }
    return island;
  }

  /** The milestone the banner shows, or null once the slice is complete. */
  currentMilestoneId(): MilestoneId | null {
    return currentMilestone(this.state, gameData)?.id ?? null;
  }

  hasCompleted(milestoneId: MilestoneId): boolean {
    return this.state.progression.completedMilestoneIds.includes(milestoneId);
  }

  // Commands

  place(buildingKind: BuildingKind, tile: TileCoordinate): CommandResult {
    return this.simulation.submit({ kind: 'placeBuilding', buildingKind, tile });
  }

  layTrack(drawnTiles: readonly TileCoordinate[]): CommandResult {
    return this.simulation.submit({ kind: 'layTrack', drawnTiles });
  }

  placeStation(tile: TileCoordinate): CommandResult {
    return this.simulation.submit({ kind: 'placeStation', tile });
  }

  buyTrain(island: Island, wagons: readonly WagonKind[], nearTile: TileCoordinate | null): CommandResult {
    return this.simulation.submit({ kind: 'buyTrain', islandId: island.id, wagons, nearTile });
  }

  layRoad(drawnTiles: readonly TileCoordinate[]): CommandResult {
    return this.simulation.submit({ kind: 'layRoad', drawnTiles });
  }

  // What the player can see

  buildingsOf(kind: BuildingKind, island: Island): Building[] {
    return Object.values(this.state.buildings).filter((building) => building.kind === kind && building.islandId === island.id);
  }

  building(buildingId: string | null): Building | null {
    return buildingId === null ? null : (this.state.buildings[buildingId] ?? null);
  }

  /** Every land tile of the island with this terrain. */
  tilesOfTerrain(island: Island, terrain: TerrainKind): TileCoordinate[] {
    return this.tilesOfIsland(island).filter((tile) => tileAt(this.state.map, tile)?.terrain === terrain);
  }

  tilesOfIsland(island: Island): TileCoordinate[] {
    const tiles: TileCoordinate[] = [];
    for (let row = 0; row < this.state.map.heightTiles; row += 1) {
      for (let column = 0; column < this.state.map.widthTiles; column += 1) {
        if (tileAt(this.state.map, { column, row })?.islandId === island.id) {
          tiles.push({ column, row });
        }
      }
    }
    return tiles;
  }

  /**
   * Tiles of the island where the building may stand, as the build menu
   * highlights them: every rule is met, though the island may not yet be
   * able to pay for it.
   */
  sitesFor(buildingKind: BuildingKind, island: Island): TileCoordinate[] {
    return this.tilesOfIsland(island).filter((tile) => {
      const refusal = findPlacementRefusal(this.state, gameData, buildingKind, tile);
      return refusal === null || refusal.reason === 'cannotAfford';
    });
  }

  /** Seconds a cart from `hubTile` takes to reach `tile` within the cart range, as the reach overlay shows; null beyond it. */
  cartSeconds(hubTile: TileCoordinate, tile: TileCoordinate, extraSeconds = 0): number | null {
    const range = gameData.roads.carts.rangeSeconds + extraSeconds;
    return this.secondsWithin(`cart${range}`, gameData.roads.carts.pace, range, hubTile, tile);
  }

  /** Seconds a worker takes to walk from `from` to `to` within the walking range; null beyond it. */
  walkingSeconds(from: TileCoordinate, to: TileCoordinate): number | null {
    return this.secondsWithin('walk', gameData.roads.walkingPace, gameData.roads.walkingRangeSeconds, from, to);
  }

  private secondsWithin(kind: string, pace: TravelPace, rangeSeconds: number, from: TileCoordinate, to: TileCoordinate): number | null {
    const islandId = tileAt(this.state.map, from)?.islandId ?? null;
    if (islandId === null || tileAt(this.state.map, to)?.islandId !== islandId) {
      return null;
    }
    if (this.reachesTick !== this.state.tick) {
      this.reaches.clear();
      this.grids.clear();
      this.reachesTick = this.state.tick;
    }
    const grid = this.plannedGrid(islandId);
    const key = `${kind}/${from.column},${from.row}`;
    // A building not built yet will be left as buildings are, so the walk starts from it standing there.
    const reach = this.reaches.get(key) ?? travelReachFrom(withPlaceAt(grid, from), from, pace, rangeSeconds);
    this.reaches.set(key, reach);
    const toIndex = to.row * grid.widthTiles + to.column;
    if (grid.cells[toIndex] === 'place') {
      return secondsTo(reach, to);
    }
    // A building not built yet will be entered as buildings are: across an edge from open ground that is not track.
    const viaDoor = edgeNeighboursOf(this.state.map, to).map((door) => {
      const doorIndex = door.row * grid.widthTiles + door.column;
      const toDoor = secondsTo(reach, door);
      const isOpen = grid.cells[doorIndex] === 'ground' || grid.cells[doorIndex] === 'road';
      const lastStep = isOpen && grid.isTrack[doorIndex] !== true ? stepSeconds(grid, pace, doorIndex, toIndex) : null;
      return toDoor === null || lastStep === null ? Number.POSITIVE_INFINITY : toDoor + lastStep;
    });
    const quickest = Math.min(...viaDoor);
    return quickest <= rangeSeconds ? quickest : null;
  }

  /** The island's travel grid with the planned stations standing, as the player pictures it; one per tick. */
  private plannedGrid(islandId: string): TravelGrid {
    const known = this.grids.get(islandId);
    if (known !== undefined) {
      return known;
    }
    const grid = gridWithPlacesAt(this, islandId, this.plannedStationTiles);
    this.grids.set(islandId, grid);
    return grid;
  }

  private islandWithRole(role: 'home' | 'iron'): Island {
    const island = this.state.islands[islandIdFor(role)];
    if (island === undefined) {
      throw new Error(`The world has no ${role} island`);
    }
    return island;
  }
}

function withPlaceAt(grid: TravelGrid, tile: TileCoordinate): TravelGrid {
  const index = tile.row * grid.widthTiles + tile.column;
  return grid.cells[index] === 'place' ? grid : { ...grid, cells: grid.cells.map((cell, at) => (at === index ? 'place' : cell)) };
}
