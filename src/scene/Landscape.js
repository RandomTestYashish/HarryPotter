import { BufferAttribute, DoubleSide, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, ShaderMaterial } from 'three';
import { projectionGLSL, shared } from './Projection.js';

/** ~10k leaf clusters, GPU instanced in one draw call, with a slight breeze. */
export function Vegetation(buffer, leaf, density = 1) {
  const data = new Float32Array(buffer), n = Math.floor(data.length / 8 * density), A = new Float32Array(n * 4), B = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) { A.set(data.subarray(i * 8, i * 8 + 4), i * 4); B.set([data[i * 8 + 4], data[i * 8 + 5], data[i * 8 + 6], data[i * 8 + 7]], i * 4); if (density < 1) A[i * 4 + 3] *= 1.2; }
  const g = new InstancedBufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(leaf.position), 3)); g.setIndex(leaf.index);
  const id = new Float32Array(leaf.position.length / 3).map((_, i) => Math.floor(i / 4)); g.setAttribute('leaf', new BufferAttribute(id, 1));
  g.setAttribute('aPlace', new InstancedBufferAttribute(A, 4)); g.setAttribute('aTint', new InstancedBufferAttribute(B, 4)); g.instanceCount = n;
  const m = new ShaderMaterial({ side: DoubleSide, uniforms: shared,
    vertexShader: /* glsl */`
      attribute float leaf; attribute vec4 aPlace, aTint; uniform float uTime, uWind, uGale; varying vec3 vRest, vTint;
      void main() {
        float a = aTint.x, c = cos(a), s = sin(a); vec3 p = position; p.xz = mat2(c, -s, s, c) * p.xz; float b = a * 1.7; p.xy = mat2(cos(b), -sin(b), sin(b), cos(b)) * p.xy;
        vec3 w = p * aPlace.w * 1.25 + aPlace.xyz; vRest = w;
        float h = fract(sin(leaf * 7.13 + a * 3.1) * 437.5); vTint = aTint.yzw * (.35 + 1.05 * h) * (.72 + .5 * p.y);
        vec2 e = vec2(w.x, -w.y) / -w.z * 1800. + vec2(836., 660.); float away = smoothstep(10., 160., max(-e.x, e.x - 1672.)); // beyond the photo: night canopy
        vTint = mix(vTint, vec3(.0022, .0062, .0070) * (.3 + 1.2 * h) * (.7 + .6 * p.y), away);
        float gust = sin(uTime * .8 + aPlace.x * .09 + aPlace.y * .13) * .6 + sin(uTime * 1.9 + a * 5. + leaf) * .4;
        w += uWind * gust * aPlace.w * vec3(.10, .035, .03) * (1. + uGale * 1.6);
        gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.);
      }`,
    fragmentShader: /* glsl */`varying vec3 vRest, vTint; ${projectionGLSL.replace('n.y / max(length(n), 1e-6)', '.27 + .10 * n.y / max(length(n), 1e-6)')} void main() { gl_FragColor = vec4(castPlate(vRest, vTint), 1.); }` });
  const mesh = new Mesh(g, m); mesh.name = 'Vegetation'; mesh.frustumCulled = false; mesh.userData.count = n; return mesh;
}
