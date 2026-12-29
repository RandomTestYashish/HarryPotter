import { AdditiveBlending, BufferAttribute, BufferGeometry, DoubleSide, Group, Mesh, Points, ShaderMaterial, Vector3 } from 'three';
import { PHOTO } from './Camera.js';
import { shared } from './Projection.js';
import { LEVEL, weatherGLSL } from './Weather.js';

/** Real boats: modelled and lantern-lit in Blender (tools/blender/build_boats.py), rowing in from the far mist as the visitor scrolls. */
const METRE = 3.35;
const FLEET = [ // model, resting place (photo px, distance), heading (1 right, -1 left), turn, size, the stretch of scroll it travels in
  ['L', 1130, 78, -1, .10, 1.10, .02, .66], ['S', 470, 82, 1, -.12, 1.1, .00, .58], ['S', 225, 83.5, 1, .22, 1, .06, .64], ['F', 800, 87, -1, -.2, .85, .12, .72], ['S', 1560, 84, -1, .16, 1, .18, .78],
  ['F', -80, 82, 1, .1, 1, .22, .82], ['L', 1960, 75, 1, -.14, 1.05, .28, .90], ['S', 640, 73, 1, .26, 1.08, .34, .92], ['S', 1420, 69, -1, -.2, 1.1, .40, .96], ['L', 130, 64, -1, .16, 1.05, .44, 1],
  ['F', 960, 90, -1, .1, .55, .20, .70], ['F', 1330, 90.5, 1, -.2, .5, .26, .76], ['F', 640, 90.8, 1, .2, .48, .32, .80], ['F', 330, 90, 1, 0, .5, .36, .84], ['F', 1760, 90.5, -1, .1, .48, .40, .88],
  ['F', 2140, 89, -1, 0, .58, .46, .92], ['F', -330, 89.5, 1, .1, .58, .50, .94], ['F', 1090, 91.6, 1, 0, .38, .54, .96], ['F', 480, 91.8, -1, .1, .36, .58, .98], ['F', 1560, 91.8, 1, 0, .36, .62, 1],
];
const NAME = { L: 'Boat_Large', S: 'Boat_Small', F: 'Boat_Far' }, smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export function Boats(buffer, meta, small) {
  const g = new Group(); g.name = 'Boats'; const geo = {}, fleet = [], lampN = FLEET.length * 3;
  for (const [name, m] of Object.entries(meta)) { const b = new BufferGeometry(), at = (T, k, n, norm) => b.setAttribute(k, new BufferAttribute(new T(buffer, m[k][0], m[k][1]), n, norm)); at(Float32Array, 'position', 3); at(Int8Array, 'normal', 4, true); at(Uint8Array, 'albedo', 4, true); at(Uint8Array, 'light', 4, true); b.setIndex(new BufferAttribute(new Uint32Array(buffer, m.index[0], m.index[1]), 1)); geo[name] = b; }
  const place = new Float32Array(lampN * 3), power = new Float32Array(lampN * 2), pg = new BufferGeometry(); pg.setAttribute('position', new BufferAttribute(place, 3)); pg.setAttribute('aPower', new BufferAttribute(power, 2));
  FLEET.forEach(([type, x, d, dir, turn, size, a0, a1], i) => {
    const name = NAME[small && i > 2 ? 'F' : type], fade = { value: 0 }, seed = { value: i * 2.71 };
    const mesh = new Mesh(geo[name], new ShaderMaterial({ transparent: true, side: DoubleSide, uniforms: { ...shared, uFade: fade, uSeed: seed },
      vertexShader: /* glsl */`attribute vec4 albedo, light; varying vec3 vW, vN, vL, vP; varying vec4 vA;
        void main() { vA = vec4(pow(albedo.rgb, vec3(2.2)), albedo.a); vL = pow(light.rgb, vec3(2.2)) * 12.; vP = position; vN = normalize(mat3(modelMatrix) * normal.xyz); vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: /* glsl */`varying vec3 vW, vN, vL, vP; varying vec4 vA; uniform float uTime, uAlive, uSeed, uFade, uMirror; ${weatherGLSL}
        void main() {
          if (uMirror > .5 && vW.y < ${LEVEL.toFixed(1)}) discard; vec3 n = normalize(vN), v = normalize(vW - uEye); if (dot(n, v) > 0.) n = -n; float id = floor(clamp(vA.a, 0., .99) * 8.), beat = 1. + uAlive * (.09 * sin(uTime * 2.3 + uSeed) + .06 * sin(uTime * 7.1 + uSeed * 3.));
          vec3 a = max(vA.rgb, 0.), l = max(vL, 0.); float shine = 0.;
          if (id < 1.5) { float ring = wn(vec2(vP.x * 2.2, vP.y * 46. + vP.z * 38.)), age = wf(vec2(vP.x * 5., vP.y * 9. + vP.z * 7.)); a *= (.62 + .55 * ring) * (.60 + .75 * age); shine = .35; a *= mix(1., .42, smoothstep(.10, .0, vP.y)); }
          else if (id > 3.5 && id < 4.5) a *= .78 + .30 * wn(vP.xy * 85.) * wn(vP.zy * 70. + 5.) + .28 * wf(vP.xy * 6.);
          else if (id > 5.5) a *= .55 + .9 * wn(vec2(vP.x * 60. + vP.z * 60., vP.y * 7.));
          vec3 sky2 = vec3(.030, .058, .100) * (.55 + .45 * n.y), lamp = l * beat * 1.5, c = a * (lamp + sky2); float rim = pow(1. - clamp(dot(-v, n), 0., 1.), 3.); c += rim * (vec3(.010, .019, .032) + lamp * .020); c += shine * lamp * vec3(1., .62, .30) * .02 * pow(max(n.y, 0.), 2.);
          if (id > 2.5 && id < 3.5) c = vec3(1., .56, .17) * 5.2 * beat; else c = weather(c, vW, n, a * lamp * .5 + lamp * .015, smoothstep(-.02, .22, vP.y));
          gl_FragColor = vec4(id > 2.5 && id < 3.5 ? haze(c, vW, vec3(.3, .16, .05)) : max(c, 0.), uFade);
        }` }));
    mesh.frustumCulled = false; mesh.renderOrder = 5 + Math.round((100 - d) * 4); mesh.rotation.order = 'YXZ'; g.add(mesh);
    fleet.push({ mesh, x, d, dir, turn, size: size * METRE, from: .34 + .60 * a0, to: .48 + .52 * a1, fade, i, lamps: meta[name].lamps.map((p) => new Vector3(...p)), v: new Vector3() });
  });
  // the air around each flame
  const halo = new Points(pg, new ShaderMaterial({ transparent: true, depthWrite: false, blending: AdditiveBlending, uniforms: { ...shared, uScale: { value: 1 } },
    vertexShader: 'attribute vec2 aPower; uniform float uTime, uAlive, uScale, uFog, uMirror; varying float vP; void main() { vec4 mv = viewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * mv; gl_PointSize = uScale * 1800. * aPower.x * (4.2 + 3. * uFog) / -mv.z; vP = aPower.y * (1. + uAlive * .10 * sin(uTime * 2.9 + position.x)); }',
    fragmentShader: 'varying float vP; void main() { float d = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(vec3(1., .47, .11) * vP * (.34 * exp(-d * d * 34.) + .10 * exp(-d * 5.)) * smoothstep(1., .55, d), 1.); }' }));
  halo.frustumCulled = false; halo.renderOrder = 200; g.add(halo); g.userData.halo = halo; g.userData.spots = Array.from({ length: 12 }, () => new Vector3(0, 0, 0)); g.userData.course = Array.from({ length: 12 }, () => new Vector3());
  g.userData.update = (t, a, travel) => { for (const b of fleet) {
    const u = smooth(b.from, b.to, travel), far = 93.4, d = far + (b.d - far) * u ** 1.25, s = b.size * (.13 + .87 * u ** 1.35), slide = (1 - u) ** 1.2 * 430 * -b.dir, home = b.x * .82 + 836 * .18, gale = shared.uGale.value, sea = 1 + gale * 2.6, m = b.mesh;
    b.fade.value = smooth(b.from, b.from + .10, travel); m.visible = b.fade.value > .003; for (let j = 0; j < 3; j++) power[(b.i * 3 + j) * 2 + 1] = 0; if (b.i < 12) g.userData.spots[b.i].z = 0; if (!m.visible) continue;
    m.position.set((home + (b.x - home) * u + slide - PHOTO.cx) / PHOTO.focal * d + a * b.dir * .5 * Math.sin(t * .09 + b.i), LEVEL + .10 * s / METRE + a * sea * .075 * s / METRE * Math.sin(t * (.8 + gale * .5) + b.i * 2), -d);
    m.rotation.set(a * sea * .016 * Math.sin(t * .9 + b.i), (b.dir > 0 ? 0 : Math.PI) + b.turn + (1 - u) * .35 * b.dir * (b.i % 2 ? 1 : -1), a * sea * .011 * Math.sin(t * .67 + b.i * 1.3)); m.scale.setScalar(s); m.updateMatrixWorld();
    b.lamps.forEach((p, j) => { b.v.copy(p).applyMatrix4(m.matrixWorld); place.set([b.v.x, b.v.y, b.v.z + .3], (b.i * 3 + j) * 3); power.set([s * .22, b.fade.value], (b.i * 3 + j) * 2); });
    if (b.i < 12) { g.userData.spots[b.i].set(m.position.x, m.position.z, s * 2.4 * b.fade.value); g.userData.course[b.i].set(Math.cos(m.rotation.y), -Math.sin(m.rotation.y), 0); } }
    pg.attributes.position.needsUpdate = pg.attributes.aPower.needsUpdate = true; };
  return g;
}
