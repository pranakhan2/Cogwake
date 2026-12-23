// The model library: every building, vehicle, person and piece of scenery the
// world draws, built in code. Each function can later be swapped for an
// artist-made glTF model without changing its signature.
// See docs/ART_GUIDE.md, "Model contract".

export type { GameModel } from './GameModel';
export type { InstancedSceneryModel } from './scenery/InstancedSceneryModel';

/** One model per building kind, standing on the ground at its tile centre, door towards +z. */
export { createBuildingModel } from './buildings/createBuildingModel';

export { createLocomotiveModel, createSteelLocomotiveModel } from './vehicles/locomotive';
export { createWagonModel } from './vehicles/wagon';
export { createPassengerCarriageModel } from './vehicles/passengerCarriage';
/** A locomotive, wagon or carriage: a model whose wheels and smoke follow its speed. */
export type { RailwayCarModel } from './vehicles/railwayCar';
/** Centre-to-centre distance between a train's left and right wheels; rails should match it. */
export { railwayWheelGauge } from './vehicles/railwayWheels';
export { createSteamshipModel } from './vehicles/steamship';
export { createAirshipModel } from './vehicles/airship';
export { airshipDeckHeight } from './buildings/airshipDock';
export { createWorkerModel, workerFigure } from './people/worker';
export type { WorkerModel } from './people/worker';
export type { ArmWork } from './animation/WorkingArms';

export { createTreeScenery, treeVariants } from './scenery/trees';
export type { TreeVariant } from './scenery/trees';
export { createRockScenery, createCoalOutcropScenery, createIronOreOutcropScenery, rockVariants } from './scenery/rocks';
export type { RockVariant } from './scenery/rocks';
export { createClayOutcropScenery } from './scenery/clayOutcrop';
export { createCopperOutcropScenery } from './scenery/copperOutcrop';
export { createAetherOutcropScenery } from './scenery/aetherOutcrop';
/** What working the land leaves: stumps of felled trees, cut faces of quarried stone. */
export { createStumpScenery, createCutStoneScenery } from './scenery/harvestMarks';
export { createCropFieldScenery, cropFieldSize, cropVariants } from './scenery/cropField';
export type { CropVariant } from './scenery/cropField';
export { createPlantScenery, plantVariants } from './scenery/meadowPlants';
export type { PlantVariant } from './scenery/meadowPlants';
export { createShoreScenery, shoreVariants } from './scenery/shoreline';
export type { ShoreVariant } from './scenery/shoreline';
/** Call once per frame so trees and crops sway; they share one wind. */
export { advanceSceneryWind } from './scenery/sceneryMaterials';

/** The floating brass emblem that points at a building needing the player's help. */
export { createAttentionMarkerObject, attentionMarkerPointDepth } from './markers/attentionMarker';
/** The quiet plaque over a producer whose land is running thin. */
export { createThinLandMarkerObject } from './markers/thinLandMarker';

/** Brightens every gaslit window together as evening falls. */
export { setWindowGlowStrength } from './materials';
