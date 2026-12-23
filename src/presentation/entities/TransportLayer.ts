// Everything of the railways and roads the world draws, from one
// TransportWorld: the graded ground under track, roads and buildings, the
// track and its works, station platforms, roads and road bridges, trains and
// hand carts. Each frame it notices what changed: a new layout regrades the
// ground and rebuilds the track and roads on it; a works tile reaching its
// next stage redraws only the works; trains and carts move every frame.

import { Group, type Object3D } from 'three';
import type { TileCoordinate } from '../../simulation';
import { everyTrackTile, type LoopRailway } from '../../simulation/loopRailway';
import type { TransportWorld } from '../transportWorld';
import type { GroundFormations } from '../world/groundFormations';
import type { GroundOverlay } from '../world/GroundOverlay';
import { groundFormationsFor } from './groundGrading';
import { tileKeyOf } from './railway/drawnTrackPieces';
import { TrackLayer, worksStageKey } from './railway/TrackLayer';
import { makeUpKeyOf, TrainViews } from './railway/TrainViews';
import { CartViews, type CartAnimationReadout } from './roads/CartViews';
import { RoadLayer, roadWorksKey } from './roads/RoadLayer';

export interface TransportLayerGround {
  readonly overlay: GroundOverlay;
  readonly groundHeightAt: (x: number, z: number) => number;
  /** Reshapes the terrain to the formations; everything drawn on the ground is rebuilt after it. */
  gradeGround(formations: GroundFormations): void;
}

export class TransportLayer {
  readonly object = new Group();
  private readonly track: TrackLayer;
  private readonly trains = new TrainViews();
  private readonly roads: RoadLayer;
  private readonly carts: CartViews;
  /** What was last drawn; null forces a redraw. */
  private layoutKey: string | null = null;
  private trackWorksKey: string | null = null;
  private roadWorksStageKey: string | null = null;
  private trainsKey: string | null = null;
  private occupied: TileCoordinate[] = [];

  constructor(private readonly ground: TransportLayerGround) {
    this.object.name = 'transport';
    this.track = new TrackLayer(ground.groundHeightAt);
    this.roads = new RoadLayer(ground.overlay, ground.groundHeightAt);
    this.carts = new CartViews(ground.groundHeightAt);
    this.object.add(this.track.object, this.trains.object, this.roads.object, this.carts.object);
  }

  /**
   * Brings the drawn railways and roads up to date with the world. Returns
   * true when the layout changed, so the caller can clear scenery off the
   * newly occupied tiles.
   */
  synchronise(world: TransportWorld): boolean {
    const railways = Object.values(world.railways);
    const layoutKey = layoutKeyOf(world, railways);
    const layoutChanged = layoutKey !== this.layoutKey;
    if (layoutChanged) {
      this.layoutKey = layoutKey;
      this.ground.gradeGround(groundFormationsFor({ ...world, railways }));
      this.track.showRailways(railways);
      this.occupied = occupiedTilesOf(world, railways);
      this.trackWorksKey = null;
      this.roadWorksStageKey = null;
    }
    const trackWorksKey = worksStageKey(world.trackWorks);
    if (trackWorksKey !== this.trackWorksKey) {
      this.trackWorksKey = trackWorksKey;
      this.track.showWorks(world.trackWorks, world.railways, world.map);
    }
    const roadStageKey = roadWorksKey(world.roadWorks);
    if (roadStageKey !== this.roadWorksStageKey) {
      this.roadWorksStageKey = roadStageKey;
      this.roads.showRoads(world.roads, world.roadWorks);
    }
    const trainsKey = railways.map((railway) => Object.values(railway.trains).map((train) => `${train.id}/${makeUpKeyOf(train)}`).join(';')).join('|');
    if (layoutChanged || trainsKey !== this.trainsKey) {
      this.trainsKey = trainsKey;
      this.trains.synchronise(railways);
    }
    return layoutChanged;
  }

  update(world: TransportWorld, tickProgress: number, deltaSeconds: number): void {
    this.track.update(deltaSeconds);
    this.trains.update(Object.values(world.railways), world.railwaySettings, world.tick, tickProgress, deltaSeconds);
    this.carts.update(world.carts, world.roads, world.tick, tickProgress, deltaSeconds);
  }

  /** Tiles under track and roads, finished or being built: scenery keeps off them. */
  get occupiedTiles(): readonly TileCoordinate[] {
    return this.occupied;
  }

  /** How every cart in sight is animated, for development checks. */
  cartAnimations(): CartAnimationReadout[] {
    return this.carts.animations();
  }

  /** A train's locomotive, for the selection ring. */
  locomotiveOf(trainId: string): Object3D | null {
    return this.trains.locomotiveOf(trainId);
  }

  /** Train cars, for picking by distance on screen. */
  *trainCars(): Iterable<Object3D> {
    for (const train of this.trains.object.children) {
      yield* train.children;
    }
  }

  dispose(): void {
    this.track.dispose();
    this.trains.dispose();
    this.roads.dispose();
    this.carts.dispose();
  }
}

/** Everything that changes the shape of the ground or the laid track, as one string. */
function layoutKeyOf(world: TransportWorld, railways: readonly LoopRailway[]): string {
  const railwayKeys = railways.map((railway) => {
    const tiles = Object.values(railway.track).map((trackTile) => `${tileKeyOf(trackTile.tile)}@${trackTile.railLevel}${trackTile.hasLevelCrossing ? 'x' : ''}`);
    const stations = [...Object.values(railway.stations), ...Object.values(railway.closedStations)].map((station) => tileKeyOf(station.tile));
    return `${railway.islandId}:${railway.trackRevision}:${tiles.join(';')}:${stations.join(';')}`;
  });
  const works = [...world.trackWorks, ...world.roadWorks].map((work) => work.newTiles.map((tile) => tileKeyOf(tile.tile)).join(';'));
  const buildings = world.buildingTiles.map(tileKeyOf).join(';');
  return [railwayKeys.join('|'), world.roads.revision, works.join('|'), buildings].join('#');
}

function occupiedTilesOf(world: TransportWorld, railways: readonly LoopRailway[]): TileCoordinate[] {
  return [
    ...railways.flatMap((railway) => everyTrackTile(railway).map((trackTile) => trackTile.tile)),
    ...world.trackWorks.flatMap((work) => work.newTiles.map((trackTile) => trackTile.tile)),
    ...Object.values(world.roads.tilesByKey).map((road) => road.tile),
    ...world.roadWorks.flatMap((work) => work.newTiles.map((road) => road.tile)),
  ];
}
