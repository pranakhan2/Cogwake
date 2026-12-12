// Holds the railway and road tool in use and implements the TransportTools
// interface the game's interface talks to. MapInteraction hands the map's
// gestures to the active tool instead of the interaction mode.

import type { TileCoordinate } from '../../../simulation';
import type { TrainId } from '../../../simulation/railway';
import { Signal } from '../../../session/Signal';
import type { TransportCommandResult } from '../../transportWorld';
import { roadDrawingRules } from './roadDrawingRules';
import { roadRemovalRules, trackRemovalRules } from './removalRules';
import { StationPickTool } from './StationPickTool';
import { StrokeTool } from './StrokeTool';
import { trackDrawingRules } from './trackDrawingRules';
import { TrainPickTool } from './TrainPickTool';
import type { TransportToolContext, TransportToolHandler } from './transportToolContext';
import type { StrokeToolKind, TransportCommandOutcome, TransportPreview, TransportToolKind, TransportTools } from './transportTools';

/** Everything a tool context needs except the channels, which the toolbox supplies. */
export type TransportToolSources = Omit<TransportToolContext, 'announcePreview' | 'announceOutcome' | 'announceTrainPicked'>;

export class TransportToolbox implements TransportTools {
  readonly toolChanged = new Signal();
  readonly previewChanged = new Signal<TransportPreview | null>();
  readonly commandFinished = new Signal<TransportCommandOutcome>();
  readonly trainPicked = new Signal<TrainId>();
  private activeTool: TransportToolKind | null = null;
  private activeHandler: TransportToolHandler | null = null;
  private currentPreview: TransportPreview | null = null;
  private readonly context: TransportToolContext;

  constructor(sources: TransportToolSources) {
    this.context = {
      ...sources,
      announcePreview: (preview) => {
        this.currentPreview = preview;
        this.previewChanged.emit(preview);
      },
      announceOutcome: (outcome) => this.commandFinished.emit(outcome),
      announceTrainPicked: (trainId) => this.trainPicked.emit(trainId),
    };
  }

  get tool(): TransportToolKind | null {
    return this.activeTool;
  }

  get preview(): TransportPreview | null {
    return this.currentPreview;
  }

  /** The handler of the tool in use, for MapInteraction to route gestures to. */
  get handler(): TransportToolHandler | null {
    return this.activeHandler;
  }

  useTool(tool: TransportToolKind | null): void {
    if (tool === this.activeTool) {
      return;
    }
    this.activeHandler?.dispose();
    this.activeTool = tool;
    this.activeHandler = tool === null ? null : this.createHandler(tool);
    this.toolChanged.emit();
  }

  showPlan(tool: StrokeToolKind, drawnTiles: readonly TileCoordinate[]): void {
    this.useTool(tool);
    this.activeHandler?.showPending?.(drawnTiles);
  }

  confirm(): TransportCommandResult | null {
    return this.activeHandler?.confirm() ?? null;
  }

  cancel(): void {
    this.activeHandler?.cancel();
  }

  dispose(): void {
    this.useTool(null);
  }

  private createHandler(tool: TransportToolKind): TransportToolHandler {
    switch (tool) {
      case 'drawTrack':
        return new StrokeTool(this.context, trackDrawingRules(this.context));
      case 'drawRoad':
        return new StrokeTool(this.context, roadDrawingRules(this.context));
      case 'removeTrack':
        return new StrokeTool(this.context, trackRemovalRules(this.context));
      case 'removeRoad':
        return new StrokeTool(this.context, roadRemovalRules(this.context));
      case 'placeStation':
        return new StationPickTool(this.context);
      case 'pickTrain':
        return new TrainPickTool(this.context);
    }
  }
}
