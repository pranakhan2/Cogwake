// Plain explanations of the rules a new player is most likely to wonder
// about: why a post is empty, why no cart fetches the goods, where a
// cottage's food comes from, how a ship gets its cargo and who pays on the
// iron island. Numbers such as the walking range come from game data and
// are passed in.

/** "half speed" for 0.5, otherwise "60% speed". */
/** 0.1 as 10. */
export function percentOf(share: number): number {
  return Math.round(share * 100);
}

export function workSpeedWords(speedFactor: number): string {
  const half = 0.5;
  return speedFactor === half ? 'half speed' : `${percentOf(speedFactor)}% speed`;
}

export const staffingText = {
  workersAway:
    'Its workers are resting or on their way. Perfectly normal: even the hardiest hands need a breather.',
  everyoneEmployed: (islandName: string) =>
    `Every worker on ${islandName} is already busy. A new cottage nearby would fill these posts.`,
  nobodyLivesHere: (islandName: string) =>
    `Nobody lives on ${islandName} yet. Build a cottage nearby, with food in reach.`,
  nobodyCanReach: (walkingRangeSeconds: number) =>
    `Nobody can get here. Workers walk up to ${walkingRangeSeconds} seconds, or ride a train between stations. Build a cottage close by, or a road to speed the walk.`,
  pipsLegend: (present: number, away: number, vacant: number) =>
    [`${present} working`, away > 0 ? `${away} resting or travelling` : '', vacant > 0 ? `${vacant} empty` : '']
      .filter((part) => part !== '')
      .join(' · '),
  workerNoReachableJob: (walkingRangeSeconds: number) =>
    `No job with a free post is in reach. Workers walk up to ${walkingRangeSeconds} seconds, ride the island's trains, and never cross the sea.`,
  workerNoFreePosts: 'Every job on this island is taken. Build another workplace a short walk away.',
} as const;

export const collectionText = {
  nothingCollects: (cartRangeSeconds: number) =>
    `No cart comes for these goods just now: nothing within a cart's ${cartRangeSeconds}-second round takes them, and no storehouse on the island has room for them. Make room, or build a storehouse nearer.`,
  outOfCartRound: (cartRangeSeconds: number) =>
    `No depot, harbour or station with a train calling is within a cart's ${cartRangeSeconds}-second round, so anything it needs comes slowly, by long haul from the nearest storehouse. A road makes carts much quicker.`,
  longHaul: (hubName: string, tripSeconds: number) =>
    `Too far for the usual cart round, so carts from ${hubName} bring the goods in slowly, by long haul: about ${tripSeconds} s each way. A road, a depot nearer or a station with a train calling would speed it up.`,
  storeFullNothingCollects: 'Its store is full to the rafters because no storehouse has room for the goods.',
  storeFullLongHaul: (hubName: string) =>
    `Its store is full: the goods go to ${hubName} only by slow long haul. A road, a depot nearer or a station with a train calling would clear it quicker.`,
  storehouseFull: (resourceName: string, storehouseNames: string) =>
    `Stopped: ${storehouseNames} has no room for more ${resourceName}. Spend some, or build another storehouse in reach.`,
  waitingForTrain: 'Its store is full. The goods are waiting for room on the platform or the next train.',
  servedBy: (hubName: string, tripSeconds: number) => `Carts from ${hubName} serve it: about ${tripSeconds} s each way.`,
  alsoInReach: (hubNames: string) => `Also in reach of ${hubNames}.`,
  roadWouldBringIn: (hubName: string, tripSeconds: number) =>
    `A road would bring it in: carts from ${hubName} would take about ${tripSeconds} s.`,
  roadWouldShorten: (secondsNow: number, secondsWithRoad: number) =>
    `A road would cut the cart trip from about ${secondsNow} s to ${secondsWithRoad} s.`,
  layRoad: 'Lay that road',
  hubServes: (count: number, cartRangeSeconds: number) =>
    `Its carts serve ${count === 1 ? '1 building' : `${count} buildings`} within ${cartRangeSeconds} seconds.`,
  hubServesNothing: (cartRangeSeconds: number) => `No building stands within a ${cartRangeSeconds}-second cart trip yet.`,
} as const;

export const foodText = {
  fed: 'Fed and happy: residents work at full speed.',
  fedVaried: 'Fed and happy, with bread and fish on the table: full speed, and word of it brings settlers quicker.',
  hungry: (speedWords: string) => `Hungry: residents work at ${speedWords} until food turns up.`,
  sources: (names: string) => `Fetches food from ${names}.`,
  sourcesEmpty: (names: string) => `The larder at ${names} is empty for now. It refills as grain and fish come in.`,
  noSourceInReach: (walkingRangeSeconds: number) =>
    `No store or station is within a ${walkingRangeSeconds}-second walk, so no food reaches this cottage. Rebuild it nearer one, or lay a road: demolishing refunds it all.`,
} as const;

export const clockText = {
  /** Of a home within hearing of the town clock. */
  hearsTheClock: (percent: number) => `Within hearing of the town clock: residents work ${percent}% quicker.`,
  heading: 'Within hearing',
  homesInHearing: (homes: number, percent: number) =>
    homes === 0 ? 'No homes hear it. It is striking for the pigeons.' : `${homes === 1 ? '1 home hears' : `${homes} homes hear`} it. Everyone who lives there works ${percent}% quicker.`,
} as const;

export const harbourText = {
  loadsOnlyFromHere: (dock: string) => `Ships load only what is stored in this ${dock} itself.`,
  shipsLoadHere: (resources: string) => `Ships leaving here load ${resources}.`,
  leavesEmpty: (destinationName: string) =>
    `The ship to ${destinationName} leaves with an empty hold. Open the route and choose its cargo.`,
  trainsSupply: (dock: string, stationNames: string) => `Trains fill this ${dock} with those goods at ${stationNames}.`,
  noTrainSupply: (dock: string) =>
    `No train brings goods here yet. Run a branch to a station by this ${dock}, within its carts’ reach.`,
  manifestHelp: (dock: string) =>
    `Tap a good to load it. It takes only what is in the ${dock} it leaves from; chosen goods share the hold.`,
  sailsEmpty: (fromName: string) => `Nothing chosen: it leaves ${fromName} with an empty hold.`,
  chooseCargoNow: 'Choose what it carries, or it leaves with an empty hold.',
  goingBothWays: (resourceName: string) => `${resourceName} is going both ways — the ship will bring it straight back.`,
  keepOneWay: (resourceName: string, from: string, to: string) => `Carry ${resourceName.toLowerCase()} only ${from} → ${to}`,
  goingBothWaysHitch: (resourceName: string, from: string, to: string) =>
    `${resourceName} is going both ways, so the ship brings it straight back and ${to} keeps none. Tap to carry it only ${from} → ${to}.`,
} as const;

/** "a harbour", "an airship dock"; `article` 'A' to open a sentence. */
function withArticle(name: string, article: 'a' | 'A' = 'a'): string {
  return `${/^[aeiou]/.test(name) ? `${article}n` : article} ${name}`;
}

export const placementText = {
  dockPayment: (dockName: string, islandName: string) =>
    `Paid from ${islandName}’s stores. Any island can pay for ${withArticle(dockName)}, which is how new islands get started.`,
  vesselPayment: (islandName: string) => `Paid from ${islandName}’s stores, where it sets out.`,
  dockPaymentUnknown: (dockName: string) => `${withArticle(dockName, 'A')} may be paid for from any island’s stores, its own first.`,
  remoteIsland: (islandName: string) =>
    `Paid from ${islandName}’s own stores. Everything there, food included, arrives by ship.`,
  noStoresYet: (islandName: string) =>
    `Nothing is stored on ${islandName} yet. Build a harbour first (home pays for it), then ship in the rest, food included.`,
} as const;

export const railwayText = {
} as const;

export const storageBarText = {
  fullBadge: 'full',
  full: (resourceName: string) => `${resourceName}: the stores are full. Its makers down tools until some is spent.`,
} as const;

export const namingText = {
  demolishedBuilding: 'a demolished building',
  numbered: (kindName: string, plateNumber: string) => `${kindName} No. ${plateNumber}`,
  station: 'Station',
  train: 'Train',
  withIsland: (name: string, islandName: string) => `${name}, ${islandName}`,
} as const;
