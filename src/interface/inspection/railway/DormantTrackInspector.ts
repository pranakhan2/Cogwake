// What a tap on dormant track shows: track that is built but not part of a
// loop yet, so no trains run on it and stations on it stay closed. It says
// so plainly, says why a closed line still cannot wake, and offers the
// track tool to carry the line on.

import { dormantLineThrough, wakingContextOf, wakingOutlookOf, type IslandId, type TileCoordinate } from '../../../simulation';
import { glyph } from '../../dom/glyphs';
import { element, setTextIfChanged } from '../../dom/elements';
import { wakingRefusalWords } from '../../feedback/refusalWords';
import type { InterfaceContext } from '../../InterfaceContext';
import { dormantTrackText, railwayPanelText } from '../../text';
import { inspectorActions, InspectorHeading, type Inspector } from '../Inspector';

export class DormantTrackInspector implements Inspector {
  readonly element: HTMLElement;
  readonly actions: HTMLElement;
  private readonly heading = new InspectorHeading(glyph('track'));
  private readonly explanation = element('p', 'inspector-text');
  private readonly closedStation = element('p', 'inspector-footnote', dormantTrackText.stationOpensOnWaking);

  constructor(
    private readonly context: InterfaceContext,
    private readonly islandId: IslandId,
    private readonly tile: TileCoordinate,
  ) {
    this.element = element('div', 'inspector dormant-track-inspector', this.heading.element, element('section', 'inspector-section', this.explanation, this.closedStation));
    this.element.dataset.testid = 'dormant-track';
    this.actions = inspectorActions([
      { label: railwayPanelText.drawTrack, glyph: 'track', style: 'plain', testId: 'carry-line-on', onPress: () => context.transport.use('drawTrack') },
    ]);
  }

  refresh(): boolean {
    const { state, gameData } = this.context.session;
    const railway = state.railways[this.islandId];
    const line = railway === undefined ? null : dormantLineThrough(railway.dormantTrack, railway.track, this.tile);
    if (railway === undefined || line === null) {
      return false;
    }
    this.heading.set(dormantTrackText.title, dormantTrackText.subtitle);
    const outlook = line.openEnds.length === 0 ? wakingOutlookOf(wakingContextOf(railway), line, [], gameData.railway) : null;
    setTextIfChanged(this.explanation, outlook?.kind === 'cannotWake' ? wakingRefusalWords(outlook.refusal) : dormantTrackText.notALoopYet);
    const key = `${this.tile.column},${this.tile.row}`;
    this.closedStation.hidden = !Object.values(railway.closedStations).some((station) => `${station.tile.column},${station.tile.row}` === key);
    return true;
  }
}
