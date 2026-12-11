// The sections a building's inspector is assembled from. Each shows one
// aspect of a building and appears only on the kinds it applies to.

import type { GameData, ResourceAmounts } from '../../game-data';
import { trainLinesStoppingAt, type Building, type GameState } from '../../simulation';
import { element, setAttributeIfChanged, setFraction, setTextIfChanged } from '../dom/elements';
import { amountsAsList } from '../queries/affordability';
import { buildingsServing, buildingsWithinCatchmentOf } from '../queries/catchment';
import { buildingName } from '../queries/names';
import { inspectionLabels, stallExplanations, workersAwayExplanation } from '../text';
import { inspectorSection, StatusLine } from './Inspector';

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

  update(building: Building): void {
    const production = building.production;
    const recipe = this.data.buildings[building.kind].production;
    if (production === null || recipe === null) {
      return;
    }
    if (production.stall === null) {
      this.status.set(inspectionLabels.producing, 'good');
    } else if (production.stall === 'noWorkersOnSite' && building.assignedWorkerIds.length > 0) {
      this.status.set(workersAwayExplanation, 'normal');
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

/** How many of the building's worker posts are filled by workers on site right now. */
export class WorkforceSection implements BuildingSection {
  readonly element: HTMLElement;
  private readonly pips = element('div', 'worker-pips');
  private readonly summary = element('p', 'inspector-footnote');

  constructor(private readonly data: GameData) {
    this.element = inspectorSection(inspectionLabels.workers, this.pips, this.summary);
  }

  update(building: Building, state: GameState): void {
    const posts = this.data.buildings[building.kind].workerPosts;
    const present = building.assignedWorkerIds.filter(
      (workerId) => state.workers[workerId]?.activity.kind === 'atWork',
    ).length;
    const assigned = building.assignedWorkerIds.length;
    setTextIfChanged(this.summary, inspectionLabels.workersOnSite(present, posts, assigned));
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

/** A cottage's residents and whether they are fed. */
export class ResidentsSection implements BuildingSection {
  readonly element: HTMLElement;
  private readonly count = element('p', 'inspector-text');
  private readonly status = new StatusLine();
  private readonly help = element('p', 'inspector-footnote', inspectionLabels.hungryHelp);

  constructor() {
    this.element = inspectorSection(inspectionLabels.residents, this.count, this.status.element, this.help);
  }

  update(building: Building): void {
    const housing = building.housing;
    if (housing === null) {
      return;
    }
    setTextIfChanged(this.count, inspectionLabels.residentCount(housing.residentWorkerIds.length));
    if (housing.residentsAreFed) {
      this.status.set(inspectionLabels.fed, 'good');
    } else {
      this.status.set(inspectionLabels.hungry, 'warning');
    }
    this.help.hidden = housing.residentsAreFed;
  }
}

/**
 * For stations, depots and harbours: how many buildings they reach. For
 * producers: which of those collect from them, since output waits until something does.
 */
export class CatchmentSection implements BuildingSection {
  readonly element: HTMLElement;
  private readonly status = new StatusLine();

  constructor(private readonly data: GameData) {
    this.element = inspectorSection(inspectionLabels.catchment, this.status.element);
  }

  update(building: Building, state: GameState): void {
    const radius = this.data.buildings[building.kind].catchmentRadiusTiles;
    if (radius !== null) {
      this.status.set(inspectionLabels.servesBuildings(radius, buildingsWithinCatchmentOf(state, this.data, building).length));
      return;
    }
    const collectors = buildingsServing(state, this.data, building).filter(
      (server) =>
        this.data.buildings[server.kind].isStorehouse || trainLinesStoppingAt(state, server.id).length > 0,
    );
    if (collectors.length === 0) {
      this.status.set(inspectionLabels.notServed, 'warning');
    } else {
      const names = collectors.map((server) => buildingName(state, this.data, server.id)).join(', ');
      this.status.set(inspectionLabels.servedBy(names));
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
