// Picks the model for each building kind.

import type { BuildingKind } from '../../../game-data/buildings';
import type { GameModel } from '../GameModel';
import { createAirshipDockModel } from './airshipDock';
import { createBrassworksModel } from './brassworks';
import { createBrickworksModel } from './brickworks';
import { createClayPitModel } from './clayPit';
import { createAetherClockModel, createClockTowerModel } from './clockTower';
import { createCopperMineModel } from './copperMine';
import { createCrystalMineModel } from './crystalMine';
import { createCoalMineModel } from './coalMine';
import { createCottageModel } from './cottage';
import { createDepotModel } from './depot';
import { createFarmModel } from './farm';
import { createFisheryModel } from './fishery';
import { createHarbourModel } from './harbour';
import { createIronMineModel } from './ironMine';
import { createLumberCampModel } from './lumberCamp';
import { createQuarryModel } from './quarry';
import { createSmelterModel } from './smelter';
import { createSteelworksModel } from './steelworks';
import { createTownhouseModel } from './townhouse';

const buildingModelMakers: Record<BuildingKind, () => GameModel> = {
  depot: createDepotModel,
  harbour: createHarbourModel,
  cottage: createCottageModel,
  lumberCamp: createLumberCampModel,
  quarry: createQuarryModel,
  farm: createFarmModel,
  fishery: createFisheryModel,
  ironMine: createIronMineModel,
  coalMine: createCoalMineModel,
  smelter: createSmelterModel,
  steelworks: createSteelworksModel,
  clayPit: createClayPitModel,
  copperMine: createCopperMineModel,
  crystalMine: createCrystalMineModel,
  brickworks: createBrickworksModel,
  townhouse: createTownhouseModel,
  brassworks: createBrassworksModel,
  clockTower: createClockTowerModel,
  aetherClock: createAetherClockModel,
  airshipDock: createAirshipDockModel,
};

export function createBuildingModel(kind: BuildingKind): GameModel {
  return buildingModelMakers[kind]();
}
