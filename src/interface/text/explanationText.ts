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
    'Its workers are resting or on their way. That is normal: workers rest between shifts and walk to and fro.',
  everyoneEmployed: (islandName: string) =>
    `Every worker on ${islandName} already has a job. A new cottage nearby would fill the empty posts.`,
  nobodyLivesHere: (islandName: string) =>
    `Nobody lives on ${islandName} yet. Build a cottage nearby, and make sure it gets food.`,
  nobodyCanReach: (walkingRangeTiles: number) =>
    `Nobody can reach this yet. Workers walk at most ${walkingRangeTiles} tiles and ride at most one train line. Build a cottage nearby, or stations near both a cottage and here, joined by a line.`,
  pipsLegend: (present: number, away: number, vacant: number) =>
    [`${present} working`, away > 0 ? `${away} resting or travelling` : '', vacant > 0 ? `${vacant} empty` : '']
      .filter((part) => part !== '')
      .join(' · '),
  workerNoReachableJob: (walkingRangeTiles: number) =>
    `No workplace with a free post is within reach. Workers walk at most ${walkingRangeTiles} tiles, ride at most one train line and never leave their island.`,
  workerNoFreePosts: 'Every job on this island is taken. Build another workplace within walking distance.',
} as const;

export const collectionText = {
  nothingCollects: (radiusTiles: number) =>
    `Nothing collects from here. Goods wait until a depot or harbour is within ${radiusTiles} tiles, or a station that a train calls at.`,
  storeFullNothingCollects: 'Its store is full because nothing collects from here.',
  storehouseFull: (resourceName: string, storehouseNames: string) =>
    `Stopped: ${storehouseNames} cannot take any more ${resourceName}. Spend some ${resourceName}, or build another storehouse in reach.`,
  waitingForTrain: 'Its store is full. The goods wait for the next train to collect them.',
  stationWithoutLine: 'No train line calls here, so this station collects nothing yet. Lay track from here to another station.',
  stationCollects: (radiusTiles: number, servedCount: number) =>
    `Collects from and supplies ${servedCount === 1 ? '1 building' : `${servedCount} buildings`} within ${radiusTiles} tiles.`,
  platformHeldOnPurpose: (resources: string) =>
    `The ${resources} here is kept on purpose for buildings nearby that use it. It is not stuck.`,
  platformAwaitingTrain: 'Other goods here wait for the next train.',
} as const;

export const foodText = {
  fed: 'Fed: residents work at full speed.',
  hungry: (speedWords: string) => `Hungry: residents work at ${speedWords} until food arrives.`,
  sources: (names: string) => `Fetches food from ${names}.`,
  sourcesEmpty: (names: string) => `No food at ${names} right now. It fills up as farm food is collected or brought by train.`,
  noSourceInReach: (walkingRangeTiles: number) =>
    `No depot, harbour or station is within ${walkingRangeTiles} tiles’ walk, so no food can reach this cottage.`,
  countsTowardMilestone: (milestoneTitle: string) => `Counts toward “${milestoneTitle}” only while it has food.`,
} as const;

export const harbourText = {
  loadsOnlyFromHere: 'Ships load only what is stored in this harbour itself.',
  shipsLoadHere: (resources: string) => `Ships leaving here load ${resources}.`,
  leavesEmpty: (destinationName: string) =>
    `The ship to ${destinationName} leaves empty. Open the sea route and choose its cargo.`,
  trainsSupply: (stationNames: string) => `Trains fill this harbour with those goods at ${stationNames}.`,
  noTrainSupply:
    'No train brings goods here yet. Build a station near this harbour and join it by line to a station beside a depot.',
  manifestHelp:
    'Tap a good to load it where the ship sets off. It loads only what is in that harbour; chosen goods share the hold equally.',
  sailsEmpty: (fromName: string) => `Nothing chosen: the ship leaves ${fromName} empty.`,
  chooseCargoNow: 'Choose what the ship carries, or it sails empty.',
} as const;

export const placementText = {
  harbourPayment: (islandName: string) =>
    `Paid from ${islandName}’s stores. A harbour may be paid from any island, so it can open up a new one.`,
  harbourPaymentUnknown: 'A harbour may be paid for from any island’s stores, its own first.',
  remoteIsland: (islandName: string) =>
    `Built from ${islandName}’s own stores. Everything there, food included, must come in by ship.`,
  noStoresYet: (islandName: string) =>
    `Nothing is stored on ${islandName} yet. Build a harbour here first, paid from another island; then ship in everything else, food included.`,
} as const;

export const railwayText = {
  shortLineIsFine: 'A short line is fine to start: it counts once a train has carried cargo.',
  milestoneWaitsForCargo: (milestoneTitle: string) =>
    `“${milestoneTitle}” is reached once this train delivers its first cargo.`,
} as const;

export const storageBarText = {
  fullBadge: 'full',
  full: (resourceName: string) => `${resourceName}: storehouses full. Producers of it stop until some is spent.`,
} as const;

export const namingText = {
  demolishedBuilding: 'a demolished building',
  numbered: (kindName: string, plateNumber: string) => `${kindName} No. ${plateNumber}`,
  withIsland: (name: string, islandName: string) => `${name}, ${islandName}`,
} as const;
