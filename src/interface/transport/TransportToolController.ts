// The interface's side of the map's railway and road tools. The build menu
// picks a tool here; the world view's TransportTools does the drawing and
// previewing. Track drawing goes through the session's 'layingTrack' mode,
// which the map turns into its track tool, so returning to browsing (Escape,
// choosing a building) puts it away like any other mode; the other tools are
// switched directly, and put away whenever the map enters a mode.

import type { StrokeToolKind, TransportCommandOutcome, TransportPreview, TransportToolKind, TransportTools, UndoableWorks } from '../../presentation';
import type { TileCoordinate } from '../../simulation';
import { Signal, type InteractionState } from '../../session';

/** The map tools the interface offers: drawing and removing track and roads, and placing stations. */
export type DrawingToolKind = Exclude<TransportToolKind, 'pickTrain'>;

export class TransportToolController {
  /** Emitted when a tool is taken up or put away, and whenever its preview changes. */
  readonly changed = new Signal();
  /** Every command a tool sent, with its result: a stretch started or taken up, a station placed, works undone. */
  readonly commandFinished = new Signal<TransportCommandOutcome>();

  constructor(
    private readonly interaction: InteractionState,
    /** Null where the map cannot draw (the stand-in world without WebGL). */
    private readonly tools: TransportTools | null,
  ) {
    tools?.toolChanged.add(() => this.changed.emit());
    tools?.previewChanged.add(() => this.changed.emit());
    tools?.commandFinished.add((outcome) => this.commandFinished.emit(outcome));
    interaction.modeChanged.add(() => this.putAwayWhenAModeTakesOver());
  }

  get isAvailable(): boolean {
    return this.tools !== null;
  }

  /** The drawing tool in use, or null while the map browses as usual. */
  get activeTool(): DrawingToolKind | null {
    const tool = this.tools?.tool ?? null;
    return tool === 'pickTrain' ? null : tool;
  }

  get preview(): TransportPreview | null {
    return this.tools?.preview ?? null;
  }

  use(tool: DrawingToolKind): void {
    if (this.tools === null) {
      return;
    }
    this.interaction.select(null);
    if (tool === 'drawTrack') {
      this.interaction.setMode({ kind: 'layingTrack' });
      return;
    }
    this.interaction.returnToBrowsing();
    this.tools.useTool(tool);
  }

  /**
   * Takes up the tool with a suggested route shown, waiting for "Build it",
   * so the player sees its ghost and cost and chooses to build it (or draws
   * their own). False where the map cannot draw.
   */
  showPlan(tool: StrokeToolKind, drawnTiles: readonly TileCoordinate[]): boolean {
    if (this.tools === null) {
      return false;
    }
    this.use(tool);
    this.tools.showPlan(tool, drawnTiles);
    return true;
  }

  /** Takes up the track tool with these tiles ringed, where the goal card suggests drawing out to and back. False where the map cannot draw. */
  suggestTrack(tiles: readonly TileCoordinate[]): boolean {
    if (this.tools === null) {
      return false;
    }
    this.use('drawTrack');
    this.tools.suggestTrackPoints(tiles);
    return true;
  }

  /** Builds or takes up what waits for "Build it"; the tool stays in use for the next stretch. */
  build(): void {
    this.tools?.build();
  }

  /** The works the last drag started, while they can still be undone. */
  get undoable(): UndoableWorks | null {
    return this.tools?.undoable ?? null;
  }

  /** Calls off the works the last drag started, with everything paid back. */
  undo(): void {
    this.tools?.undo();
  }

  /** Where a tile appears on screen, in CSS pixels; null without a map or behind the camera. */
  tileOnScreen(tile: TileCoordinate): { readonly left: number; readonly top: number } | null {
    return this.tools?.tileOnScreen(tile) ?? null;
  }

  /** Drops the plan or the tapped start, keeping the tool. */
  cancel(): void {
    this.tools?.cancel();
  }

  /** Puts the tool away and returns the map to browsing. */
  putAway(): void {
    if (this.interaction.mode.kind === 'layingTrack') {
      this.interaction.returnToBrowsing();
    }
    this.tools?.useTool(null);
  }

  private putAwayWhenAModeTakesOver(): void {
    const mode = this.interaction.mode.kind;
    if (mode !== 'browsing' && mode !== 'layingTrack' && this.activeTool !== null) {
      this.tools?.useTool(null);
    }
  }
}
