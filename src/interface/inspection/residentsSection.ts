// A cottage's residents: how many, whether they are fed (and how much
// slower they work when not), and where their food comes from. Spare beds
// say whether settlers are coming to fill them, or what keeps them away.

import type { GameData } from '../../game-data';
import { foodHeldIn, holdsVariedFood, secondsBetweenSettlersOn, whatHoldsSettlersBack, workHurryAt, type Building, type GameState } from '../../simulation';
import { element, setTextIfChanged } from '../dom/elements';
import { foodSourcesWithinWalk } from '../queries/foodSupply';
import { listOfBuildingNames } from '../queries/names';
import { clockText, foodText, inspectionLabels, percentOf, populationText, workSpeedWords } from '../text';
import type { BuildingSection } from './buildingSections';
import { inspectorSection, StatusLine } from './Inspector';

export class ResidentsSection implements BuildingSection {
  readonly element: HTMLElement;
  private readonly count = element('p', 'inspector-text');
  private readonly fedStatus = new StatusLine();
  private readonly source = new StatusLine();
  private readonly clock = new StatusLine();

  constructor(private readonly data: GameData) {
    this.element = inspectorSection(
      inspectionLabels.residents,
      this.count,
      this.fedStatus.element,
      this.source.element,
      this.clock.element,
    );
  }

  update(building: Building, state: GameState): void {
    const housing = building.housing;
    if (housing === null) {
      return;
    }
    const residents = housing.residentWorkerIds.length;
    const spareBeds = (this.data.buildings[building.kind].housing?.residentCount ?? 0) - residents;
    const countWords = inspectionLabels.residentCount(residents);
    setTextIfChanged(this.count, spareBeds > 0 ? `${countWords} · ${populationText.spareBeds(spareBeds)}` : countWords);
    if (residents === 0) {
      this.fedStatus.set(this.settlerWords(building, state));
    } else if (housing.residentsAreFed) {
      this.fedStatus.set(holdsVariedFood(building.storage, this.data) ? foodText.fedVaried : foodText.fed, 'good');
    } else {
      this.fedStatus.set(foodText.hungry(workSpeedWords(this.data.workers.hungryWorkSpeedFactor)), 'warning');
    }
    this.updateFoodSource(building, state, housing.residentsAreFed);
    const hurry = workHurryAt(state, this.data, building);
    this.clock.element.hidden = hurry === 0;
    this.clock.set(clockText.hearsTheClock(percentOf(hurry)), 'good');
  }

  /** For a cottage nobody lives in yet: settlers on their way, or what keeps them off. */
  private settlerWords(cottage: Building, state: GameState): string {
    const holdUp = whatHoldsSettlersBack(state, this.data, cottage.islandId);
    if (holdUp === null) {
      return populationText.settlersComing(Math.round(secondsBetweenSettlersOn(state, this.data, cottage.islandId)));
    }
    return populationText.holdUpWords[holdUp];
  }

  private updateFoodSource(cottage: Building, state: GameState, isFed: boolean): void {
    const sources = foodSourcesWithinWalk(state, this.data, cottage);
    if (sources.length === 0) {
      this.source.set(foodText.noSourceInReach(this.data.roads.walkingRangeSeconds), 'warning');
      return;
    }
    const stocked = sources.filter((source) => foodHeldIn(source.storage, this.data) > 0);
    if (stocked.length > 0) {
      this.source.set(foodText.sources(listOfBuildingNames(state, this.data, stocked)));
    } else {
      this.source.set(foodText.sourcesEmpty(listOfBuildingNames(state, this.data, sources)), isFed ? 'normal' : 'warning');
    }
  }
}
