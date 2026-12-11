// A cottage's residents: how many, whether they are fed (and how much
// slower they work when not), where their food comes from, and whether the
// cottage counts toward a housed-and-fed milestone.

import type { GameData } from '../../game-data';
import { currentMilestone, type Building, type GameState } from '../../simulation';
import { element, setTextIfChanged } from '../dom/elements';
import { foodSourcesInReach } from '../queries/foodSupply';
import { listOfBuildingNames } from '../queries/names';
import { foodText, inspectionLabels, milestoneWords, workSpeedWords } from '../text';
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
    setTextIfChanged(this.count, inspectionLabels.residentCount(housing.residentWorkerIds.length));
    if (housing.residentsAreFed) {
      this.fedStatus.set(foodText.fed, 'good');
    } else {
      this.fedStatus.set(foodText.hungry(workSpeedWords(this.data.workers.hungryWorkSpeedFactor)), 'warning');
    }
    this.updateFoodSource(building, state, housing.residentsAreFed);
    this.updateMilestoneNote(state);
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
