// Speeds and capacities of ships. Trains and their wagons are set out with
// the railway (railway.ts), hand carts with roads (roads.ts).

export interface SteamshipDefinition {
  readonly speedTilesPerSecond: number;
  /** Total units of goods the hold carries, across all resources. Ships carry no passengers. */
  readonly cargoCapacityUnits: number;
  /** How long the ship stays at a harbour to load and unload. */
  readonly dockDurationSeconds: number;
}

export interface VehicleDefinitions {
  readonly steamship: SteamshipDefinition;
}

export const vehicleDefinitions: VehicleDefinitions = {
  steamship: {
    speedTilesPerSecond: 1.5,
    cargoCapacityUnits: 60,
    dockDurationSeconds: 6,
  },
};
