// Owns the GameState and moves it forward in fixed ticks. The presentation
// calls `advance` every frame with the real time elapsed and changes the
// world only through `submit`.

import { gameData as defaultGameData, type GameData } from '../game-data';
import type { Command, CommandResult } from './commands/commandTypes';
import { executeCommand } from './commands/executeCommand';
import { advanceCartSystem } from './economy/cartSystem';
import { advanceConstruction } from './economy/constructionSystem';
import { advanceRebuilding } from './economy/rebuilding';
import { advanceProduction } from './economy/productionSystem';
import type { GameState } from './GameState';
import { advanceNaturalResources } from './naturalResources/naturalResourceSystem';
import { advanceCommuting } from './population/commutingSystem';
import { feedCottages } from './population/foodSystem';
import { assignJobs } from './population/jobAssignmentSystem';
import { welcomeSettlers } from './population/settlementSystem';
import { checkMilestones } from './progression/milestoneSystem';
import type { SimulationSystem } from './SimulationSystem';
import { advanceShips } from './shipping/shipSystem';
import { advanceRailways } from './trains/railwaySystem';
import { advanceWorks } from './works/worksSystem';

/**
 * The systems run once per tick, in this order:
 *
 * 1. Settlement — settlers come to islands with spare beds, food and work.
 * 2. Job assignment — unemployed workers find a reachable vacancy, or else
 *    a construction site or works to build.
 * 3. Commuting — workers rest, work shifts, walk and wait for trains.
 * 4. Construction — sites rise; finished ones become working buildings.
 *    Homes being rebuilt move on too, with their residents still in them.
 * 5. Works — track, roads and stations are built step by step. A road or
 *    station goes into the world as each step is finished; a circuit of
 *    track joins the railway when its last step is, and the island's first
 *    loop brings the company's free first train with it.
 * 6. Production — producers with workers on site make progress, as fast
 *    as the land in their working area allows.
 * 7. Natural resources — finished batches are taken from the land, the
 *    land grows back, and each producer's stock in reach is measured.
 * 8. Carts — hand carts fetch output and deliver supplies between buildings,
 *    storehouses and station platforms.
 * 9. Food — cottages refill their pantries from what they can walk to, and eat.
 * 10. Railways — trains route themselves by supply and demand, move, and
 *     load and unload goods and passengers.
 * 11. Ships — ships sail, load and unload cargo.
 * 12. Milestones — check the current milestone against the tick's results.
 *
 * Workers settle where they are before anything is built or produced; goods
 * produced this tick can be collected in the same tick; milestones see the
 * finished tick.
 */
export const simulationSystemsInOrder: readonly SimulationSystem[] = [
  welcomeSettlers,
  assignJobs,
  advanceCommuting,
  advanceConstruction,
  advanceRebuilding,
  advanceWorks,
  advanceProduction,
  advanceNaturalResources,
  advanceCartSystem,
  feedCottages,
  advanceRailways,
  advanceShips,
  checkMilestones,
];

/** Absorbs floating-point error so that, say, three 0.1 s frames make exactly three ticks. */
const tickRoundingTolerance = 1e-9;

export class Simulation {
  private readonly gameState: GameState;
  private readonly data: GameData;
  /** Time received from `advance` not yet spent on a whole tick, in ticks (always below 1). */
  private unspentTicks = 0;

  constructor(state: GameState, data: GameData = defaultGameData) {
    this.gameState = state;
    this.data = data;
  }

  /** The live world. Read it freely; change it only through `submit`. */
  get state(): GameState {
    return this.gameState;
  }

  get gameData(): GameData {
    return this.data;
  }

  /**
   * How far the clock is between the latest tick and the next, from 0 to 1.
   * Draw a moving thing at previousPosition + (position − previousPosition) × tickProgress.
   */
  get tickProgress(): number {
    return this.unspentTicks;
  }

  /**
   * Runs as many whole ticks as `elapsedSeconds` (plus any earlier remainder)
   * covers, at most `maximumTicksPerAdvance`, and returns how many ran.
   */
  advance(elapsedSeconds: number): number {
    if (!Number.isFinite(elapsedSeconds) || elapsedSeconds <= 0) {
      return 0;
    }
    const availableTicks = this.unspentTicks + elapsedSeconds * this.data.simulation.ticksPerSecond;
    const wholeTicks = Math.floor(availableTicks + tickRoundingTolerance);
    const ticksToRun = Math.min(wholeTicks, this.data.simulation.maximumTicksPerAdvance);
    this.unspentTicks = Math.max(0, availableTicks - wholeTicks);
    for (let tick = 0; tick < ticksToRun; tick += 1) {
      this.runOneTick();
    }
    return ticksToRun;
  }

  /** Carries out a player action at once, between ticks. */
  submit(command: Command): CommandResult {
    return executeCommand(this.gameState, this.data, command);
  }

  private runOneTick(): void {
    rememberPreviousPositions(this.gameState);
    for (const system of simulationSystemsInOrder) {
      system(this.gameState, this.data);
    }
    this.gameState.tick += 1;
  }
}

/**
 * Lets the presentation blend workers and ships from where they were a tick
 * ago. Trains blend by their odometer and carts by their seconds along their
 * leg (see trainCarPlacements and cartPlacements), so they need nothing here.
 */
function rememberPreviousPositions(state: GameState): void {
  for (const worker of Object.values(state.workers)) {
    worker.previousPosition = worker.position;
  }
  for (const seaRoute of Object.values(state.seaRoutes)) {
    seaRoute.ship.previousPosition = seaRoute.ship.position;
  }
}
