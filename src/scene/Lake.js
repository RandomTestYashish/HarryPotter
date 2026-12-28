import { BufferAttribute, BufferGeometry, Color, CylinderGeometry, DoubleSide, Group, LatheGeometry, Mesh, MeshBasicMaterial, PlaneGeometry, ShaderMaterial, SphereGeometry, Vector2, Vector3 } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { shared } from './Projection.js';

/** Reference 2: black water, wooden boats with hooded passengers, lantern light broken up by ripples. */
const LEVEL = -22.4;
const FLEET = [ // x, depth, length, heading, passengers, lanterns along the boat (-1 bow .. 1 stern)
  { x: 7.6, d: 58, L: 9.6, yaw: .10, crew: [-.25, .14, .5], lamps: [[-1.02, 1.5], [-.80, 1.5], [.78, 1.15]] },
  { x: -7.4, d: 72, L: 6.4, yaw: -.08, crew: [-.45, .1, .42], lamps: [[.72, 1.2], [.98, 1.35]] },
  { x: -13.2, d: 80, L: 4.8, yaw: .05, crew: [-.2, .25], lamps: [[.85, 1.2]] },
  { x: -21, d: 76, L: 5, yaw: .1, crew: [-.3, .1], lamps: [[.9, 1.2]] }, { x: 24, d: 84, L: 4.6, yaw: 0, crew: [-.1, .3], lamps: [[-.9, 1.2]] },
];
const lit = (color, lampsLocal, k = 1) => new ShaderMaterial({ side: DoubleSide, uniforms: { c: { value: color }, L: { value: lampsLocal }, uTime: shared.uTime, uAlive: shared.uAlive },
  vertexShader: 'varying vec3 vP, vN; void main() { vP = position; vN = normal; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
  fragmentShader: `varying vec3 vP, vN; uniform vec3 c; uniform vec3 L[3]; uniform float uTime, uAlive;
    void main() { vec3 n = normalize(vN), o = c * vec3(.006, .012, .02); for (int i = 0; i < 3; i++) { vec3 d = L[i] - vP; float r = dot(d, d); o += c * vec3(1., .47, .13) * (.25 + .75 * abs(dot(n, normalize(d)))) * ${k.toFixed(2)} / (.18 + r) * (1. + .08 * uAlive * sin(uTime * 3. + float(i) * 2.)); }
      float plank = .8 + .2 * smoothstep(.0, .12, abs(fract(vP.y * 5.) - .5)); gl_FragColor = vec4(o * plank, 1.); }` });

function hull(L) {
  const S = 22, R = 9, p = [], ix = [];
  for (let i = 0; i <= S; i++) { const t = i / S * 2 - 1, w = L * .135 * (1 - Math.abs(t) ** 2.6) ** .7 + .02, top = .62 + .34 * t * t, bot = -.25 + .3 * Math.abs(t) ** 3;
    for (let j = 0; j <= R; j++) { const a = (j / R - .5) * Math.PI; p.push(t * L / 2, top + (bot - top) * Math.cos(a) ** .7, Math.sin(a) * w); } }
  for (let i = 0; i < S; i++) for (let j = 0; j < R; j++) { const a = i * (R + 1) + j, b = a + R + 1; ix.push(a, b, a + 1, b, b + 1, a + 1); }
  const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(p), 3)); g.setIndex(ix); g.computeVertexNormals(); return g;
}
function figure(x, s, seed) {
  const cloak = new LatheGeometry([[.66, 0], [.68, .4], [.64, .8], [.56, 1.08], [.42, 1.24], [.24, 1.33], [.16, 1.42]].map(([r, y]) => new Vector2(r, y)), 14), head = new SphereGeometry(.29, 14, 10); head.scale(.95, 1.15, 1); head.translate(0, 1.66, 0);
  const g = mergeGeometries([cloak, head].map((q) => { q.deleteAttribute('uv'); return q; })); g.scale(s * (1 + seed * .08), s * (1 + seed * .1), s * .9); g.translate(x, .15, 0); return g;
}
export function Lake(sky, plate) {
  const g = new Group(); g.name = 'Lake'; g.visible = false; const lights = [], boats = [];
  for (const [k, b] of FLEET.entries()) {
    const boat = new Group(); boat.position.set(b.x, LEVEL, -b.d); boat.rotation.y = b.yaw; const s = b.L / 7.2;
    const lp = b.lamps.map(([u, h]) => new Vector3(u * b.L / 2, h * s, .1)); while (lp.length < 3) lp.push(new Vector3(0, -50, 0));
    boat.add(new Mesh(hull(b.L), lit(new Color(.62, .42, .27), lp, .065)), new Mesh(mergeGeometries(b.crew.map((u, i) => figure(u * b.L / 2, s, (i * 1.7 + k) % 1 - .3))), lit(new Color(.10, .10, .12), lp, .10)));
    b.lamps.forEach(([u, h]) => {
      const x = u * b.L / 2, y = h * s, cage = new MeshBasicMaterial({ color: 0x080503 }), q = s * .8;
      const body = new Mesh(new CylinderGeometry(.13 * q, .16 * q, .38 * q, 6), new MeshBasicMaterial({ color: new Color(2.2, 1.15, .36) })); body.position.set(x, y, .1);
      const cap = new Mesh(new CylinderGeometry(.03 * q, .22 * q, .16 * q, 6), cage); cap.position.set(x, y + .27 * q, .1); const foot = new Mesh(new CylinderGeometry(.2 * q, .2 * q, .06 * q, 6), cage); foot.position.set(x, y - .22 * q, .1);
      const pole = new Mesh(new CylinderGeometry(.025 * s, .025 * s, y, 5), cage); pole.position.set(x * .985, y / 2 + .1, 0);
      boat.add(body, cap, foot, pole); lights.push(new Vector3(x * Math.cos(b.yaw) + b.x, LEVEL + y, -b.d - x * Math.sin(b.yaw)));
    });
    boat.userData.k = k; boats.push(boat); g.add(boat);
  }
  const water = new Mesh(new PlaneGeometry(420, 100), new ShaderMaterial({ uniforms: { uSky: { value: sky }, uPlate: { value: plate }, uTime: shared.uTime, uL: { value: lights } },
    vertexShader: 'varying vec3 vW; void main() { vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: /* glsl */`varying vec3 vW; uniform sampler2D uSky, uPlate; uniform float uTime; uniform vec3 uL[${lights.length}];
      float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
      float ns(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.), f.x), f.y); }
      float wave(vec2 p) { float t = uTime * .35; return ns(p * vec2(.55, 1.7) + vec2(t, t * .6)) * .6 + ns(p * vec2(1.3, 4.1) - vec2(t * .7, -t)) * .3 + ns(p * vec2(3.1, 9.) + t) * .14; }
      void main() {
        vec2 p = vW.xz; float e = .06, h = wave(p); vec2 g = vec2(wave(p + vec2(e, 0.)) - h, wave(p + vec2(0., e)) - h) / e;
        vec3 n = normalize(vec3(-g.x * .10, 1., -g.y * .10)), v = normalize(vW - cameraPosition), r = reflect(v, n); r.y = abs(r.y);
        vec2 px = vec2(r.x, -r.y) / -r.z * 1800. + vec2(836., 660.); vec2 suv = vec2((px.x + 800.) / 3272., 1. - (px.y + 760.) / 1720.);
        float fres = .04 + .96 * pow(1. - max(dot(-v, n), 0.), 5.); vec3 c = vec3(.0012, .0035, .008) + textureLod(uSky, clamp(suv, 0., 1.), 4.).rgb * (.035 + fres * .24);
        for (int i = 0; i < ${lights.length}; i++) { // mirrored lantern: tall streak, chopped by wave slope
          vec3 m = vec3(uL[i].x, 2. * (${LEVEL.toFixed(1)}) - uL[i].y, uL[i].z); vec3 d = normalize(m - cameraPosition), q = normalize(vW - cameraPosition);
          float dx = (q.x / -q.z - d.x / -d.z) * 58. + g.x * .12, dy = (q.y / -q.z - d.y / -d.z) * 9.; float below = smoothstep(.12, -.02, dy);
          float br = ns(vec2(vW.x * .5 + uTime * .1, vW.z * 1.6 + float(i) * 7.)), chop = smoothstep(.35, .95, .45 + g.y * .5 + (br - .5) * .9), wide = 5. + 9. * br; c += vec3(1., .44, .11) * exp(-dx * dx * wide) * below * exp(dy * 1.7) * (.03 + chop) * .85; }
        c = mix(c, vec3(.004, .010, .018), smoothstep(82., 112., -vW.z) * .7); gl_FragColor = vec4(c, 1.);
      }` })); water.rotation.x = -Math.PI / 2; water.position.set(0, LEVEL, -65); g.add(water);
  g.userData.update = (t, a) => boats.forEach((b) => { const k = b.userData.k; b.position.y = LEVEL + a * .05 * Math.sin(t * .7 + k * 2); b.rotation.z = a * .012 * Math.sin(t * .55 + k); });
  return g;
}
