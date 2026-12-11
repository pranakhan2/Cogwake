// Materials for drawn track, bridges and stations: matte for ballast,
// timber and stone, metal for rails and ironwork, both coloured per vertex.
// Ghost materials show a drawn plan as see-through track tinted by whether
// it can be built. Shared by every railway, so they are made once.

import { Color, DoubleSide, MeshStandardMaterial } from 'three';

export const trackMatteMaterial = new MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0, side: DoubleSide });
export const trackMetalMaterial = new MeshStandardMaterial({ vertexColors: true, roughness: 0.4, metalness: 0.6, side: DoubleSide });

export type GhostVerdict = 'buildable' | 'refused';

const ghostTints: Readonly<Record<GhostVerdict, Color>> = {
  buildable: new Color('#7ff0d8'),
  refused: new Color('#ff5a40'),
};

function createGhostMaterial(verdict: GhostVerdict): MeshStandardMaterial {
  return new MeshStandardMaterial({
    vertexColors: true,
    color: ghostTints[verdict],
    emissive: ghostTints[verdict],
    emissiveIntensity: 0.55,
    roughness: 0.7,
    metalness: 0,
    transparent: true,
    opacity: 0.86,
    depthWrite: false,
    side: DoubleSide,
    // A ghost lying exactly where real track would lie is drawn just in front of the ground.
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
}

export const ghostTrackMaterials: Readonly<Record<GhostVerdict, MeshStandardMaterial>> = {
  buildable: createGhostMaterial('buildable'),
  refused: createGhostMaterial('refused'),
};
