// Development only. Runs the railway scenario with the real Simulation, so
// trains, hand carts and works behave as in play. The scenario's producers
// have no workers yet, so their output is topped up every tick and the
// storehouses are kept from filling: the carts always have goods to fetch
// and the roads stay busy.

import type { GameData } from '../../game-data';
import { resourceKinds } from '../../game-data';
import { layCircuitCommandFor, Simulation, type Command, type CommandResult, type GameState } from '../../simulation';
import type { WorldDriver } from '../../session/WorldDriver';
import type { RailwayScenario } from './railwayScenario';

/** A storehouse holding more than this share of its room is emptied back to the lower share. */
const fullestStorehouseShare = 0.6;
const emptiedStorehouseShare = 0.3;

export class RailwayScenarioDriver implements WorldDriver {
  private readonly simulation: Simulation;
  /** What the Simulation said to the scenario's track works, for checking in the preview. */
  readonly worksResult: CommandResult | null;

  constructor(scenario: RailwayScenario, readonly gameData: GameData) {
    this.simulation = new Simulation(scenario.state, gameData);
    this.worksResult = scenario.worksPlan === null ? null : this.simulation.submit(layCircuitCommandFor(scenario.worksPlan));
  }

  get state(): GameState {
    return this.simulation.state;
  }

  get tickProgress(): number {
    return this.simulation.tickProgress;
  }

  advance(elapsedSeconds: number): number {
    const ticks = this.simulation.advance(elapsedSeconds);
    if (ticks > 0) {
      this.restockProducers();
    }
    return ticks;
  }

  submit(command: Command): CommandResult {
    return this.simulation.submit(command);
  }

  private restockProducers(): void {
    for (const building of Object.values(this.state.buildings)) {
      const definition = this.gameData.buildings[building.kind];
      const outputs = definition.production?.outputs ?? {};
      const room = definition.storageCapacityPerResource;
      for (const resource of resourceKinds) {
        const held = building.storage[resource] ?? 0;
        if ((outputs[resource] ?? 0) > 0) {
          building.storage[resource] = room;
        } else if (definition.production === null && definition.housing === null && held > room * fullestStorehouseShare) {
          building.storage[resource] = Math.round(room * emptiedStorehouseShare);
        }
      }
    }
  }
}
