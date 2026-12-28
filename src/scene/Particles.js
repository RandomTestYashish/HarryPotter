import { AdditiveBlending, BufferAttribute, BufferGeometry, Points, ShaderMaterial } from 'three';
import { shared } from './Projection.js';

/** Fireflies: the ones photographed in the trees, plus a few loose motes that drift up once the scene is alive. */
export function Fireflies(places, motes = 46) {
  const n = places.length + motes, p = new Float32Array(n * 3), s = new Float32Array(n * 2);
  let seed = 11; const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < n; i++) {
    if (i < places.length) { p.set(places[i], i * 3); s.set([r(), 0], i * 2); }
    else { const D = 70 + r() * 60; p.set([(r() - .5) * D * .95, -D * (.02 + r() * .13), -D], i * 3); s.set([r(), 1], i * 2); }
  }
  const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(p, 3)); g.setAttribute('aSeed', new BufferAttribute(s, 2));
  const m = new ShaderMaterial({ transparent: true, depthWrite: false, blending: AdditiveBlending, uniforms: { ...shared, uScale: { value: 1 } },
    vertexShader: /* glsl */`attribute vec2 aSeed; uniform float uTime, uAlive, uScale, uProjection; varying float vA;
      void main() { float q = aSeed.x * 40.; vec3 w = position; w += uAlive * vec3(sin(uTime * .31 + q), sin(uTime * .23 + q * 1.7) * .8, cos(uTime * .27 + q)) * (.12 + aSeed.y * 1.8);
        float tw = pow(.5 + .5 * sin(uTime * (.5 + aSeed.x) + q * 3.), 2.); vA = aSeed.y > .5 ? uAlive * tw * .55 : mix(.55 + .45 * tw * uAlive, uAlive * tw * .4, uProjection);
        vec4 mv = viewMatrix * vec4(w, 1.); gl_Position = projectionMatrix * mv; gl_PointSize = uScale * (500. + 260. * aSeed.x) / -mv.z; }`,
    fragmentShader: /* glsl */`varying float vA; void main() { float d = length(gl_PointCoord - .5) * 2.; float a = exp(-d * d * 22.) + .16 * exp(-d * d * 4.); gl_FragColor = vec4(vec3(1., .74, .20) * a * vA * smoothstep(1., .6, d), 1.); }` });
  const o = new Points(g, m); o.frustumCulled = false; o.name = 'Fireflies'; return o;
}
