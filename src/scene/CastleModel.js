import { Color, DoubleSide, MeshBasicMaterial } from 'three';
import { castOnto } from './Projection.js';
import { architectureMaterials } from './Architecture.js';

/** Dresses the Blender-exported GLB: every mesh keeps its authored geometry, materials are swapped by name. */
export function CastleModel(gltf, tex) {
  const mats = architectureMaterials(tex), root = gltf.scene; let triangles = 0;
  root.traverse((o) => {
    if (!o.isMesh) return;
    const crag = /Crag/.test(o.parent?.name + o.name), hill = /Hill/.test(o.parent?.name + o.name), name = o.material.name.replace(/\.\d+$/, '');
    o.material = crag ? mats.crag : hill ? mats.hill : mats[name] ?? mats.stone;
    if (crag) o.name = 'Crag'; o.frustumCulled = false; o.matrixAutoUpdate = false; o.updateMatrix(); triangles += o.geometry.index.count / 3;
  });
  root.userData = { triangles, mats };
  return root;
}
export const hillMaterial = () => castOnto(new MeshBasicMaterial({ color: new Color(.0012, .0034, .0052), side: DoubleSide }), { plainWhenHidden: true });
