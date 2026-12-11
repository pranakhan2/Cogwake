// The top-left panel: what the viewed island's storehouses hold, one chip
// per resource with its icon and a rolling count, and the island's workers:
// everyone living there, how many are at work and building, and a mark when
// someone is hungry or idle. The worker chip is a button that opens the
// population overview.

import type { ResourceKind } from '../../game-data';
import { resourceIconUrl, workerIconUrl } from '../art';
import { AnimatedCount } from '../dom/AnimatedCount';
import { button, element, iconImage, setAttributeIfChanged, setTextIfChanged, setVisible } from '../dom/elements';
import { KeyedList, type KeyedRow } from '../dom/KeyedList';
import { shieldMapFromPointerEvents } from '../dom/pointerShield';
import type { InterfaceContext, LivePart } from '../InterfaceContext';
import {
  islandName,
  storageBarContents,
  viewedIslandId,
  type StoredResource,
} from '../queries/islandOverview';
import { joblessCount, populationFiguresOf } from '../queries/population';
import { populationText, storageBarText, topBarText } from '../text';

export class StorageBar implements LivePart {
  readonly element = element('div', 'panel storage-bar');
  private readonly islandLabel = element('div', 'storage-bar__island');
  private readonly resourceChips: KeyedList<StoredResource>;
  private readonly housedCount = new AnimatedCount();
  private readonly employedCount = new AnimatedCount();
  private readonly buildingCount = element('span', 'worker-chip__building');
  private readonly alertMark = element('span', 'worker-chip__alert', '!');
  readonly workerChip: HTMLButtonElement;

  constructor(
    private readonly context: InterfaceContext,
    openPopulationOverview: () => void,
  ) {
    shieldMapFromPointerEvents(this.element);
    const chipRow = element('div', 'storage-bar__chips');
    this.resourceChips = new KeyedList(chipRow, (stored) => stored.resource, (stored) =>
      this.createResourceChip(stored.resource),
    );
    this.workerChip = this.createWorkerChip(openPopulationOverview);
    this.element.append(this.islandLabel, element('div', 'storage-bar__row', chipRow, this.workerChip));
  }

  refresh(): void {
    const { state, gameData } = this.context.session;
    const islandId = viewedIslandId(this.context.session);
    const name = islandName(state, islandId);
    setTextIfChanged(this.islandLabel, name);
    setAttributeIfChanged(this.element, 'aria-label', topBarText.storageOf(name));
    this.resourceChips.update(storageBarContents(state, gameData, islandId));
    const figures = populationFiguresOf(state, gameData, islandId);
    this.housedCount.set(figures.housed);
    this.employedCount.set(figures.employed);
    setTextIfChanged(this.buildingCount, figures.building > 0 ? populationText.chipBuilding(figures.building) : '');
    const jobless = joblessCount(figures);
    setVisible(this.alertMark, figures.hungry > 0 || figures.joblessNothingInReach > 0);
    const summary = populationText.chipSummary(figures.housed, figures.employed, figures.building, jobless, figures.hungry);
    setAttributeIfChanged(this.workerChip, 'aria-label', summary);
    setAttributeIfChanged(this.workerChip, 'title', summary);
  }

  private createResourceChip(resource: ResourceKind): KeyedRow<StoredResource> {
    const count = new AnimatedCount();
    const fullBadge = element('span', 'resource-chip__full', storageBarText.fullBadge);
    const chip = element(
      'div',
      'resource-chip',
      iconImage(resourceIconUrl(resource), 'resource-chip__icon'),
      count.element,
      fullBadge,
    );
    const name = this.context.session.gameData.resources[resource].displayName;
    return {
      element: chip,
      update: (stored) => {
        count.set(stored.amount);
        chip.classList.toggle('is-full', stored.isFull);
        setVisible(fullBadge, stored.isFull);
        setAttributeIfChanged(chip, 'title', stored.isFull ? storageBarText.full(name) : name);
      },
    };
  }

  private createWorkerChip(openPopulationOverview: () => void): HTMLButtonElement {
    const chip = button(
      'resource-chip worker-chip',
      [
        iconImage(workerIconUrl, 'resource-chip__icon'),
        element(
          'span',
          'worker-chip__counts',
          this.housedCount.element,
          element('span', 'worker-chip__employed', this.employedCount.element, topBarText.employedSuffix, this.buildingCount),
        ),
        this.alertMark,
      ],
      openPopulationOverview,
    );
    chip.dataset.testid = 'worker-chip';
    return chip;
  }
}
