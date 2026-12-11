// The pieces of the population overview for one island: its figures as small
// stacked bars (work, food, posts), the trip to work, how it is growing, and
// the figures that point at a hitch. A hitch is a button: a tap opens its
// one-line explanation and the same one-tap step the goal card would give.

import type { Advice } from '../guidance/adviceTypes';
import type { PopulationSignal, PopulationSignalKind } from '../guidance/populationAdvice';
import { button, element, type Child } from '../dom/elements';
import type { PopulationFigures } from '../queries/population';
import { joblessCount } from '../queries/population';
import { populationText } from '../text';

/** One coloured part of a stacked bar: a count and the style that colours it. */
interface BarPart {
  readonly count: number;
  readonly tone: 'good' | 'busy' | 'idle' | 'bad' | 'pending';
  readonly label: string;
}

/** What the section needs from the overview: which hitch is open, and how to act on one. */
export interface SignalHandlers {
  readonly openSignal: PopulationSignalKind | null;
  readonly toggle: (kind: PopulationSignalKind) => void;
  readonly follow: (advice: Advice) => void;
}

export function islandSection(
  islandName: string,
  figures: PopulationFigures,
  signals: readonly PopulationSignal[],
  handlers: SignalHandlers,
): HTMLElement {
  const heading = element(
    'div',
    'population-island__heading',
    element('h3', 'population-island__name', islandName),
    element('span', 'population-island__housed', `${figures.housed} ${populationText.housed.toLowerCase()}`),
  );
  if (figures.housed === 0 && figures.spareBeds === 0 && figures.housingToCome === 0) {
    return element('section', 'population-island', heading, element('p', 'population-note', populationText.nobodyLivesHere));
  }
  return element(
    'section',
    'population-island',
    heading,
    workRow(figures),
    foodRow(figures),
    postsRow(figures),
    figureRow(populationText.commute, commuteWords(figures)),
    figureRow(populationText.growth, growthWords(figures)),
    hitches(signals, handlers),
  );
}

function workRow(figures: PopulationFigures): HTMLElement {
  return barRow(populationText.workRow, [
    { count: figures.employed, tone: 'good', label: populationText.working },
    { count: figures.building, tone: 'busy', label: populationText.building },
    { count: joblessCount(figures), tone: 'idle', label: populationText.jobless },
  ]);
}

function foodRow(figures: PopulationFigures): HTMLElement {
  return barRow(populationText.foodRow, [
    { count: figures.fed, tone: 'good', label: populationText.fed },
    { count: figures.hungry, tone: 'bad', label: populationText.hungry },
  ]);
}

function postsRow(figures: PopulationFigures): HTMLElement {
  const filled = figures.employed;
  return barRow(populationText.posts, [
    { count: filled, tone: 'good', label: populationText.postsFilled(filled, filled + figures.emptyPosts) },
    { count: figures.emptyPosts, tone: 'idle', label: populationText.emptyPostsLabel(figures.emptyPosts) },
    { count: figures.postsToCome, tone: 'pending', label: populationText.postsToCome(figures.postsToCome) },
  ]);
}

/** A label, a bar split in proportion to the counts, and a legend naming each non-zero count. */
function barRow(label: string, parts: readonly BarPart[]): HTMLElement {
  const shown = parts.filter((part) => part.count > 0);
  const bar = element('div', 'stacked-bar');
  for (const part of shown) {
    const segment = element('span', `stacked-bar__part is-${part.tone}`);
    segment.style.flexGrow = String(part.count);
    bar.append(segment);
  }
  const legend = element(
    'div',
    'stacked-bar__legend',
    ...shown.map((part) => element('span', `legend-item is-${part.tone}`, legendText(part))),
  );
  return element('div', 'population-row', element('span', 'population-row__label', label), element('div', 'population-row__figure', bar, legend));
}

/** A count already inside its own label ("3 of 4 filled") is not repeated. */
function legendText(part: BarPart): string {
  return /\d/.test(part.label) ? part.label : `${part.count} ${part.label.toLowerCase()}`;
}

function figureRow(label: string, words: string): HTMLElement {
  return element(
    'div',
    'population-row',
    element('span', 'population-row__label', label),
    element('span', 'population-row__words', words),
  );
}

function commuteWords(figures: PopulationFigures): string {
  return figures.typicalCommuteSeconds === null
    ? populationText.nobodyCommutes
    : populationText.commuteSeconds(Math.round(figures.typicalCommuteSeconds));
}

function growthWords(figures: PopulationFigures): string {
  // With no beds to spare, the hold-up below says so; "0 spare beds" would repeat it.
  const parts: string[] = figures.spareBeds > 0 ? [populationText.spareBeds(figures.spareBeds)] : [];
  if (figures.housingToCome > 0) {
    parts.push(populationText.housingToCome(figures.housingToCome));
  }
  if (figures.settlersOnTheirWay > 0) {
    parts.push(populationText.settlersOnTheirWay(figures.settlersOnTheirWay));
  }
  parts.push(
    figures.settlerHoldUp === null
      ? populationText.settlersComing(Math.round(figures.secondsPerSettler))
      : populationText.holdUpWords[figures.settlerHoldUp],
  );
  return parts.join(' · ');
}

function hitches(signals: readonly PopulationSignal[], handlers: SignalHandlers): HTMLElement {
  if (signals.length === 0) {
    return element('p', 'population-note is-good', populationText.allWell);
  }
  const rows: Child[] = signals.map((signal) => hitchRow(signal, handlers));
  return element('div', 'population-hitches', element('h4', 'population-hitches__heading', populationText.hitchesHeading), ...rows);
}

function hitchRow(signal: PopulationSignal, handlers: SignalHandlers): HTMLElement {
  const isOpen = handlers.openSignal === signal.kind;
  const toggle = button('hitch__toggle', signal.label, () => handlers.toggle(signal.kind));
  toggle.setAttribute('aria-expanded', String(isOpen));
  const row = element('div', isOpen ? 'hitch is-open' : 'hitch', toggle);
  if (isOpen) {
    const canShow = signal.advice.action !== null || signal.advice.subjectId !== null;
    row.append(
      element(
        'div',
        'hitch__detail',
        element('p', 'hitch__explanation', signal.advice.text),
        canShow ? button('action-button is-primary hitch__step', populationText.showMe, () => handlers.follow(signal.advice)) : '',
      ),
    );
  }
  return row;
}
