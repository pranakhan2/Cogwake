// Chores the scripted player sees to at every look, whatever step it is on.
// A careful player glances at the buildings now and then: one whose goods no
// cart takes away (track laid round it), or a harbour no cart brings its
// ship's goods to, gets the road the game suggests ("Would a road help?"),
// across the track at a level crossing if need be. Before the island's first
// train, and beside a station, a workplace waits for the train instead: the
// loop brings a free one, carts long-haul its goods meanwhile, and a road to
// the depot would leave the train nothing to carry.

import { gameData } from '../../src/game-data';
import { cartPlacesOf, cartServiceOf, roadGroundOf, type RoadSuggestion, suggestRoadFor } from '../../src/simulation';
import type { PlayerNotes } from './playerNotes';
import type { PlaythroughGame } from './playthroughGame';
import { done, type PlayerStep, waitingOn } from './scriptedPlayer';

/** How long a building's goods may sit uncollected before the player notices. */
const secondsBeforeNoticing = 30;
/** After laying a road for a building the player gives it this long to work before trying again. */
const secondsBeforeTryingAgain = 120;

export function connectBuildingsNoCartServes(notes: PlayerNotes): PlayerStep {
  const firstSeenUncollectedAt = new Map<string, number>();
  const roadLaidAt = new Map<string, number>();
  return {
    description: 'lay the suggested road to a building whose goods no cart takes away',
    attempt: (game) => {
      for (const placeId of uncollectedPlaceIds(game)) {
        const seenAt = firstSeenUncollectedAt.get(placeId) ?? game.elapsedSeconds;
        firstSeenUncollectedAt.set(placeId, seenAt);
        const triedRecently = game.elapsedSeconds - (roadLaidAt.get(placeId) ?? Number.NEGATIVE_INFINITY) < secondsBeforeTryingAgain;
        if (game.elapsedSeconds - seenAt < secondsBeforeNoticing || triedRecently) {
          continue;
        }
        const suggestion = roadThatBringsIn(game, notes, placeId);
        if (suggestion !== null && game.layRoad(suggestion.routeTiles).succeeded) {
          roadLaidAt.set(placeId, game.elapsedSeconds);
          return done;
        }
      }
      const stillUncollected = new Set(uncollectedPlaceIds(game));
      [...firstSeenUncollectedAt.keys()].filter((placeId) => !stillUncollected.has(placeId)).forEach((placeId) => firstSeenUncollectedAt.delete(placeId));
      return waitingOn('nothing to fix');
    },
  };
}

/**
 * The suggested road round the tiles kept clear for track, or failing that
 * across them: track can still cross a road square-on later, and goods
 * stuck now matter more.
 */
function roadThatBringsIn(game: PlaythroughGame, notes: PlayerNotes, placeId: string): RoadSuggestion | null {
  const ground = roadGroundOf(game.state);
  const roundKeptClear = suggestRoadFor(game.state, gameData, placeId, { ...ground, reservedTileKeys: new Set([...(ground.reservedTileKeys ?? []), ...notes.keptClear]) });
  if (roundKeptClear !== null && roundKeptClear.bringsIntoRange) {
    return roundKeptClear;
  }
  const across = suggestRoadFor(game.state, gameData, placeId, ground);
  return across !== null && across.bringsIntoRange ? across : null;
}

/**
 * Finished workplaces with output waiting that no hub's carts would take,
 * and storehouses wanting goods (a harbour for its ship) that no other hub's
 * carts reach.
 */
function uncollectedPlaceIds(game: PlaythroughGame): string[] {
  return cartPlacesOf(game.state, gameData)
    .filter((place) => game.building(place.id)?.construction === null)
    .filter((place) => {
      const service = cartServiceOf(game.state, gameData, place.id);
      if (service === null) {
        return false;
      }
      if (place.role === 'storehouse') {
        return Object.values(place.wants).some((amount) => (amount ?? 0) > 0) && service.hubsInReach.length === 0;
      }
      const hasOutputWaiting = place.offers.some((resource) => (place.storage[resource] ?? 0) > 0);
      const railway = game.state.railways[place.islandId];
      const hasATrain = railway !== undefined && Object.keys(railway.trains).length > 0;
      const waitsForTheTrain = !hasATrain || service.hubsInReach.some((entry) => entry.hub.role === 'station');
      return place.role === 'workplace' && hasOutputWaiting && !waitsForTheTrain && place.offers.some((resource) => service.collectedBy[resource] === null);
    })
    .map((place) => place.id);
}
