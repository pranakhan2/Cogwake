// A stand-in for the 3D world view, used while src/presentation has no
// `createWorldView` yet, or when WebGL is unavailable. It draws a plain sea
// background and runs the frame loop, so the interface can be developed and
// tested on its own. In placing mode a tap anywhere builds on the valid tile
// nearest the viewed island's centre, so the build flow can be tried end to end.

import type { BuildingKind } from '../../game-data';
import { findPlacementRefusal, islandIdFor, type TileCoordinate } from '../../simulation';
import type { GameSession } from '../../session';

/** Real time longer than this between frames (a backgrounded tab) is not replayed. */
const longestFrameSeconds = 0.25;

export function createStandInWorldView(container: HTMLElement, session: GameSession): void {
  container.classList.add('stand-in-world');
  container.style.background = 'radial-gradient(ellipse at 40% 45%, #3f8f95 0%, #1f5f6b 70%, #174a54 100%)';
  container.addEventListener('pointerup', () => placeBuildingIfPlacing(session));
  runFrameLoop(session);
}

function runFrameLoop(session: GameSession): void {
  let previousTime = performance.now();
  const frame = (now: number) => {
    const elapsedSeconds = Math.min(longestFrameSeconds, (now - previousTime) / 1000);
    previousTime = now;
    session.advanceFrame(elapsedSeconds);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

function placeBuildingIfPlacing(session: GameSession): void {
  const mode = session.interaction.mode;
  if (mode.kind !== 'placingBuilding') {
    return;
  }
  const tile = nearestValidTile(session, mode.buildingKind);
  if (tile !== null) {
    session.submit({ kind: 'placeBuilding', buildingKind: mode.buildingKind, tile });
  }
}

function nearestValidTile(session: GameSession, buildingKind: BuildingKind): TileCoordinate | null {
  const { state, gameData } = session;
  const island = state.islands[session.interaction.focusedIslandId ?? islandIdFor('home')];
  if (island === undefined) {
    return null;
  }
  const centre = island.centreTile;
  const candidates: TileCoordinate[] = [];
  for (let row = 0; row < state.map.heightTiles; row += 1) {
    for (let column = 0; column < state.map.widthTiles; column += 1) {
      if (findPlacementRefusal(state, gameData, buildingKind, { column, row }) === null) {
        candidates.push({ column, row });
      }
    }
  }
  const distance = (tile: TileCoordinate) => Math.hypot(tile.column - centre.column, tile.row - centre.row);
  return candidates.sort((first, second) => distance(first) - distance(second))[0] ?? null;
}
