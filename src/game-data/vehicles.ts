// Speeds, capacities and prices of the vessels that ply between islands:
// steamships on the water and airships over everything. Which dock a vessel
// calls at is the building's business (`berths` in buildings.ts). Trains and
// their wagons are set out with the railway (railway.ts), hand carts with
// roads (roads.ts).

import type { ResourceAmounts } from './resources';

export type VesselKind = 'steamship' | 'airship';

export interface VesselDefinition {
  /** Water: the gentlest way round by sea. Air: a straight line over land and sea. */
  readonly travelsBy: 'water' | 'air';
  /** What the vessel costs when its route is opened; all of it comes back when the route closes. */
  readonly cost: ResourceAmounts;
  readonly speedTilesPerSecond: number;
  /** Total units of goods the hold carries, across all resources. Vessels carry no passengers. */
  readonly cargoCapacityUnits: number;
  /** How long the vessel stays at a dock to load and unload. */
  readonly dockDurationSeconds: number;
  /** If set, burning this fuel makes the vessel quicker; without any it flies at its usual speed. */
  readonly quickeningFuel?: QuickeningFuel;
}

/** A fuel no vessel needs but some go quicker for, taken at each setting out from the stores of the island its route was opened from. */
export interface QuickeningFuel {
  /** Burned on one trip out and back. */
  readonly perRoundTrip: ResourceAmounts;
  /** How much quicker the vessel then goes: 0.25 is a quarter. */
  readonly hurry: number;
}

export type VehicleDefinitions = Readonly<Record<VesselKind, VesselDefinition>>;

export const vehicleDefinitions: VehicleDefinitions = {
  steamship: {
    travelsBy: 'water',
    cost: {},
    speedTilesPerSecond: 1.5,
    cargoCapacityUnits: 60,
    dockDurationSeconds: 6,
  },
  // Less than half a ship's hold and twice as long at the dock: worth it where no ship can go, or where the sea way winds.
  airship: {
    travelsBy: 'air',
    cost: { wood: 12, steel: 6, brass: 8 },
    speedTilesPerSecond: 1.5,
    cargoCapacityUnits: 24,
    dockDurationSeconds: 14,
    quickeningFuel: { perRoundTrip: { aether: 1 }, hurry: 0.25 },
  },
};
