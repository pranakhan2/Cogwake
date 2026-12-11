// Picks the model for each building kind.

import type { BuildingKind } from '../../../game-data/buildings';
import type { GameModel } from '../GameModel';
import { createCottageModel } from './cottage';
import { createDepotModel } from './depot';
import { createFarmModel } from './farm';
import { createHarbourModel } from './harbour';
import { createIronMineModel } from './ironMine';
import { createLumberCampModel } from './lumberCamp';
import { createQuarryModel } from './quarry';
import { createSmelterModel } from './smelter';
import { createStationModel } from './station';

const buildingModelMakers: Record<BuildingKind, () => GameModel> = {
  depot: createDepotModel,
  harbour: createHarbourModel,
  station: createStationModel,
  cottage: createCottageModel,
  lumberCamp: createLumberCampModel,
  quarry: createQuarryModel,
  farm: createFarmModel,
  ironMine: createIronMineModel,
  smelter: createSmelterModel,
};

export function createBuildingModel(kind: BuildingKind): GameModel {
  return buildingModelMakers[kind]();
}
