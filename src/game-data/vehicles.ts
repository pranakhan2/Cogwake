// Speeds and capacities of the vehicles that carry goods and people.

export interface TrainDefinition {
  readonly speedTilesPerSecond: number;
  /** Total units of goods the wagons hold, across all resources. */
  readonly cargoCapacityUnits: number;
  readonly passengerCapacity: number;
  /** How long the train waits at each stop to load and unload. */
  readonly stopDurationSeconds: number;
}

export interface SteamshipDefinition {
  readonly speedTilesPerSecond: number;
  /** Total units of goods the hold carries, across all resources. Ships carry no passengers. */
  readonly cargoCapacityUnits: number;
  /** How long the ship stays at a harbour to load and unload. */
  readonly dockDurationSeconds: number;
}

export interface VehicleDefinitions {
  readonly train: TrainDefinition;
  readonly steamship: SteamshipDefinition;
}

export const vehicleDefinitions: VehicleDefinitions = {
  train: {
    speedTilesPerSecond: 4,
    cargoCapacityUnits: 20,
    passengerCapacity: 8,
    stopDurationSeconds: 3,
  },
  steamship: {
    speedTilesPerSecond: 1.5,
    cargoCapacityUnits: 60,
    dockDurationSeconds: 6,
  },
};
