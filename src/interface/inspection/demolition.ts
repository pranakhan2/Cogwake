// Asking before a building is demolished: the inspector's Demolish button and
// the goal card's "move it somewhere better" advice share the same question.

import type { BuildingId } from '../../simulation';
import type { GameSession } from '../../session';
import type { ModalLayer } from '../parts/ModalLayer';
import { confirmationText } from '../text';

export async function confirmDemolition(session: GameSession, modals: ModalLayer, buildingId: BuildingId): Promise<void> {
  const building = session.state.buildings[buildingId];
  if (building === undefined) {
    return;
  }
  const confirmed = await modals.confirm({
    title: confirmationText.demolishTitle(session.gameData.buildings[building.kind].displayName),
    body: confirmationText.demolishBody,
    confirmLabel: confirmationText.demolishConfirm,
    cancelLabel: confirmationText.cancel,
    isDestructive: true,
  });
  if (confirmed) {
    session.submit({ kind: 'demolishBuilding', buildingId });
  }
}
