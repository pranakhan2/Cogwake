// The goods that exist in the game, which of them people eat, and the shape used to count them.

export type ResourceKind = 'wood' | 'stone' | 'food' | 'fish' | 'ironOre' | 'iron' | 'coal' | 'steel' | 'clay' | 'bricks' | 'copper' | 'brass' | 'aether';

/** Every resource kind, in the order the interface should list them. */
export const resourceKinds: readonly ResourceKind[] = ['wood', 'stone', 'food', 'fish', 'ironOre', 'iron', 'coal', 'steel', 'clay', 'bricks', 'copper', 'brass', 'aether'];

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

/** `aether` is aether crystal, found on the sky island alone. `food` is what farms grow; players know it as grain, since fish is food too. */
export const resourceDefinitions: Readonly<Record<ResourceKind, ResourceDefinition>> = {
  wood: { kind: 'wood', displayName: 'Wood', isEaten: false },
  stone: { kind: 'stone', displayName: 'Stone', isEaten: false },
  food: { kind: 'food', displayName: 'Grain', isEaten: true },
  fish: { kind: 'fish', displayName: 'Fish', isEaten: true },
  ironOre: { kind: 'ironOre', displayName: 'Iron ore', isEaten: false },
  iron: { kind: 'iron', displayName: 'Iron', isEaten: false },
  coal: { kind: 'coal', displayName: 'Coal', isEaten: false },
  steel: { kind: 'steel', displayName: 'Steel', isEaten: false },
  clay: { kind: 'clay', displayName: 'Clay', isEaten: false },
  bricks: { kind: 'bricks', displayName: 'Bricks', isEaten: false },
  copper: { kind: 'copper', displayName: 'Copper', isEaten: false },
  brass: { kind: 'brass', displayName: 'Brass', isEaten: false },
  aether: { kind: 'aether', displayName: 'Aether', isEaten: false },
};
