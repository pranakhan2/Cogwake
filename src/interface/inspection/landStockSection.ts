// The inspector section for a producer that works the land: a bar of how
// much forest, rock, ore or soil is left in its reach, a plain verdict on
// whether it will hold at this rate, and what would help if it will not.

import type { GameData } from '../../game-data';
import type { Building, GameState } from '../../simulation';
import { element, setFraction, setTextIfChanged, setVisible } from '../dom/elements';
import { landStockReportFor } from '../queries/landStock';
import { landStockText } from '../text';
import type { BuildingSection } from './buildingSections';
import { StatusLine } from './Inspector';

const percent = 100;

export class LandStockSection implements BuildingSection {
  readonly element: HTMLElement;
  private readonly label = element('h3', 'inspector-section__label');
  private readonly bar = element('div', 'progress-bar land-stock__bar', element('span', 'progress-bar__fill'));
  private readonly legend = element('p', 'inspector-footnote');
  private readonly verdict = new StatusLine();
  private readonly advice = element('p', 'inspector-footnote land-stock__advice');

  constructor(private readonly data: GameData) {
    this.element = element('section', 'inspector-section land-stock', this.label, this.bar, this.legend, this.verdict.element, this.advice);
    this.element.dataset.testid = 'land-stock';
    setVisible(this.element, false);
  }

  update(building: Building, state: GameState): void {
    const report = landStockReportFor(state, this.data, building);
    setVisible(this.element, report !== null);
    if (report === null) {
      return;
    }
    setTextIfChanged(this.label, report.title);
    setFraction(this.bar, report.shareOfFull);
    this.bar.classList.toggle('is-thin', report.tone === 'warning');
    setTextIfChanged(this.legend, landStockText.barLegend(Math.round(report.shareOfFull * percent)));
    this.verdict.set(report.verdict, report.tone);
    setVisible(this.advice, report.advice !== null);
    setTextIfChanged(this.advice, report.advice ?? '');
  }
}
