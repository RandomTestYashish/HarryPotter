import { Group, Mesh, PlaneGeometry, ShaderMaterial, Vector4 } from 'three';
import { PHOTO } from './Camera.js';
import { shared } from './Projection.js';
import { weatherGLSL } from './Weather.js';

/**
 * The lake of Reference 2: its photographed water lies on a real water plane, and its boats are cut-outs standing on it,
 * so they slide and bob in depth. Ripples and lantern shimmer are added in the shader.
 */
const LEVEL = -22.4, K = 1.591, OX = 7.7, OY = -880, ROW0 = 1120, ROWS = 176, COLS = 941;
const FLEET = [ // columns and rows of Reference 2, distance from the camera
  { x0: -.5, x1: 68, y0: 1192, y1: 1270, d: 84 }, { x0: -.5, x1: 68, y0: 1192, y1: 1270, d: 84, mirror: true }, // the boat cut by the photo's edge is completed by its reflection
  { x0: 124, x1: 216, y0: 1174, y1: 1268, d: 84.5 }, { x0: 206, x1: 354, y0: 1181, y1: 1273, d: 83.5 }, { x0: 550, x1: 886, y0: 1130, y1: 1284, d: 80.5 },
];
const NOISE = /* glsl */`float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
  float ns(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.), f.x), f.y); }`;

export function Lake(boats) {
  const g = new Group(); g.name = 'Lake'; g.visible = false; const fleet = [];
  const water = new Mesh(new PlaneGeometry(460, 86), new ShaderMaterial({ uniforms: shared,
    vertexShader: 'varying vec3 vW; void main() { vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: /* glsl */`varying vec3 vW; uniform sampler2D uLake; uniform float uTime, uAlive, uAurora, uGale; ${weatherGLSL} uniform vec4 uWave; ${NOISE}
      void main() {
        vec2 px = vec2(vW.x, -vW.y) / -vW.z * ${PHOTO.focal.toFixed(1)} + vec2(${PHOTO.cx.toFixed(1)}, ${PHOTO.horizon.toFixed(1)}), p = vW.xz; float t = uTime * .55, near = clamp((px.y - 1095.) / 420., 0., 1.4);
        float a = ns(p * vec2(.5, 1.5) + vec2(t, t * .7)) - .5, b = ns(p * vec2(1.4, 4.2) - vec2(t * .8, -t * 1.3)) - .5;
        vec2 q = px + uAlive * (1. + uGale * .9) * vec2(a * 16. + b * 9., a * 7. + b * 6.) * (.12 + near);
        vec3 c = texture2D(uLake, vec2((q.x + 900.) / 3500., 1. - (q.y - 850.) / 950.)).rgb; float warm = smoothstep(.05, .5, c.r - c.b);
        c *= 1. + uAlive * (warm * (a * .7 + b * .8) + b * .25);
        c += uAurora * vec3(.004, .030, .022) * (.5 + a + b) * (.4 + near);
        if (uWet > .01) { vec2 cell = vW.xz * 1.6, id = floor(cell), f = fract(cell) - .5; float life = fract(uTime * 1.1 + wh(id)), ring = abs(length(f) - life * .45); c += uWet * vec3(.018, .026, .036) * smoothstep(.07, 0., ring) * (1. - life) * step(.35, wh(id + 3.)); }
        gl_FragColor = vec4(weather(c, vW, 0.), 1.);
      }` })); water.rotation.x = -Math.PI / 2; water.position.set(0, LEVEL, -57); g.add(water);
  FLEET.forEach((b, i) => {
    const X = (x) => (K * x + OX - PHOTO.cx) / PHOTO.focal * b.d, Y = (y) => (PHOTO.horizon - (K * y + OY)) / PHOTO.focal * b.d, w = X(b.x1) - X(b.x0), h = Y(b.y0) - Y(b.y1);
    const m = new Mesh(new PlaneGeometry(w, h), new ShaderMaterial({ transparent: true, depthWrite: false,
      uniforms: { ...shared, uMap: { value: boats }, uRect: { value: new Vector4(b.x0 / COLS, 1 - (b.y1 - ROW0) / ROWS, (b.x1 - b.x0) / COLS, (b.y1 - b.y0) / ROWS) }, uFlip: { value: b.mirror ? 1 : 0 }, uSeed: { value: i * 2.7 } },
      vertexShader: 'varying vec2 vUv; uniform vec4 uRect; uniform float uFlip; void main() { vUv = uRect.xy + vec2(mix(uv.x, 1. - uv.x, uFlip), uv.y) * uRect.zw; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: /* glsl */`varying vec2 vUv; uniform sampler2D uMap; uniform float uTime, uAlive, uSeed; ${weatherGLSL}
        void main() { vec4 c = texture2D(uMap, vUv); float lamp = smoothstep(.12, .7, c.r - c.b * .6); c.rgb *= 1. + uAlive * lamp * (.10 * sin(uTime * 2.3 + uSeed + vUv.x * 40.) + .05 * sin(uTime * 7.1 + uSeed * 3.)); c.rgb = weather(c.rgb, vec3(0., -16., -70.), 0.); gl_FragColor = c; }` }));
    m.position.set(X(b.x0) + (b.mirror ? -w / 2 : w / 2), Y(b.y1) + h / 2, -b.d); m.renderOrder = 5 + i; m.userData = { x: m.position.x, y: m.position.y, k: b.mirror ? 0 : i, sway: b.mirror || i === 0 ? 0 : 1 }; fleet.push(m); g.add(m);
  });
  g.userData.update = (t, a) => fleet.forEach((m) => { const { x, y, k, sway } = m.userData; m.position.y = y + a * .07 * Math.sin(t * .8 + k * 2); m.position.x = x + a * sway * .35 * Math.sin(t * .11 + k); m.rotation.z = a * sway * .006 * Math.sin(t * .6 + k); });
  return g;
}
