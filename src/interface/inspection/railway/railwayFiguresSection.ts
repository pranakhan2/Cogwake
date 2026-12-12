// The railway panel's live figures: how long the track is, how many
// stations and trains it has, how long a lap takes, how much it moves a
// minute, and what slows it down. Plain measurements, never a score.

import { element, setTextIfChanged } from '../../dom/elements';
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
  private readonly lap = new FigureRow(railwayPanelText.lapTime);
  private readonly goods = new FigureRow(railwayPanelText.goodsPerMinute);
  private readonly passengers = new FigureRow(railwayPanelText.passengersPerMinute);
  private readonly emptySpace = new FigureRow(railwayPanelText.emptySpace);
  private readonly lapLabel: HTMLElement;

  constructor() {
    this.lapLabel = this.lap.element.firstElementChild as HTMLElement;
    const rows = [this.track, this.stations, this.trains, this.lap, this.goods, this.passengers, this.emptySpace];
    this.element = inspectorSection(railwayPanelText.figures, element('dl', 'figure-rows', ...rows.map((row) => row.element)));
  }

  update(figures: RailwayFigures): void {
    const { summary, throughput } = figures;
    const branches = summary.branchCount > 0 ? ` · ${railwayPanelText.branches(summary.branchCount)}` : '';
    this.track.set(railwayPanelText.tiles(summary.trackLengthTiles) + branches);
    this.stations.set(String(summary.stationCount));
    this.trains.set(String(figures.trains.length));
    setTextIfChanged(this.lapLabel, summary.isLoop ? railwayPanelText.lapTime : railwayPanelText.roundTrip);
    this.lap.set(figures.lapSeconds === null ? railwayPanelText.noLap : railwayPanelText.seconds(Math.round(figures.lapSeconds)));
    this.goods.set(String(Math.round(throughput.cargoUnitsPerMinute)));
    this.passengers.set(String(Math.round(throughput.passengersPerMinute)));
    this.emptySpace.set(figures.trains.length === 0 ? railwayPanelText.noLap : railwayPanelText.percent(throughput.idleCargoCapacityShare));
  }
}

/** What holds the trains back: the stiffest climb, the bridges, and on an open line the wait to turn round. */
export class SlowdownSection {
  readonly element: HTMLElement;
  private readonly climb = element('p', 'inspector-text');
  private readonly bridges = element('p', 'inspector-footnote');
  private readonly convoy = element('p', 'inspector-footnote', railwayPanelText.convoyWaits);

  constructor() {
    this.element = inspectorSection(railwayPanelText.slowsIt, this.climb, this.bridges, this.convoy);
  }

  update(figures: RailwayFigures): void {
    const climb = figures.slowestClimb;
    const seconds = climb === null ? 0 : Math.round(climb.seconds);
    // A climb over in under a second holds nobody up: not worth a word.
    setTextIfChanged(
      this.climb,
      climb === null || seconds < 1 ? railwayPanelText.noClimbs : railwayPanelText.slowestClimb(climb.climbLevels, climb.lengthTiles, seconds),
    );
    const bridgeCount = figures.summary.bridges.length;
    this.bridges.hidden = bridgeCount === 0;
    setTextIfChanged(this.bridges, railwayPanelText.bridgeCount(bridgeCount));
    this.convoy.hidden = figures.summary.isLoop || figures.trains.length === 0;
  }
}
