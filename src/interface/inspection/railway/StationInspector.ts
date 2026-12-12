// The inspector for a station on the track: what waits on its platform,
// which trains call, what its carts serve (and whether a storehouse is in
// their reach, so goods brought by train go on to the stores), and a way to
// take it down. Tapping a station's tile opens it.

import { findStation, type RailwayStationId } from '../../../simulation';
import { stationPictureUrl } from '../../art';
import { element, iconImage, setTextIfChanged, setVisible } from '../../dom/elements';
import type { InterfaceContext } from '../../InterfaceContext';
import { buildingsServedByHub, storehousesServing } from '../../queries/cartService';
import { islandName } from '../../queries/islandOverview';
import { buildingName, joinAsSentence, stationName, trainName } from '../../queries/names';
import { railwayPanelTile } from '../../queries/railwayFigures';
import { confirmationText, stationText, trainText } from '../../text';
import { inspectorActions, inspectorSection, InspectorHeading, StatusLine, type Inspector } from '../Inspector';
import { StorageRows } from '../StorageRows';

/** A short list is enough to show what the carts reach; the count says the rest. */
const mostPlacesListed = 6;

export class StationInspector implements Inspector {
  readonly element: HTMLElement;
  readonly actions: HTMLElement;
  private readonly heading = new InspectorHeading(iconImage(stationPictureUrl, 'inspector-heading__image'));
  private readonly platform: StorageRows;
  private readonly service = new StatusLine();
  private readonly carts = element('p', 'inspector-text');
  private readonly served = element('p', 'inspector-footnote');
  private readonly storehouse = new StatusLine();

  constructor(
    private readonly context: InterfaceContext,
    private readonly stationId: RailwayStationId,
  ) {
    this.platform = new StorageRows(context.session.gameData, stationText.nothingWaiting);
    this.element = element(
      'div',
      'inspector station-inspector',
      this.heading.element,
      inspectorSection(stationText.platform, this.platform.element),
      inspectorSection(stationText.trainService, this.service.element),
      inspectorSection(stationText.carts, this.carts, this.served, this.storehouse.element),
    );
    this.element.dataset.testid = 'station-inspector';
    this.actions = inspectorActions([
      { label: trainText.railway, glyph: 'loop', style: 'plain', testId: 'open-railway', onPress: () => this.openRailway() },
      { label: stationText.removeStation, glyph: 'demolish', style: 'destructive', testId: 'remove-station', onPress: () => void this.confirmRemoval() },
    ]);
  }

  refresh(): boolean {
    const { state, gameData } = this.context.session;
    const found = findStation(state, this.stationId);
    if (found === null) {
      return false;
    }
    const { station, railway } = found;
    this.heading.set(stationName(state, station.id), stationText.subtitle(islandName(state, railway.islandId)));
    const capacity = gameData.railway.stationPlatformCapacityPerResource;
    this.platform.update(
      gameData.resourceKinds.filter((resource) => (station.storage[resource] ?? 0) > 0).map((resource) => ({ resource, amount: station.storage[resource] ?? 0, capacity })),
    );
    const calling = Object.values(railway.trains).filter((train) => !train.overrides.skippedStationIds.includes(station.id));
    if (calling.length > 0) {
      this.service.set(stationText.trainsCall(joinAsSentence(calling.map((train) => trainName(train.id)))));
    } else {
      this.service.set(stationText.noTrainCalls, 'warning');
    }
    const served = buildingsServedByHub(state, gameData, station.id);
    const range = gameData.roads.carts.rangeSeconds;
    setTextIfChanged(this.carts, served.length > 0 ? stationText.cartsServe(served.length, range) : stationText.cartsServeNothing(range));
    setVisible(this.served, served.length > 0);
    setTextIfChanged(
      this.served,
      served
        .slice(0, mostPlacesListed)
        .map((entry) => stationText.servedPlace(buildingName(state, gameData, entry.building.id), Math.round(entry.tripSeconds)))
        .join(' · '),
    );
    const reachesStores = storehousesServing(state, gameData, station.id).length > 0;
    this.storehouse.set(reachesStores ? stationText.storehouseInReach : stationText.noStorehouseInReach, reachesStores ? 'normal' : 'warning');
    return true;
  }

  private openRailway(): void {
    const { session } = this.context;
    const found = findStation(session.state, this.stationId);
    const tile = found === null ? null : railwayPanelTile(found.railway);
    if (tile !== null) {
      session.interaction.select({ kind: 'tile', tile });
    }
  }

  private async confirmRemoval(): Promise<void> {
    const confirmed = await this.context.modals.confirm({
      title: stationText.removeTitle,
      body: stationText.removeBody,
      confirmLabel: stationText.removeConfirm,
      cancelLabel: confirmationText.cancel,
      isDestructive: true,
    });
    if (confirmed) {
      this.context.session.submit({ kind: 'removeStation', stationId: this.stationId });
    }
  }
}
