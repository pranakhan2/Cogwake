// The goods that exist in the game, which of them people eat, and the shape used to count them.

export type ResourceKind = 'wood' | 'stone' | 'food' | 'fish' | 'ironOre' | 'iron';

/** Every resource kind, in the order the interface should list them. */
export const resourceKinds: readonly ResourceKind[] = ['wood', 'stone', 'food', 'fish', 'ironOre', 'iron'];

/**
 * An amount of each resource. A missing entry means zero.
 * Used for construction costs, recipes, storage contents and cargo.
 */
export type ResourceAmounts = Partial<Record<ResourceKind, number>>;

export interface ResourceDefinition {
  readonly kind: ResourceKind;
  readonly displayName: string;
  /** Cottages eat it: any food feeds people as well as any other. */
  readonly isEaten: boolean;
}

export const resourceDefinitions: Readonly<Record<ResourceKind, ResourceDefinition>> = {
  wood: { kind: 'wood', displayName: 'Wood', isEaten: false },
  stone: { kind: 'stone', displayName: 'Stone', isEaten: false },
  food: { kind: 'food', displayName: 'Food', isEaten: true },
  fish: { kind: 'fish', displayName: 'Fish', isEaten: true },
  ironOre: { kind: 'ironOre', displayName: 'Iron ore', isEaten: false },
  iron: { kind: 'iron', displayName: 'Iron', isEaten: false },
};
