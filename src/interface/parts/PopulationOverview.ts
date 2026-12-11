// The population overview, opened from the worker count in the top bar: for
// each island with people or buildings, who is working, building or idle
// (and why), who is fed, how long the trip to work takes, how many posts
// stand empty, and how the island is growing. Figures that point at a hitch
// open into a one-line explanation and the goal card's kind of one-tap step.
// While open it refreshes about once a second, rebuilding only on a change.

import { button, element, replaceChildrenIfChanged } from '../dom/elements';
import { glyph } from '../dom/glyphs';
import type { Advice } from '../guidance/adviceTypes';
import { populationSignals, type PopulationSignalKind } from '../guidance/populationAdvice';
import type { InterfaceContext, LivePart } from '../InterfaceContext';
import { islandName, viewedIslandId } from '../queries/islandOverview';
import { islandsWithPeopleOrBuildings, populationFiguresWithCommuteOf } from '../queries/population';
import { populationText } from '../text';
import { islandSection } from './populationSections';

/** The commute plans a trip per worker: once a second is live enough for a panel being read. */
const secondsBetweenRebuilds = 1;

export class PopulationOverview implements LivePart {
  readonly element = element('div', 'population-overview__islands');
  /** Which hitch is opened, by island and kind; one at a time. */
  private openSignal: { readonly islandId: string; readonly kind: PopulationSignalKind } | null = null;
  private secondsSinceRebuild = 0;
  private lastRefreshAtMilliseconds = 0;

  constructor(private readonly context: InterfaceContext) {
    this.element.dataset.testid = 'population-overview';
  }

  get isOpen(): boolean {
    return this.element.isConnected;
  }

  open(): void {
    const modals = this.context.modals;
    const closeButton = button('round-button close-button', glyph('close'), () => modals.close());
    closeButton.setAttribute('aria-label', populationText.close);
    this.openSignal = null;
    this.element.dataset.contentKey = '';
    modals.open({
      className: 'population-overview',
      children: [element('div', 'modal-heading', element('h2', 'modal-title', populationText.title), closeButton), this.element],
      onDismiss: () => modals.close(),
    });
    this.rebuild();
  }

  refresh(): void {
    if (!this.isOpen) {
      return;
    }
    const now = performance.now();
    this.secondsSinceRebuild += (now - this.lastRefreshAtMilliseconds) / 1000;
    this.lastRefreshAtMilliseconds = now;
    if (this.secondsSinceRebuild >= secondsBetweenRebuilds) {
      this.rebuild();
    }
  }

  private rebuild(): void {
    this.secondsSinceRebuild = 0;
    this.lastRefreshAtMilliseconds = performance.now();
    const { session } = this.context;
    const { state, gameData } = session;
    const islands = islandsWithPeopleOrBuildings(state, viewedIslandId(session)).map((islandId) => {
      const figures = populationFiguresWithCommuteOf(state, gameData, islandId);
      return { islandId, figures, signals: populationSignals(state, gameData, figures) };
    });
    const key = JSON.stringify([this.openSignal, islands.map(({ figures, signals }) => [figures, signals.map((signal) => signal.advice.text)])]);
    replaceChildrenIfChanged(this.element, key, () =>
      islands.map(({ islandId, figures, signals }) =>
        islandSection(islandName(state, islandId), figures, signals, {
          openSignal: this.openSignal?.islandId === islandId ? this.openSignal.kind : null,
          toggle: (kind) => this.toggle(islandId, kind),
          follow: (advice) => this.follow(advice),
        }),
      ),
    );
  }

  private toggle(islandId: string, kind: PopulationSignalKind): void {
    const isSame = this.openSignal?.islandId === islandId && this.openSignal.kind === kind;
    this.openSignal = isSame ? null : { islandId, kind };
    this.rebuild();
    // On a short screen the explanation can open below the fold; bring it into view.
    this.element.querySelector('.hitch.is-open')?.scrollIntoView({ block: 'nearest' });
  }

  /** The step closes the overview so the player sees the place it means. */
  private follow(advice: Advice): void {
    this.context.modals.close();
    this.context.guide.follow(advice);
  }
}
