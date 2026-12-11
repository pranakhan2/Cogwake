// Lets a building model be revealed from the ground up while it is built.
// The model's materials are shared with every finished building of its
// kind, so a site draws with its own copies, cut away above a moving
// clipping plane. Where the plane slices through a wall the inside of the
// model would show as a hollow; the copies paint those inner faces the
// colour of fresh timber (still lit and shaded like any surface), so every
// cut reads as a solid course of new work. A site's windows and furnaces are not lit yet. When the building is
// finished, the model gets its shared materials back.

import { Color, DoubleSide, InstancedMesh, Mesh, MeshStandardMaterial, Plane, Vector3, type Material, type Object3D } from 'three';
import { palette } from '../../models/materials';

/** The colour of freshly cut work seen through the open top of a half-built wall. */
const cutFaceColour = palette.timberLight.clone().multiplyScalar(0.85);
/** Unlit windows read as dark glass. */
const unlitGlassColour = new Color('#3d4650');

const cutFaceFragmentCode = /* glsl */ `
#include <color_fragment>
if (!gl_FrontFacing) {
  diffuseColor.rgb = cutFaceColour;
}
`;

export class SiteRevealMaterials {
  /** Everything above this plane is not built yet. Its height is set by `revealUpTo`. */
  private readonly revealPlane = new Plane(new Vector3(0, -1, 0), 0);
  private readonly sharedMaterialOf = new Map<Mesh, Material | Material[]>();
  private readonly siteCopies = new Map<Material, Material>();

  constructor(model: Object3D) {
    model.traverse((part) => {
      // Smoke plumes stay as they are: a site makes no smoke, so they are never seen.
      if (part instanceof Mesh && !(part instanceof InstancedMesh)) {
        this.sharedMaterialOf.set(part, part.material);
        part.material = Array.isArray(part.material) ? part.material.map((material) => this.siteCopyOf(material)) : this.siteCopyOf(part.material);
      }
    });
  }

  /** Shows the model up to this height in the world, and none of it above. */
  revealUpTo(worldHeight: number): void {
    this.revealPlane.constant = worldHeight;
  }

  /** Gives the model back its shared materials and frees the site's copies. */
  dispose(): void {
    for (const [mesh, material] of this.sharedMaterialOf) {
      mesh.material = material;
    }
    for (const copy of this.siteCopies.values()) {
      copy.dispose();
    }
    this.sharedMaterialOf.clear();
    this.siteCopies.clear();
  }

  private siteCopyOf(material: Material): Material {
    const existing = this.siteCopies.get(material);
    if (existing !== undefined) {
      return existing;
    }
    const copy = material.clone();
    copy.clippingPlanes = [this.revealPlane];
    copy.clipShadows = true;
    if (copy instanceof MeshStandardMaterial) {
      putOutGlow(copy);
      paintCutFaces(copy);
    }
    this.siteCopies.set(material, copy);
    return copy;
  }
}

function putOutGlow(material: MeshStandardMaterial): void {
  if (material.emissive.getHex() !== 0) {
    material.emissive.setHex(0);
    material.color.copy(unlitGlassColour);
  }
}

/** Inner faces, seen only where the plane has cut a wall open, are painted as fresh timber. */
function paintCutFaces(material: MeshStandardMaterial): void {
  material.side = DoubleSide;
  material.onBeforeCompile = (shader) => {
    shader.uniforms['cutFaceColour'] = { value: cutFaceColour };
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 cutFaceColour;')
      .replace('#include <color_fragment>', cutFaceFragmentCode);
  };
  // Every site's copies of every material compile to one shared program per kind of material.
  material.customProgramCacheKey = () => 'construction site cut faces';
}
