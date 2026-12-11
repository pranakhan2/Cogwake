// The state and tools tab, first part: the world's identity and progress,
// and the clock (pause, single steps, normal and testing speeds).

import type { DebugContext } from '../../DebugContext';
import { formatGameTime } from '../../movements/formatMovement';
import { currentMilestone, currentSaveFormatVersion } from '../../state/simulationQueries';
import { gameSecondsAt } from '../../state/stateAccess';
import { testingSpeedMultipliers } from '../../tools/DebugClock';
import { debugButton, element, Figure, setTextIfChanged, toolbar } from '../../window/dom';
import type { DebugSection } from '../DebugSection';

export function worldStateSection(context: DebugContext): DebugSection {
  const figures = {
    seed: new Figure('Seed'),
    tick: new Figure('Tick'),
    gameTime: new Figure('Game time'),
    saveVersion: new Figure('Save format version'),
    milestone: new Figure('Current milestone'),
    progress: new Figure('Measured progress'),
    completed: new Figure('Completed milestones', 'wide'),
    modified: new Figure('Debug-modified'),
  };
  return {
    title: 'World',
    element: element('div', 'debug-figures', ...Object.values(figures).map((figure) => figure.element)),
    refresh() {
      const { state, gameData } = context.session;
      const progress = state.progression?.currentMilestoneProgress ?? null;
      figures.seed.set(String(state.seed));
      figures.tick.set(String(state.tick));
      figures.gameTime.set(formatGameTime(gameSecondsAt(gameData, state.tick)));
      figures.saveVersion.set(String(currentSaveFormatVersion));
      figures.milestone.set(currentMilestone(state, gameData)?.id ?? 'chain complete');
      figures.progress.set(progress === null ? '—' : `${progress.achieved} of ${progress.required}`);
      figures.completed.set((state.progression?.completedMilestoneIds ?? []).join(', ') || 'none');
      const modifications = context.modifications.list;
      figures.modified.set(modifications.length === 0 ? 'no' : `YES (${modifications.length} changes)`, modifications.length === 0 ? '' : 'is-warning');
    },
  };
}

export function clockSection(context: DebugContext): DebugSection {
  const { clock, session } = context;
  const status = element('p', 'debug-note');
  const pauseButton = debugButton('Pause', () => session.togglePause(), 'is-primary');
  const normalSpeeds = ([1, 2, 3] as const).map((speed) => ({ speed, control: debugButton(`${speed}×`, () => clock.setNormalSpeed(speed)) }));
  const testingSpeeds = testingSpeedMultipliers.map((speed) => ({ speed, control: debugButton(`${speed}× test`, () => clock.setTestingSpeed(speed), 'is-testing') }));
  const refresh = () => {
    for (const { speed, control } of [...normalSpeeds, ...testingSpeeds]) {
      const isCurrent = String(speed === clock.speed);
      if (control.getAttribute('aria-pressed') !== isCurrent) {
        control.setAttribute('aria-pressed', isCurrent);
      }
    }
    setTextIfChanged(pauseButton, session.isPaused ? 'Resume' : 'Pause');
    setTextIfChanged(status, `Running at ${clock.speed}×${clock.isTestingSpeed ? ' (TESTING SPEED — faster than the game allows)' : ''}${session.isPaused ? ', paused' : ''}.`);
  };
  return {
    title: 'Clock',
    element: element(
      'div',
      '',
      toolbar(
        pauseButton,
        debugButton('Step 1 tick', () => clock.step(1)),
        debugButton('Step 10 s', () => clock.stepSeconds(10)),
      ),
      toolbar(...normalSpeeds.map((choice) => choice.control)),
      toolbar(...testingSpeeds.map((choice) => choice.control)),
      status,
    ),
    refresh,
  };
}
