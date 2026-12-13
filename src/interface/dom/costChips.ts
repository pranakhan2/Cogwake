// Resource amounts as a row of small chips (icon and number), the way build
// cards, the drawing bar and the train shop show prices. Chips for goods the
// stores are short of are marked so the player sees what is missing.

import type { GameData, ResourceAmounts, ResourceKind } from '../../game-data';
import { resourceIconUrl } from '../art';
import { element, iconImage } from './elements';

export function costChips(amounts: ResourceAmounts, data: GameData, shortOf: ReadonlySet<ResourceKind> = new Set()): HTMLElement[] {
  return data.resourceKinds
    .filter((resource) => Math.ceil(amounts[resource] ?? 0) > 0)
    .map((resource) =>
      element(
        'span',
        shortOf.has(resource) ? 'cost-chip is-missing' : 'cost-chip',
        iconImage(resourceIconUrl(resource), 'cost-chip__icon'),
        String(Math.ceil(amounts[resource] ?? 0)),
      ),
    );
}

/** What comes back, spelled out beside each icon so nobody has to guess: "+12 wood", "+4 stone". */
export function refundChips(amounts: ResourceAmounts, data: GameData): HTMLElement[] {
  return data.resourceKinds
    .filter((resource) => Math.floor(amounts[resource] ?? 0) > 0)
    .map((resource) =>
      element(
        'span',
        'cost-chip is-refund',
        iconImage(resourceIconUrl(resource), 'cost-chip__icon'),
        `+${Math.floor(amounts[resource] ?? 0)} ${data.resources[resource].displayName.toLowerCase()}`,
      ),
    );
}

/** A key that changes whenever the chips would, for `replaceChildrenIfChanged`. */
export function costChipsKey(amounts: ResourceAmounts, shortOf: ReadonlySet<ResourceKind> = new Set()): string {
  return JSON.stringify(amounts) + [...shortOf].join(',');
}
