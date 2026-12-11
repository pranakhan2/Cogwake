// Public entry point of the simulation for the presentation and interface layers.

export * from './commands';
export type * from './GameState';
export { Simulation, simulationSystemsInOrder } from './Simulation';
export type { SimulationSystem } from './SimulationSystem';
export { loadGameFromJson, saveGameToJson, currentSaveFormatVersion } from './saving/saveGame';
export type { LoadProblem, LoadResult } from './saving/saveGame';
export { createNewGame } from './world/createNewGame';
export { islandIdFor } from './world/generateWorld';
export { tileAt, allNeighboursOf, edgeNeighboursOf, chebyshevDistanceTiles } from './world/tileMap';
export { islandStorageTotals, storehousesOnIsland } from './economy/islandStorage';
export { currentMilestone, unlockedBuildingKinds, isBuildingUnlocked } from './progression/unlocks';
export { trainLinesStoppingAt, seaRoutesUsingHarbour, isTileUnderTrack } from './transport/transportQueries';
export { trainCarPlacements, shipPlacement } from './transport/vehiclePlacement';
export { trainRouteTiles } from './transport/trainRoute';
export type { MapHeading, RoutePlacement } from './transport/trainRoute';
