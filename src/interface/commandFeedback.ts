// What the player hears back after a command: a toast for every refusal and
// for most successes, and the change of mode and selection that follows a
// finished action (a placed building ends placing mode, a new train or sea
// route is selected so its wagons or cargo can be chosen straight away).

import type { VesselKind } from '../game-data';
import { berthOf, type BuildingId, type Command, type CommandResult, type Refusal } from '../simulation';
import { refusalWords } from './feedback/refusalWords';
import type { InterfaceContext } from './InterfaceContext';
import { successText, vesselWords } from './text';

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
  return refusalWords(refusal, context.session.gameData);
}

function successMessage(context: InterfaceContext, command: Command): string | null {
  switch (command.kind) {
    case 'placeBuilding':
      return successText.built(context.session.gameData.buildings[command.buildingKind].displayName);
    case 'rebuildBuilding':
      return successText.rebuilding;
    case 'demolishBuilding':
      return successText.demolished;
    case 'layStretch':
      // Drawn on the map, the drawing tool's Undo chip says so instead.
      return context.transport.activeTool === null ? successText.trackStaked : null;
    case 'removeTrack':
      return successText.trackRemoved;
    case 'placeStation':
      return successText.stationStaked;
    case 'removeStation':
      return successText.stationRemoved;
    case 'buyTrain':
      return successText.trainBought;
    case 'fitSteelLocomotive':
      return successText.steelLocomotiveFitted;
    case 'removeTrain':
      return successText.trainRemoved;
    case 'layRoad':
      return context.transport.activeTool === null ? successText.roadStaked : null;
    case 'removeRoad':
      return successText.roadRemoved;
    case 'cancelWorks':
      return successText.worksCancelled;
    case 'createSeaRoute':
      return vesselWords[vesselSailingFrom(context, command.originHarbourId)].opened;
    case 'removeSeaRoute':
      return successText.seaRouteRemoved;
    case 'setTrainWagons':
    case 'setSeaRouteManifest':
      // The panel's own controls show the change.
      return null;
  }
}

function vesselSailingFrom({ session }: InterfaceContext, dockId: BuildingId): VesselKind {
  return berthOf(session.gameData, session.state.buildings[dockId]) ?? 'steamship';
}

function followUpAfterSuccess(context: InterfaceContext, command: Command, result: CommandResult): void {
  const interaction = context.session.interaction;
  const createdId = result.succeeded ? result.createdId : null;
  switch (command.kind) {
    case 'placeBuilding':
      interaction.returnToBrowsing();
      return;
    case 'buyTrain':
      if (createdId !== null) {
        interaction.select({ kind: 'train', trainId: createdId });
      }
      return;
    case 'createSeaRoute':
      interaction.returnToBrowsing();
      if (createdId !== null) {
        interaction.select({ kind: 'ship', seaRouteId: createdId });
      }
      return;
    case 'demolishBuilding':
    case 'removeStation':
    case 'removeTrain':
    case 'removeSeaRoute':
    case 'cancelWorks':
      interaction.select(null);
      return;
    case 'rebuildBuilding':
    case 'layStretch':
    case 'removeTrack':
    case 'placeStation':
    case 'layRoad':
    case 'removeRoad':
    case 'setTrainWagons':
    case 'fitSteelLocomotive':
    case 'setSeaRouteManifest':
      return;
  }
}
