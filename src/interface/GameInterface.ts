// The HTML interface laid over the world view: assembles every part, places
// them in the screen's corners, and keeps them up to date a few times a
// second rather than every frame (each part only touches the DOM where a
// value changed).

import type { GameSession } from '../session';
import { listenForCommandOutcomes } from './commandFeedback';
import { element } from './dom/elements';
import { publishHeight } from './dom/publishHeight';
import { GoalGuide, type AttentionMarkers, type CameraFocus } from './GoalGuide';
import { InspectionPanel } from './inspection/InspectionPanel';
import type { InterfaceContext, LivePart } from './InterfaceContext';
import { BuildMenu } from './parts/BuildMenu';
import { FirstRunHints } from './parts/FirstRunHints';
import { GameMenu, type DebugModeToggle } from './parts/GameMenu';
import { MilestoneBanner } from './parts/MilestoneBanner';
import { MilestoneCelebration } from './parts/MilestoneCelebration';
import { ModalLayer } from './parts/ModalLayer';
import { ModeHintBar } from './parts/ModeHintBar';
import { PopulationOverview } from './parts/PopulationOverview';
import { StorageBar } from './parts/StorageBar';
import { TimeControls } from './parts/TimeControls';
import { ToastShelf } from './parts/ToastShelf';

/** Often enough that counts feel live; rare enough to cost nothing. */
const refreshIntervalMilliseconds = 200;

export interface InterfaceOptions {
  /** Starts a fresh world after the player confirms "New game". */
  readonly startNewGame: () => void;
  /** Glides the camera to a tile, so a tap on the goal card shows the place it means. */
  readonly focusCameraOn?: CameraFocus;
  /** Floats markers over buildings that block the current goal. */
  readonly markForAttention?: AttentionMarkers;
  /** Switches the debug mode on and off from the game menu (see src/debug). */
  readonly debugMode?: DebugModeToggle;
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
  private millisecondsSinceRefresh = 0;

  constructor(
    readonly session: GameSession,
    options: InterfaceOptions,
  ) {
    const modals = new ModalLayer();
    const toasts = new ToastShelf();
    const guide = new GoalGuide(
      session,
      modals,
      options.focusCameraOn ?? (() => undefined),
      options.markForAttention ?? (() => undefined),
    );
    this.context = { session, modals, toasts, guide };
    this.gameMenu = new GameMenu(this.context, options.startNewGame, options.debugMode);

    this.populationOverview = new PopulationOverview(this.context);
    const storageBar = new StorageBar(this.context, () => this.populationOverview.open());
    const milestoneBanner = new MilestoneBanner(this.context);
    const timeControls = new TimeControls(this.context, () => this.gameMenu.open());
    const inspectionPanel = new InspectionPanel(this.context);
    this.inspectionPanel = inspectionPanel;
    const modeHintBar = new ModeHintBar(this.context);
    this.buildMenu = new BuildMenu(this.context);
    this.celebration = new MilestoneCelebration(this.context);
    this.firstRunHints = new FirstRunHints(this.context, {
      milestone: milestoneBanner.element,
      storage: storageBar.element,
      buildButton: this.buildMenu.openButton,
      workers: storageBar.workerChip,
    });
    this.liveParts = [this.populationOverview, storageBar, milestoneBanner, timeControls, inspectionPanel, modeHintBar, this.buildMenu];

    this.element.append(
      element('div', 'corner corner--top-left', storageBar.element),
      element('div', 'corner corner--top-right', timeControls.element),
      element('div', 'bottom-left', milestoneBanner.element),
      inspectionPanel.element,
      this.buildMenu.element,
      element('div', 'notice-area', modeHintBar.element, this.celebration.element, toasts.element),
      this.firstRunHints.element,
      modals.element,
    );

    publishHeight(milestoneBanner.element, this.element, '--goal-card-height');
    publishHeight(this.buildMenu.tray, this.element, '--build-tray-height');
    listenForCommandOutcomes(this.context);
    this.refreshOnSessionEvents();
    window.addEventListener('keydown', (event) => this.handleEscape(event));
    this.refresh();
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

  /** Escape backs out of one thing at a time: a modal, then a mode, then the build menu, then the selection. */
  private handleEscape(event: KeyboardEvent): void {
    if (event.key !== 'Escape') {
      return;
    }
    const interaction = this.session.interaction;
    if (this.context.modals.isOpen) {
      this.context.modals.dismiss();
    } else if (interaction.mode.kind !== 'browsing') {
      interaction.returnToBrowsing();
    } else if (this.buildMenu.isOpen) {
      this.buildMenu.close();
    } else {
      interaction.select(null);
    }
  }
}
