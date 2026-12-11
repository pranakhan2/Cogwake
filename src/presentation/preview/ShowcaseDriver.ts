// Development only. Runs the showcase world without the simulation's
// systems: trains shuttle along their lines with stops, ships sail back and
// forth between harbours, and walking workers stroll their paths. Ticks and
// previous positions behave exactly as the real Simulation's do, so the
// presentation can be judged as it will look in play. Commands go to a real
// Simulation over the same state, so building and laying track still work.

import type { GameData } from '../../game-data';
import type { Command, CommandResult, GameState, TileCoordinate, TrainLine, SeaRoute } from '../../simulation';
import { Simulation, shipPlacement, trainCarPlacements, trainRouteTiles } from '../../simulation';
import type { WorldDriver } from '../../session/WorldDriver';
import type { Showcase } from './showcaseState';

export class ShowcaseDriver implements WorldDriver {
  private readonly commandRunner: Simulation;
  private unspentTicks = 0;
  private readonly walkDirections = new Map<string, number>();
  /** Extra work done every tick, such as the preview's construction run. */
  onTick: ((tickSeconds: number) => void) | null = null;

  constructor(private readonly showcase: Showcase, readonly gameData: GameData) {
    this.commandRunner = new Simulation(showcase.state, gameData);
  }

  get state(): GameState {
    return this.showcase.state;
  }

  get tickProgress(): number {
    return this.unspentTicks;
  }

  advance(elapsedSeconds: number): number {
    const available = this.unspentTicks + elapsedSeconds * this.gameData.simulation.ticksPerSecond;
    const wholeTicks = Math.min(Math.floor(available), this.gameData.simulation.maximumTicksPerAdvance);
    this.unspentTicks = available - Math.floor(available);
    for (let tick = 0; tick < wholeTicks; tick += 1) {
      this.runTick();
    }
    return wholeTicks;
  }

  submit(command: Command): CommandResult {
    return this.commandRunner.submit(command);
  }

  private runTick(): void {
    const tickSeconds = 1 / this.gameData.simulation.ticksPerSecond;
    for (const line of Object.values(this.state.trainLines)) {
      this.moveTrain(line, tickSeconds);
    }
    for (const route of Object.values(this.state.seaRoutes)) {
      this.moveShip(route, tickSeconds);
    }
    this.moveWalkers(tickSeconds);
    this.onTick?.(tickSeconds);
    this.state.tick += 1;
  }

  private moveTrain(line: TrainLine, tickSeconds: number): void {
    const train = line.train;
    train.previousPosition = train.position;
    const lengthTiles = Math.max(trainRouteTiles(this.state, line).length - 1, 0);
    const shuttle = shuttleAlong(train.distanceAlongRouteTiles, train.travelDirection === 'towardsLastStop', lengthTiles,
      this.gameData.vehicles.train.speedTilesPerSecond * tickSeconds, train.stoppedAt?.secondsUntilDeparture ?? null,
      this.gameData.vehicles.train.stopDurationSeconds, tickSeconds);
    train.distanceAlongRouteTiles = shuttle.distance;
    train.travelDirection = shuttle.forwards ? 'towardsLastStop' : 'towardsFirstStop';
    const endStationId = line.stopStationIds[shuttle.forwards ? 0 : line.stopStationIds.length - 1] ?? '';
    train.stoppedAt = shuttle.secondsUntilDeparture === null ? null : { stationId: endStationId, secondsUntilDeparture: shuttle.secondsUntilDeparture };
    train.position = trainCarPlacements(this.state, line, 0, 0)[0]?.position ?? train.position;
  }

  private moveShip(route: SeaRoute, tickSeconds: number): void {
    const ship = route.ship;
    ship.previousPosition = ship.position;
    const shuttle = shuttleAlong(ship.distanceAlongPathTiles, ship.travelDirection === 'outbound', route.waterPath.length - 1,
      this.gameData.vehicles.steamship.speedTilesPerSecond * tickSeconds, ship.dockedAt?.secondsUntilDeparture ?? null,
      this.gameData.vehicles.steamship.dockDurationSeconds, tickSeconds);
    ship.distanceAlongPathTiles = shuttle.distance;
    ship.travelDirection = shuttle.forwards ? 'outbound' : 'return';
    const harbourId = shuttle.forwards ? route.originHarbourId : route.destinationHarbourId;
    ship.dockedAt = shuttle.secondsUntilDeparture === null ? null : { harbourId, secondsUntilDeparture: shuttle.secondsUntilDeparture };
    ship.position = shipPlacement(route).position;
  }

  private moveWalkers(tickSeconds: number): void {
    const step = this.gameData.workers.walkingSpeedTilesPerSecond * tickSeconds;
    for (const [workerId, path] of this.showcase.walkingPaths) {
      const worker = this.state.workers[workerId];
      if (worker === undefined || worker.activity.kind !== 'walking') {
        continue;
      }
      const direction = this.walkDirections.get(workerId) ?? 1;
      const lengthTiles = Math.max(path.length - 1, 0);
      let distance = worker.activity.distanceAlongLegTiles + direction * step;
      if (distance >= lengthTiles || distance <= 0) {
        this.walkDirections.set(workerId, -direction);
        distance = Math.min(Math.max(distance, 0), lengthTiles);
      }
      worker.activity.distanceAlongLegTiles = distance;
      worker.previousPosition = worker.position;
      worker.position = pointOnPath(path, distance);
    }
  }
}

interface ShuttleStep {
  readonly distance: number;
  /** True while heading towards the far end of the route. */
  readonly forwards: boolean;
  /** Null while moving; otherwise the wait left at the end stop. */
  readonly secondsUntilDeparture: number | null;
}

/** One tick of a vehicle running end to end and back, pausing at each end. */
function shuttleAlong(
  distance: number,
  forwards: boolean,
  lengthTiles: number,
  stepTiles: number,
  secondsUntilDeparture: number | null,
  stopSeconds: number,
  tickSeconds: number,
): ShuttleStep {
  if (secondsUntilDeparture !== null) {
    const remaining = secondsUntilDeparture - tickSeconds;
    return remaining > 0 ? { distance, forwards, secondsUntilDeparture: remaining } : { distance, forwards, secondsUntilDeparture: null };
  }
  const moved = distance + (forwards ? stepTiles : -stepTiles);
  if (moved >= lengthTiles) {
    return { distance: lengthTiles, forwards: false, secondsUntilDeparture: stopSeconds };
  }
  if (moved <= 0) {
    return { distance: 0, forwards: true, secondsUntilDeparture: stopSeconds };
  }
  return { distance: moved, forwards, secondsUntilDeparture: null };
}

function pointOnPath(path: readonly TileCoordinate[], distance: number): TileCoordinate {
  const fromIndex = Math.min(Math.floor(distance), Math.max(path.length - 2, 0));
  const from = path[fromIndex] ?? { column: 0, row: 0 };
  const to = path[fromIndex + 1] ?? from;
  const blend = distance - fromIndex;
  return { column: from.column + (to.column - from.column) * blend, row: from.row + (to.row - from.row) * blend };
}
