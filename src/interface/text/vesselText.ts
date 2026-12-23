// Words that differ between a steamship's route and an airship's: the build
// card, the charting hint, the route's panel and the dock's. What is said of
// both alike (the hold, the manifest, empty sailings) is in inspectionText
// and explanationText.

import type { VesselKind } from '../../game-data';

export interface VesselWords {
  /** Where it docks, in the middle of a sentence. */
  readonly dock: string;
  readonly card: {
    readonly name: string;
    readonly line: string;
    readonly needsDockHere: string;
    readonly needsDockElsewhere: string;
  };
  readonly charting: string;
  readonly chartingHint: string;
  readonly chartFromHere: string;
  readonly opened: string;
  readonly routeTitle: string;
  /** The heading over the routes on a dock's panel, and what it says with none. */
  readonly routes: string;
  readonly noRoutes: string;
  readonly underWayTo: (dockName: string) => string;
  readonly removeTitle: string;
  readonly removeBody: string;
}

/** Of the fuel that quickens a vessel (an airship's aether), on its route's panel. */
export const vesselFuelText = {
  burning: (percent: number) => `Lamps lit with aether: ${percent}% quicker until she is home again.`,
  none: (percent: number, islandName: string) => `She flies ${percent}% quicker on a crystal of aether a trip, if the stores on ${islandName} hold one when she sets out.`,
} as const;

export const vesselWords: Readonly<Record<VesselKind, VesselWords>> = {
  steamship: {
    dock: 'harbour',
    card: {
      name: 'Sea route',
      line: 'Tap a harbour across the water; a ship sails between.',
      needsDockHere: 'Finish a harbour on this island first',
      needsDockElsewhere: 'Needs a finished harbour on another island too',
    },
    charting: 'Charting a sea route',
    chartingHint: 'Tap a harbour on another island and a ship will set off.',
    chartFromHere: 'Chart sea route from here',
    opened: 'Sea route open. Tell the ship what to carry, or it sails with an empty hold.',
    routeTitle: 'Sea route',
    routes: 'Sea routes',
    noRoutes: 'No ship calls here yet.',
    underWayTo: (dockName) => `Sailing to ${dockName}`,
    removeTitle: 'Remove this sea route?',
    removeBody: 'The ship retires. Anything in its hold goes back into store on the island it first set out from.',
  },
  airship: {
    dock: 'dock',
    card: {
      name: 'Air route',
      line: 'Builds an airship to fly to another dock.',
      needsDockHere: 'Finish an airship dock here first',
      needsDockElsewhere: 'Needs a dock on another island too',
    },
    charting: 'Charting an air route',
    chartingHint: 'Tap an airship dock on another island and an airship will be built to fly there.',
    chartFromHere: 'Build an airship here',
    opened: 'The airship is up, to general surprise. Tell it what to carry, or it flies with an empty hold.',
    routeTitle: 'Air route',
    routes: 'Air routes',
    noRoutes: 'No airship calls here yet.',
    underWayTo: (dockName) => `Flying to ${dockName}`,
    removeTitle: 'Remove this air route?',
    removeBody: 'The airship is taken apart. All it cost, and anything it carries, goes back into store on the island it first set out from.',
  },
};
