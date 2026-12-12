// Public entry point of the 3D presentation: the interface creates the world
// view here and talks to it only through the WorldView interface.

export { createWorldView } from './WorldView';
export type { WorldView } from './WorldView';
export type { FrameDiagnosticsReadout } from './FrameDiagnostics';
export type { CartAnimationReadout } from './entities/roads/CartViews';
export { qualityTiers } from './world/qualityTiers';
export type { QualityPreference, QualityTier } from './world/qualityTiers';
export type {
  TransportTools,
  TransportToolKind,
  StrokeToolKind,
  RouteToolKind,
  RouteNote,
  RouteNoteKind,
  RouteStage,
  TrackRoutePreview,
  RoadRoutePreview,
  TransportPreview,
  TransportCommandOutcome,
  UndoableWorks,
} from './interaction/transport/transportTools';
export type { TransportSource, TransportWorld, TransportCommands, TransportCommandResult, TrackWork, RoadWork } from './transportWorld';
export { transportSourceOf } from './gameStateTransport';
