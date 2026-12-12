// The HTML interface laid over the world view: assembles every part, places
// them in the screen's corners, and keeps them up to date a few times a
// second rather than every frame (each part only touches the DOM where a
// value changed).

import type { TransportTools } from '../presentation';
import type { GameSession } from '../session';
import { listenForCommandOutcomes } from './commandFeedback';
import { button, element } from './dom/elements';
import { publishHeight } from './dom/publishHeight';
import { GoalGuide, type AttentionMarkers, type CameraFocus } from './GoalGuide';
import { InspectionPanel } from './inspection/InspectionPanel';
import type { InterfaceContext, LivePart } from './InterfaceContext';
import { BuildMenu } from './parts/BuildMenu';
import { FirstRunHints } from './parts/FirstRunHints';
import { GameMenu, type DebugModeToggle, type TitleScreenLinks } from './parts/GameMenu';
import { MilestoneBanner } from './parts/MilestoneBanner';
import { MilestoneCelebration } from './parts/MilestoneCelebration';
import { ModalLayer } from './parts/ModalLayer';
import { ModeHintBar } from './parts/ModeHintBar';
import { PopulationOverview } from './parts/PopulationOverview';
import { StorageBar } from './parts/StorageBar';
import { TimeControls } from './parts/TimeControls';
import { ToastShelf } from './parts/ToastShelf';
import { freshStartText } from './text';
import { DragTag } from './transport/DragTag';
import { SnapLabels } from './transport/SnapLabels';
import { UndoChip } from './transport/UndoChip';
import { DrawingBar } from './transport/DrawingBar';
import { TransportToolController } from './transport/TransportToolController';

/** Often enough that counts feel live; rare enough to cost nothing. */
const refreshIntervalMilliseconds = 200;

export interface InterfaceOptions {
  /** Starts a fresh world after the player confirms "New game". */
  readonly startNewGame: () => void;
  /** The way back to the title screens from the game menu and its settings; absent in development worlds that have none. */
  readonly titleScreens?: TitleScreenLinks;
  /** Glides the camera to a tile, so a tap on the goal card shows the place it means. */
  readonly focusCameraOn?: CameraFocus;
  /** Floats markers over buildings that block the current goal. */
  readonly markForAttention?: AttentionMarkers;
  /** Switches the debug mode on and off from the game menu (see src/debug). */
  readonly debugMode?: DebugModeToggle;
  /** The map's track, road and station tools; absent where the map cannot draw. */
  readonly transportTools?: TransportTools | undefined;
}

export class GameInterface {
  readonly element = element('div', 'game-interface');
  readonly context: InterfaceContext;
  readonly buildMenu: BuildMenu;
  readonly gameMenu: GameMenu;
  readonly celebration: MilestoneCelebration;
  readonly firstRunHints: FirstRunHints;
  readonly populationOverview: PopulationOverview;
  private readonly liveParts: LivePart[];
  private readonly inspectionPanel: InspectionPanel;
  private readonly drawingBar: DrawingBar;
  private millisecondsSinceRefresh = 0;

  constructor(
    readonly session: GameSession,
    options: InterfaceOptions,
  ) {
    const modals = new ModalLayer();
    const toasts = new ToastShelf();
    const transport = new TransportToolController(session.interaction, options.transportTools ?? null);
    const guide = new GoalGuide(
      session,
      modals,
      options.focusCameraOn ?? (() => undefined),
      options.markForAttention ?? (() => undefined),
      transport,
    );
    this.context = { session, modals, toasts, guide, transport };
    this.gameMenu = new GameMenu(this.context, options.startNewGame, options.debugMode, options.titleScreens);

    this.populationOverview = new PopulationOverview(this.context);
    const storageBar = new StorageBar(this.context, () => this.populationOverview.open());
    const milestoneBanner = new MilestoneBanner(this.context);
    const timeControls = new TimeControls(this.context, () => this.gameMenu.open());
    const inspectionPanel = new InspectionPanel(this.context);
    this.inspectionPanel = inspectionPanel;
    const modeHintBar = new ModeHintBar(this.context);
    this.buildMenu = new BuildMenu(this.context, transport);
    this.drawingBar = new DrawingBar(this.context, transport);
    const dragTag = new DragTag(this.context, transport);
    const snapLabels = new SnapLabels(this.context, transport);
    const undoChip = new UndoChip(transport);
    this.celebration = new MilestoneCelebration(this.context);
    this.firstRunHints = new FirstRunHints(this.context, {
      milestone: milestoneBanner.element,
      storage: storageBar.element,
      buildButton: this.buildMenu.openButton,
      workers: storageBar.workerChip,
    });
    this.liveParts = [this.populationOverview, storageBar, milestoneBanner, timeControls, inspectionPanel, modeHintBar, this.buildMenu, this.drawingBar];

    this.element.append(
      element('div', 'corner corner--top-left', storageBar.element),
      element('div', 'corner corner--top-right', timeControls.element),
      element('div', 'bottom-left', milestoneBanner.element),
      inspectionPanel.element,
      this.buildMenu.element,
      this.drawingBar.element,
      undoChip.element,
      snapLabels.element,
      dragTag.element,
      element('div', 'notice-area', modeHintBar.element, this.celebration.element, toasts.element),
      this.firstRunHints.element,
      modals.element,
    );

    publishHeight(milestoneBanner.element, this.element, '--goal-card-height');
    publishHeight(this.buildMenu.tray, this.element, '--build-tray-height');
    listenForCommandOutcomes(this.context);
    this.refreshOnSessionEvents();
    window.addEventListener('keydown', (event) => this.handleEscape(event));
    transport.changed.add(() => this.refresh());
    this.refresh();
    this.explainAFreshStart();
  }

  /** Brings every part up to date at once. */
  refresh(): void {
    this.millisecondsSinceRefresh = 0;
    for (const part of this.liveParts) {
      part.refresh();
    }
    this.markWhichPanelsAreOpen();
  }

  /** Lets the layout make room: notices move clear of the inspection panel, the build button steps aside. */
  private markWhichPanelsAreOpen(): void {
    const classes = this.element.classList;
    const isInspecting = !this.inspectionPanel.element.hidden;
    if (classes.contains('is-inspecting') !== isInspecting) {
      classes.toggle('is-inspecting', isInspecting);
    }
    if (classes.contains('is-building') !== this.buildMenu.isOpen) {
      classes.toggle('is-building', this.buildMenu.isOpen);
    }
    const isDrawing = !this.drawingBar.element.hidden;
    if (classes.contains('is-drawing') !== isDrawing) {
      classes.toggle('is-drawing', isDrawing);
    }
  }

  private refreshOnSessionEvents(): void {
    const { session } = this;
    session.frameAdvanced.add((elapsedSeconds) => {
      this.millisecondsSinceRefresh += elapsedSeconds * 1000;
      if (this.millisecondsSinceRefresh >= refreshIntervalMilliseconds) {
        this.refresh();
      }
    });
    session.commandSucceeded.add(() => this.refresh());
    session.interaction.selectionChanged.add(() => this.refresh());
    session.interaction.focusedIslandChanged.add(() => this.refresh());
    session.interaction.modeChanged.add(() => this.refresh());
    this.buildMenu.openChanged.add(() => this.markWhichPanelsAreOpen());
  }

  /** Tells the player once why their saved game did not carry on. */
  private explainAFreshStart(): void {
    if (this.session.startedAfreshBecause !== 'saveTooOldToConvert') {
      return;
    }
    const modals = this.context.modals;
    modals.open({
      className: 'confirmation',
      children: [
        element('h2', 'modal-title', freshStartText.saveTooOldToConvertTitle),
        element('p', 'modal-body', freshStartText.saveTooOldToConvertBody),
        element('div', 'modal-actions', button('action-button is-primary', freshStartText.understood, () => modals.close())),
      ],
      onDismiss: () => modals.close(),
    });
  }

  /** Escape backs out of one thing at a time: a modal, a drawing (its plan, then the tool), a mode, the build menu, the selection. */
  private handleEscape(event: KeyboardEvent): void {
    if (event.key !== 'Escape') {
      return;
    }
    const interaction = this.session.interaction;
    const transport = this.context.transport;
    if (this.context.modals.isOpen) {
      this.context.modals.dismiss();
    } else if (transport.preview !== null && transport.activeTool !== 'placeStation') {
      transport.cancel();
    } else if (transport.activeTool !== null) {
      transport.putAway();
    } else if (interaction.mode.kind !== 'browsing') {
      interaction.returnToBrowsing();
    } else if (this.buildMenu.isOpen) {
      this.buildMenu.close();
    } else {
      interaction.select(null);
    }
  }
}
