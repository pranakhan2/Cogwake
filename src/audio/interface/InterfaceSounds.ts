// Every interface sound and what sets it off, all heard by observing: the
// session's command results, speed changes and completed goals; the drawing
// tools taking up a tool or stopping short; the guide's advice changing; and
// presses and panels on the page (see interfaceDomListening).

import type { GameSession, Signal } from '../../session';
import type { SoundPlayer } from '../engine/SoundPlayer';
import type { SoundName } from '../soundCatalogue';
import { cueForRefusal, cueForSuccess } from './commandSounds';
import { listenToInterfaceElement } from './interfaceDomListening';

/** The drawing tools as sound sees them: the tool in use, and whether the route offered stops short. */
export interface DrawingToolsView {
  readonly activeTool: string | null;
  readonly preview: object | null;
  readonly changed: Signal;
}

/** What sound needs from the interface; all optional pieces are read, never changed. */
export interface InterfaceHooks {
  /** The element the interface is drawn in. */
  readonly root: HTMLElement;
  /** The goal card's current advice, by id; null before there is any. */
  currentAdviceId(): string | null;
  /** The map's drawing tools, as the interface's tool controller shows them; null without a map. */
  readonly drawingTools: DrawingToolsView | null;
}

/** New advice is only chimed when the player has not just acted: then it is news, not a consequence. */
const quietBeforeAdviceMilliseconds = 1500;
const secondsBetweenAdviceChecks = 1;

export class InterfaceSounds {
  private lastSoundAt = 0;
  private lastAdviceId: string | null = null;
  private secondsSinceAdviceCheck = 0;
  private lastTool: string | null = null;
  private wasStoppingShort = false;
  private wasPaused: boolean;
  private lastSpeed: number;
  private readAdvice: () => string | null = () => null;
  private readonly unsubscribers: (() => void)[] = [];

  constructor(
    private readonly session: GameSession,
    private readonly player: SoundPlayer,
  ) {
    this.wasPaused = session.isPaused;
    this.lastSpeed = session.speed;
    this.unsubscribers.push(
      session.commandSucceeded.add(({ command, result }) => {
        const cue = cueForSuccess(command, result.succeeded ? result.createdId : null, session.state);
        if (cue !== null) {
          this.play(cue.sound, cue.count);
        }
      }),
      session.commandRefused.add(({ refusal }) => {
        const cue = cueForRefusal(refusal);
        this.play(cue.sound, cue.count);
      }),
      session.milestoneCompleted.add(() => this.play('goalFanfare')),
      session.speedChanged.add(() => this.hearSpeedChange()),
      session.interaction.modeChanged.add(() => {
        if (session.interaction.mode.kind === 'placingBuilding') {
          this.play('toolSelected');
        }
      }),
    );
  }

  /** Starts hearing the page and the guide, once the interface is mounted. */
  connect(hooks: InterfaceHooks): void {
    this.lastAdviceId = hooks.currentAdviceId();
    this.unsubscribers.push(
      listenToInterfaceElement(
        hooks.root,
        { tap: () => this.play('tap'), panelOpened: () => this.play('panelOpen'), panelClosed: () => this.play('panelClose') },
        () => this.lastSoundAt,
      ),
    );
    const tools = hooks.drawingTools;
    if (tools !== null) {
      this.unsubscribers.push(tools.changed.add(() => this.hearDrawingTools(tools.activeTool, stopOf(tools.preview))));
    }
    this.readAdvice = hooks.currentAdviceId;
  }

  /** Checks the guide's advice now and then; call every frame. */
  advance(elapsedSeconds: number): void {
    this.secondsSinceAdviceCheck += elapsedSeconds;
    if (this.secondsSinceAdviceCheck < secondsBetweenAdviceChecks) {
      return;
    }
    this.secondsSinceAdviceCheck = 0;
    const adviceId = this.readAdvice();
    if (adviceId !== null && this.lastAdviceId !== null && adviceId !== this.lastAdviceId && performance.now() - this.lastSoundAt > quietBeforeAdviceMilliseconds) {
      this.play('adviceChime');
    }
    this.lastAdviceId = adviceId;
  }

  dispose(): void {
    this.unsubscribers.forEach((unsubscribe) => unsubscribe());
  }

  /** Plays an interface sound; also for one-off sounds from elsewhere (see playInterfaceSound). */
  play(sound: SoundName, count = 1): void {
    // Even a sound its cooldown holds back answers the press: the tap must still give way.
    if (sound !== 'tap') {
      this.lastSoundAt = performance.now();
    }
    this.player.play(sound, { details: { count } });
  }

  private hearSpeedChange(): void {
    const { isPaused, speed } = this.session;
    if (isPaused && !this.wasPaused) {
      this.play('pause');
    } else if (!isPaused && this.wasPaused && speed === this.lastSpeed) {
      this.play('resume');
    } else if (speed !== this.lastSpeed || (!isPaused && this.wasPaused)) {
      this.play('speedChange', speed);
    }
    this.wasPaused = isPaused;
    this.lastSpeed = speed;
  }

  private hearDrawingTools(tool: string | null, stop: unknown): void {
    if (tool !== null && tool !== this.lastTool) {
      this.play('toolSelected');
    }
    const isStoppingShort = stop !== null && stop !== undefined;
    if (isStoppingShort && !this.wasStoppingShort) {
      this.play('stopShort');
    }
    this.lastTool = tool;
    this.wasStoppingShort = isStoppingShort;
  }
}

/** Why the route offered stops short of the finger, or null; only route previews have a stop. */
function stopOf(preview: object | null): unknown {
  return preview !== null && 'stop' in preview ? preview.stop : null;
}
