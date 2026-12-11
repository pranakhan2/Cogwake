// Inspector sections that tell the player what to do next with the building
// in front of them: a station with no line offers track to the other
// stations straight away, and a producer that cannot deliver says why and
// offers the fix (the same advice the goal card would give).

import { trainLinesStoppingAt, type Building, type GameState } from '../../simulation';
import { button, element, replaceChildrenIfChanged, setTextIfChanged, setVisible } from '../dom/elements';
import { glyph } from '../dom/glyphs';
import type { Advice } from '../guidance/adviceTypes';
import type { InterfaceContext } from '../InterfaceContext';
import { buildingName } from '../queries/names';
import { guidanceText, inspectionLabels } from '../text';
import type { BuildingSection } from './buildingSections';
import { inspectorSection } from './Inspector';

/** Two choices are plenty on a small screen; "Lay track from here" covers the rest. */
const mostStationsOffered = 2;
/** Working out a fix looks at the whole island, so once a second is enough. */
const fixLifetimeMilliseconds = 1000;

/** On a station no train calls at: the nearest stations to lay track to, one tap each. */
export class TrackPrompt implements BuildingSection {
  readonly element: HTMLElement;
  private readonly body = element('p', 'inspector-footnote');
  private readonly choices = element('div', 'track-prompt__choices');

  constructor(private readonly context: InterfaceContext) {
    this.element = inspectorSection(inspectionLabels.trackPromptTitle, this.body, this.choices);
    this.element.classList.add('guidance-section');
  }

  update(station: Building, state: GameState): void {
    const isOnALine = trainLinesStoppingAt(state, station.id).length > 0;
    setVisible(this.element, !isOnALine);
    if (isOnALine) {
      return;
    }
    const partners = nearestOtherStations(state, station).slice(0, mostStationsOffered);
    setTextIfChanged(this.body, partners.length > 0 ? inspectionLabels.trackPromptBody : inspectionLabels.trackPromptNoPartner);
    replaceChildrenIfChanged(this.choices, partners.map((partner) => partner.id).join(','), () =>
      partners.map((partner) => {
        const name = buildingName(state, this.context.session.gameData, partner.id);
        const choice = button('action-button is-primary', [glyph('track'), inspectionLabels.layTrackTo(name)], () =>
          this.layTrack(station, partner),
        );
        choice.dataset.testid = 'lay-track-to';
        return choice;
      }),
    );
  }

  private layTrack(station: Building, partner: Building): void {
    this.context.session.submit({ kind: 'connectStations', fromStationId: station.id, toStationId: partner.id });
  }
}

function nearestOtherStations(state: GameState, station: Building): Building[] {
  const distance = (other: Building) => Math.hypot(other.tile.column - station.tile.column, other.tile.row - station.tile.row);
  return Object.values(state.buildings)
    .filter((other) => other.kind === 'station' && other.id !== station.id && other.islandId === station.islandId)
    .sort((first, second) => distance(first) - distance(second));
}

/** On a producer whose goods nobody collects, or whose posts are empty: the fix, one tap away. */
export class FixSection implements BuildingSection {
  readonly element: HTMLElement;
  private readonly advice = element('p', 'status-line status-line--warning');
  private readonly showMe: HTMLButtonElement;
  private shownAdvice: Advice | null = null;
  private workedOutAt = Number.NEGATIVE_INFINITY;

  constructor(private readonly context: InterfaceContext) {
    this.showMe = button('action-button is-primary', [guidanceText.showMe, glyph('arrow')], () => this.follow());
    this.showMe.dataset.testid = 'fix-it';
    this.element = inspectorSection(inspectionLabels.fixTitle, this.advice, this.showMe);
    this.element.classList.add('guidance-section');
    this.element.hidden = true;
  }

  update(building: Building): void {
    const now = performance.now();
    if (now - this.workedOutAt < fixLifetimeMilliseconds) {
      return;
    }
    this.workedOutAt = now;
    this.shownAdvice = this.context.guide.adviceForBuilding(building);
    setVisible(this.element, this.shownAdvice !== null);
    if (this.shownAdvice !== null) {
      setTextIfChanged(this.advice, this.shownAdvice.text);
      setVisible(this.showMe, this.shownAdvice.action !== null);
    }
  }

  private follow(): void {
    if (this.shownAdvice !== null) {
      this.context.guide.follow(this.shownAdvice);
      this.workedOutAt = Number.NEGATIVE_INFINITY;
    }
  }
}
