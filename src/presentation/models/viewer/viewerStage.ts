// Development only: the little outdoor stage the model viewer shows models
// on. Soft sky light, a low warm sun with soft shadows, a grass ground and
// a gentle haze, roughly as the game world will light them.

import {
  ACESFilmicToneMapping,
  BackSide,
  BufferAttribute,
  Color,
  DirectionalLight,
  Fog,
  HemisphereLight,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PCFSoftShadowMap,
  PerspectiveCamera,
  PlaneGeometry,
  PMREMGenerator,
  Scene,
  SphereGeometry,
  SRGBColorSpace,
  WebGLRenderer,
} from 'three';
import { palette } from '../materials';

export interface ViewerStage {
  readonly renderer: WebGLRenderer;
  readonly scene: Scene;
  readonly camera: PerspectiveCamera;
  readonly sun: DirectionalLight;
}

const skyColour = new Color('#a9cfe0');

export function createViewerStage(): ViewerStage {
  const renderer = new WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFSoftShadowMap;
  document.body.appendChild(renderer.domElement);

  const scene = new Scene();
  scene.background = skyColour;
  scene.fog = new Fog(skyColour, 18, 40);
  scene.environment = createSkyEnvironment(renderer);
  scene.environmentIntensity = 0.55;

  scene.add(new HemisphereLight('#dcecf5', '#6f8a4c', 1.1));
  const sun = new DirectionalLight('#fff1d8', 2.6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(4096, 4096);
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.015;
  sun.shadow.radius = 3;
  scene.add(sun, sun.target);

  const ground = new Mesh(new PlaneGeometry(80, 80), new MeshStandardMaterial({ color: palette.grass, roughness: 1 }));
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  const camera = new PerspectiveCamera(32, window.innerWidth / window.innerHeight, 0.05, 100);
  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });
  return { renderer, scene, camera, sun };
}

/** Aims the sun's shadow camera to cover a region of the stage. */
export function fitSunToArea(sun: DirectionalLight, centreX: number, centreZ: number, halfSize: number): void {
  sun.position.set(centreX + 6, 9, centreZ + 4);
  sun.target.position.set(centreX, 0, centreZ);
  const shadowCamera = sun.shadow.camera;
  shadowCamera.left = -halfSize;
  shadowCamera.right = halfSize;
  shadowCamera.top = halfSize;
  shadowCamera.bottom = -halfSize;
  shadowCamera.near = 0.5;
  shadowCamera.far = 30;
  shadowCamera.updateProjectionMatrix();
}

/** A soft sky-to-ground gradient, prefiltered so brass and copper have something to reflect. */
function createSkyEnvironment(renderer: WebGLRenderer): ReturnType<PMREMGenerator['fromScene']>['texture'] {
  const skyScene = new Scene();
  const skyDome = new SphereGeometry(10, 24, 12);
  const positions = skyDome.getAttribute('position');
  const colours = new Float32Array(positions.count * 3);
  const zenith = new Color('#8fc1dc');
  const horizon = new Color('#f3ead2');
  const earth = new Color('#6d7f4f');
  const colour = new Color();
  for (let vertex = 0; vertex < positions.count; vertex += 1) {
    const height = positions.getY(vertex) / 10;
    if (height >= 0) colour.copy(horizon).lerp(zenith, Math.pow(height, 0.6));
    else colour.copy(horizon).lerp(earth, Math.min(1, -height * 3));
    colour.toArray(colours, vertex * 3);
  }
  skyDome.setAttribute('color', new BufferAttribute(colours, 3));
  skyScene.add(new Mesh(skyDome, new MeshBasicMaterial({ vertexColors: true, side: BackSide })));
  const generator = new PMREMGenerator(renderer);
  const environment = generator.fromScene(skyScene, 0.04).texture;
  generator.dispose();
  return environment;
}
