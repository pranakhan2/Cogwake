// How a harbour's ships get their cargo: ships load only from the harbour
// itself, so it says what they load, whether trains keep it stocked through
// a station whose carts reach it, and which departures leave empty.

import type { GameData, VesselKind } from '../../game-data';
import type { Building, GameState } from '../../simulation';
import { element, setTextIfChanged } from '../dom/elements';
import { describeResources } from '../queries/affordability';
import { harbourSupplyOf } from '../queries/harbourSupply';
import { buildingNameWithIsland, joinAsSentence, listOfBuildingNames } from '../queries/names';
import { harbourText, inspectionLabels, vesselWords } from '../text';
import type { BuildingSection } from './buildingSections';
import { inspectorSection, StatusLine } from './Inspector';

/** For harbours and airship docks: ships load only from here, what they load, whether trains bring it, and empty departures. */
export class HarbourCargoSection implements BuildingSection {
  readonly element: HTMLElement;
  private readonly dock: string;
  private readonly loads = element('p', 'inspector-text');
  private readonly supply = new StatusLine();
  private readonly emptyDepartures = new StatusLine();

  constructor(
    private readonly data: GameData,
    vessel: VesselKind,
  ) {
    this.dock = vesselWords[vessel].dock;
    this.element = inspectorSection(
      inspectionLabels.shipCargo,
      element('p', 'inspector-footnote', harbourText.loadsOnlyFromHere(this.dock)),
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
      if (supply.supplyingStationIds.length > 0) {
        this.supply.set(harbourText.trainsSupply(this.dock, listOfBuildingNames(state, this.data, supply.supplyingStationIds.map((id) => ({ id })))), 'good');
      } else {
        // Without trains the harbour only has what producers nearby deliver; if that is nothing, the ship sails empty.
        const hasAnyShippedGoods = supply.shipped.some((resource) => (harbour.storage[resource] ?? 0) > 0);
        this.supply.set(harbourText.noTrainSupply(this.dock), hasAnyShippedGoods ? 'normal' : 'warning');
      }
    }
    const destinations = supply.emptyDepartureDestinationIds.map((id) => buildingNameWithIsland(state, this.data, id));
    this.emptyDepartures.element.hidden = destinations.length === 0;
    if (destinations.length > 0) {
      this.emptyDepartures.set(harbourText.leavesEmpty(joinAsSentence(destinations)), 'warning');
    }
  }
}
