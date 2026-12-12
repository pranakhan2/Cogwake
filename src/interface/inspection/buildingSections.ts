// The sections a building's inspector is assembled from. Each shows one
// aspect of a building and appears only on the kinds it applies to. This
// file holds production, workforce and transport links; residents, reach
// and harbour cargo live in their own files.

import type { GameData, ResourceAmounts } from '../../game-data';
import { harvestPaceOf, workersOnSite, type Building, type GameState } from '../../simulation';
import { element, setAttributeIfChanged, setFraction, setTextIfChanged } from '../dom/elements';
import { amountsAsList } from '../queries/affordability';
import { inspectionLabels, staffingText, stallExplanations, workSpeedWords } from '../text';
import { inspectorSection, StatusLine } from './Inspector';
import { explainEmptyPosts, explainFullStore } from './problemExplanations';

export interface BuildingSection {
  readonly element: HTMLElement;
  update(building: Building, state: GameState): void;
}

/** Production progress, the recipe and, when stalled, why, in plain words. */
export class ProductionSection implements BuildingSection {
  readonly element: HTMLElement;
  private readonly status = new StatusLine();
  private readonly cycleBar = element('div', 'progress-bar', element('span', 'progress-bar__fill'));
  private readonly cycles = element('p', 'inspector-footnote');

  constructor(
    private readonly data: GameData,
    building: Building,
  ) {
    const recipe = data.buildings[building.kind].production;
    const recipeLine = element('p', 'recipe-line', recipe === null ? '' : this.describeRecipe(recipe.inputs, recipe.outputs));
    this.element = inspectorSection(inspectionLabels.production, this.status.element, this.cycleBar, recipeLine, this.cycles);
  }

  update(building: Building, state: GameState): void {
    const production = building.production;
    const recipe = this.data.buildings[building.kind].production;
    if (production === null || recipe === null) {
      return;
    }
    const landPace = harvestPaceOf(state, building);
    if (production.stall === null && landPace < 1) {
      // Working, but only as fast as the land in reach allows (see the land section).
      this.status.set(inspectionLabels.producingAtLandPace(workSpeedWords(landPace)), 'normal');
    } else if (production.stall === null) {
      this.status.set(inspectionLabels.producing, 'good');
    } else if (production.stall === 'noWorkersOnSite' && building.assignedWorkerIds.length > 0) {
      // Assigned workers resting or travelling is part of every shift, not a fault.
      this.status.set(staffingText.workersAway, 'normal');
    } else if (production.stall === 'noWorkersOnSite') {
      // With nobody assigned, why the posts are empty is the whole story, so it goes first.
      const explanation = explainEmptyPosts(state, this.data, building);
      this.status.set(explanation?.text ?? stallExplanations.noWorkersOnSite, 'warning');
    } else if (production.stall === 'outputStorageFull') {
      this.status.set(explainFullStore(state, this.data, building), 'warning');
    } else {
      this.status.set(stallExplanations[production.stall], 'warning');
    }
    setFraction(this.cycleBar, production.progressSeconds / recipe.cycleSeconds);
    setTextIfChanged(this.cycles, inspectionLabels.cyclesCompleted(production.completedCycles));
  }

  private describeRecipe(inputs: ResourceAmounts, outputs: ResourceAmounts): string {
    const describe = (amounts: ResourceAmounts) =>
      amountsAsList(amounts, this.data)
        .map(({ resource, amount }) => `${amount} ${this.data.resources[resource].displayName.toLowerCase()}`)
        .join(' + ');
    return inspectionLabels.recipe(describe(inputs), describe(outputs));
  }
}

/**
 * The building's worker posts: who is at work, who has the job but is
 * resting or travelling, which posts are empty and, if some workers have
 * the job but posts are still empty, why. (With nobody assigned, the
 * production section already says why.)
 */
export class WorkforceSection implements BuildingSection {
  readonly element: HTMLElement;
  private readonly pips = element('div', 'worker-pips');
  private readonly summary = element('p', 'inspector-footnote');
  private readonly vacancy = new StatusLine();

  constructor(private readonly data: GameData) {
    this.element = inspectorSection(inspectionLabels.workers, this.pips, this.summary, this.vacancy.element);
  }

  update(building: Building, state: GameState): void {
    const posts = this.data.buildings[building.kind].workerPosts;
    const present = workersOnSite(state, building).length;
    const assigned = building.assignedWorkerIds.length;
    setTextIfChanged(this.summary, staffingText.pipsLegend(present, assigned - present, posts - assigned));
    this.updatePips(posts, present, assigned);
    const explanation = assigned > 0 ? explainEmptyPosts(state, this.data, building) : null;
    this.vacancy.element.hidden = explanation === null;
    if (explanation !== null) {
      this.vacancy.set(explanation.text, explanation.tone);
    }
  }

  private updatePips(posts: number, present: number, assigned: number): void {
    const pipStates = Array.from({ length: posts }, (_, post) =>
      post < present ? 'present' : post < assigned ? 'away' : 'vacant',
    );
    const key = pipStates.join(',');
    if (this.pips.dataset.key !== key) {
      this.pips.dataset.key = key;
      this.pips.replaceChildren(...pipStates.map((pipState) => element('span', `worker-pip is-${pipState}`)));
    }
  }
}

/** Lines or routes calling at a station or harbour; tapping one inspects it. */
export class TransportLinksSection implements BuildingSection {
  readonly element: HTMLElement;
  private readonly list = element('div', 'link-list');

  constructor(
    label: string,
    private readonly emptyText: string,
    private readonly linksOf: (building: Building, state: GameState) => readonly TransportLink[],
  ) {
    this.element = inspectorSection(label, this.list);
  }

  update(building: Building, state: GameState): void {
    const links = this.linksOf(building, state);
    const key = links.map((link) => `${link.id}:${link.label}`).join('|');
    if (this.list.dataset.key === key) {
      return;
    }
    this.list.dataset.key = key;
    if (links.length === 0) {
      this.list.replaceChildren(element('p', 'inspector-footnote', this.emptyText));
      return;
    }
    this.list.replaceChildren(
      ...links.map((link) => {
        const linkButton = element('button', 'link-button', link.label);
        linkButton.type = 'button';
        setAttributeIfChanged(linkButton, 'data-link-id', link.id);
        linkButton.addEventListener('click', (event) => {
          event.stopPropagation();
          link.inspect();
        });
        return linkButton;
      }),
    );
  }
}

export interface TransportLink {
  readonly id: string;
  readonly label: string;
  readonly inspect: () => void;
}
