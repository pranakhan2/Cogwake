// The debug mode while it is on: records goods movements and frame timings,
// shows the "DEBUG" chip and the debug window, and draws the map overlays.
// Loaded lazily by debugSwitch only when the debug mode is switched on, so
// none of this is downloaded or run otherwise.

import type { Selection } from '../session';
import type { DebugContext, DebugHost } from './DebugContext';
import { MovementRecorder } from './movements/MovementRecorder';
import { MapOverlays } from './overlays/MapOverlays';
import { FrameSampler } from './performance/FrameSampler';
import { tileOfSelection } from './state/selectionTiles';
import { debugTabCatalogue } from './tabs/tabCatalogue';
import { DebugClock } from './tools/DebugClock';
import { DebugModifications } from './tools/DebugModifications';
import { DebugChip } from './window/DebugChip';
import { DebugWindow } from './window/DebugWindow';
import './window/debugWindow.css';

export interface RunningDebugMode {
  openWindow(): void;
  toggleWindow(): void;
  stop(): void;
}

/** The chip's figures change slowly; twice a second is plenty. */
const chipRefreshMilliseconds = 500;

export function startDebugMode(host: DebugHost, switchOff: () => void): RunningDebugMode {
  const { session, worldView } = host;
  const frames = new FrameSampler();
  const recorder = new MovementRecorder(() => session.state, session.gameData);
  const modifications = new DebugModifications();
  const clock = new DebugClock(session);
  const timeDebugWork = (work: () => void) => {
    const startedAt = performance.now();
    work();
    frames.recordDebugWork(performance.now() - startedAt, startedAt);
  };
  const overlays = new MapOverlays(session, worldView, (milliseconds) => frames.recordDebugWork(milliseconds, performance.now()));
  const context: DebugContext = {
    session,
    worldView,
    ...(host.sound === undefined ? {} : { sound: host.sound }),
    recorder,
    frames,
    clock,
    modifications,
    overlays,
    show: (selection: Selection) => {
      session.interaction.select(selection);
      const tile = tileOfSelection(session.state, selection);
      if (tile !== null) {
        worldView?.focusOnTile(tile);
      }
    },
    applyDebugChange: (change) => {
      recorder.observe();
      const description = change();
      recorder.observe('debugTool');
      modifications.note(session.state.tick, description);
      return description;
    },
  };

  const debugWindow = new DebugWindow(context, debugTabCatalogue, switchOff);
  const chip = new DebugChip(() => debugWindow.toggle());
  document.body.append(chip.element, debugWindow.element);

  let lastChipRefreshAt = 0;
  const unsubscribers = [
    session.ticksRan.add((run) => {
      frames.recordTicks(run.ticks, run.milliseconds, performance.now());
      timeDebugWork(() => recorder.observe());
    }),
    // Commands change the world between ticks: placing pays for a site, demolishing refunds it.
    session.commandSucceeded.add(() => timeDebugWork(() => recorder.observe())),
    session.frameAdvanced.add((elapsedSeconds) => {
      const now = performance.now();
      if (worldView === null) {
        frames.recordFrame(elapsedSeconds);
      }
      debugWindow.advance(now);
      if (now - lastChipRefreshAt >= chipRefreshMilliseconds) {
        lastChipRefreshAt = now;
        chip.show(frames.figures(now).framesPerSecond, modifications.isModified);
      }
    }),
    ...(worldView === null ? [] : [worldView.frameDrawn.add((realSeconds) => frames.recordFrame(realSeconds))]),
  ];

  return {
    openWindow: () => debugWindow.open(),
    toggleWindow: () => debugWindow.toggle(),
    stop: () => {
      unsubscribers.forEach((unsubscribe) => unsubscribe());
      clock.dispose();
      overlays.dispose();
      debugWindow.dispose();
      chip.element.remove();
    },
  };
}
