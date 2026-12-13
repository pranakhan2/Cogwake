// The railway panel: one island's railway at a glance, opened by tapping
// any plain piece of track. Its size, live figures and what slows it, its
// stations, trains and works, and buying another train. Trains route
// themselves, so there is nothing here to steer. Live figures only, never
// a score.

import type { IslandId } from '../../../simulation';
import { element } from '../../dom/elements';
import { glyph } from '../../dom/glyphs';
import type { InterfaceContext } from '../../InterfaceContext';
import { islandName } from '../../queries/islandOverview';
import { hasTrack, railwayFiguresOf, railwayOf } from '../../queries/railwayFigures';
import { railwayPanelText } from '../../text';
import { inspectorActions, InspectorHeading, type Inspector } from '../Inspector';
import { BuyTrainSection } from './BuyTrainSection';
import { RailwayFiguresSection, SlowdownSection } from './railwayFiguresSection';
import { StationList, TrainList, WorksList } from './railwayLists';

export class RailwayPanel implements Inspector {
  readonly element: HTMLElement;
  readonly actions: HTMLElement;
  private readonly heading = new InspectorHeading(glyph('train'));
  private readonly note = element('p', 'inspector-footnote', railwayPanelText.note);
  private readonly figures = new RailwayFiguresSection();
  private readonly slowdown: SlowdownSection;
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
    this.slowdown = new SlowdownSection(() => context.session.state);
    this.element = element(
      'div',
      'inspector railway-panel',
      this.heading.element,
      this.note,
      this.figures.element,
      this.slowdown.element,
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
    const isBuilt = figures.figures.trackLengthTiles > 0;
    const subtitle = isBuilt ? railwayPanelText.network(figures.figures.trackLengthTiles, figures.figures.circuitCount) : railwayPanelText.beingBuilt;
    this.heading.set(railwayPanelText.title(islandName(state, this.islandId)), subtitle);
    this.figures.update(figures);
    this.slowdown.update(figures);
    this.works.update(state, gameData, this.islandId);
    this.stations.update(figures);
    this.trains.update(figures);
    this.buyTrain.refresh();
    return true;
  }
}
