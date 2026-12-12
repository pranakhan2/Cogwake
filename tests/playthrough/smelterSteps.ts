// The scripted player's last steps, for the first pour: a smelter in the
// home harbour's cart reach, where the ore lands, and a cottage a short walk
// from it and the harbour if it is still short of workers.

import { clearOf } from './homeIslandSteps';
import type { PlaceRole, PlayerNotes } from './playerNotes';
import { buildStep } from './playerSteps';
import type { PlayerStep } from './scriptedPlayer';
import { cottageSitesFor, isInCartReach, nearestFirst } from './siteFinding';

export function buildSmelterBesideHomeHarbour(notes: PlayerNotes): PlayerStep {
  return buildStep('build a smelter in the home harbour\'s cart reach, where the ore lands', {
    kind: 'smelter',
    island: (game) => game.homeIsland(),
    sitesBestFirst: (game, sites) => {
      const harbour = notes.get(game, 'homeHarbour');
      return nearestFirst(
        clearOf(notes, sites).filter((site) => isInCartReach(game, harbour, site)),
        harbour,
      );
    },
    remember: notes.remember('smelter'),
  });
}

export function buildCottageForSmelter(notes: PlayerNotes, role: PlaceRole): PlayerStep {
  return buildStep('build a cottage a short walk from the smelter and the harbour', {
    kind: 'cottage',
    island: (game) => game.homeIsland(),
    sitesBestFirst: (game, sites) => {
      const smelter = notes.get(game, 'smelter');
      const harbour = notes.get(game, 'homeHarbour');
      return cottageSitesFor(game, clearOf(notes, sites), smelter, harbour.tile);
    },
    remember: notes.remember(role),
  });
}
