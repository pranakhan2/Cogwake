// Picks the model for each building kind.

import { BoxGeometry, Group, Mesh } from 'three';
import type { BuildingKind } from '../../../game-data/buildings';
import type { GameModel } from '../GameModel';
import { matteMaterial } from '../materials';
import { createCottageModel } from './cottage';

const buildingModelMakers: Record<BuildingKind, () => GameModel> = {
  depot: placeholder,
  harbour: placeholder,
  station: placeholder,
  cottage: createCottageModel,
  lumberCamp: placeholder,
  quarry: placeholder,
  farm: placeholder,
  ironMine: placeholder,
  smelter: placeholder,
};

export function createBuildingModel(kind: BuildingKind): GameModel {
  return buildingModelMakers[kind]();
}

function placeholder(): GameModel {
  const geometry = new BoxGeometry(0.9, 0.8, 0.9);
  geometry.translate(0, 0.4, 0);
  const object = new Group();
  object.add(new Mesh(geometry, matteMaterial));
  return { object, advanceAnimation: () => undefined, dispose: () => geometry.dispose() };
}
