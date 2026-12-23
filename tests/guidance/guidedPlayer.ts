// A player who does nothing but what the goal card says. Once a second it
// reads the advice and, if the advice has an action, carries it out the way
// the interface would on a tap: a build goes on the first suggested site
// that is accepted (the site the camera flies to), track is drawn by hand
// from where the advice starts it, out past the far point it rings and back
// to where it says to bring the line (the player's own drag, joined up by a
// route helper as the drawing tool would), roads are laid along the routes
// the advice names, stations, trains and sea routes are
// made as named, the ship is loaded as asked, a building offered for
// demolition is demolished, and a cottage offered for rebuilding rebuilt. Advice with no action is waited out.
//
// If this player gets stuck, a new player following the goal card would too.

import { gameData, type MilestoneId } from '../../src/game-data';
import { adviseOnCurrentGoal } from '../../src/interface/guidance/goalGuidance';
import type { Advice, GuidanceAction } from '../../src/interface/guidance/adviceTypes';
import { suggestedSites } from '../../src/interface/guidance/siteSuggestions';
import type { Command } from '../../src/simulation';
import type { StretchPlan } from '../../src/simulation/loopRailway';
import type { RouteRequest } from '../../src/simulation/routing/routeTypes';
import type { TileCoordinate } from '../../src/simulation/world/worldState';
import { layStretchCommandFor, routeStretchFor } from '../../src/simulation/works/routePreviews';
import type { PlaythroughGame } from '../playthrough/playthroughGame';

export interface GuidedRecord {
  /** Game time at which each milestone completed, by id. */
  readonly completedAtSeconds: ReadonlyMap<string, number>;
  /** Everything the player did, in order, for reading when a test fails. */
  readonly log: readonly string[];
  /** The longest stretch, in seconds, for which the same advice could not be acted on. */
  readonly longestStuckSeconds: number;
  readonly stuckOn: string;
}

export function followTheGoalCard(game: PlaythroughGame, timeLimitSeconds: number, lastGoal: MilestoneId = 'firstPour'): GuidedRecord {
  const completedAtSeconds = new Map<string, number>();
  const log: string[] = [];
  let stuckSince: number | null = null;
  let stuckOnText = '';
  let longestStuckSeconds = 0;
  let longestStuckOn = '';
  let previousAdviceText = '';
  while (game.elapsedSeconds < timeLimitSeconds && !game.hasCompleted(lastGoal)) {
    const advice = adviseOnCurrentGoal(game.state, gameData);
    const outcome = carryOut(game, advice);
    if (outcome !== null) {
      log.push(`${clock(game.elapsedSeconds)} ${advice.id}: ${outcome}`);
    } else if (advice.text !== previousAdviceText) {
      log.push(`${clock(game.elapsedSeconds)} (${advice.tone}) ${advice.text}`);
    }
    previousAdviceText = advice.text;
    const isStuck = advice.action !== null && outcome === null;
    if (isStuck && stuckOnText === advice.text) {
      const stuckFor = game.elapsedSeconds - (stuckSince ?? game.elapsedSeconds);
      if (stuckFor > longestStuckSeconds) {
        longestStuckSeconds = stuckFor;
        longestStuckOn = advice.text;
      }
    } else {
      stuckSince = isStuck ? game.elapsedSeconds : null;
      stuckOnText = isStuck ? advice.text : '';
    }
    game.waitOneSecond();
    for (const milestoneId of game.state.progression.completedMilestoneIds) {
      if (!completedAtSeconds.has(milestoneId)) {
        completedAtSeconds.set(milestoneId, game.elapsedSeconds);
        log.push(`${clock(game.elapsedSeconds)} *** ${milestoneId} reached`);
      }
    }
  }
  return { completedAtSeconds, log, longestStuckSeconds, stuckOn: longestStuckOn };
}

/** What the tap did, or null if it did nothing. */
function carryOut(game: PlaythroughGame, advice: Advice): string | null {
  const action = advice.action;
  if (action === null) {
    return null;
  }
  return actionHandlers[action.kind](game, action as never);
}

type Handlers = { readonly [Kind in GuidanceAction['kind']]: (game: PlaythroughGame, action: Extract<GuidanceAction, { kind: Kind }>) => string | null };

const actionHandlers: Handlers = {
  build: (game, action) => {
    for (const site of suggestedSites(game.state, gameData, action)) {
      const result = game.place(action.buildingKind, site);
      if (result.succeeded) {
        return `built a ${action.buildingKind} at ${site.column},${site.row}`;
      }
      if (result.refusal.reason === 'cannotAfford') {
        return null;
      }
    }
    return null;
  },
  drawTrack: (game, action) => {
    const plan = roundTripDrawn(game, action);
    return submitted(game, layStretchCommandFor(plan), `drew ${plan.newTiles.length} tiles of track out past ${action.towards.column},${action.towards.row}`);
  },
  placeStation: (game, action) => submitted(game, { kind: 'placeStation', tile: action.tile }, `put a station at ${action.tile.column},${action.tile.row}`),
  layRoad: (game, action) => submitted(game, { kind: 'layRoad', drawnTiles: action.drawnTiles }, `staked out ${action.drawnTiles.length} tiles of road`),
  buyTrain: (game, action) =>
    submitted(game, { kind: 'buyTrain', islandId: action.islandId, wagons: action.wagons, nearTile: action.nearTile }, `bought a train (${action.wagons.join(', ')})`),
  setTrainWagons: (game, action) => submitted(game, { kind: 'setTrainWagons', trainId: action.trainId, wagons: action.wagons }, `gave the train ${action.wagons.join(', ')}`),
  chartSeaRoute: (game, action) =>
    submitted(game, { kind: 'createSeaRoute', originHarbourId: action.fromHarbourId, destinationHarbourId: action.toHarbourId }, 'opened a sea route'),
  loadShip: (game, action) =>
    submitted(
      game,
      { kind: 'setSeaRouteManifest', seaRouteId: action.seaRouteId, direction: action.direction, resources: action.resources },
      `loaded ${action.resources.join(', ')} ${action.direction}`,
    ),
  demolish: (game, action) => submitted(game, { kind: 'demolishBuilding', buildingId: action.buildingId }, `demolished ${action.buildingId}`),
  rebuild: (game, action) => submitted(game, { kind: 'rebuildBuilding', buildingId: action.buildingId, buildingKind: action.buildingKind }, `began to rebuild ${action.buildingId} as a ${action.buildingKind}`),
  inspect: () => null,
};

/** How far to one side of the straight way back the player's finger swings, in the order they try them. */
const swingsAsideTiles = [0, 5, -5, 8, -8, 3, -3];

/**
 * The player's drag: out to the far point and back by another way, swinging
 * to whichever side leaves room, as a person does who sees the ground. It is
 * the first such line that would wake once paid for, or else the plain one.
 */
function roundTripDrawn(game: PlaythroughGame, action: Extract<GuidanceAction, { kind: 'drawTrack' }>): StretchPlan {
  const { from, towards, backTo } = action;
  const along = { column: backTo.column - towards.column, row: backTo.row - towards.row };
  const lengthTiles = Math.max(1, Math.hypot(along.column, along.row));
  const swungAside = (aside: number): TileCoordinate => ({
    column: Math.round((towards.column + backTo.column) / 2 - (along.row / lengthTiles) * aside),
    row: Math.round((towards.row + backTo.row) / 2 + (along.column / lengthTiles) * aside),
  });
  const requests = swingsAsideTiles.map((aside) => ({ from, through: [towards, swungAside(aside)], to: backTo }));
  const wakes = (request: RouteRequest) => routeStretchFor(game.state, gameData, request, false).plan.outlook?.kind === 'wakes';
  const drawn = requests.find(wakes) ?? { from, through: [towards], to: backTo };
  return routeStretchFor(game.state, gameData, drawn).plan;
}

function submitted(game: PlaythroughGame, command: Command, didWhat: string): string | null {
  const result = game.submit(command);
  return result.succeeded ? didWhat : null;
}

function clock(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
}
