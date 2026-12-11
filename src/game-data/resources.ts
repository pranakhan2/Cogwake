// The goods that exist in the vertical slice, and the shape used to count them.

export type ResourceKind = 'wood' | 'stone' | 'food' | 'ironOre' | 'iron';

/** Every resource kind, in the order the interface should list them. */
export const resourceKinds: readonly ResourceKind[] = ['wood', 'stone', 'food', 'ironOre', 'iron'];

/**
 * An amount of each resource. A missing entry means zero.
 * Used for construction costs, recipes, storage contents and cargo.
 */
export type ResourceAmounts = Partial<Record<ResourceKind, number>>;

export interface ResourceDefinition {
  readonly kind: ResourceKind;
  readonly displayName: string;
}

export const resourceDefinitions: Readonly<Record<ResourceKind, ResourceDefinition>> = {
  wood: { kind: 'wood', displayName: 'Wood' },
  stone: { kind: 'stone', displayName: 'Stone' },
  food: { kind: 'food', displayName: 'Food' },
  ironOre: { kind: 'ironOre', displayName: 'Iron ore' },
  iron: { kind: 'iron', displayName: 'Iron' },
};
