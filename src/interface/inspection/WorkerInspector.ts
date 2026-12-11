// The inspector for one worker: home, job and what they are doing now. Home
// and job are links that inspect those buildings.

import type { BuildingId, WorkerId } from '../../simulation';
import { workerIconUrl } from '../art';
import { element, iconImage, setTextIfChanged } from '../dom/elements';
import type { InterfaceContext } from '../InterfaceContext';
import { buildingName } from '../queries/names';
import { whyWorkerHasNoJob } from '../queries/staffing';
import { describeWorkerActivity } from '../queries/workerActivity';
import { foodText, inspectionLabels, staffingText, workSpeedWords } from '../text';
import { inspectorSection, InspectorHeading, StatusLine, type Inspector } from './Inspector';

export class WorkerInspector implements Inspector {
  readonly element: HTMLElement;
  readonly actions = null;
  private readonly heading = new InspectorHeading(iconImage(workerIconUrl, 'inspector-heading__image'));
  private readonly homeLink: HTMLButtonElement;
  private readonly jobLink: HTMLButtonElement;
  private readonly unemployedNote = element('p', 'inspector-text', inspectionLabels.unemployed);
  private readonly joblessReason = new StatusLine();
  private readonly hunger = new StatusLine();
  private homeId: BuildingId | null = null;
  private workplaceId: BuildingId | null = null;

  constructor(
    private readonly context: InterfaceContext,
    private readonly workerId: WorkerId,
  ) {
    this.homeLink = this.buildingLink(() => this.homeId);
    this.jobLink = this.buildingLink(() => this.workplaceId);
    this.element = element(
      'div',
      'inspector worker-inspector',
      this.heading.element,
      inspectorSection(inspectionLabels.home, this.homeLink, this.hunger.element),
      inspectorSection(inspectionLabels.job, this.jobLink, this.unemployedNote, this.joblessReason.element),
    );
  }

  refresh(): boolean {
    const { state, gameData } = this.context.session;
    const worker = state.workers[this.workerId];
    if (worker === undefined) {
      return false;
    }
    this.homeId = worker.homeId;
    this.workplaceId = worker.workplaceId;
    this.heading.set(inspectionLabels.workerTitle, describeWorkerActivity(state, worker));
    setTextIfChanged(this.homeLink, buildingName(state, gameData, worker.homeId));
    const isFed = state.buildings[worker.homeId]?.housing?.residentsAreFed ?? false;
    if (isFed) {
      this.hunger.set(foodText.fed, 'good');
    } else {
      this.hunger.set(foodText.hungry(workSpeedWords(gameData.workers.hungryWorkSpeedFactor)), 'warning');
    }
    this.jobLink.hidden = worker.workplaceId === null;
    this.unemployedNote.hidden = worker.workplaceId !== null;
    const joblessReason = whyWorkerHasNoJob(state, gameData, worker);
    this.joblessReason.element.hidden = joblessReason === null;
    if (joblessReason !== null) {
      this.joblessReason.set(
        joblessReason === 'noneWithinReach'
          ? staffingText.workerNoReachableJob(gameData.workers.walkingRangeTiles)
          : staffingText.workerNoFreePosts,
        'warning',
      );
    }
    if (worker.workplaceId !== null) {
      setTextIfChanged(this.jobLink, buildingName(state, gameData, worker.workplaceId));
    }
    return true;
  }

  private buildingLink(target: () => BuildingId | null): HTMLButtonElement {
    const link = element('button', 'link-button');
    link.type = 'button';
    link.addEventListener('click', (event) => {
      event.stopPropagation();
      const buildingId = target();
      if (buildingId !== null) {
        this.context.session.interaction.select({ kind: 'building', buildingId });
      }
    });
    return link;
  }
}
