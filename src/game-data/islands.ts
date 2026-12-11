// The roles an island can play in the world. The vertical slice has one of each.

export type IslandRole = 'home' | 'iron';

export interface IslandDefinition {
  readonly role: IslandRole;
  readonly displayName: string;
}

export const islandDefinitions: Readonly<Record<IslandRole, IslandDefinition>> = {
  home: { role: 'home', displayName: 'Home island' },
  iron: { role: 'iron', displayName: 'Iron island' },
};
