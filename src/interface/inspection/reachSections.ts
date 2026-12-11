// Sections about what a building reaches and what reaches it: a producer's
// collectors, a storehouse's or station's catchment, why goods sit on a
// station platform, and how a harbour's ships get their cargo.

import type { GameData, ResourceKind } from '../../game-data';
import { consumersServedBy, trainLinesStoppingAt, type Building, type GameState } from '../../simulation';
import { element, setTextIfChanged } from '../dom/elements';
import { describeResources } from '../queries/affordability';
import { buildingsWithinCatchmentOf, collectorsOf } from '../queries/catchment';
import { harbourSupplyOf } from '../queries/harbourSupply';
import { buildingNameWithIsland, joinAsSentence, listOfBuildingNames } from '../queries/names';
import { collectionText, harbourText, inspectionLabels } from '../text';
import type { BuildingSection } from './buildingSections';
import { inspectorSection, StatusLine } from './Inspector';

/**
 * For stations, depots and harbours: how many buildings they reach (and for
 * a station with no line, that it collects nothing). For producers: what
 * collects from them, since output waits until something does.
 */
export class CatchmentSection implements BuildingSection {
  readonly element: HTMLElement;
  private readonly status = new StatusLine();

  constructor(private readonly data: GameData) {
    this.element = inspectorSection(inspectionLabels.catchment, this.status.element);
  }

  update(building: Building, state: GameState): void {
    const radius = this.data.buildings[building.kind].catchmentRadiusTiles;
    if (radius === null) {
      this.describeCollectors(building, state);
      return;
    }
    const servedCount = buildingsWithinCatchmentOf(state, this.data, building).length;
    if (building.kind !== 'station') {
      this.status.set(inspectionLabels.servesBuildings(radius, servedCount));
    } else if (trainLinesStoppingAt(state, building.id).length === 0) {
      this.status.set(collectionText.stationWithoutLine, 'warning');
    } else {
      this.status.set(collectionText.stationCollects(radius, servedCount));
    }
  }

  private describeCollectors(producer: Building, state: GameState): void {
    const collectors = collectorsOf(state, this.data, producer);
    if (collectors.length > 0) {
      this.status.set(inspectionLabels.servedBy(listOfBuildingNames(state, this.data, collectors)));
      return;
    }
    const storehouseReach = this.data.buildings.depot.catchmentRadiusTiles ?? 0;
    this.status.set(collectionText.nothingCollects(storehouseReach), 'warning');
  }
}

/** Under a station's platform storage: which goods are held there on purpose. */
export class PlatformNote implements BuildingSection {
  readonly element = element('div', 'platform-note');
  private readonly heldOnPurpose = element('p', 'inspector-footnote');
  private readonly awaitingTrain = element('p', 'inspector-footnote', collectionText.platformAwaitingTrain);

  constructor(private readonly data: GameData) {
    this.element.append(this.heldOnPurpose, this.awaitingTrain);
  }

  update(station: Building, state: GameState): void {
    const held = this.data.resourceKinds.filter((resource) => (station.storage[resource] ?? 0) > 0);
    const forNearbyUse = held.filter((resource) => this.hasConsumersNearby(state, station, resource));
    this.heldOnPurpose.hidden = forNearbyUse.length === 0;
    this.awaitingTrain.hidden = forNearbyUse.length === held.length;
    if (forNearbyUse.length > 0) {
      setTextIfChanged(this.heldOnPurpose, collectionText.platformHeldOnPurpose(describeResources(forNearbyUse, this.data)));
    }
  }

  private hasConsumersNearby(state: GameState, station: Building, resource: ResourceKind): boolean {
    return consumersServedBy(state, this.data, station, resource).length > 0;
  }
}

/** For harbours: ships load only from here, what they load, whether trains bring it, and empty departures. */
export class HarbourCargoSection implements BuildingSection {
  readonly element: HTMLElement;
  private readonly loads = element('p', 'inspector-text');
  private readonly supply = new StatusLine();
  private readonly emptyDepartures = new StatusLine();

  constructor(private readonly data: GameData) {
    this.element = inspectorSection(
      inspectionLabels.shipCargo,
      element('p', 'inspector-footnote', harbourText.loadsOnlyFromHere),
      this.loads,
      this.supply.element,
      this.emptyDepartures.element,
    );
  }

  update(harbour: Building, state: GameState): void {
    const supply = harbourSupplyOf(state, this.data, harbour);
    const hasShippedGoods = supply.shipped.length > 0;
    this.loads.hidden = !hasShippedGoods;
    this.supply.element.hidden = !hasShippedGoods;
    if (hasShippedGoods) {
      setTextIfChanged(this.loads, harbourText.shipsLoadHere(describeResources(supply.shipped, this.data)));
      if (supply.supplyingStations.length > 0) {
        this.supply.set(harbourText.trainsSupply(listOfBuildingNames(state, this.data, supply.supplyingStations)), 'good');
      } else {
        // Without trains the harbour only has what producers nearby deliver; if that is nothing, the ship sails empty.
        const hasAnyShippedGoods = supply.shipped.some((resource) => (harbour.storage[resource] ?? 0) > 0);
        this.supply.set(harbourText.noTrainSupply, hasAnyShippedGoods ? 'normal' : 'warning');
      }
    }
    const destinations = supply.emptyDepartureDestinationIds.map((id) => buildingNameWithIsland(state, this.data, id));
    this.emptyDepartures.element.hidden = destinations.length === 0;
    if (destinations.length > 0) {
      this.emptyDepartures.set(harbourText.leavesEmpty(joinAsSentence(destinations)), 'warning');
    }
  }
}
