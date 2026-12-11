// The game as the scripted player sees it: a Simulation driven one second at
// a time, the commands a player can submit, and the read-only questions a
// player answers by looking at the screen (what stands where, what the
// storehouses hold, which milestone is showing).
//
// Everything here goes through the simulation's public entry point, so the
// playthrough can do no more than a human could through the interface.

import { gameData, type BuildingKind, type MilestoneId, type ResourceAmounts, type ResourceKind } from '../../src/game-data';
import {
  type Building,
  type CommandResult,
  createNewGame,
  currentMilestone,
  findPlacementRefusal,
  type GameState,
  type Island,
  islandIdFor,
  islandStorageTotals,
  Simulation,
  tileAt,
  type TileCoordinate,
} from '../../src/simulation';

export class PlaythroughGame {
  readonly simulation: Simulation;

  constructor(seed: number) {
    this.simulation = new Simulation(createNewGame(seed));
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

  /** The milestone the banner shows, or null once the slice is complete. */
  currentMilestoneId(): MilestoneId | null {
    return currentMilestone(this.state, gameData)?.id ?? null;
  }

  milestoneProgressText(): string {
    const progress = this.state.progression.currentMilestoneProgress;
    return progress === null ? 'complete' : `${progress.achieved}/${progress.required}`;
  }

  hasCompleted(milestoneId: MilestoneId): boolean {
    return this.state.progression.completedMilestoneIds.includes(milestoneId);
  }

  // Commands

  place(buildingKind: BuildingKind, tile: TileCoordinate): CommandResult {
    return this.simulation.submit({ kind: 'placeBuilding', buildingKind, tile });
  }

  demolish(building: Building): CommandResult {
    return this.simulation.submit({ kind: 'demolishBuilding', buildingId: building.id });
  }

  // What the player can see

  buildingsOf(kind: BuildingKind, island: Island): Building[] {
    return Object.values(this.state.buildings).filter(
      (building) => building.kind === kind && building.islandId === island.id,
    );
  }

  building(buildingId: string | null): Building | null {
    return buildingId === null ? null : (this.state.buildings[buildingId] ?? null);
  }

  storedOn(island: Island): ResourceAmounts {
    return islandStorageTotals(this.state, gameData, island.id);
  }

  amountStoredOn(island: Island, resource: ResourceKind): number {
    return this.storedOn(island)[resource] ?? 0;
  }

  /** Every land tile of the island with this terrain. */
  tilesOfTerrain(island: Island, terrain: string): TileCoordinate[] {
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

  /** What the island still lacks to pay for the building; empty when it can. */
  shortfallFor(buildingKind: BuildingKind, island: Island): ResourceAmounts {
    const cost = gameData.buildings[buildingKind].constructionCost;
    const stored = this.storedOn(island);
    const shortfall: ResourceAmounts = {};
    for (const [resource, amount] of Object.entries(cost) as Array<[ResourceKind, number]>) {
      const lacking = amount - (stored[resource] ?? 0);
      if (lacking > 0) {
        shortfall[resource] = lacking;
      }
    }
    return shortfall;
  }

  private islandWithRole(role: 'home' | 'iron'): Island {
    const island = this.state.islands[islandIdFor(role)];
    if (island === undefined) {
      throw new Error(`The world has no ${role} island`);
    }
    return island;
  }
}

export function describeAmounts(amounts: ResourceAmounts): string {
  return (Object.entries(amounts) as Array<[ResourceKind, number]>)
    .map(([resource, amount]) => `${Math.ceil(amount)} ${resource}`)
    .join(', ');
}
