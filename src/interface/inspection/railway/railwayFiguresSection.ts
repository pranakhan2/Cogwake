// The railway panel's live figures: how long the track is, how many
// stations and trains it has, how much it moves a minute, how long things
// wait, and what slows it down. Plain measurements, never a score.

import type { GameState, LoopRailwaySlowdown } from '../../../simulation';
import { element, setTextIfChanged } from '../../dom/elements';
import { KeyedList } from '../../dom/KeyedList';
import { stationName } from '../../queries/names';
import type { RailwayFigures } from '../../queries/railwayFigures';
import { railwayPanelText } from '../../text';
import { inspectorSection } from '../Inspector';

/** One label and its value, updated in place. */
class FigureRow {
  readonly element: HTMLElement;
  private readonly value = element('dd', 'figure-row__value');

  constructor(label: string) {
    this.element = element('div', 'figure-row', element('dt', 'figure-row__label', label), this.value);
  }

  set(text: string): void {
    setTextIfChanged(this.value, text);
  }
}

export class RailwayFiguresSection {
  readonly element: HTMLElement;
  private readonly track = new FigureRow(railwayPanelText.trackLength);
  private readonly stations = new FigureRow(railwayPanelText.stationCount);
  private readonly trains = new FigureRow(railwayPanelText.trainCount);
  private readonly goods = new FigureRow(railwayPanelText.goodsPerMinute);
  private readonly passengers = new FigureRow(railwayPanelText.passengersPerMinute);
  private readonly wait = new FigureRow(railwayPanelText.averageWait);
  private readonly emptySpace = new FigureRow(railwayPanelText.emptySpace);

  constructor() {
    const rows = [this.track, this.stations, this.trains, this.goods, this.passengers, this.wait, this.emptySpace];
    this.element = inspectorSection(railwayPanelText.figures, element('dl', 'figure-rows', ...rows.map((row) => row.element)));
  }

  update(railwayFigures: RailwayFigures): void {
    const { figures } = railwayFigures;
    this.track.set(railwayPanelText.network(figures.trackLengthTiles, figures.circuitCount));
    this.stations.set(String(figures.stationCount));
    this.trains.set(String(railwayFigures.trains.length));
    this.goods.set(String(Math.round(figures.goodsPerMinute)));
    this.passengers.set(String(Math.round(figures.passengersPerMinute)));
    this.wait.set(figures.averageWaitSeconds === null ? railwayPanelText.none : railwayPanelText.seconds(Math.round(figures.averageWaitSeconds)));
    this.emptySpace.set(figures.emptyGoodsSpaceShare === null ? railwayPanelText.none : railwayPanelText.percent(figures.emptyGoodsSpaceShare));
  }
}

/** What holds the trains back, worst first, in plain words. */
export class SlowdownSection {
  readonly element: HTMLElement;
  private readonly lines: KeyedList<LoopRailwaySlowdown>;
  private readonly nothing = element('p', 'inspector-footnote', railwayPanelText.nothingSlowsIt);

  constructor(private readonly state: () => GameState) {
    this.lines = new KeyedList(element('div', 'slowdown-lines'), slowdownKey, () => {
      const line = element('p', 'inspector-text');
      return { element: line, update: (slowdown: LoopRailwaySlowdown) => setTextIfChanged(line, this.slowdownWords(slowdown)) };
    });
    this.element = inspectorSection(railwayPanelText.slowsIt, this.lines.container, this.nothing);
  }

  update(railwayFigures: RailwayFigures): void {
    const slowdowns = railwayFigures.figures.slowdowns;
    this.lines.update(slowdowns);
    this.nothing.hidden = slowdowns.length > 0;
  }

  private slowdownWords(slowdown: LoopRailwaySlowdown): string {
    switch (slowdown.kind) {
      case 'steepClimb':
        return railwayPanelText.steepClimb(Math.round(slowdown.secondsPerMinute));
      case 'mergeQueue':
        return railwayPanelText.mergeQueue(Math.round(slowdown.secondsPerMinute));
      case 'tooFewTrains':
        return railwayPanelText.tooFewTrains(Math.round(slowdown.longestWaitSeconds));
      case 'unservedStation':
        return railwayPanelText.unservedStation(stationName(this.state(), slowdown.stationId), Math.round(slowdown.secondsSinceLastTrain));
    }
  }
}

function slowdownKey(slowdown: LoopRailwaySlowdown): string {
  switch (slowdown.kind) {
    case 'steepClimb':
    case 'mergeQueue':
      return `${slowdown.kind}:${slowdown.tile.column},${slowdown.tile.row}`;
    case 'tooFewTrains':
      return slowdown.kind;
    case 'unservedStation':
      return `${slowdown.kind}:${slowdown.stationId}`;
  }
}
