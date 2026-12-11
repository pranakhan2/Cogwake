// The model library: every building, vehicle, person and piece of scenery the
// world draws, built in code. Each function can later be swapped for an
// artist-made glTF model without changing its signature.
// See docs/ART_GUIDE.md, "Model contract".

export type { GameModel } from './GameModel';
export type { InstancedSceneryModel } from './scenery/InstancedSceneryModel';

/** One model per building kind, standing on the ground at its tile centre, door towards +z. */
export { createBuildingModel } from './buildings/createBuildingModel';
/** Where the station expects its rails, along x at this z (the platform edge is just behind). */
export { trackCentreZ as stationTrackCentreZ } from './buildings/station';

export { createLocomotiveModel } from './vehicles/locomotive';
export { createWagonModel } from './vehicles/wagon';
/** Centre-to-centre distance between a train's left and right wheels; rails should match it. */
export { railwayWheelGauge } from './vehicles/railwayWheels';
export { createSteamshipModel } from './vehicles/steamship';
export { createWorkerModel } from './people/worker';

export { createTreeScenery, treeVariants } from './scenery/trees';
export type { TreeVariant } from './scenery/trees';
export { createRockScenery, createIronOreOutcropScenery, rockVariants } from './scenery/rocks';
export type { RockVariant } from './scenery/rocks';
export { createCropPatchScenery, cropPatchSize } from './scenery/cropPatch';
/** Call once per frame so trees and crops sway; they share one wind. */
export { advanceSceneryWind } from './scenery/sceneryMaterials';

/** Brightens every gaslit window together as evening falls. */
export { setWindowGlowStrength } from './materials';
