// Words used by the inspection panel: why a producer is stalled, what a
// worker is doing, and the labels of each section.

import type { ProductionStall } from '../../simulation';
import { landStockText } from './landStockText';

export const stallExplanations: Readonly<Record<ProductionStall, string>> = {
  noWorkersOnSite: 'Nobody on site. Work starts when someone turns up.',
  missingInputs: 'Waiting for materials to arrive.',
  outputStorageFull: 'Its store is full. Work resumes once the goods are collected.',
  nothingLeftToHarvest: landStockText.stallExplanation,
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
  pantry: 'Pantry',
  emptyStorage: 'Nothing stored yet.',
  workers: 'Workers',
  production: 'Production',
  producing: 'Working normally.',
  producingAtLandPace: (speed: string) => `Working, at ${speed}: the land in reach is running thin.`,
  recipe: (inputs: string, outputs: string) => (inputs === '' ? `Makes ${outputs} a batch` : `${inputs} → ${outputs}`),
  cyclesCompleted: (cycles: number) => (cycles === 1 ? '1 batch made so far' : `${cycles} batches made so far`),
  residents: 'Residents',
  carts: 'Carts',
  residentCount: (count: number) => (count === 0 ? 'Nobody lives here yet' : count === 1 ? '1 worker lives here' : `${count} workers live here`),
  seaRouteLink: (otherHarbourName: string) => `⇄ ${otherHarbourName}`,
  seaRoutes: 'Sea routes',
  noSeaRoute: 'No ship calls here yet.',
  seaRouteTitle: 'Sea route',
  openSea: 'Open sea',
  buildHere: 'Build here',
  nothingFitsHere: 'Nothing you can build fits on this spot yet.',
  workerTitle: 'Worker',
  shipStatusSailing: (harbourName: string) => `Sailing to ${harbourName}`,
  shipStatusDocked: (harbourName: string) => `Docked at ${harbourName}`,
  holdLoad: (units: number, capacity: number) => `${units} of ${capacity} in the hold`,
  manifest: 'What the ship carries',
  shipCargo: 'Ship cargo',
  cargoAboard: 'In the hold',
  noCargo: 'The hold is empty.',
  manifestDirection: (fromName: string, toName: string) => `${fromName} → ${toName}`,
  home: 'Home',
  job: 'Job',
  unemployed: 'Looking for work',
  removeSeaRoute: 'Remove route',
  demolish: 'Demolish',
  fixTitle: 'How to fix it',
  chartSeaRoute: 'Chart sea route from here',
} as const;

/** Words for rebuilding a home in place as a better one. */
export const rebuildText = {
  section: 'Rebuilding',
  button: (newName: string) => `Rebuild as a ${newName.toLowerCase()}`,
  /** Before the work: what it takes and what it gives. */
  offer: (cost: string, newName: string, beds: number) => `${cost} would make this a ${newName.toLowerCase()}: beds for ${beds}, on the same plot. Everyone stays at home while the bricklayers work round them.`,
  underWay: (newName: string, seconds: number) => `Becoming a ${newName.toLowerCase()}, with everyone still at home. About ${seconds} seconds to go.`,
} as const;

export const confirmationText = {
  demolishTitle: (name: string) => `Demolish this ${name.toLowerCase()}?`,
  demolishBody: 'You get back everything it cost, plus its stored goods if the island has room. No hard feelings.',
  demolishConfirm: 'Demolish',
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
