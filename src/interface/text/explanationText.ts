// Plain explanations of the rules a new player is most likely to wonder
// about: why a post is empty, why goods are not collected, where a cottage's
// food comes from, how a ship gets its cargo and who pays on the iron island.
// Numbers such as walking range come from game data and are passed in.

/** "half speed" for 0.5, otherwise "60% speed". */
export function workSpeedWords(speedFactor: number): string {
  const half = 0.5;
  const percent = 100;
  return speedFactor === half ? 'half speed' : `${Math.round(speedFactor * percent)}% speed`;
}

export const staffingText = {
  workersAway:
    'Its workers are resting or on their way. Perfectly normal: even the hardiest hands need a breather.',
  everyoneEmployed: (islandName: string) =>
    `Every worker on ${islandName} is already busy. A new cottage nearby would fill these posts.`,
  nobodyLivesHere: (islandName: string) =>
    `Nobody lives on ${islandName} yet. Build a cottage nearby, with food in reach.`,
  nobodyCanReach: (walkingRangeTiles: number) =>
    `Nobody can get here. Workers walk up to ${walkingRangeTiles} tiles, or ride one train line. Build a cottage close by, or link a cottage and this place by rail.`,
  pipsLegend: (present: number, away: number, vacant: number) =>
    [`${present} working`, away > 0 ? `${away} resting or travelling` : '', vacant > 0 ? `${vacant} empty` : '']
      .filter((part) => part !== '')
      .join(' · '),
  workerNoReachableJob: (walkingRangeTiles: number) =>
    `No job with a free post is in reach. Workers walk up to ${walkingRangeTiles} tiles, ride one train line, and never cross the sea.`,
  workerNoFreePosts: 'Every job on this island is taken. Build another workplace a short walk away.',
} as const;

export const collectionText = {
  nothingCollects: (radiusTiles: number) =>
    `Nothing collects from here. Goods need a depot or harbour within ${radiusTiles} tiles, or a station with a train calling. A station is usually quickest.`,
  storeFullNothingCollects: 'Its store is full to the rafters because nothing collects from here.',
  storehouseFull: (resourceName: string, storehouseNames: string) =>
    `Stopped: ${storehouseNames} has no room for more ${resourceName}. Spend some, or build another storehouse in reach.`,
  waitingForTrain: 'Its store is full. The goods are waiting for the next train.',
  stationWithoutLine: 'No train calls here yet, so it collects nothing. Lay track to another station to get things moving.',
  stationCollects: (radiusTiles: number, servedCount: number) =>
    `Collects from and supplies ${servedCount === 1 ? '1 building' : `${servedCount} buildings`} within ${radiusTiles} tiles.`,
  platformHeldOnPurpose: (resources: string) =>
    `The ${resources} here is kept on purpose for buildings nearby that use it. Nothing is stuck.`,
  platformAwaitingTrain: 'Other goods here are waiting for the next train.',
} as const;

export const foodText = {
  fed: 'Fed and happy: residents work at full speed.',
  hungry: (speedWords: string) => `Hungry: residents work at ${speedWords} until food turns up.`,
  sources: (names: string) => `Fetches food from ${names}.`,
  sourcesEmpty: (names: string) => `The larder at ${names} is empty for now. It refills as farm food comes in.`,
  noSourceInReach: (walkingRangeTiles: number) =>
    `No store is within ${walkingRangeTiles} tiles’ walk, so no food reaches this cottage. Rebuild it nearer one: demolishing refunds it all.`,
  countsTowardMilestone: (milestoneTitle: string) => `Every meal eaten here counts toward “${milestoneTitle}”.`,
} as const;

export const harbourText = {
  loadsOnlyFromHere: 'Ships load only what is stored in this harbour itself.',
  shipsLoadHere: (resources: string) => `Ships leaving here load ${resources}.`,
  leavesEmpty: (destinationName: string) =>
    `The ship to ${destinationName} leaves with an empty hold. Open the sea route and choose its cargo.`,
  trainsSupply: (stationNames: string) => `Trains fill this harbour with those goods at ${stationNames}.`,
  noTrainSupply:
    'No train brings goods here yet. Build a station by this harbour and lay track to one by the depot.',
  manifestHelp:
    'Tap a good to load it. The ship takes only what is in the harbour it leaves from; chosen goods share the hold.',
  sailsEmpty: (fromName: string) => `Nothing chosen: the ship leaves ${fromName} with an empty hold.`,
  chooseCargoNow: 'Choose what the ship carries, or it sails with an empty hold.',
  goingBothWays: (resourceName: string) => `${resourceName} is going both ways — the ship will bring it straight back.`,
  keepOneWay: (resourceName: string, from: string, to: string) => `Carry ${resourceName.toLowerCase()} only ${from} → ${to}`,
  goingBothWaysHitch: (resourceName: string, from: string, to: string) =>
    `${resourceName} is going both ways, so the ship brings it straight back and ${to} keeps none. Tap to carry it only ${from} → ${to}.`,
} as const;

export const placementText = {
  harbourPayment: (islandName: string) =>
    `Paid from ${islandName}’s stores. Any island can pay for a harbour, which is how new islands get started.`,
  harbourPaymentUnknown: 'A harbour may be paid for from any island’s stores, its own first.',
  remoteIsland: (islandName: string) =>
    `Paid from ${islandName}’s own stores. Everything there, food included, arrives by ship.`,
  noStoresYet: (islandName: string) =>
    `Nothing is stored on ${islandName} yet. Build a harbour first (home pays for it), then ship in the rest, food included.`,
} as const;

export const railwayText = {
  shortLineIsFine: 'A short line is a fine start: every load it carries counts.',
  milestoneWaitsForCargo: (milestoneTitle: string) => `Every load this train delivers counts toward “${milestoneTitle}”.`,
} as const;

export const storageBarText = {
  fullBadge: 'full',
  full: (resourceName: string) => `${resourceName}: the stores are full. Its makers down tools until some is spent.`,
} as const;

export const namingText = {
  demolishedBuilding: 'a demolished building',
  numbered: (kindName: string, plateNumber: string) => `${kindName} No. ${plateNumber}`,
  withIsland: (name: string, islandName: string) => `${name}, ${islandName}`,
} as const;
