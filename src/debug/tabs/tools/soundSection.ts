// The state and tools tab: the game's sound. Shows whether the audio context
// runs, what sound costs per update, the voices and beds playing now and how
// often each sound has played, and lets any sound be auditioned by name.

import type { ActiveVoice } from '../../../audio/engine/VoiceLimiter';
import type { DebugContext } from '../../DebugContext';
import { DebugTable } from '../../window/DebugTable';
import { choiceField, debugButton, element, Figure, toolbar } from '../../window/dom';
import type { DebugSection } from '../DebugSection';

export function soundSection(context: DebugContext): DebugSection {
  const sound = context.sound;
  const figures = {
    context: new Figure('Audio context'),
    cost: new Figure('Script time'),
    beds: new Figure('Beds playing', 'wide'),
    counts: new Figure('Played so far', 'wide'),
  };
  const voices = new DebugTable<ActiveVoice>(
    [
      { heading: 'Sound', text: (voice) => voice.name },
      { heading: 'Started', text: (voice) => `${voice.startedAt.toFixed(2)} s`, headedInLine: true },
      { heading: 'Ends', text: (voice) => `${voice.endsAt.toFixed(2)} s`, headedInLine: true },
    ],
    { keyOf: (voice) => String(voice.id), emptyText: 'Nothing playing.', narrowLayout: 'lines' },
  );
  const audition = choiceField<string>('Audition', [], '', () => undefined);
  const playButton = debugButton('Play', () => {
    const name = audition.select.value;
    const system = sound?.system ?? null;
    const known = system?.auditionNames.find((candidate) => candidate === name);
    if (system !== null && known !== undefined) {
      system.audition(known);
    }
  });

  const refresh = () => {
    const system = sound?.system ?? null;
    figures.context.set(sound === undefined ? 'not available' : sound.contextState, sound?.contextState === 'running' ? '' : 'is-warning');
    if (system === null) {
      figures.cost.set('—');
      figures.beds.set('Sound starts on the first touch, click or key.');
      figures.counts.set('—');
      voices.update([]);
      return;
    }
    audition.setChoices(system.auditionNames.map((name) => ({ value: name, label: name })));
    figures.cost.set(`${system.scriptMillisecondsPerSecond.toFixed(2)} ms per second`);
    figures.beds.set(system.runningBedNames().join(', ') || 'none');
    const counts = Object.entries(system.playCounts()).sort(([, first], [, second]) => second - first);
    figures.counts.set(counts.map(([name, count]) => `${name} ${count}`).join(', ') || 'none yet');
    voices.update(system.activeVoices());
  };

  return {
    title: 'Sound',
    element: element('div', '', element('div', 'debug-figures', ...Object.values(figures).map((figure) => figure.element)), toolbar(audition.element, playButton), voices.element),
    refresh,
  };
}
