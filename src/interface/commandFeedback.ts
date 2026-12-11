// What the player hears back after a command: a toast for every refusal and
// for most successes, and the change of mode and selection that follows a
// finished action (a placed building ends placing mode, a new sea route is
// selected so its manifest can be chosen straight away).

import type { Command, CommandResult, Refusal } from '../simulation';
import type { InterfaceContext } from './InterfaceContext';
import { amountsAsList, describeAmounts } from './queries/affordability';
import { buildMenuText, refusalMessages, successText } from './text';

export function listenForCommandOutcomes(context: InterfaceContext): void {
  const { session, toasts } = context;
  session.commandRefused.add(({ refusal }) => toasts.show(refusalMessage(context, refusal), 'refusal'));
  session.commandSucceeded.add(({ command, result }) => {
    const message = successMessage(context, command);
    if (message !== null) {
      toasts.show(message, 'success');
    }
    followUpAfterSuccess(context, command, result);
  });
}

export function refusalMessage(context: InterfaceContext, refusal: Refusal): string {
  if (refusal.reason === 'cannotAfford') {
    const missing = amountsAsList(refusal.missingResources, context.session.gameData);
    return missing.length === 0 ? refusalMessages.cannotAfford : buildMenuText.missing(describeAmounts(missing, context.session.gameData));
  }
  return refusalMessages[refusal.reason];
}

function successMessage(context: InterfaceContext, command: Command): string | null {
  switch (command.kind) {
    case 'placeBuilding':
      return successText.built(context.session.gameData.buildings[command.buildingKind].displayName);
    case 'demolishBuilding':
      return successText.demolished;
    case 'connectStations':
      return successText.trainLineLaid;
    case 'removeTrainLine':
      return successText.trainLineRemoved;
    case 'createSeaRoute':
      return successText.seaRouteOpened;
    case 'removeSeaRoute':
      return successText.seaRouteRemoved;
    case 'setSeaRouteManifest':
      // The toggles themselves show the change.
      return null;
  }
}

function followUpAfterSuccess(context: InterfaceContext, command: Command, result: CommandResult): void {
  const interaction = context.session.interaction;
  const createdId = result.succeeded ? result.createdId : null;
  switch (command.kind) {
    case 'placeBuilding':
      interaction.returnToBrowsing();
      return;
    case 'connectStations':
      interaction.returnToBrowsing();
      if (createdId !== null) {
        interaction.select({ kind: 'train', trainLineId: createdId });
      }
      return;
    case 'createSeaRoute':
      interaction.returnToBrowsing();
      if (createdId !== null) {
        interaction.select({ kind: 'ship', seaRouteId: createdId });
      }
      return;
    case 'demolishBuilding':
    case 'removeTrainLine':
    case 'removeSeaRoute':
      interaction.select(null);
      return;
    case 'setSeaRouteManifest':
      return;
  }
}
