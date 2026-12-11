// A cottage's residents: how many, whether they are fed (and how much
// slower they work when not), where their food comes from, and whether the
// cottage counts toward a housed-and-fed milestone. Spare beds say whether
// settlers are coming to fill them, or what keeps them away.

import type { GameData } from '../../game-data';
import { currentMilestone, secondsBetweenSettlersOn, whatHoldsSettlersBack, type Building, type GameState } from '../../simulation';
import { element, setTextIfChanged } from '../dom/elements';
import { foodSourcesInReach } from '../queries/foodSupply';
import { listOfBuildingNames } from '../queries/names';
import { foodText, inspectionLabels, milestoneWords, populationText, workSpeedWords } from '../text';
import type { BuildingSection } from './buildingSections';
import { inspectorSection, StatusLine } from './Inspector';

export class ResidentsSection implements BuildingSection {
  readonly element: HTMLElement;
  private readonly count = element('p', 'inspector-text');
  private readonly fedStatus = new StatusLine();
  private readonly source = new StatusLine();
  private readonly milestoneNote = element('p', 'inspector-footnote');

  constructor(private readonly data: GameData) {
    this.element = inspectorSection(
      inspectionLabels.residents,
      this.count,
      this.fedStatus.element,
      this.source.element,
      this.milestoneNote,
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
      this.fedStatus.set(foodText.fed, 'good');
    } else {
      this.fedStatus.set(foodText.hungry(workSpeedWords(this.data.workers.hungryWorkSpeedFactor)), 'warning');
    }
    this.updateFoodSource(building, state, housing.residentsAreFed);
    this.updateMilestoneNote(state);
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
    const sources = foodSourcesInReach(state, this.data, cottage);
    if (sources.length === 0) {
      this.source.set(foodText.noSourceInReach(this.data.workers.walkingRangeTiles), 'warning');
      return;
    }
    const stocked = sources.filter((source) => (source.storage.food ?? 0) > 0);
    if (stocked.length > 0) {
      this.source.set(foodText.sources(listOfBuildingNames(state, this.data, stocked)));
    } else {
      this.source.set(foodText.sourcesEmpty(listOfBuildingNames(state, this.data, sources)), isFed ? 'normal' : 'warning');
    }
  }

  private updateMilestoneNote(state: GameState): void {
    const milestone = currentMilestone(state, this.data);
    const isMealsMilestone = milestone?.condition.kind === 'mealsEatenInCottages';
    this.milestoneNote.hidden = !isMealsMilestone;
    if (milestone !== null && isMealsMilestone) {
      setTextIfChanged(this.milestoneNote, foodText.countsTowardMilestone(milestoneWords[milestone.id].title));
    }
  }
}
