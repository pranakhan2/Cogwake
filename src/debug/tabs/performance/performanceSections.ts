// The performance tab: frame rate and frame time with a rolling graph,
// simulation tick time, script time and draw counts from the world view,
// the quality tier and canvas, entity counts, and memory where the browser
// reports it.

import type { DebugContext } from '../../DebugContext';
import { countEntities } from '../../performance/entityCounts';
import { FrameGraph } from '../../performance/FrameGraph';
import { element, Figure } from '../../window/dom';
import type { DebugSection } from '../DebugSection';

/** Chrome reports the JavaScript heap; other browsers report nothing. */
interface PerformanceWithMemory extends Performance {
  readonly memory?: { readonly usedJSHeapSize: number; readonly jsHeapSizeLimit: number };
}

export function framesSection(context: DebugContext): DebugSection {
  const graph = new FrameGraph();
  const figures = {
    framesPerSecond: new Figure('Frames per second'),
    frameTime: new Figure('Frame time avg / worst'),
    ticksPerSecond: new Figure('Ticks per second'),
    tickTime: new Figure('Simulation per tick'),
    scriptTime: new Figure('Script per frame'),
    drawCalls: new Figure('Draw calls'),
    triangles: new Figure('Triangles'),
    debugCost: new Figure('Debug mode cost'),
  };
  return {
    title: 'Frames',
    element: element('div', '', graph.element, element('div', 'debug-figures', ...Object.values(figures).map((figure) => figure.element))),
    refresh() {
      const now = performance.now();
      const frames = context.frames.figures(now);
      graph.draw(context.frames.recentFrames());
      figures.framesPerSecond.set(frames.framesPerSecond.toFixed(1), frames.framesPerSecond < 30 ? 'is-problem' : frames.framesPerSecond < 50 ? 'is-warning' : '');
      figures.frameTime.set(`${frames.averageFrameMilliseconds.toFixed(1)} / ${frames.worstFrameMilliseconds.toFixed(1)} ms`);
      figures.ticksPerSecond.set(`${frames.ticksPerSecond} (speed ${context.clock.speed}×${context.session.isPaused ? ', paused' : ''})`);
      figures.tickTime.set(frames.averageTickMilliseconds === null ? '—' : `${frames.averageTickMilliseconds.toFixed(2)} ms`);
      const diagnostics = context.worldView?.diagnostics ?? null;
      figures.scriptTime.set(diagnostics === null ? 'no 3D view' : `${diagnostics.averageScriptMilliseconds.toFixed(2)} ms`);
      figures.drawCalls.set(diagnostics === null ? '—' : String(diagnostics.drawCalls));
      figures.triangles.set(diagnostics === null ? '—' : diagnostics.triangles.toLocaleString('en'));
      figures.debugCost.set(`${frames.debugMillisecondsPerSecond.toFixed(1)} ms/s`);
    },
  };
}

export function displaySection(context: DebugContext): DebugSection {
  const figures = {
    quality: new Figure('Quality tier (preference)'),
    pixelRatio: new Figure('Device pixel ratio / used'),
    canvas: new Figure('Canvas pixels'),
    viewport: new Figure('Viewport CSS pixels'),
    memory: new Figure('JS heap'),
  };
  return {
    title: 'Display and memory',
    element: element('div', 'debug-figures', ...Object.values(figures).map((figure) => figure.element)),
    refresh() {
      const worldView = context.worldView;
      figures.quality.set(worldView === null ? 'no 3D view' : `${worldView.qualityTier} (${worldView.qualityPreference})`);
      const canvas = document.querySelector<HTMLCanvasElement>('#world canvas');
      const usedRatio = canvas === null || canvas.clientWidth === 0 ? null : canvas.width / canvas.clientWidth;
      figures.pixelRatio.set(`${window.devicePixelRatio} / ${usedRatio === null ? '—' : usedRatio.toFixed(2)}`);
      figures.canvas.set(canvas === null ? '—' : `${canvas.width} × ${canvas.height}`);
      figures.viewport.set(`${window.innerWidth} × ${window.innerHeight}`);
      const memory = (performance as PerformanceWithMemory).memory;
      figures.memory.set(memory === undefined ? 'not reported by this browser' : `${(memory.usedJSHeapSize / 1048576).toFixed(0)} of ${(memory.jsHeapSizeLimit / 1048576).toFixed(0)} MB`);
    },
  };
}

export function entityCountsSection(context: DebugContext): DebugSection {
  const figures = {
    buildings: new Figure('Buildings (of which sites)'),
    workers: new Figure('Workers'),
    railways: new Figure('Railways'),
    trackTiles: new Figure('Track tiles'),
    stations: new Figure('Stations'),
    trains: new Figure('Trains'),
    roadTiles: new Figure('Road tiles'),
    carts: new Figure('Carts'),
    works: new Figure('Works under way'),
    ships: new Figure('Ships'),
    movements: new Figure('Movement log entries'),
  };
  return {
    title: 'Entities',
    element: element('div', 'debug-figures', ...Object.values(figures).map((figure) => figure.element)),
    refresh() {
      const counts = countEntities(context.session.state);
      figures.buildings.set(`${counts.buildings} (${counts.constructionSites})`);
      figures.workers.set(String(counts.workers));
      figures.railways.set(String(counts.railways));
      figures.trackTiles.set(String(counts.trackTiles));
      figures.stations.set(String(counts.stations));
      figures.trains.set(String(counts.trains));
      figures.roadTiles.set(String(counts.roadTiles));
      figures.carts.set(String(counts.carts));
      figures.works.set(String(counts.works));
      figures.ships.set(String(counts.ships));
      figures.movements.set(String(context.recorder.entries.length));
    },
  };
}
