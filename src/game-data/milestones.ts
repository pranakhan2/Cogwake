// The milestone chain of the vertical slice. One milestone is shown at a time,
// in this order; completing it unlocks the listed buildings.
//
// The chain teaches the railway one idea at a time (GAME_DESIGN.md section 9):
// draw a first stretch of track with two stations, close it into a loop (the
// company sends the island's first train free with it, so no early goal asks
// the player to buy one), lay a road that brings a building into cart reach,
// reach farther with a branch or a bridge, then go overseas: a harbour, a sea
// route, the iron island and the first pour. Track, stations, trains and
// roads are never locked; the buildings below are.
//
// 'closeTheLoop' was a goal of its own before the free first train folded it
// into The iron horse; the id stays so older saves and their records still read.

import type { BuildingKind } from './buildings';
import type { IslandRole } from './islands';
import type { ResourceKind } from './resources';

export type MilestoneId =
  | 'firstLine'
  | 'ironHorse'
  | 'roadInland'
  | 'closeTheLoop'
  | 'reachFarther'
  | 'harbourBuilt'
  | 'setSail'
  | 'foothold'
  | 'firstPour';

/**
 * What must be true for a milestone to complete. Each condition has a
 * measurable amount so the interface can show a progress bar.
 *
 * Counted conditions count only what happens while the milestone is the
 * current one, so nothing done earlier completes a milestone the moment it
 * appears. The two conditions that are not counted cannot be met early: the
 * first line is the first goal, and the harbour is locked until the goal
 * before it.
 */
export type MilestoneCondition =
  /** The island's railway has at least `stations` finished stations on finished track. */
  | { readonly kind: 'stationsOnRailway'; readonly island: IslandRole; readonly stations: number }
  /** Trains set down at least `deliveries` units of goods plus passengers, counted. */
  | { readonly kind: 'trainDeliveries'; readonly deliveries: number }
  /** Carts bring in at least `amount` goods from producers that only a road puts in their reach, counted. */
  | { readonly kind: 'goodsBroughtInByRoad'; readonly amount: number }
  /** Trains on a railway whose main line is a closed loop set down `deliveries` goods plus passengers, counted. */
  | { readonly kind: 'deliveriesAroundLoop'; readonly deliveries: number }
  /** Trains on a railway whose main line is a closed loop pull in at its stations `calls` times, counted. */
  | { readonly kind: 'trainCallsAroundLoop'; readonly calls: number }
  /** At least `tiles` tiles of branch or bridge track are finished, counted. */
  | { readonly kind: 'branchOrBridgeTrack'; readonly tiles: number }
  /** A finished building of `building` kind stands on `island`. */
  | { readonly kind: 'finishedBuildingOnIsland'; readonly building: BuildingKind; readonly island: IslandRole }
  /** Ships land at least `amount` goods at harbours on `island`, counted. */
  | { readonly kind: 'goodsLandedOnIsland'; readonly island: IslandRole; readonly amount: number }
  /** A building of `building` kind on `island` has completed a production cycle. */
  | { readonly kind: 'buildingProducedOnIsland'; readonly building: BuildingKind; readonly island: IslandRole }
  /** The combined storehouse contents of any one island reach `amount`. */
  | { readonly kind: 'resourceStoredOnOneIsland'; readonly resource: ResourceKind; readonly amount: number };

export interface MilestoneDefinition {
  readonly id: MilestoneId;
  /** Player-facing words (title and description) live in the interface's text catalogue. */
  readonly condition: MilestoneCondition;
  readonly unlocksBuildings: readonly BuildingKind[];
  /** A big moment the interface marks with a celebration rather than the usual banner. */
  readonly isCelebrated: boolean;
}

/**
 * Buildings the player may place before completing any milestone. The
 * quarry is open from the start because track and stations need stone.
 */
export const initiallyUnlockedBuildings: readonly BuildingKind[] = ['depot', 'cottage', 'lumberCamp', 'quarry', 'farm'];

export const milestoneDefinitions: readonly MilestoneDefinition[] = [
  {
    id: 'firstLine',
    condition: { kind: 'stationsOnRailway', island: 'home', stations: 2 },
    unlocksBuildings: [],
    isCelebrated: false,
  },
  {
    id: 'ironHorse',
    // Close the loop, and the free train it brings runs some rounds, not just arrives: about
    // eight laps of a two-station loop. Station calls, not loads, so the goal never waits on
    // goods the land round the line may not offer. Kept small because a first loop on the large
    // islands can be long, and each lap then takes longer. Counted after the loop is closed.
    condition: { kind: 'trainCallsAroundLoop', calls: 16 },
    unlocksBuildings: [],
    isCelebrated: true,
  },
  {
    id: 'roadInland',
    // Eight cart loads from a producer only a road brings within reach.
    condition: { kind: 'goodsBroughtInByRoad', amount: 40 },
    unlocksBuildings: [],
    isCelebrated: false,
  },
  {
    id: 'reachFarther',
    condition: { kind: 'branchOrBridgeTrack', tiles: 3 },
    unlocksBuildings: ['harbour'],
    isCelebrated: false,
  },
  {
    id: 'harbourBuilt',
    condition: { kind: 'finishedBuildingOnIsland', building: 'harbour', island: 'home' },
    unlocksBuildings: [],
    isCelebrated: false,
  },
  {
    id: 'setSail',
    condition: { kind: 'goodsLandedOnIsland', island: 'iron', amount: 55 },
    unlocksBuildings: ['ironMine'],
    isCelebrated: false,
  },
  {
    id: 'foothold',
    condition: { kind: 'buildingProducedOnIsland', building: 'ironMine', island: 'iron' },
    unlocksBuildings: ['smelter'],
    isCelebrated: false,
  },
  {
    id: 'firstPour',
    condition: { kind: 'resourceStoredOnOneIsland', resource: 'iron', amount: 35 },
    unlocksBuildings: [],
    isCelebrated: true,
  },
];
