// Public entry point for commands: the commands themselves, the function
// that carries them out, and the pure previews the interface shows before
// the player commits.

export * from './commandTypes';
export { executeCommand } from './executeCommand';
export { findPlacementRefusal, placementRulesFor } from './placementRules';
export * from './railwayPreviews';
export { previewRemoval, removalCommandFor, type RemovalPreview, type RemovalTarget } from './removalPreviews';
