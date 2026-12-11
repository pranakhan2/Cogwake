// The top-left panel: what the viewed island's storehouses hold, one chip
// per resource with its icon and a rolling count, and the island's workers
// (housed, and how many of them have a job).

import type { ResourceKind } from '../../game-data';
import { resourceIconUrl, workerIconUrl } from '../art';
import { AnimatedCount } from '../dom/AnimatedCount';
import { element, iconImage, setAttributeIfChanged, setTextIfChanged, setVisible } from '../dom/elements';
import { KeyedList, type KeyedRow } from '../dom/KeyedList';
import { shieldMapFromPointerEvents } from '../dom/pointerShield';
import type { InterfaceContext, LivePart } from '../InterfaceContext';
import {
  islandName,
  storageBarContents,
  viewedIslandId,
  workerCountsOn,
  type StoredResource,
} from '../queries/islandOverview';
import { storageBarText, topBarText } from '../text';

export class StorageBar implements LivePart {
  readonly element = element('div', 'panel storage-bar');
  private readonly islandLabel = element('div', 'storage-bar__island');
  private readonly resourceChips: KeyedList<StoredResource>;
  private readonly housedCount = new AnimatedCount();
  private readonly employedCount = new AnimatedCount();

  constructor(private readonly context: InterfaceContext) {
    shieldMapFromPointerEvents(this.element);
    const chipRow = element('div', 'storage-bar__chips');
    this.resourceChips = new KeyedList(chipRow, (stored) => stored.resource, (stored) =>
      this.createResourceChip(stored.resource),
    );
    this.element.append(this.islandLabel, element('div', 'storage-bar__row', chipRow, this.createWorkerChip()));
  }

  refresh(): void {
    const { state, gameData } = this.context.session;
    const islandId = viewedIslandId(this.context.session);
    const name = islandName(state, islandId);
    setTextIfChanged(this.islandLabel, name);
    setAttributeIfChanged(this.element, 'aria-label', topBarText.storageOf(name));
    this.resourceChips.update(storageBarContents(state, gameData, islandId));
    const workers = workerCountsOn(state, islandId);
    this.housedCount.set(workers.housed);
    this.employedCount.set(workers.employed);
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

  private createWorkerChip(): HTMLElement {
    const chip = element(
      'div',
      'resource-chip worker-chip',
      iconImage(workerIconUrl, 'resource-chip__icon'),
      element(
        'span',
        'worker-chip__counts',
        this.housedCount.element,
        element('span', 'worker-chip__employed', this.employedCount.element, topBarText.employedSuffix),
      ),
    );
    chip.title = topBarText.workersLabel;
    return chip;
  }
}
