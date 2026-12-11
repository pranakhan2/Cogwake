// Words used by the inspection panel: why a producer is stalled, what a
// worker is doing, and the labels of each section.

import type { ProductionStall } from '../../simulation';

export const stallExplanations: Readonly<Record<ProductionStall, string>> = {
  noWorkersOnSite: 'Nobody on site. Work starts when someone turns up.',
  missingInputs: 'Waiting for materials to arrive.',
  outputStorageFull: 'Its store is full. Work resumes once the goods are collected.',
};

export const workerActivityText = {
  restingAtHome: 'Resting at home',
  unemployedAtHome: 'At home, looking for work',
  atWork: 'Working a shift',
  building: 'Lending a hand on a building site',
  walkingToWork: 'Walking to work',
  walkingToBuild: 'Walking to a building site',
  arrivingAsSettler: 'Newly arrived, walking to a new home',
  walkingHome: 'Walking home',
  waitingForTrainToWork: 'Waiting for a train to work',
  waitingForTrainHome: 'Waiting for a train home',
  ridingTrainToWork: 'Riding the train to work',
  ridingTrainHome: 'Riding the train home',
  idle: 'Leaning on a shovel, about to head home',
} as const;

export const inspectionLabels = {
  close: 'Close',
  storage: 'Stored here',
  platform: 'Waiting on the platform',
  pantry: 'Pantry',
  emptyStorage: 'Nothing stored yet.',
  workers: 'Workers',
  production: 'Production',
  producing: 'Working normally.',
  recipe: (inputs: string, outputs: string) => (inputs === '' ? `Makes ${outputs} a batch` : `${inputs} → ${outputs}`),
  cyclesCompleted: (cycles: number) => (cycles === 1 ? '1 batch made so far' : `${cycles} batches made so far`),
  residents: 'Residents',
  residentCount: (count: number) => (count === 0 ? 'Nobody lives here yet' : count === 1 ? '1 worker lives here' : `${count} workers live here`),
  catchment: 'Reach',
  servesBuildings: (radiusTiles: number, servedCount: number) =>
    `Serves ${servedCount === 1 ? '1 building' : `${servedCount} buildings`} within ${radiusTiles} tiles.`,
  servedBy: (names: string) => `Served by ${names}.`,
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
  shipCargo: 'Ship cargo',
  food: 'Food',
  manifestDirection: (fromName: string, toName: string) => `${fromName} → ${toName}`,
  home: 'Home',
  job: 'Job',
  unemployed: 'Looking for work',
  removeTrainLine: 'Remove line',
  removeSeaRoute: 'Remove route',
  demolish: 'Demolish',
  layTrack: 'Lay track from here',
  layTrackTo: (stationName: string) => `Lay track to ${stationName}`,
  trackPromptTitle: 'Next: lay track',
  trackPromptBody: 'A train runs between two stations. Tap one below, or Lay track from here and pick a station on the map.',
  trackPromptNoPartner: 'A railway needs two stations. Build another where the goods are waiting (or by the depot), then lay track between them.',
  fixTitle: 'How to fix it',
  chartSeaRoute: 'Chart sea route from here',
} as const;

export const confirmationText = {
  demolishTitle: (name: string) => `Demolish this ${name.toLowerCase()}?`,
  demolishBody: 'You get back everything it cost, plus its stored goods if the island has room. No hard feelings.',
  demolishConfirm: 'Demolish',
  removeTrainLineTitle: 'Remove this train line?',
  removeTrainLineBody: 'The track and train go. Cargo aboard goes into the island’s stores where it fits.',
  removeTrainLineConfirm: 'Remove line',
  removeSeaRouteTitle: 'Remove this sea route?',
  removeSeaRouteBody: 'The ship retires, and anything in its hold goes overboard.',
  removeSeaRouteConfirm: 'Remove route',
  cancel: 'Keep it',
} as const;

/** Words for a building still under construction. */
export const constructionText = {
  subtitle: 'Under construction',
  progress: 'Construction',
  builders: 'Builders',
  percentDone: (percent: number) => `${percent}% built`,
  secondsToGo: (seconds: number) => `About ${seconds} seconds to go.`,
  builderPips: (onSite: number, crew: number, most: number) =>
    `${onSite} on site, ${crew - onSite} on the way or resting, room for ${most - crew} more.`,
  crewAtWork: (mostBuilders: number) => `The crew is at it. Anyone without a job joins in, up to ${mostBuilders} at a time.`,
  pioneers: "Nobody lives on this island yet, so the company's pioneers build it. Settlers come once there are beds, food and work.",
  companyCrewAlone: 'Nobody is free to help, so the company crew works alone and slowly. A cottage brings hands that join in.',
  givesNothingYet: 'Scaffolding gives nothing yet: no storage, homes, work or service until it is finished.',
  demolishSite: 'Cancel and refund',
} as const;
