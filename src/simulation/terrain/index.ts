// Public entry point of land heights and waterways (docs/RAILWAY_AND_ROADS.md, "The land").

export * from './heightField';
export { generateHeightField } from './generateHeightField';
export { carveWaterways, type CarvedWorld, type Waterway } from './waterways';
export { isWaterTile, stepsToWater } from './waterDistance';
