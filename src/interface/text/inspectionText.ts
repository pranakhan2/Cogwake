// Words used by the inspection panel: why a producer is stalled, what a
// worker is doing, and the labels of each section.

import type { ProductionStall } from '../../simulation';

export const stallExplanations: Readonly<Record<ProductionStall, string>> = {
  noWorkersOnSite: 'Waiting for workers. Build cottages nearby, or a station so workers can come by train.',
  missingInputs: 'Waiting for materials to be delivered.',
  outputStorageFull: 'Its store is full. Goods need collecting: put a depot or a served station within reach.',
};

/** Shown instead of the noWorkersOnSite explanation when workers have the job but are resting or travelling. */
export const workersAwayExplanation = 'Its workers are resting or on their way. Work resumes when they arrive.';

export const workerActivityText = {
  restingAtHome: 'Resting at home',
  unemployedAtHome: 'At home, looking for work',
  atWork: 'Working a shift',
  walkingToWork: 'Walking to work',
  walkingHome: 'Walking home',
  waitingForTrainToWork: 'Waiting for a train to work',
  waitingForTrainHome: 'Waiting for a train home',
  ridingTrainToWork: 'Riding the train to work',
  ridingTrainHome: 'Riding the train home',
  idle: 'Standing about, about to head home',
} as const;

export const inspectionLabels = {
  close: 'Close',
  storage: 'Stored here',
  platform: 'Waiting on the platform',
  pantry: 'Pantry',
  emptyStorage: 'Nothing stored yet.',
  workers: 'Workers',
  workersOnSite: (present: number, posts: number, assigned: number) =>
    `${present} on site of ${posts} posts · ${assigned} assigned`,
  production: 'Production',
  producing: 'Working normally.',
  recipe: (inputs: string, outputs: string) => (inputs === '' ? `Makes ${outputs} a batch` : `${inputs} → ${outputs}`),
  cyclesCompleted: (cycles: number) => (cycles === 1 ? '1 batch made so far' : `${cycles} batches made so far`),
  residents: 'Residents',
  residentCount: (count: number) => (count === 1 ? '1 worker lives here' : `${count} workers live here`),
  fed: 'Fed and working at full speed',
  hungry: 'Hungry: working at half speed until food arrives',
  hungryHelp: 'Cottages fetch food from a depot, harbour or station within walking distance.',
  catchment: 'Reach',
  servesBuildings: (radiusTiles: number, servedCount: number) =>
    `Serves ${servedCount === 1 ? '1 building' : `${servedCount} buildings`} within ${radiusTiles} tiles.`,
  servedBy: (names: string) => `Served by ${names}.`,
  notServed: 'Nothing collects from here yet. Build a depot or station within reach.',
  trainLines: 'Train lines',
  trainLineName: (stopCount: number) => `Train line · ${stopCount} stops`,
  noTrainLine: 'No train stops here yet.',
  trainLineLink: (stopNames: readonly string[]) => stopNames.join(' – '),
  seaRouteLink: (otherHarbourName: string) => `⇄ ${otherHarbourName}`,
  cargoDestination: (stationName: string) => ` → ${stationName}`,
  seaRoutes: 'Sea routes',
  noSeaRoute: 'No ship calls here yet.',
  seaRouteTitle: 'Sea route',
  openSea: 'Open sea',
  buildHere: 'Build here',
  nothingFitsHere: 'Nothing you can build fits on this spot yet.',
  workerTitle: 'Worker',
  stops: 'Stops',
  cargoAboard: 'Cargo aboard',
  noCargo: 'Empty',
  passengers: 'Passengers',
  passengerCount: (count: number, capacity: number) => `${count} of ${capacity} seats taken`,
  trainStatusMoving: (stationName: string) => `On the way to ${stationName}`,
  trainStatusStopped: (stationName: string) => `Loading at ${stationName}`,
  shipStatusSailing: (harbourName: string) => `Sailing to ${harbourName}`,
  shipStatusDocked: (harbourName: string) => `Docked at ${harbourName}`,
  holdLoad: (units: number, capacity: number) => `${units} of ${capacity} in the hold`,
  manifest: 'What the ship carries',
  manifestHelp: 'Tap a good to load it when the ship leaves that harbour.',
  manifestDirection: (fromName: string, toName: string) => `${fromName} → ${toName}`,
  home: 'Home',
  job: 'Job',
  unemployed: 'Looking for work',
  removeTrainLine: 'Remove line',
  removeSeaRoute: 'Remove route',
  demolish: 'Demolish',
  layTrack: 'Lay track from here',
  chartSeaRoute: 'Chart sea route from here',
} as const;

export const confirmationText = {
  demolishTitle: (name: string) => `Demolish this ${name.toLowerCase()}?`,
  demolishBody: 'You get back everything it cost, plus its stored goods if the island has room.',
  demolishConfirm: 'Demolish',
  removeTrainLineTitle: 'Remove this train line?',
  removeTrainLineBody: 'The track and train go. Cargo aboard goes into the island’s stores where it fits.',
  removeTrainLineConfirm: 'Remove line',
  removeSeaRouteTitle: 'Remove this sea route?',
  removeSeaRouteBody: 'The ship is retired and any cargo in its hold is lost.',
  removeSeaRouteConfirm: 'Remove route',
  cancel: 'Keep it',
} as const;
