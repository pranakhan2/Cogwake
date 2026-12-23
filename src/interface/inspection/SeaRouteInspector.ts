// The inspector for a sea or air route: where its ship is, what is in the hold,
// the cargo manifest for each direction, and removing the route.

import type { GameData, VesselKind } from '../../game-data';
import { vesselKindOf, type SeaRoute, type SeaRouteId } from '../../simulation';
import { element, setTextIfChanged } from '../dom/elements';
import { glyph } from '../dom/glyphs';
import type { InterfaceContext } from '../InterfaceContext';
import { amountsAsList } from '../queries/affordability';
import { buildingNameWithIsland } from '../queries/names';
import { confirmationText, harbourText, inspectionLabels, vesselWords } from '../text';
import { inspectorActions, inspectorSection, InspectorHeading, StatusLine, type Inspector } from './Inspector';
import { ManifestEditor } from './ManifestEditor';
import { StorageRows, type StorageRow } from './StorageRows';

export class SeaRouteInspector implements Inspector {
  readonly element: HTMLElement;
  readonly actions: HTMLElement;
  private readonly heading: InspectorHeading;
  private readonly vessel: VesselKind;
  private readonly hold: StorageRows;
  private readonly holdTotal = element('p', 'inspector-footnote');
  private readonly manifest: ManifestEditor;
  private readonly emptyWarning = new StatusLine();

  constructor(
    private readonly context: InterfaceContext,
    private readonly seaRouteId: SeaRouteId,
  ) {
    const session = context.session;
    const route = session.state.seaRoutes[seaRouteId];
    this.vessel = route === undefined ? 'steamship' : vesselKindOf(session.state, session.gameData, route);
    this.heading = new InspectorHeading(glyph(this.vessel === 'airship' ? 'airship' : 'anchor'));
    this.hold = new StorageRows(session.gameData, inspectionLabels.noCargo);
    this.manifest = new ManifestEditor(session, seaRouteId);
    this.element = element(
      'div',
      'inspector sea-route-inspector',
      this.heading.element,
      inspectorSection(
        inspectionLabels.manifest,
        element('p', 'inspector-footnote', harbourText.manifestHelp(vesselWords[this.vessel].dock)),
        this.emptyWarning.element,
        this.manifest.element,
      ),
      inspectorSection(inspectionLabels.cargoAboard, this.hold.element, this.holdTotal),
    );
    this.actions = inspectorActions([
      {
        label: inspectionLabels.removeSeaRoute,
        glyph: 'demolish',
        style: 'destructive',
        testId: 'remove-sea-route',
        onPress: () => void this.confirmRemoval(),
      },
    ]);
  }

  refresh(): boolean {
    const { state, gameData } = this.context.session;
    const route = state.seaRoutes[this.seaRouteId];
    if (route === undefined) {
      return false;
    }
    const ship = route.ship;
    const destinationId = ship.travelDirection === 'outbound' ? route.destinationHarbourId : route.originHarbourId;
    const status =
      ship.dockedAt === null
        ? vesselWords[this.vessel].underWayTo(buildingNameWithIsland(state, gameData, destinationId))
        : inspectionLabels.shipStatusDocked(buildingNameWithIsland(state, gameData, ship.dockedAt.harbourId));
    this.heading.set(vesselWords[this.vessel].routeTitle, status);
    this.hold.update(holdRows(route, gameData));
    const holdUnits = amountsAsList(ship.cargo, gameData).reduce((total, entry) => total + entry.amount, 0);
    setTextIfChanged(this.holdTotal, inspectionLabels.holdLoad(holdUnits, gameData.vehicles[this.vessel].cargoCapacityUnits));
    this.manifest.update(route);
    this.updateEmptyWarning(route);
    return true;
  }

  /** A ship with nothing chosen sails empty; say so until the player picks its cargo. */
  private updateEmptyWarning(route: SeaRoute): void {
    const { state, gameData } = this.context.session;
    const emptyFrom = [
      route.manifests.outbound.length === 0 ? route.originHarbourId : null,
      route.manifests.return.length === 0 ? route.destinationHarbourId : null,
    ].filter((harbourId): harbourId is string => harbourId !== null);
    this.emptyWarning.element.hidden = emptyFrom.length === 0;
    if (emptyFrom.length === 2) {
      this.emptyWarning.set(harbourText.chooseCargoNow, 'warning');
    } else if (emptyFrom.length === 1) {
      this.emptyWarning.set(harbourText.sailsEmpty(buildingNameWithIsland(state, gameData, emptyFrom[0] ?? '')), 'warning');
    }
  }

  private async confirmRemoval(): Promise<void> {
    const { session, modals } = this.context;
    const confirmed = await modals.confirm({
      title: vesselWords[this.vessel].removeTitle,
      body: vesselWords[this.vessel].removeBody,
      confirmLabel: confirmationText.removeSeaRouteConfirm,
      cancelLabel: confirmationText.cancel,
      isDestructive: true,
    });
    if (confirmed) {
      session.submit({ kind: 'removeSeaRoute', seaRouteId: this.seaRouteId });
    }
  }
}

function holdRows(route: SeaRoute, data: GameData): StorageRow[] {
  return amountsAsList(route.ship.cargo, data).map(({ resource, amount }) => ({ resource, amount, capacity: null }));
}
