import { AdditiveBlending, Group, Mesh, PlaneGeometry, ShaderMaterial, Vector2, Vector4 } from 'three';
import { PHOTO } from './Camera.js';
import { shared } from './Projection.js';
import { weatherGLSL } from './Weather.js';

/**
 * The lake of Reference 2. Its photographed water lies on a real water plane; its three boats, cut out and sharpened,
 * become a fleet. Each boat starts as a speck of lantern light in the far mist and rows to its place as the visitor scrolls.
 */
const LEVEL = -22.4, UNIT = 1.591 / PHOTO.focal * 84, ATLAS = [1280, 1200], SHEET = [538, 404];
const KIND = { // atlas rectangle in 4x pixels, waterline below its top in reference pixels, lanterns, reflection columns
  d: { at: [0, 0], size: [1250, 547], x: 561.25, y: 1139.25, water: 1274, lamps: [[572.5, 1212.5], [612, 1212.5], [836, 1229.5]], refl: [0, 548, 884], bow: -1 },
  c: { at: [0, 555], size: [540, 316], x: 213.5, y: 1188.25, water: 1265.5, lamps: [[322.5, 1232.5], [340.5, 1232], [340.5, 1232]], refl: [342, 300, 374], bow: 1 },
  b: { at: [0, 879], size: [352, 306], x: 130.75, y: 1184, water: 1259, lamps: [[136, 1235], [205, 1230.5], [196, 1237]], refl: [422, 122, 232], bow: 1 },
};
const FLEET = [ // kind, mirrored, resting place (photo px, distance), size, the stretch of scroll it travels in
  ['d', 0, 1150, 80.5, 1, .02, .66], ['c', 0, 470, 83.5, 1, .00, .58], ['b', 0, 235, 84.5, 1, .06, .64], ['b', 1, 800, 87, .8, .12, .72], ['c', 1, 1560, 85, .9, .18, .78],
  ['c', 0, -80, 83, 1, .22, .82], ['d', 1, 1960, 76, 1, .28, .90], ['b', 0, 620, 75, 1.05, .34, .92], ['c', 1, 1400, 71, 1.1, .40, .96], ['d', 0, 120, 66, 1.05, .44, 1],
  ['b', 1, 960, 90, .52, .20, .70], ['c', 0, 1330, 90.5, .5, .26, .76], ['b', 0, 640, 90.8, .46, .32, .80], ['c', 0, 330, 90, .5, .36, .84], ['d', 0, 1760, 90.5, .46, .40, .88],
  ['c', 1, 2140, 89, .56, .46, .92], ['b', 1, -330, 89.5, .55, .50, .94], ['b', 0, 1090, 91.6, .36, .54, .96], ['c', 1, 480, 91.8, .34, .58, .98], ['b', 0, 1560, 91.8, .34, .62, 1],
];
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export function Lake(boats, reflections) {
  const g = new Group(); g.name = 'Lake'; g.visible = false; const fleet = [];
  const water = new Mesh(new PlaneGeometry(460, 86), new ShaderMaterial({ uniforms: shared,
    vertexShader: 'varying vec3 vW; void main() { vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: /* glsl */`varying vec3 vW; uniform sampler2D uLake; uniform float uTime, uAlive, uAurora, uGale; ${weatherGLSL}
      void main() {
        vec2 px = vec2(vW.x, -vW.y) / -vW.z * ${PHOTO.focal.toFixed(1)} + vec2(${PHOTO.cx.toFixed(1)}, ${PHOTO.horizon.toFixed(1)}), p = vW.xz; float t = uTime * .55, near = clamp((px.y - 1095.) / 420., 0., 1.4);
        float a = wn(p * vec2(.5, 1.5) + vec2(t, t * .7)) - .5, b = wn(p * vec2(1.4, 4.2) - vec2(t * .8, -t * 1.3)) - .5;
        vec2 q = px + uAlive * (1. + uGale * .9) * vec2(a * 16. + b * 9., a * 7. + b * 6.) * (.12 + near);
        vec3 c = texture2D(uLake, vec2((q.x + 900.) / 3500., 1. - (q.y - 850.) / 950.)).rgb;
        c *= 1. + uAlive * (a * .35 + b * .45); c += uAurora * vec3(.004, .030, .022) * (.5 + a + b) * (.4 + near);
        if (uWet > .01) { vec2 cell = vW.xz * 1.6, id = floor(cell), f = fract(cell) - .5; float life = fract(uTime * 1.1 + wh(id)), ring = abs(length(f) - life * .45); c += uWet * vec3(.018, .026, .036) * smoothstep(.07, 0., ring) * (1. - life) * step(.35, wh(id + 3.)); }
        gl_FragColor = vec4(weather(c, vW, 0.), 1.);
      }` })); water.rotation.x = -Math.PI / 2; water.position.set(0, LEVEL, -57); g.add(water);

  FLEET.forEach(([kind, flip, x, d, size, a0, a1], i) => {
    const from = .34 + .60 * a0, to = .48 + .52 * a1; // the lake comes into view about a third of the way down
    const k = KIND[kind], w = k.size[0] / 4, h = k.size[1] / 4, below = k.y + h - k.water, dir = flip ? -k.bow : k.bow, fade = { value: 0 }, seed = { value: i * 2.71 }, boat = new Group();
    const hull = new Mesh(new PlaneGeometry(w, h), new ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false,
      uniforms: { ...shared, uMap: { value: boats }, uRect: { value: new Vector4(k.at[0] / ATLAS[0], 1 - (k.at[1] + k.size[1]) / ATLAS[1], k.size[0] / ATLAS[0], k.size[1] / ATLAS[1]) }, uFade: fade, uSeed: seed },
      vertexShader: 'varying vec2 vUv, vQ; varying float vD; uniform vec4 uRect; void main() { vQ = uv; vUv = uRect.xy + uv * uRect.zw; vec4 w = modelMatrix * vec4(position, 1.); vD = w.z; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: /* glsl */`varying vec2 vUv, vQ; varying float vD; uniform sampler2D uMap; uniform float uTime, uAlive, uSeed, uFade; ${weatherGLSL}
        void main() { vec4 c = texture2D(uMap, vUv); float lamp = smoothstep(.12, .7, c.r - c.b * .6); c.rgb *= 1. + uAlive * lamp * (.10 * sin(uTime * 2.3 + uSeed + vUv.x * 40.) + .05 * sin(uTime * 7.1 + uSeed * 3.));
          c.rgb = weather(c.rgb, vec3(0., -16., vD), 0.); gl_FragColor = vec4(c.rgb, c.a * uFade * smoothstep(0., .035, vQ.y)); }` }));
    hull.position.set(0, h / 2 - below, 0);
    // lantern halos and their broken reflection: pure light, added on top
    const L = k.lamps.map(([a, b]) => new Vector2(a - k.x - w / 2, k.water - b)), W = w + 150, top = 120, bottom = 330, H = top + bottom;
    const glow = new Mesh(new PlaneGeometry(W, H), new ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, blending: AdditiveBlending,
      uniforms: { ...shared, uRefl: { value: reflections }, uL: { value: L }, uCol: { value: new Vector4(k.refl[0], k.refl[1] - k.x - w / 2, k.refl[2] - k.refl[1], 0) }, uFade: fade, uSeed: seed },
      vertexShader: `varying vec2 vP; void main() { vP = position.xy + vec2(0., ${((top - bottom) / 2).toFixed(1)}); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
      fragmentShader: /* glsl */`varying vec2 vP; uniform sampler2D uRefl; uniform vec2 uL[3]; uniform vec4 uCol; uniform float uTime, uAlive, uSeed, uFade, uFog, uGale; 
        float h(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); } float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + 1.), f.x), f.y); }
        void main() { vec3 c = vec3(0.); float beat = 1. + uAlive * (.08 * sin(uTime * 2.3 + uSeed) + .05 * sin(uTime * 7.1 + uSeed * 3.));
          for (int i = 0; i < 3; i++) { float d = length(vP - uL[i]); c += vec3(1., .50, .12) * (.20 * exp(-d * d / 160.) + .055 * exp(-d / 26.)) * smoothstep(${(W / 2 - w / 2).toFixed(1)}, 20., d); }
          if (vP.y < 0.) { float y = -vP.y, a = n(vec2(vP.x * .05 + uSeed, y * .16 - uTime * 1.1)) - .5, b = n(vec2(vP.x * .12, y * .42 + uTime * 1.7 + uSeed)) - .5; vec2 q = vP + uAlive * (1. + uGale) * vec2(a * 9. + b * 6., b * 5.) * min(1., y / 50.);
            float u = (q.x - uCol.y) / uCol.z; if (u > 0. && u < 1.) c += texture2D(uRefl, vec2((uCol.x + u * uCol.z) / ${SHEET[0]}., 1. - clamp(-q.y / ${SHEET[1]}., .002, .998))).rgb * (1. + uAlive * (a + b) * .8) * smoothstep(${bottom}., ${bottom - 150}., y); }
          gl_FragColor = vec4(c * beat * uFade * (1. - uFog * .35), 1.); }` }));
    glow.position.set(0, (top - bottom) / 2, 0); boat.add(hull, glow); const order = 5 + Math.round((100 - d) * 10); hull.renderOrder = order + 1; glow.renderOrder = order + 2; g.add(boat);
    fleet.push({ boat, x, d, size, from, to, dir, flip, fade, i });
  });
  /** travel 0..1 is the scroll; boats fade in as distant specks, grow, and never pop. */
  g.userData.update = (t, a, travel) => { for (const b of fleet) {
    const u = smooth(b.from, b.to, travel), far = 93.4, d = far + (b.d - far) * u ** 1.25, s = b.size * (.13 + .87 * u ** 1.35), slide = (1 - u) ** 1.2 * 430 * -b.dir, x = b.x * .82 + 836 * .18 + (b.x - (b.x * .82 + 836 * .18)) * u + slide;
    b.fade.value = smooth(b.from, b.from + .10, travel); b.boat.visible = b.fade.value > .003; if (!b.boat.visible) continue;
    b.boat.position.set((x - PHOTO.cx) / PHOTO.focal * d + a * b.dir * .5 * Math.sin(t * .09 + b.i), LEVEL + a * .06 * s * Math.sin(t * .8 + b.i * 2), -d); b.boat.rotation.z = a * .007 * Math.sin(t * .6 + b.i * 1.3);
    b.boat.scale.set(UNIT * s * (b.flip ? -1 : 1), UNIT * s, 1); } };
  return g;
}
