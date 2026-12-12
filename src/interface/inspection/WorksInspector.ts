// The inspector for works under way (track, a road or a station being
// built), opened by tapping a tile still to be built: how far along they
// are, who is building, roughly how long is left, and stopping them for a
// refund of everything not yet built.

import type { WorksId } from '../../simulation';
import { element, setFraction, setTextIfChanged } from '../dom/elements';
import { glyph, type GlyphName } from '../dom/glyphs';
import type { InterfaceContext } from '../InterfaceContext';
import { worksReportOf } from '../queries/worksReport';
import { constructionText, worksText } from '../text';
import { inspectorActions, inspectorSection, InspectorHeading, type Inspector } from './Inspector';

const glyphByKind: Readonly<Record<'track' | 'road' | 'station', GlyphName>> = { track: 'track', road: 'road', station: 'train' };

export class WorksInspector implements Inspector {
  readonly element: HTMLElement;
  readonly actions: HTMLElement;
  private readonly heading: InspectorHeading;
  private readonly bar = element('div', 'progress-bar', element('span', 'progress-bar__fill'));
  private readonly steps = element('p', 'inspector-text');
  private readonly timeLeft = element('p', 'inspector-footnote');
  private readonly builders = element('p', 'inspector-footnote');

  constructor(
    private readonly context: InterfaceContext,
    private readonly worksId: WorksId,
  ) {
    const kind = context.session.state.works[worksId]?.kind ?? 'track';
    this.heading = new InspectorHeading(glyph(glyphByKind[kind]));
    this.element = element(
      'div',
      'inspector works-inspector',
      this.heading.element,
      inspectorSection(worksText.progress, this.bar, this.steps, this.timeLeft),
      inspectorSection(constructionText.builders, this.builders),
    );
    this.element.dataset.testid = 'works-inspector';
    this.actions = inspectorActions([
      { label: worksText.cancel, glyph: 'close', style: 'destructive', testId: 'cancel-works', onPress: () => void this.confirmCancel() },
    ]);
  }

  refresh(): boolean {
    const { state, gameData } = this.context.session;
    const works = state.works[this.worksId];
    if (works === undefined) {
      return false;
    }
    const report = worksReportOf(state, gameData, works);
    const percent = Math.round(report.progress * 100);
    this.heading.set(worksText[works.kind], constructionText.percentDone(percent));
    setFraction(this.bar, report.progress);
    setTextIfChanged(this.steps, worksText.stepsLeft(report.stepsDone, report.stepsTotal));
    setTextIfChanged(this.timeLeft, Number.isFinite(report.secondsToGo) ? worksText.secondsToGo(Math.ceil(report.secondsToGo)) : '');
    setTextIfChanged(this.builders, worksText.builders(report.builderCount));
    return true;
  }

  private async confirmCancel(): Promise<void> {
    const confirmed = await this.context.modals.confirm({
      title: worksText.cancelTitle,
      body: worksText.cancelBody,
      confirmLabel: worksText.cancelConfirm,
      cancelLabel: worksText.keepGoing,
      isDestructive: true,
    });
    if (confirmed) {
      this.context.session.submit({ kind: 'cancelWorks', worksId: this.worksId });
    }
  }
}
