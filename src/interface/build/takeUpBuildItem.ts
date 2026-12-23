// What choosing a card does. A building puts the map into placing mode; a
// drawing tool is handed to the map; "Train" opens the railway panel, where
// the player picks wagons and buys; "Sea route" and "Air route" start charting
// from this island's harbour or airship dock, or from another's if that is
// the island that can pay for the vessel (see routeDocks). Nothing here changes the game: the map and the panels
// send the commands. A card that cannot be used says why instead.

import type { InterfaceContext } from '../InterfaceContext';
import { describeAmounts } from '../queries/affordability';
import { viewedIslandId } from '../queries/islandOverview';
import { railwayOf, railwayPanelTile } from '../queries/railwayFigures';
import { buildMenuText } from '../text';
import type { BuildItemState } from './buildItemStates';
import { whereARouteSetsOut } from './routeDocks';

/** True when the item was taken up; false when the card only explained why it cannot be. */
export function takeUpBuildItem(context: InterfaceContext, itemState: BuildItemState): boolean {
  if (itemState.lockedNote !== null) {
    // The card itself shows which goal opens it.
    return false;
  }
  const refusal = itemState.unavailableNote ?? (itemState.missing.length > 0 ? buildMenuText.missing(describeAmounts(itemState.missing, context.session.gameData)) : null);
  if (refusal !== null) {
    context.toasts.show(refusal, 'refusal');
    return false;
  }
  const session = context.session;
  const interaction = session.interaction;
  const item = itemState.item;
  switch (item.kind) {
    case 'building':
      interaction.select(null);
      interaction.setMode({ kind: 'placingBuilding', buildingKind: item.buildingKind });
      return true;
    case 'transportTool':
      if (item.tool === 'buyTrain') {
        openRailwayPanel(context);
      } else {
        context.transport.use(item.tool);
      }
      return true;
    case 'seaRoute': {
      const dock = whereARouteSetsOut(session.state, session.gameData, viewedIslandId(session), item.vessel)?.dock ?? null;
      if (dock !== null) {
        interaction.select(null);
        interaction.setMode({ kind: 'chartingSeaRoute', fromHarbourId: dock.id });
      }
      return dock !== null;
    }
  }
}

function openRailwayPanel(context: InterfaceContext): void {
  const session = context.session;
  const railway = railwayOf(session.state, viewedIslandId(session));
  const tile = railway === null ? null : railwayPanelTile(railway);
  if (tile !== null) {
    session.interaction.select({ kind: 'tile', tile });
  }
}
