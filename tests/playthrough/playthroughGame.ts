// The game as a test player sees it: a Simulation driven one second at a
// time, the commands a player can submit (each kept with its tick, so a
// game can be played again exactly), and the few things a player reads off
// the screen. Everything goes through the simulation's public entry point,
// so a playthrough can do no more than a person could through the interface.

import { gameData, type BuildingKind, type MilestoneId } from '../../src/game-data';
import {
  type Building,
  type CommandResult,
  createNewGame,
  findPlacementRefusal,
  type Command,
  type GameState,
  type Island,
  islandIdFor,
  layStretchCommandFor,
  loadGameFromJson,
  saveGameToJson,
  Simulation,
  type StretchPlan,
  tileAt,
  type TileCoordinate,
} from '../../src/simulation';

export interface SubmittedCommand {
  readonly tick: number;
  readonly command: Command;
}

export class PlaythroughGame {
  private running: Simulation;
  private readonly submitted: SubmittedCommand[] = [];

  constructor(seed: number, startingState: GameState = createNewGame(seed)) {
    this.running = new Simulation(startingState);
  }

  get simulation(): Simulation {
    return this.running;
  }

  get state(): GameState {
    return this.running.state;
  }

  get elapsedSeconds(): number {
    return this.state.tick / gameData.simulation.ticksPerSecond;
  }

  /** Every command given so far, in order, refused ones too. */
  get commandsSubmitted(): readonly SubmittedCommand[] {
    return this.submitted;
  }

  /** The player closes the game and opens it again: the world goes through a save file. */
  saveAndReload(): void {
    const loaded = loadGameFromJson(saveGameToJson(this.state), gameData);
    if (!loaded.loaded) {
      throw new Error(`The game could not load its own save: ${loaded.problem}`);
    }
    this.running = new Simulation(loaded.state);
  }

  /** Lets one second of game time pass at 1× speed. */
  waitOneSecond(): void {
    this.running.advance(1);
  }

  hasCompleted(milestoneId: MilestoneId): boolean {
    return this.state.progression.completedMilestoneIds.includes(milestoneId);
  }

  // Commands

  submit(command: Command): CommandResult {
    this.submitted.push({ tick: this.state.tick, command });
    return this.running.submit(command);
  }

  place(buildingKind: BuildingKind, tile: TileCoordinate): CommandResult {
    return this.submit({ kind: 'placeBuilding', buildingKind, tile });
  }

  /** Lays a stretch of track along the line the player drew. */
  layStretch(plan: StretchPlan): CommandResult {
    return this.submit(layStretchCommandFor(plan));
  }

  // What the player can see

  homeIsland(): Island {
    const island = this.state.islands[islandIdFor('home')];
    if (island === undefined) {
      throw new Error('The world has no home island');
    }
    return island;
  }

  homeDepot(): Building {
    const homeId = this.homeIsland().id;
    const depot = Object.values(this.state.buildings).find((building) => building.kind === 'depot' && building.islandId === homeId);
    if (depot === undefined) {
      throw new Error('The home island has no depot');
    }
    return depot;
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

  private tilesOfIsland(island: Island): TileCoordinate[] {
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
}
