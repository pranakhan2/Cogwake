// Public entry point of land heights and waterways (docs/GAME_DESIGN.md, section 8, "The land").
// The GameState keeps the height field in `heights` and the waterways in `waterways`.

export * from './heightField';
export { generateHeightField } from './generateHeightField';
export { carveWaterways, type CarvedWorld, type Waterway } from './waterways';
export { isWaterTile, stepsToWater } from './waterDistance';
