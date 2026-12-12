// The railway panel: one island's railway at a glance, opened by tapping
// any plain piece of track. Whether it is a loop yet, its live figures and
// what slows it, which way the loop runs, its stations, trains and works,
// and buying another train. Live figures only, never a score.

import { circulationOf, type Circulation, type IslandId } from '../../../simulation';
import { button, element, setTextIfChanged } from '../../dom/elements';
import { glyph } from '../../dom/glyphs';
import type { InterfaceContext } from '../../InterfaceContext';
import { islandName } from '../../queries/islandOverview';
import { hasTrack, railwayFiguresOf, railwayOf } from '../../queries/railwayFigures';
import { railwayPanelText } from '../../text';
import { inspectorActions, inspectorSection, InspectorHeading, type Inspector } from '../Inspector';
import { BuyTrainSection } from './BuyTrainSection';
import { RailwayFiguresSection, SlowdownSection } from './railwayFiguresSection';
import { StationList, TrainList, WorksList } from './railwayLists';

const circulations: readonly Circulation[] = ['clockwise', 'anticlockwise'];

export class RailwayPanel implements Inspector {
  readonly element: HTMLElement;
  readonly actions: HTMLElement;
  private readonly heading = new InspectorHeading(glyph('train'));
  private readonly note = element('p', 'inspector-footnote');
  private readonly figures = new RailwayFiguresSection();
  private readonly slowdown = new SlowdownSection();
  private readonly direction: HTMLElement;
  private readonly directionButtons: HTMLButtonElement[];
  private readonly stations: StationList;
  private readonly trains: TrainList;
  private readonly works: WorksList;
  private readonly buyTrain: BuyTrainSection;

  constructor(
    private readonly context: InterfaceContext,
    private readonly islandId: IslandId,
  ) {
    this.stations = new StationList(context);
    this.trains = new TrainList(context);
    this.works = new WorksList(context);
    this.buyTrain = new BuyTrainSection(context, islandId);
    this.directionButtons = circulations.map((circulation) => {
      const choice = button('choice-button', railwayPanelText.circulation[circulation], () =>
        context.session.submit({ kind: 'setLoopDirection', islandId, circulation }),
      );
      choice.dataset.circulation = circulation;
      return choice;
    });
    this.direction = inspectorSection(railwayPanelText.direction, element('div', 'choice-row', ...this.directionButtons));
    this.element = element(
      'div',
      'inspector railway-panel',
      this.heading.element,
      this.note,
      this.figures.element,
      this.slowdown.element,
      this.direction,
      this.works.element,
      this.stations.element,
      this.trains.element,
      this.buyTrain.element,
    );
    this.element.dataset.testid = 'railway-panel';
    this.actions = inspectorActions([
      { label: railwayPanelText.drawTrack, glyph: 'track', style: 'plain', testId: 'panel-draw-track', onPress: () => context.transport.use('drawTrack') },
      { label: railwayPanelText.placeStation, glyph: 'train', style: 'plain', testId: 'panel-place-station', onPress: () => context.transport.use('placeStation') },
    ]);
  }

  refresh(): boolean {
    const { state, gameData } = this.context.session;
    const railway = railwayOf(state, this.islandId);
    if (!hasTrack(railway)) {
      return false;
    }
    const figures = railwayFiguresOf(state, gameData, railway);
    const isLoop = figures.summary.isLoop;
    const subtitle = isLoop ? railwayPanelText.loop(figures.summary.mainLineTiles) : railwayPanelText.openLine(figures.summary.mainLineTiles);
    this.heading.set(railwayPanelText.title(islandName(state, this.islandId)), subtitle);
    setTextIfChanged(this.note, isLoop ? railwayPanelText.loopNote : railwayPanelText.openLineNote);
    this.figures.update(figures);
    this.slowdown.update(figures);
    this.direction.hidden = !isLoop;
    const circulation = circulationOf(railway);
    for (const choice of this.directionButtons) {
      choice.classList.toggle('is-chosen', choice.dataset.circulation === circulation);
    }
    this.works.update(state, gameData, this.islandId);
    this.stations.update(figures);
    this.trains.update(figures);
    this.buyTrain.refresh();
    return true;
  }
}
