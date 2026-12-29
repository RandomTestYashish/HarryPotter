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
export const hillMaterial = () => { const m = castOnto(new MeshBasicMaterial({ color: new Color(.0012, .0034, .0052), side: DoubleSide }), { plainWhenHidden: true, dull: .12 }), cast = m.onBeforeCompile;
  m.onBeforeCompile = (s) => { cast(s); s.fragmentShader = s.fragmentShader.replace('void main() {', `void main() { // past the photo's edges the wooded skyline falls away unevenly
    { vec2 e = photoPixel(vRest); float o = max(-e.x, e.x - 1672.), t = e.x * .021; if (o > 0.) {
      float trees = 7. * sin(t) + 5. * sin(t * 2.7 + 1.) + 3.5 * sin(t * 6.1) + 2.2 * abs(sin(t * 17.)) + 1.6 * abs(sin(t * 31. + 2.));
      if (e.y < (e.x < 0. ? 640. + o * .05 : 488. + o * .24) + trees * min(1., o / 40.)) discard; } }`); };
  return m; };
