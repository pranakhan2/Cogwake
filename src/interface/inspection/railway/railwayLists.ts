// The railway panel's lists: each station with what waits on its platform,
// each train with its wagons and what it is doing, and the works still
// being built. A tap on a row opens that station, train or works.

import type { GameData } from '../../../game-data';
import type { GameState, LoopTrain } from '../../../simulation';
import { button, element, setTextIfChanged, setVisible } from '../../dom/elements';
import { KeyedList } from '../../dom/KeyedList';
import type { InterfaceContext } from '../../InterfaceContext';
import { amountsAsList, describeAmounts } from '../../queries/affordability';
import { trainName } from '../../queries/names';
import type { RailwayFigures, StationFigures } from '../../queries/railwayFigures';
import { worksFocusTile, worksReportOf, type WorksReport } from '../../queries/worksReport';
import { trainActivityWords } from '../../queries/trainWords';
import { railwayPanelText, trainText, worksText } from '../../text';
import { inspectorSection } from '../Inspector';
import { countWagons } from './WagonChooser';

/** A row with a title and a line under it; pressing it runs `open`. */
function listRow(className: string, open: () => void) {
  const title = element('span', 'railway-row__title');
  const detail = element('span', 'railway-row__detail');
  const row = button(`railway-row ${className}`, [title, detail], open);
  return {
    element: row,
    show: (titleText: string, detailText: string) => {
      setTextIfChanged(title, titleText);
      setTextIfChanged(detail, detailText);
    },
  };
}

export class StationList {
  readonly element: HTMLElement;
  private readonly rows: KeyedList<StationFigures>;
  private readonly empty = element('p', 'inspector-footnote', railwayPanelText.noStations);

  constructor(private readonly context: InterfaceContext) {
    this.rows = new KeyedList(element('div', 'railway-rows'), (station) => station.stationId, (station) => this.createRow(station));
    this.element = inspectorSection(railwayPanelText.stations, this.rows.container, this.empty);
  }

  update(figures: RailwayFigures): void {
    this.rows.update(figures.stations);
    setVisible(this.empty, figures.stations.length === 0);
  }

  private createRow(station: StationFigures) {
    const { session } = this.context;
    const tile = figuresStationTile(this.context, station);
    const row = listRow('railway-row--station', () => tile !== null && session.interaction.select({ kind: 'tile', tile }));
    return {
      element: row.element,
      update: (current: StationFigures) => {
        const goods = describeAmounts(amountsAsList(current.waiting, session.gameData), session.gameData);
        const passengers = current.passengersWaiting > 0 ? railwayPanelText.passengersWaiting(current.passengersWaiting) : '';
        const waiting = [goods, passengers].filter((words) => words !== '').join(' · ');
        const detail = current.hasTrainService ? waiting || railwayPanelText.nothingWaiting : railwayPanelText.noTrainCalls;
        row.show(current.name, detail);
      },
    };
  }
}

function figuresStationTile(context: InterfaceContext, station: StationFigures) {
  for (const railway of Object.values(context.session.state.railways)) {
    const found = railway.stations[station.stationId];
    if (found !== undefined) {
      return found.tile;
    }
  }
  return null;
}

export class TrainList {
  readonly element: HTMLElement;
  private readonly rows: KeyedList<LoopTrain>;
  private readonly empty = element('p', 'inspector-footnote', railwayPanelText.noTrains);
  /** Trains bought but not yet set down on the track. */
  private onTheWay = new Set<string>();

  constructor(private readonly context: InterfaceContext) {
    this.rows = new KeyedList(element('div', 'railway-rows'), (train) => train.id, (train) => this.createRow(train));
    this.element = inspectorSection(railwayPanelText.trains, this.rows.container, this.empty);
  }

  update(figures: RailwayFigures): void {
    this.onTheWay = new Set(figures.railway.trainsOnTheWay.map((delivery) => delivery.train.id));
    this.rows.update(figures.trains);
    setVisible(this.empty, figures.trains.length === 0);
  }

  private createRow(train: LoopTrain) {
    const { session } = this.context;
    const row = listRow('railway-row--train', () => session.interaction.select({ kind: 'train', trainId: train.id }));
    row.element.dataset.testid = 'railway-train-row';
    return {
      element: row.element,
      update: (current: LoopTrain) => {
        const counts = countWagons(current.wagons);
        row.show(trainName(current.id), `${trainText.wagonsSummary(counts.goodsWagons, counts.carriages)} · ${trainActivityWords(session.state, session.gameData, current, this.onTheWay.has(current.id))}`);
      },
    };
  }
}

export class WorksList {
  readonly element: HTMLElement;
  private readonly rows: KeyedList<WorksReport>;

  constructor(private readonly context: InterfaceContext) {
    this.rows = new KeyedList(element('div', 'railway-rows'), (report) => report.works.id, (report) => this.createRow(report));
    this.element = inspectorSection(railwayPanelText.worksUnderWay, this.rows.container);
  }

  update(state: GameState, data: GameData, islandId: string): void {
    const reports = Object.values(state.works)
      .filter((works) => works.islandId === islandId)
      .map((works) => worksReportOf(state, data, works));
    this.rows.update(reports);
    setVisible(this.element, reports.length > 0);
  }

  private createRow(report: WorksReport) {
    const { session } = this.context;
    const tile = worksFocusTile(report.works);
    const row = listRow('railway-row--works', () => tile !== null && session.interaction.select({ kind: 'tile', tile }));
    return {
      element: row.element,
      update: (current: WorksReport) => {
        const seconds = Number.isFinite(current.secondsToGo) ? worksText.secondsToGo(Math.ceil(current.secondsToGo)) : '';
        row.show(worksText.inProgress(worksText[current.works.kind], Math.round(current.progress * 100)), seconds);
      },
    };
  }
}
