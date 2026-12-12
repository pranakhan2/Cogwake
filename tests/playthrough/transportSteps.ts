// Steps of the scripted player's plan that draw transport: laying track as
// dragged, putting a station on a planned tile, laying the road the game
// suggests, and waiting for the builders to finish. Each submits commands
// only and says, in words, what it is waiting on.

import { gameData } from '../../src/game-data';
import { type CartPlace, cartViewOf, type CommandResult, roadGroundOf, suggestRoad, suggestRoadFor, type TileCoordinate } from '../../src/simulation';
import type { PlaceRole, PlayerNotes, StationRole } from './playerNotes';
import type { PlaythroughGame } from './playthroughGame';
import { tileKeyOf } from './siteFinding';
import { done, type PlayerStep, type StepOutcome, waitingOn } from './scriptedPlayer';

/** The outcome of a building command: done (remembering the works), saving up, or refused. */
function worksOutcome(notes: PlayerNotes, result: CommandResult, what: string): StepOutcome {
  if (result.succeeded) {
    if (result.createdId !== null) {
      notes.pendingWorksIds.push(result.createdId);
    }
    return done;
  }
  const refusal = result.refusal;
  if (refusal.reason === 'cannotAfford') {
    return waitingOn(`${Object.keys(refusal.missingResources).join(', ')} to build ${what}`);
  }
  return waitingOn(`${what} to be accepted (refused: ${JSON.stringify(refusal)})`);
}

/**
 * Lays the drag. Where a road the player laid earlier lies across it at an
 * angle, the player takes up the road on the drag and lays the track next
 * look (a road can be laid again across the track, square-on).
 */
export function layTrackStep(description: string, drag: (game: PlaythroughGame) => readonly TileCoordinate[], notes: PlayerNotes): PlayerStep {
  return {
    description,
    attempt: (game) => {
      const tiles = drag(game);
      const result = game.layTrack(tiles);
      const refusal = !result.succeeded && result.refusal.reason === 'trackNotBuildable' ? result.refusal.trackRefusal : null;
      if (refusal !== null && refusal.reason === 'roadCrossingNotSquare') {
        const roadInTheWay = tiles.filter((tile) => game.state.roads.tilesByKey[tileKeyOf(tile)] !== undefined);
        roadInTheWay.forEach((tile) => game.simulation.submit({ kind: 'removeRoad', drawnTiles: [tile] }));
        return waitingOn('the road taken up where the track goes');
      }
      return worksOutcome(notes, result, 'track');
    },
  };
}

export function placeStationStep(description: string, notes: PlayerNotes, role: StationRole): PlayerStep {
  return {
    description,
    attempt: (game) => {
      const tile = notes.plannedStationTile(role);
      return tile === null ? waitingOn(`a tile for the ${role}`) : worksOutcome(notes, game.placeStation(tile), `the ${role}`);
    },
  };
}

/** Waits until every works the player has started is finished. */
export function waitForWorksOn(description: string, notes: PlayerNotes): PlayerStep {
  return {
    description,
    attempt: (game) => {
      notes.pendingWorksIds = notes.pendingWorksIds.filter((worksId) => game.state.works[worksId] !== undefined);
      return notes.pendingWorksIds.length === 0 ? done : waitingOn('builders to finish the works');
    },
  };
}

/**
 * Lays the road the building's panel suggests ("Would a road help?"), routed
 * round the tiles the player keeps clear for track.
 */
export function roadToNearestHubStep(description: string, notes: PlayerNotes, role: PlaceRole): PlayerStep {
  return {
    description,
    attempt: (game) => {
      const building = notes.get(game, role);
      const ground = roadGroundOf(game.state);
      const reservedTileKeys = new Set([...(ground.reservedTileKeys ?? []), ...notes.keptClear]);
      const suggestion = suggestRoadFor(game.state, gameData, building.id, { ...ground, reservedTileKeys });
      if (suggestion === null || !suggestion.bringsIntoRange) {
        return waitingOn(`a road suggestion that brings the ${role} within the carts' reach`);
      }
      return worksOutcome(notes, game.layRoad(suggestion.routeTiles), 'a road');
    },
  };
}

/**
 * True if the road the game would suggest for a lumber camp on `site` would
 * bring it within some hub's cart reach, planning round the tiles the player
 * keeps clear: what the "Would a road help?" hint shows while placing.
 */
export function roadWouldBringIn(game: PlaythroughGame, notes: PlayerNotes, islandId: string, site: TileCoordinate): boolean {
  const ground = roadGroundOf(game.state);
  const reservedTileKeys = new Set([...(ground.reservedTileKeys ?? []), ...notes.keptClear]);
  const planned: CartPlace = {
    id: 'planned-lumber-camp',
    islandId,
    tile: site,
    role: 'workplace',
    storage: {},
    capacityPerResource: gameData.buildings.lumberCamp.storageCapacityPerResource,
    offers: ['wood'],
    wants: {},
    hasTrainService: false,
  };
  const suggestion = suggestRoad(cartViewOf(game.state, gameData), { ...ground, reservedTileKeys }, planned, gameData.roads);
  return suggestion !== null && suggestion.bringsIntoRange;
}
