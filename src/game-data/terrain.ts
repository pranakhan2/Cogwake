// The kinds of ground a tile can be, and what may stand on them.

export type TerrainKind =
  | 'ocean'
  | 'shore'
  | 'grass'
  | 'forest'
  | 'rock'
  | 'fertileSoil'
  | 'ironOreDeposit'
  | 'coalSeam'
  | 'clayBed'
  | 'copperLode'
  | 'cliff'
  | 'aetherVein';

export interface TerrainDefinition {
  readonly kind: TerrainKind;
  readonly displayName: string;
  /** Land can carry track and be walked on; ocean carries ships. */
  readonly isLand: boolean;
  /**
   * Whether any building may stand here at all. Each building kind narrows
   * this further with its own `allowedTerrain`.
   */
  readonly isBuildable: boolean;
  /** Stone, ore or clay to be dug, rather than something that grows. */
  readonly isDug?: true;
}

export const terrainDefinitions: Readonly<Record<TerrainKind, TerrainDefinition>> = {
  ocean: { kind: 'ocean', displayName: 'Ocean', isLand: false, isBuildable: false },
  shore: { kind: 'shore', displayName: 'Shore', isLand: true, isBuildable: true },
  grass: { kind: 'grass', displayName: 'Grass', isLand: true, isBuildable: true },
  forest: { kind: 'forest', displayName: 'Forest', isLand: true, isBuildable: true },
  rock: { kind: 'rock', displayName: 'Rock', isLand: true, isBuildable: true, isDug: true },
  fertileSoil: { kind: 'fertileSoil', displayName: 'Fertile soil', isLand: true, isBuildable: true },
  ironOreDeposit: {
    kind: 'ironOreDeposit',
    displayName: 'Iron ore deposit',
    isLand: true,
    isBuildable: true,
    isDug: true,
  },
  coalSeam: { kind: 'coalSeam', displayName: 'Coal seam', isLand: true, isBuildable: true, isDug: true },
  clayBed: { kind: 'clayBed', displayName: 'Clay bed', isLand: true, isBuildable: true, isDug: true },
  copperLode: { kind: 'copperLode', displayName: 'Copper lode', isLand: true, isBuildable: true, isDug: true },
  /** The rim of an island that stands up out of the sea: no shore, so nothing lands there and nothing is built there. */
  cliff: { kind: 'cliff', displayName: 'Cliff edge', isLand: true, isBuildable: false },
  aetherVein: { kind: 'aetherVein', displayName: 'Aether vein', isLand: true, isBuildable: true, isDug: true },
};
