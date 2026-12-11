// Arithmetic on ResourceAmounts, where a missing entry means zero.

import type { ResourceAmounts, ResourceKind } from '../../game-data';

export function amountOf(amounts: ResourceAmounts, resource: ResourceKind): number {
  return amounts[resource] ?? 0;
}

/** The resources listed in `amounts` with a positive quantity, paired with that quantity. */
export function positiveEntriesOf(amounts: ResourceAmounts): Array<[ResourceKind, number]> {
  return (Object.entries(amounts) as Array<[ResourceKind, number | undefined]>)
    .filter((entry): entry is [ResourceKind, number] => (entry[1] ?? 0) > 0);
}

export function isNothing(amounts: ResourceAmounts): boolean {
  return positiveEntriesOf(amounts).length === 0;
}

export function addAmounts(first: ResourceAmounts, second: ResourceAmounts): ResourceAmounts {
  const total: ResourceAmounts = { ...first };
  for (const [resource, quantity] of positiveEntriesOf(second)) {
    total[resource] = amountOf(total, resource) + quantity;
  }
  return total;
}

/** What is still lacking to cover `required` from `available`; empty when nothing is lacking. */
export function shortfallBetween(available: ResourceAmounts, required: ResourceAmounts): ResourceAmounts {
  const shortfall: ResourceAmounts = {};
  for (const [resource, quantity] of positiveEntriesOf(required)) {
    const lacking = quantity - amountOf(available, resource);
    if (lacking > 0) {
      shortfall[resource] = lacking;
    }
  }
  return shortfall;
}

export function covers(available: ResourceAmounts, required: ResourceAmounts): boolean {
  return isNothing(shortfallBetween(available, required));
}
