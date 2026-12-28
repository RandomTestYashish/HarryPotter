import { Mesh, PlaneGeometry, ShaderMaterial } from 'three';
import { PHOTO } from './Camera.js';
import { shared } from './Projection.js';

/** Night sky far behind the crag. Clouds advect with a two-phase flow that is exactly the reference sky at t = 0. */
export function Sky(texture) {
  const X0 = -800, Y0 = -760, X1 = 2472, Y1 = 960, D = 1500, k = D / PHOTO.focal;
  const g = new PlaneGeometry((X1 - X0) * k * 1.0, (Y1 - Y0) * k);
  const m = new ShaderMaterial({ uniforms: { uSky: { value: texture }, uTime: shared.uTime, uAlive: shared.uAlive }, depthWrite: false,
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: /* glsl */`varying vec2 vUv; uniform sampler2D uSky; uniform float uTime, uAlive;
      void main() {
        vec2 flow = vec2(.011, .0016) * (.8 + .5 * sin(vUv.y * 9. + vUv.x * 4.)); float a = fract(uTime / 70. + .5), b = fract(uTime / 70.);
        float w = abs(2. * a - 1.); vec3 c = mix(texture2D(uSky, vUv - flow * (a - .5) * uAlive).rgb, texture2D(uSky, vUv - flow * (b - .5) * uAlive).rgb, w);
        gl_FragColor = vec4(c, 1.);
      }` });
  const mesh = new Mesh(g, m); mesh.position.set(((X0 + X1) / 2 - PHOTO.cx) * k, (PHOTO.horizon - (Y0 + Y1) / 2) * k, -D); mesh.renderOrder = -10; mesh.name = 'Sky'; mesh.frustumCulled = false; return mesh;
}
