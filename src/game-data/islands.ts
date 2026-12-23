// The roles an island can play in the world, one island of each. What an
// island is made of, its size and where it lies are in worldGeneration.ts.

export type IslandRole = 'home' | 'iron' | 'coal' | 'clay' | 'copper' | 'sky';

export interface IslandDefinition {
  readonly role: IslandRole;
  readonly displayName: string;
}

/** The island a new game begins on, with its stocked depot. Every other island is reached by sea from it. */
export const startingIslandRole: IslandRole = 'home';

export const islandDefinitions: Readonly<Record<IslandRole, IslandDefinition>> = {
  home: { role: 'home', displayName: 'Home island' },
  iron: { role: 'iron', displayName: 'Iron island' },
  coal: { role: 'coal', displayName: 'Coal island' },
  clay: { role: 'clay', displayName: 'Clay shoals' },
  copper: { role: 'copper', displayName: 'Copper island' },
  sky: { role: 'sky', displayName: 'Sky island' },
};
