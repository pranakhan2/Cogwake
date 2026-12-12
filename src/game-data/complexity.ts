// The complexity levels a new game can be started at. Each level is a set of
// multipliers on the designed balance numbers; Steady is the game as
// designed (every multiplier 1). The session applies them to the game data
// when a game starts (src/session/complexityGameData.ts), so the rules in
// src/simulation never know which level is being played. The level chosen
// is remembered beside the autosave, so a continued game keeps it.
//
// Words for each level (name, description) live in the interface's text catalogue.

export type ComplexityLevel = 'leisurely' | 'steady' | 'intricate';

/** In the order the new-game screen shows them, gentlest first. */
export const complexityLevels: readonly ComplexityLevel[] = ['leisurely', 'steady', 'intricate'];

export const defaultComplexityLevel: ComplexityLevel = 'steady';

/**
 * Multipliers on the designed numbers. Amounts are rounded to whole units
 * afterwards, and anything that cost or asked for something still does
 * (at least one unit).
 */
export interface ComplexityAdjustments {
  /** What the home depot holds when the game begins. */
  readonly startingStoresFactor: number;
  /** Ordinary railway track, per tile. */
  readonly trackCostFactor: number;
  /** Railway and road bridges, per tile. */
  readonly bridgeCostFactor: number;
  /** Every building, and a station's platform. */
  readonly buildingCostFactor: number;
  /** How fast forest, rock, soil and ore grow back once worked. */
  readonly regrowthFactor: number;
  /** The counted amounts goals ask for: deliveries, goods landed, track laid, iron stored. */
  readonly goalAmountFactor: number;
}

export const complexityAdjustments: Readonly<Record<ComplexityLevel, ComplexityAdjustments>> = {
  // Room to experiment: a mistake costs little and the land forgives a crowded patch.
  leisurely: {
    // 1.3 keeps the depot's 150 wood under its 200 capacity, so nothing is lost at the start.
    startingStoresFactor: 1.3,
    trackCostFactor: 0.5,
    bridgeCostFactor: 0.6,
    buildingCostFactor: 0.75,
    regrowthFactor: 1.5,
    goalAmountFactor: 0.6,
  },
  steady: {
    startingStoresFactor: 1,
    trackCostFactor: 1,
    bridgeCostFactor: 1,
    buildingCostFactor: 1,
    regrowthFactor: 1,
    goalAmountFactor: 1,
  },
  // Every tile of track is a decision: leaner stores, dearer rails and land that recovers slowly.
  intricate: {
    startingStoresFactor: 0.8,
    trackCostFactor: 1.5,
    bridgeCostFactor: 1.5,
    buildingCostFactor: 1,
    regrowthFactor: 0.7,
    goalAmountFactor: 1.5,
  },
};
