import { it } from 'vitest';
import { routeCircuit } from '../../src/simulation/loopRailway/circuitRouting';
import { indexOfTile, networkOf, shapeOf } from '../../src/simulation/loopRailway/trackNetwork';
import { drawFinishedCircuit, flatGround, idIssuer, rectangleRailway, settings, tile } from './loopTestGround';
it('debug', () => {
  const ground = flatGround(32, 22);
  const issueId = idIssuer();
  const railway = rectangleRailway(ground, 5, 5, 25, 15, issueId);
  const north = drawFinishedCircuit(ground, railway, { from: tile(12, 5), to: tile(12, 1) }, issueId);
  console.log(north.pieces.map(p => `${p.tile.column},${p.tile.row}`).join(' '), north.leavesFrom, north.rejoinsAt);
  const network = networkOf(railway);
  const fromNorth = north.pieces.find((piece) => { const index = indexOfTile(network, piece.tile); return index !== null && shapeOf(network, index) === 'straight' && piece.tile.row === 1; });
  console.log(fromNorth);
  const route = routeCircuit(ground, railway, { from: fromNorth!.tile, to: tile(fromNorth!.tile.column + 1, 0) }, settings);
  console.log(route.plan.isBuildable, route.stop, route.plan.refusals, route.plan.pieces.map(p => `${p.tile.column},${p.tile.row}`).join(' '));
});
