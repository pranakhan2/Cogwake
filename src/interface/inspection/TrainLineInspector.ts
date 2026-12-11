// The inspector for a train line: its stops in order (marking where the
// train is heading), the cargo and passengers aboard, and removing the line.

import type { GameData } from '../../game-data';
import {
  currentMilestone,
  stopDistancesAlongRoute,
  type BuildingId,
  type GameState,
  type TrainLine,
  type TrainLineId,
} from '../../simulation';
import { element, setTextIfChanged } from '../dom/elements';
import { glyph } from '../dom/glyphs';
import { KeyedList } from '../dom/KeyedList';
import type { InterfaceContext } from '../InterfaceContext';
import { buildingName } from '../queries/names';
import { confirmationText, inspectionLabels, railwayText } from '../text';
import { inspectorActions, inspectorSection, InspectorHeading, type Inspector } from './Inspector';
import { StorageRows, type StorageRow } from './StorageRows';

interface StopEntry {
  readonly stationId: BuildingId;
  readonly name: string;
  readonly isTrainHeadingHere: boolean;
}

export class TrainLineInspector implements Inspector {
  readonly element: HTMLElement;
  readonly actions: HTMLElement;
  private readonly heading = new InspectorHeading(glyph('track'));
  private readonly stops: KeyedList<StopEntry>;
  private readonly cargo: StorageRows;
  private readonly cargoTotal = element('p', 'inspector-footnote');
  private readonly passengers = element('p', 'inspector-text');
  private readonly milestoneNote = element('p', 'inspector-footnote');

  constructor(
    private readonly context: InterfaceContext,
    private readonly trainLineId: TrainLineId,
  ) {
    const session = context.session;
    this.cargo = new StorageRows(session.gameData, inspectionLabels.noCargo);
    this.stops = new KeyedList(element('ol', 'stop-list'), (stop) => stop.stationId, (stop) => this.createStopRow(stop.stationId));
    this.element = element(
      'div',
      'inspector train-line-inspector',
      this.heading.element,
      inspectorSection(inspectionLabels.stops, this.stops.container, this.milestoneNote),
      inspectorSection(inspectionLabels.cargoAboard, this.cargo.element, this.cargoTotal),
      inspectorSection(inspectionLabels.passengers, this.passengers),
    );
    this.actions = inspectorActions([
      {
        label: inspectionLabels.removeTrainLine,
        glyph: 'demolish',
        style: 'destructive',
        testId: 'remove-train-line',
        onPress: () => void this.confirmRemoval(),
      },
    ]);
  }

  refresh(): boolean {
    const { state, gameData } = this.context.session;
    const line = state.trainLines[this.trainLineId];
    if (line === undefined) {
      return false;
    }
    const train = line.train;
    const headingToId = stopTrainIsHeadingTo(state, line);
    const headingToName = buildingName(state, gameData, headingToId);
    this.heading.set(
      inspectionLabels.trainLineName(line.stopStationIds.length),
      train.stoppedAt === null
        ? inspectionLabels.trainStatusMoving(headingToName)
        : inspectionLabels.trainStatusStopped(headingToName),
    );
    this.stops.update(
      line.stopStationIds.map((stationId) => ({
        stationId,
        name: buildingName(state, gameData, stationId),
        isTrainHeadingHere: stationId === headingToId,
      })),
    );
    this.cargo.update(cargoRows(line, state, gameData));
    const cargoUnits = train.cargo.reduce((total, load) => total + load.amount, 0);
    setTextIfChanged(this.cargoTotal, inspectionLabels.holdLoad(cargoUnits, gameData.vehicles.train.cargoCapacityUnits));
    setTextIfChanged(
      this.passengers,
      inspectionLabels.passengerCount(train.passengerWorkerIds.length, gameData.vehicles.train.passengerCapacity),
    );
    this.updateMilestoneNote(state);
    return true;
  }

  /** While the railway milestone waits for its first delivery, say that is all it needs. */
  private updateMilestoneNote(state: GameState): void {
    const milestone = currentMilestone(state, this.context.session.gameData);
    const isWaitingForCargo =
      milestone !== null &&
      milestone.condition.kind === 'cargoDeliveredByTrain' &&
      state.statistics.cargoUnitsDeliveredByTrain < milestone.condition.cargoUnits;
    this.milestoneNote.hidden = !isWaitingForCargo;
    if (milestone !== null && isWaitingForCargo) {
      setTextIfChanged(this.milestoneNote, railwayText.milestoneWaitsForCargo(milestone.title));
    }
  }

  private createStopRow(stationId: BuildingId) {
    const name = element('span', 'stop-list__name');
    const row = element('li', 'stop-list__stop', element('span', 'stop-list__marker'), name);
    // Each stop inspects its station when tapped.
    row.setAttribute('role', 'button');
    row.tabIndex = 0;
    row.addEventListener('click', (event) => {
      event.stopPropagation();
      this.context.session.interaction.select({ kind: 'building', buildingId: stationId });
    });
    return {
      element: row,
      update: (stop: StopEntry) => {
        setTextIfChanged(name, stop.name);
        row.classList.toggle('is-next', stop.isTrainHeadingHere);
      },
    };
  }

  private async confirmRemoval(): Promise<void> {
    const { session, modals } = this.context;
    const confirmed = await modals.confirm({
      title: confirmationText.removeTrainLineTitle,
      body: confirmationText.removeTrainLineBody,
      confirmLabel: confirmationText.removeTrainLineConfirm,
      cancelLabel: confirmationText.cancel,
      isDestructive: true,
    });
    if (confirmed) {
      session.submit({ kind: 'removeTrainLine', trainLineId: this.trainLineId });
    }
  }
}

/** Cargo grouped by resource and destination stop: "12 wood → Station 2". */
function cargoRows(line: TrainLine, state: GameState, data: GameData): StorageRow[] {
  const rows = new Map<string, StorageRow>();
  for (const load of line.train.cargo) {
    const key = `${load.resource}:${load.destinationStationId}`;
    const previous = rows.get(key);
    rows.set(key, {
      resource: load.resource,
      amount: (previous?.amount ?? 0) + load.amount,
      capacity: null,
      note: inspectionLabels.cargoDestination(buildingName(state, data, load.destinationStationId)),
    });
  }
  return [...rows.values()];
}

/** The stop the train is standing at, or else the next one it will reach in its travel direction. */
function stopTrainIsHeadingTo(state: GameState, line: TrainLine): BuildingId {
  const train = line.train;
  if (train.stoppedAt !== null) {
    return train.stoppedAt.stationId;
  }
  const stopDistances = stopDistancesAlongRoute(state, line);
  const stopsInTravelOrder = line.stopStationIds.map((stationId, index) => ({ stationId, distance: stopDistances[index] ?? 0 }));
  if (train.travelDirection === 'towardsFirstStop') {
    stopsInTravelOrder.reverse();
  }
  const isAhead = (distance: number) =>
    train.travelDirection === 'towardsLastStop'
      ? distance > train.distanceAlongRouteTiles
      : distance < train.distanceAlongRouteTiles;
  const next = stopsInTravelOrder.find((stop) => isAhead(stop.distance)) ?? stopsInTravelOrder[stopsInTravelOrder.length - 1];
  return next?.stationId ?? line.stopStationIds[0] ?? '';
}
