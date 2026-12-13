// What the Remove tool calls the thing it has picked, for the drawing bar's
// question ("Remove the Lumber camp?").

import type { GameData } from '../../game-data';
import type { GameState, RemovalTarget } from '../../simulation';
import { drawingBarText } from '../text';

export function nameOfRemovalTarget(state: GameState, data: GameData, target: RemovalTarget): string {
  switch (target.kind) {
    case 'building': {
      const building = state.buildings[target.buildingId];
      return building === undefined ? drawingBarText.removalNames.building : drawingBarText.removalNames.namedBuilding(data.buildings[building.kind].displayName);
    }
    case 'station':
      return drawingBarText.removalNames.station;
    case 'train':
      return drawingBarText.removalNames.train;
    case 'track':
      return drawingBarText.removalNames.track;
  }
}
