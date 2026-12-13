// Holds the railway and road tool in use and implements the TransportTools
// interface the game's interface talks to. MapInteraction hands the map's
// gestures to the active tool instead of the interaction mode. The works the
// last drag started stay undoable here, across tool changes, until the next
// drag starts more or they are undone.

import type { TileCoordinate } from '../../../simulation';
import type { LoopTrainId as TrainId } from '../../../simulation/loopRailway';
import { Signal } from '../../../session/Signal';
import type { TransportCommandResult } from '../../transportWorld';
import { EraseDragTool } from './EraseDragTool';
import { roadEraseRules } from './eraseRules';
import { RemoveTool } from './RemoveTool';
import { roadRouteRules } from './roadRouteRules';
import { RouteDragTool } from './RouteDragTool';
import { StationPickTool } from './StationPickTool';
import { trackRouteRules } from './trackRouteRules';
import { TrainPickTool } from './TrainPickTool';
import type { TransportToolContext, TransportToolHandler } from './transportToolContext';
import type { StrokeToolKind, TransportCommandOutcome, TransportPreview, TransportToolKind, TransportTools, UndoableWorks } from './transportTools';

/** Everything a tool context needs except the channels, which the toolbox supplies. */
export type TransportToolSources = Omit<TransportToolContext, 'announcePreview' | 'announceOutcome' | 'announceUndoable' | 'announceTrainPicked' | 'suggestedTrackPoints'> & {
  readonly tileOnScreen: TransportTools['tileOnScreen'];
};

export class TransportToolbox implements TransportTools {
  readonly toolChanged = new Signal();
  readonly previewChanged = new Signal<TransportPreview | null>();
  readonly commandFinished = new Signal<TransportCommandOutcome>();
  readonly trainPicked = new Signal<TrainId>();
  private activeTool: TransportToolKind | null = null;
  private activeHandler: TransportToolHandler | null = null;
  private currentPreview: TransportPreview | null = null;
  private lastStarted: UndoableWorks | null = null;
  private suggestedPoints: readonly TileCoordinate[] = [];
  private readonly context: TransportToolContext;

  constructor(private readonly sources: TransportToolSources) {
    this.context = {
      ...sources,
      announcePreview: (preview) => {
        this.currentPreview = preview;
        this.previewChanged.emit(preview);
      },
      announceOutcome: (outcome) => this.commandFinished.emit(outcome),
      announceUndoable: (works) => {
        this.lastStarted = works;
      },
      announceTrainPicked: (trainId) => this.trainPicked.emit(trainId),
      suggestedTrackPoints: () => this.suggestedPoints,
    };
  }

  get tool(): TransportToolKind | null {
    return this.activeTool;
  }

  get preview(): TransportPreview | null {
    return this.currentPreview;
  }

  get undoable(): UndoableWorks | null {
    return this.lastStarted;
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
    this.suggestedPoints = [];
    this.activeTool = tool;
    this.activeHandler = tool === null ? null : this.createHandler(tool);
    this.toolChanged.emit();
  }

  showPlan(tool: StrokeToolKind, drawnTiles: readonly TileCoordinate[]): void {
    this.useTool(tool);
    this.activeHandler?.showSuggested?.(drawnTiles);
  }

  suggestTrackPoints(tiles: readonly TileCoordinate[]): void {
    this.useTool('drawTrack');
    this.suggestedPoints = tiles;
  }

  build(): TransportCommandResult | null {
    return this.activeHandler?.build() ?? null;
  }

  cancel(): void {
    this.activeHandler?.cancel();
  }

  undo(): TransportCommandResult | null {
    const works = this.lastStarted;
    if (works === null) {
      return null;
    }
    this.lastStarted = null;
    const result = this.sources.transport.commands.cancelWorks(works.worksId);
    this.commandFinished.emit({ tool: works.tool, result });
    return result;
  }

  tileOnScreen(tile: TileCoordinate): { readonly left: number; readonly top: number } | null {
    return this.sources.tileOnScreen(tile);
  }

  dispose(): void {
    this.useTool(null);
  }

  private createHandler(tool: TransportToolKind): TransportToolHandler {
    switch (tool) {
      case 'drawTrack':
        return new RouteDragTool(this.context, trackRouteRules(this.context));
      case 'drawRoad':
        return new RouteDragTool(this.context, roadRouteRules(this.context));
      case 'removeRoad':
        return new EraseDragTool(this.context, roadEraseRules(this.context));
      case 'placeStation':
        return new StationPickTool(this.context);
      case 'pickTrain':
        return new TrainPickTool(this.context);
      case 'remove':
        return new RemoveTool(this.context);
    }
  }
}
