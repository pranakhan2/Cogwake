// A chore the scripted player sees to at every look: a home lumber camp or
// quarry that has stripped the land in its reach (track and buildings laid
// over its rock, say) and is the last of its kind still working gets a
// fresh one built in the depot's cart reach, on ground with land enough to
// work, as the goal card advises.

import { gameData } from '../../src/game-data';
import { hasSoundLand } from '../../src/interface/guidance/buildingSites';
import { hasWorkedOutItsLand } from '../../src/interface/guidance/islandFacts';
import { clearOf } from './homeIslandSteps';
import { homeDepot, type PlaceRole, type PlayerNotes } from './playerNotes';
import { buildStep } from './playerSteps';
import type { PlaythroughGame } from './playthroughGame';
import { type PlayerStep, waitingOn } from './scriptedPlayer';
import { isInCartReach, nearestFirst } from './siteFinding';

/** How long a producer may stand worked out before the player notices. */
const secondsBeforeNoticing = 60;

type LandProducerKind = 'lumberCamp' | 'quarry';

const replaceable: readonly { readonly kind: LandProducerKind; readonly role: PlaceRole }[] = [
  { kind: 'lumberCamp', role: 'lumberCamp' },
  { kind: 'quarry', role: 'quarry' },
];

export function replaceWorkedOutProducers(notes: PlayerNotes): PlayerStep {
  const workedOutSince = new Map<LandProducerKind, number>();
  const builders = new Map(replaceable.map(({ kind, role }) => [kind, buildOnFreshGround(notes, kind, role)]));
  return {
    description: 'build a fresh lumber camp or quarry where the last one has worked out its land',
    attempt: (game) => {
      for (const { kind } of replaceable) {
        if (!isLastOfKindWorkedOut(game, kind)) {
          workedOutSince.delete(kind);
          continue;
        }
        const since = workedOutSince.get(kind) ?? game.elapsedSeconds;
        workedOutSince.set(kind, since);
        const builder = builders.get(kind);
        if (builder !== undefined && game.elapsedSeconds - since >= secondsBeforeNoticing) {
          return builder.attempt(game);
        }
      }
      return waitingOn('nothing to fix');
    },
  };
}

/** Every home producer of the kind is finished and has worked out its land (and there is at least one). */
function isLastOfKindWorkedOut(game: PlaythroughGame, kind: LandProducerKind): boolean {
  const producers = game.buildingsOf(kind, game.homeIsland());
  return producers.length > 0 && producers.every((producer) => producer.construction === null && hasWorkedOutItsLand(game.state, producer));
}

/** In the depot's cart reach, nearest first, only where the land would keep it going: never beside the stripped one. */
function buildOnFreshGround(notes: PlayerNotes, kind: LandProducerKind, role: PlaceRole): PlayerStep {
  return buildStep(`build a fresh ${kind} on unworked ground in the depot's cart reach`, {
    kind,
    island: (game) => game.homeIsland(),
    sitesBestFirst: (game, sites) => {
      const depot = homeDepot(game);
      const sound = clearOf(notes, sites).filter((site) => isInCartReach(game, depot, site) && hasSoundLand(game.state, gameData, kind, depot.islandId, site));
      return nearestFirst(sound, depot);
    },
    remember: notes.remember(role),
  });
}
