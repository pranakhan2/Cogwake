// What the scripted player remembers while it plays: the buildings and
// stations it has placed, by the part each plays in its plan; the loop of
// track it means to build; the works, train and sea route it started; and
// the things it looks up about them.

import { gameData } from '../../src/game-data';
import type { Building, BuildingId, RailwayStation, TileCoordinate } from '../../src/simulation';
import { stepIfStillNeededAfter } from './playerSteps';
import type { PlaythroughGame } from './playthroughGame';
import { done, type PlayerStep } from './scriptedPlayer';
import { tileKeyOf } from './siteFinding';

/** How long the player watches a new workplace before deciding nobody can get there. */
const secondsToWatchForWorkers = 60;

/** The buildings the player keeps track of, by the part they play in the plan. */
export type PlaceRole =
  | 'lumberCamp'
  | 'firstCottage'
  | 'farm'
  | 'secondCottage'
  | 'lumberCottage'
  | 'farDepot'
  | 'secondDepot'
  | 'thirdDepot'
  | 'fourthDepot'
  | 'quarry'
  | 'distantProducer'
  | 'workersCottage'
  | 'roadProducer'
  | 'roadCottage'
  | 'homeHarbour'
  | 'ironHarbour'
  | 'ironCottage'
  | 'ironMine'
  | 'smelter'
  | 'smelterCottage';

/** The stations the player keeps track of. */
export type StationRole = 'depotStation' | 'distantStation' | 'harbourStation';

/**
 * The loop the player means to build round the home island, surveyed at the
 * start (see railwayPlanning), and the stretch of it laid first.
 */
export interface LoopPlan {
  /** The loop's tiles in order, each once; the tile after the last is the first. */
  readonly tiles: readonly TileCoordinate[];
  readonly tileKeys: ReadonlySet<string>;
  /** Positions in `tiles` of the two stations of the first stretch. */
  readonly depotStationIndex: number;
  readonly distantStationIndex: number;
  /** The first stretch, from just before one station to just past the other, in loop order. */
  readonly firstStretch: readonly TileCoordinate[];
  /** The rest of the loop, from the end of the first stretch round to its start: the drag that closes the loop. */
  readonly closingStretch: readonly TileCoordinate[];
  /**
   * The producers the distant station is chosen for: a lumber camp or a
   * quarry, or only a quarry when no quarry site lies in the depot's reach
   * (the first stone then comes by train).
   */
  readonly distantProducerKinds: readonly DistantProducerKind[];
}

export type DistantProducerKind = 'lumberCamp' | 'quarry';

/** What the player remembers having built, and the routes it opened. */
export class PlayerNotes {
  private readonly buildingIds = new Map<PlaceRole, BuildingId>();
  private readonly stationTiles = new Map<StationRole, TileCoordinate>();
  loop: LoopPlan | null = null;
  /** Tiles the player keeps clear for track it means to lay (the loop, then a branch), as tile keys. */
  readonly keptClear = new Set<string>();
  private readonly keptClearList: TileCoordinate[] = [];
  /** Tiles beside planned stations: no buildings, but roads may come up to the platform. */
  private readonly keptFreeOfBuildings = new Set<string>();
  /** Works the player started and has not yet seen finished. */
  pendingWorksIds: string[] = [];
  seaRouteId: string | null = null;
  /** Where the player means to put the home harbour, chosen before it is unlocked. */
  harbourSite: TileCoordinate | null = null;
  /** The branch drag towards the harbour, drawn once. */
  branchDrag: readonly TileCoordinate[] | null = null;

  remember(role: PlaceRole): (building: Building) => void {
    return (building) => {
      this.buildingIds.set(role, building.id);
    };
  }

  find(game: PlaythroughGame, role: PlaceRole): Building | null {
    return game.building(this.buildingIds.get(role) ?? null);
  }

  /** For steps that come after the one that built it; a missing building is a broken plan. */
  get(game: PlaythroughGame, role: PlaceRole): Building {
    const building = this.find(game, role);
    if (building === null) {
      throw new Error(`The player has no ${role} yet`);
    }
    return building;
  }

  /** Also keeps buildings off the station's sides, where its carts and walkers come and go. */
  rememberStation(role: StationRole, tile: TileCoordinate): void {
    this.stationTiles.set(role, tile);
    for (const step of [{ column: 1, row: 0 }, { column: -1, row: 0 }, { column: 0, row: 1 }, { column: 0, row: -1 }]) {
      this.keptFreeOfBuildings.add(tileKeyOf({ column: tile.column + step.column, row: tile.row + step.row }));
    }
  }

  plannedStationTile(role: StationRole): TileCoordinate | null {
    return this.stationTiles.get(role) ?? null;
  }

  /** The station the player put on this role's tile, once it is finished. */
  station(game: PlaythroughGame, role: StationRole): RailwayStation | null {
    const tile = this.stationTiles.get(role);
    const railway = game.state.railways[game.homeIsland().id];
    if (tile === undefined || railway === undefined) {
      return null;
    }
    return Object.values(railway.stations).find((station) => tileKeyOf(station.tile) === tileKeyOf(tile)) ?? null;
  }

  keepClear(tiles: readonly TileCoordinate[]): void {
    for (const tile of tiles) {
      if (!this.keptClear.has(tileKeyOf(tile))) {
        this.keptClear.add(tileKeyOf(tile));
        this.keptClearList.push(tile);
      }
    }
  }

  keptClearTiles(): readonly TileCoordinate[] {
    return this.keptClearList;
  }

  /** True on tiles kept clear for track, and beside planned stations. */
  isKeptClear(tile: TileCoordinate): boolean {
    return this.keptClear.has(tileKeyOf(tile)) || this.keptFreeOfBuildings.has(tileKeyOf(tile));
  }

  requireLoop(): LoopPlan {
    if (this.loop === null) {
      throw new Error('The player has not surveyed a loop yet');
    }
    return this.loop;
  }
}

/** Unemployed workers ride the train or walk a road to a job when they can; a cottage is only needed when none come. */
export function whenStillShortOfWorkers(notes: PlayerNotes, workplaceRole: PlaceRole, buildCottage: PlayerStep): PlayerStep {
  return stepIfStillNeededAfter(
    `if the ${workplaceRole} is still short of workers after a minute, ${buildCottage.description}`,
    secondsToWatchForWorkers,
    (game) => {
      const workplace = notes.get(game, workplaceRole);
      return workplace.assignedWorkerIds.length < gameData.buildings[workplace.kind].workerPosts;
    },
    orGiveUpWithNoSite(buildCottage),
  );
}

/** With no acceptable site for the cottage, the player leaves the workplace to commuters and carries on. */
function orGiveUpWithNoSite(step: PlayerStep): PlayerStep {
  return {
    description: step.description,
    attempt: (game) => {
      const outcome = step.attempt(game);
      return outcome.kind === 'waiting' && outcome.waitingOn.endsWith('(none acceptable)') ? done : outcome;
    },
  };
}

// What the player can see

export function homeDepot(game: PlaythroughGame): Building {
  const [depot] = game.buildingsOf('depot', game.homeIsland());
  if (depot === undefined) {
    throw new Error('The home island has no depot');
  }
  return depot;
}
