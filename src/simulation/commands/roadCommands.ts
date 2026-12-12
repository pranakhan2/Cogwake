// The layRoad, removeRoad and cancelWorks commands.
//
// A drawn road is planned on the ground as it is (see works/worksPreviews),
// paid for at once and opened as works that builders lay step by step from
// the end nearest the existing roads; bridges are built whole within a
// step. Removing road takes up finished road at once (a bridge goes whole)
// and refunds part of its cost into the storehouses of its island.
// Cancelling works of any kind refunds every step not yet built in full.

import type { GameData } from '../../game-data';
import { storeOnIsland, takeFromIslandStorage } from '../economy/islandStorage';
import { addAmounts } from '../economy/resourceAmounts';
import type { GameState } from '../GameState';
import { removeRoad } from '../roads/roadRemoval';
import { previewRoad } from '../works/worksPreviews';
import { cancelWorks, openWorks } from '../works/worksSystem';
import {
  type CancelWorksCommand,
  type CommandResult,
  type LayRoadCommand,
  type RemoveRoadCommand,
  refused,
  refusedWith,
  succeeded,
} from './commandTypes';

export function layRoadCommand(state: GameState, data: GameData, command: LayRoadCommand): CommandResult {
  const { plan, steps, waitsForWorksIds } = previewRoad(state, data, command.drawnTiles);
  const firstRefusal = plan.refusals[0];
  if (firstRefusal !== undefined) {
    return refusedWith(
      firstRefusal.reason === 'cannotAfford'
        ? { reason: 'cannotAfford', missingResources: firstRefusal.missingResources }
        : { reason: 'roadNotBuildable', roadRefusal: firstRefusal },
    );
  }
  const islandId = plan.islandId;
  if (!plan.isBuildable || steps.length === 0 || islandId === null) {
    return refusedWith({ reason: 'roadNotBuildable', roadRefusal: { reason: 'nothingNew' } });
  }
  takeFromIslandStorage(state, data, islandId, steps.reduce((total, step) => addAmounts(total, step.cost), {}));
  return succeeded(openWorks(state, 'road', islandId, steps, waitsForWorksIds));
}

export function removeRoadCommand(state: GameState, data: GameData, command: RemoveRoadCommand): CommandResult {
  const result = removeRoad(state.roads, state.railways, command.drawnTiles, data.roads);
  if (!result.removed) {
    return refused('noRoadHere');
  }
  const islandId = result.tiles[0]?.islandId;
  if (islandId !== undefined) {
    storeOnIsland(state, data, islandId, result.refund);
  }
  return succeeded();
}

export function cancelWorksCommand(state: GameState, data: GameData, command: CancelWorksCommand): CommandResult {
  const works = state.works[command.worksId];
  if (works === undefined) {
    return refused('worksNotFound');
  }
  cancelWorks(state, data, works);
  return succeeded();
}
