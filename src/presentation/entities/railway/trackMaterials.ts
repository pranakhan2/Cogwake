// Materials for drawn track, bridges and stations: matte for ballast,
// timber and stone, metal for rails and ironwork, both coloured per vertex.
// Ghost materials show a drawn plan as see-through track: planned track as a
// faint chalky outline under the surveyor's pegs and string (see stakeOut),
// track about to be taken up in solid warning red. Dormant track (built but
// not part of a loop yet) is dull and unlit, and a line that has just woken
// glows for a moment. Shared by every railway, so they are made once.

import { Color, DoubleSide, MeshStandardMaterial } from 'three';

export const trackMatteMaterial = new MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0, side: DoubleSide });
export const trackMetalMaterial = new MeshStandardMaterial({ vertexColors: true, roughness: 0.4, metalness: 0.6, side: DoubleSide });

/**
 * Dormant track: the same pieces washed out pale and matt, as if waiting to
 * be switched on. The ashen glow lifts the dark sleepers and rails, so an
 * unfinished line reads apart from live track at a glance.
 */
export const dormantTrackMaterials = {
  matte: new MeshStandardMaterial({ vertexColors: true, color: new Color('#d6d0c6'), emissive: new Color('#5c574f'), roughness: 1, metalness: 0, side: DoubleSide }),
  metal: new MeshStandardMaterial({ vertexColors: true, color: new Color('#c2bdb5'), emissive: new Color('#4c4842'), roughness: 0.95, metalness: 0.05, side: DoubleSide }),
} as const;

/** The brief warm glow over a line that has just woken; its opacity is faded out by the track layer. */
export const wakeGlowMaterial = new MeshStandardMaterial({
  color: new Color('#ffd27a'),
  emissive: new Color('#ffb640'),
  emissiveIntensity: 1.2,
  transparent: true,
  opacity: 0,
  depthWrite: false,
  side: DoubleSide,
  polygonOffset: true,
  polygonOffsetFactor: -3,
  polygonOffsetUnits: -3,
});

/** Buildable for a planned route; removal for track about to be taken up. */
export type GhostVerdict = 'buildable' | 'removal';

const ghostTints: Readonly<Record<GhostVerdict, Color>> = {
  buildable: new Color('#fff0c8'),
  removal: new Color('#ff5a40'),
};

/** Planned track is only a hint of sleepers and rails; what is to go is plain to see. */
const ghostOpacities: Readonly<Record<GhostVerdict, number>> = {
  buildable: 0.55,
  removal: 0.86,
};

function createGhostMaterial(verdict: GhostVerdict): MeshStandardMaterial {
  return new MeshStandardMaterial({
    vertexColors: true,
    color: ghostTints[verdict],
    emissive: ghostTints[verdict],
    emissiveIntensity: verdict === 'buildable' ? 0.45 : 0.55,
    roughness: 0.7,
    metalness: 0,
    transparent: true,
    opacity: ghostOpacities[verdict],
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
  removal: createGhostMaterial('removal'),
};
