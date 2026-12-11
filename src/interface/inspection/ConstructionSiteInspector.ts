// The inspector for a building still under construction: how far along it
// is, who is building it and roughly how long it has left, why it goes at
// the pace it does, and a reminder that scaffolding provides nothing yet.
// Cancelling it refunds the whole cost. Once the site is finished the panel
// swaps in the full building inspector (see needsRebuilding).

import type { BuildingKind } from '../../game-data';
import { isComplete, type BuildingId } from '../../simulation';
import { buildingPictureUrl } from '../art';
import { element, iconImage, setFraction, setTextIfChanged } from '../dom/elements';
import type { InterfaceContext } from '../InterfaceContext';
import { roundedUpToFiveSeconds, siteReportOf, type SiteReport } from '../queries/construction';
import { buildingName } from '../queries/names';
import { constructionText } from '../text';
import { confirmDemolition } from './demolition';
import { inspectorActions, inspectorSection, InspectorHeading, StatusLine, type Inspector } from './Inspector';

export class ConstructionSiteInspector implements Inspector {
  readonly element: HTMLElement;
  readonly actions: HTMLElement;
  private readonly heading: InspectorHeading;
  private readonly progressBar = element('div', 'progress-bar', element('span', 'progress-bar__fill'));
  private readonly percent = element('p', 'inspector-footnote');
  private readonly timeLeft = element('p', 'construction-time-left');
  private readonly pips = element('div', 'worker-pips');
  private readonly pipsLegend = element('p', 'inspector-footnote');
  private readonly pace = new StatusLine();

  constructor(
    private readonly context: InterfaceContext,
    private readonly buildingId: BuildingId,
    kind: BuildingKind,
  ) {
    this.heading = new InspectorHeading(iconImage(buildingPictureUrl(kind), 'inspector-heading__image'));
    this.element = element(
      'div',
      'inspector building-inspector construction-site-inspector',
      this.heading.element,
      inspectorSection(constructionText.progress, this.timeLeft, this.progressBar, this.percent),
      inspectorSection(constructionText.builders, this.pips, this.pipsLegend, this.pace.element),
      element('p', 'inspector-footnote', constructionText.givesNothingYet),
    );
    this.element.dataset.testid = 'construction-site-inspector';
    this.actions = inspectorActions([
      {
        label: constructionText.demolishSite,
        glyph: 'demolish',
        style: 'destructive',
        testId: 'demolish',
        onPress: () => void confirmDemolition(context.session, context.modals, buildingId),
      },
    ]);
  }

  refresh(): boolean {
    const { state, gameData } = this.context.session;
    const site = state.buildings[this.buildingId];
    if (site === undefined) {
      return false;
    }
    const report = siteReportOf(state, gameData, site);
    this.heading.set(buildingName(state, gameData, site.id), constructionText.subtitle);
    setFraction(this.progressBar, report.progress);
    setTextIfChanged(this.percent, constructionText.percentDone(Math.floor(report.progress * 100)));
    setTextIfChanged(this.timeLeft, constructionText.secondsToGo(roundedUpToFiveSeconds(report.secondsToGo)));
    this.updatePips(report);
    setTextIfChanged(this.pipsLegend, constructionText.builderPips(report.buildersOnSite, report.crewSize, report.mostBuilders));
    this.pace.set(paceWords(report), report.isCompanyCrewAlone && !report.isPioneerCrew ? 'warning' : 'normal');
    return true;
  }

  /** A finished site wants the full building inspector. */
  needsRebuilding(): boolean {
    const site = this.context.session.state.buildings[this.buildingId];
    return site !== undefined && isComplete(site);
  }

  private updatePips(report: SiteReport): void {
    const pipStates = Array.from({ length: report.mostBuilders }, (_, place) =>
      place < report.buildersOnSite ? 'present' : place < report.crewSize ? 'away' : 'vacant',
    );
    const key = pipStates.join(',');
    if (this.pips.dataset.key !== key) {
      this.pips.dataset.key = key;
      this.pips.replaceChildren(...pipStates.map((pipState) => element('span', `worker-pip is-${pipState}`)));
    }
  }
}

function paceWords(report: SiteReport): string {
  if (report.isPioneerCrew) {
    return constructionText.pioneers;
  }
  return report.isCompanyCrewAlone ? constructionText.companyCrewAlone : constructionText.crewAtWork(report.mostBuilders);
}
