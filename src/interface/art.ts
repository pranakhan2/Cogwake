// Where the interface finds its pictures in public/art. Paths are relative to
// the page so the game also runs from a file inside the app shells.

import type { BuildingKind, ResourceKind } from '../game-data';

const iconFileNames: Readonly<Record<ResourceKind, string>> = {
  wood: 'wood.svg',
  stone: 'stone.svg',
  food: 'food.svg',
  fish: 'fish.svg',
  ironOre: 'iron-ore.svg',
  iron: 'iron.svg',
  coal: 'coal.svg',
  steel: 'steel.svg',
  clay: 'clay.svg',
  copper: 'copper.svg',
  bricks: 'bricks.svg',
  brass: 'brass.svg',
  aether: 'aether.svg',
};

const buildingPictureFileNames: Readonly<Record<BuildingKind, string>> = {
  depot: 'depot.svg',
  harbour: 'harbour.svg',
  cottage: 'cottage.svg',
  lumberCamp: 'lumber-camp.svg',
  quarry: 'quarry.svg',
  farm: 'farm.svg',
  fishery: 'fishery.svg',
  ironMine: 'iron-mine.svg',
  smelter: 'smelter.svg',
  coalMine: 'coal-mine.svg',
  steelworks: 'steelworks.svg',
  clayPit: 'clay-pit.svg',
  copperMine: 'copper-mine.svg',
  crystalMine: 'crystal-mine.svg',
  brickworks: 'brickworks.svg',
  townhouse: 'townhouse.svg',
  brassworks: 'brassworks.svg',
  clockTower: 'clock-tower.svg',
  aetherClock: 'aether-clock.svg',
  airshipDock: 'airship-dock.svg',
};

const iconFolder = `${import.meta.env.BASE_URL}art/icons/`;

export function resourceIconUrl(resource: ResourceKind): string {
  return iconFolder + iconFileNames[resource];
}

export function buildingPictureUrl(kind: BuildingKind): string {
  return `${iconFolder}buildings/${buildingPictureFileNames[kind]}`;
}

export const workerIconUrl = `${iconFolder}worker.svg`;

/** The station picture, now that a station is a platform on the railway rather than a building. */
export const stationPictureUrl = `${iconFolder}buildings/station.svg`;

/** The guide's three expressions, cut from her character sheet by scripts/cutGuidePortraits.py. */
export type GuideExpression = 'smirk' | 'laugh' | 'thinking';

const guideFolder = `${import.meta.env.BASE_URL}art/guide/`;

export function guidePortraitUrl(expression: GuideExpression): string {
  return `${guideFolder}${expression}.webp`;
}

/** The guide standing full length with her survey case, for her welcome. */
export const guideFullFigureUrl = `${guideFolder}full-figure.webp`;
