// Development only: the model viewer page (model-viewer.html). Lays every
// model out in a line-up, or shows one close up, animated, under game-like
// light and a high camera like the game's. Used to judge the models by eye
// and to take the screenshots in docs/screenshots/models/.

import { Box3, Mesh, MeshStandardMaterial, PlaneGeometry, Timer, Vector3, MathUtils } from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { GameModel } from '../GameModel';
import { advanceSceneryWind } from '../index';
import { palette } from '../materials';
import { showcaseEntries } from './modelCatalogue';
import type { ShowcaseEntry } from './modelCatalogue';
import { measureModel } from './modelStatistics';
import type { ModelStatistics } from './modelStatistics';
import { createViewerStage, fitSunToArea } from './viewerStage';

interface PlacedModel {
  readonly entry: ShowcaseEntry;
  readonly model: GameModel;
}

const parameters = new URLSearchParams(window.location.search);
const shownName = parameters.get('show') ?? 'lineup';
const isActive = parameters.get('active') !== '0';
const prerunSeconds = Number(parameters.get('time') ?? '4');
const cameraTurnDegrees = Number(parameters.get('angle') ?? '25');
const cameraElevationDegrees = Number(parameters.get('elevation') ?? '45');

const rowDepthPosition: Record<ShowcaseEntry['row'], number> = { buildings: 0, vehicles: 1.7, scenery: 3.1 };
const stage = createViewerStage();
const placedModels: PlacedModel[] = [];
const labelsLayer = document.getElementById('labels');

if (shownName === 'lineup') layOutLineUp();
else showCloseUp(shownName);

const controls = new OrbitControls(stage.camera, stage.renderer.domElement);
controls.target.copy(cameraTarget());
controls.update();

prerunAnimation(prerunSeconds);
const timer = new Timer();
stage.renderer.setAnimationLoop(() => {
  timer.update();
  const deltaSeconds = Math.min(timer.getDelta(), 0.1);
  for (const placed of placedModels) placed.model.advanceAnimation(deltaSeconds, isActive);
  advanceSceneryWind(deltaSeconds);
  controls.update();
  stage.renderer.render(stage.scene, stage.camera);
  updateLabels();
});
// Lets a script read what each model costs to draw.
(window as unknown as { modelStatistics: ModelStatistics[] }).modelStatistics = placedModels.map((placed) => measureModel(placed.entry.name, placed.model.object));
// Tells the screenshot script the scene is ready.
(window as unknown as { viewerReady: boolean }).viewerReady = true;

function layOutLineUp(): void {
  for (const row of ['buildings', 'vehicles', 'scenery'] as const) {
    const entries = showcaseEntries.filter((entry) => entry.row === row);
    const rowWidth = entries.reduce((total, entry) => total + entry.width, 0);
    let x = -rowWidth / 2;
    for (const entry of entries) {
      placeModel(entry, x + entry.width / 2, rowDepthPosition[row]);
      x += entry.width;
    }
  }
  fitSunToArea(stage.sun, 0, 1.5, 8);
  aimCamera(new Vector3(0, 0, 1.4), 15.5);
}

function showCloseUp(name: string): void {
  const entry = showcaseEntries.find((candidate) => candidate.name === name);
  if (entry === undefined) throw new Error(`No model called ${name} in the viewer catalogue`);
  const model = placeModel(entry, 0, 0);
  fitSunToArea(stage.sun, 0, 0, 2);
  // Frame the model's visible bulk; smoke is left out as it drifts far.
  const bounds = new Box3();
  model.object.traverse((child) => {
    if (child instanceof Mesh && child.name !== 'smoke') bounds.expandByObject(child);
  });
  const size = bounds.getSize(new Vector3());
  const distance = Math.max(0.7, Math.max(size.x, size.z) * 2.3, size.y * 2.2);
  aimCamera(bounds.getCenter(new Vector3()).setY(size.y * 0.42), distance);
}

function placeModel(entry: ShowcaseEntry, x: number, z: number): GameModel {
  const model = entry.create();
  model.object.position.set(x, 0, z);
  stage.scene.add(model.object);
  placedModels.push({ entry, model });
  if (entry.floats === true) addPoolUnder(x, z, entry.width);
  addLabel(entry.name);
  return model;
}

/** A patch of sea for floating models; it hides the hull below the waterline as the game's water will. */
function addPoolUnder(x: number, z: number, width: number): void {
  const pool = new Mesh(new PlaneGeometry(width * 0.95, 1.2), new MeshStandardMaterial({ color: palette.seaLight, roughness: 0.25, metalness: 0.1 }));
  pool.rotation.x = -Math.PI / 2;
  pool.position.set(x, 0.002, z);
  pool.receiveShadow = true;
  stage.scene.add(pool);
}

function aimCamera(target: Vector3, distance: number): void {
  const elevation = MathUtils.degToRad(cameraElevationDegrees);
  const turn = MathUtils.degToRad(cameraTurnDegrees);
  stage.camera.position.set(
    target.x + Math.sin(turn) * Math.cos(elevation) * distance,
    target.y + Math.sin(elevation) * distance,
    target.z + Math.cos(turn) * Math.cos(elevation) * distance,
  );
  stage.camera.lookAt(target);
  stage.camera.userData['target'] = target;
}

function cameraTarget(): Vector3 {
  const target: unknown = stage.camera.userData['target'];
  return target instanceof Vector3 ? target : new Vector3();
}

/** Runs the animation ahead in small steps so smoke is already rising in a screenshot. */
function prerunAnimation(seconds: number): void {
  const stepSeconds = 1 / 30;
  for (let elapsed = 0; elapsed < seconds; elapsed += stepSeconds) {
    for (const placed of placedModels) placed.model.advanceAnimation(stepSeconds, isActive);
    advanceSceneryWind(stepSeconds);
  }
}

function addLabel(text: string): void {
  if (labelsLayer === null || shownName !== 'lineup') return;
  const label = document.createElement('div');
  label.className = 'model-label';
  label.textContent = text;
  labelsLayer.appendChild(label);
}

const labelPosition = new Vector3();

function updateLabels(): void {
  if (labelsLayer === null) return;
  placedModels.forEach((placed, index) => {
    const label = labelsLayer.children[index];
    if (!(label instanceof HTMLElement)) return;
    labelPosition.copy(placed.model.object.position).setZ(placed.model.object.position.z + 0.5).project(stage.camera);
    label.style.left = `${((labelPosition.x + 1) / 2) * window.innerWidth}px`;
    label.style.top = `${((1 - labelPosition.y) / 2) * window.innerHeight}px`;
  });
}
