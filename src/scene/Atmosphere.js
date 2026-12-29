import { Mesh, PlaneGeometry, ShaderMaterial } from 'three';
import { PHOTO } from './Camera.js';
import { shared } from './Projection.js';
import { weatherNoise } from './Weather.js';

/** Night sky far behind the crag. Clouds advect with a two-phase flow that is exactly the reference sky at t = 0. */
export function Sky(texture) {
  const X0 = -800, Y0 = -760, X1 = 2472, Y1 = 960, D = 1500, k = D / PHOTO.focal;
  const g = new PlaneGeometry((X1 - X0) * k * 1.0, (Y1 - Y0) * k);
  const m = new ShaderMaterial({ uniforms: { ...shared, uSky: { value: texture } }, depthWrite: false,
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: /* glsl */`varying vec2 vUv; uniform sampler2D uSky; uniform float uTime, uAlive, uCloud, uAurora, uFlash, uFog, uGale; uniform vec3 uFogColor, uTone, uBolt; ${weatherNoise}
      void main() {
        vec2 flow = vec2(.011, .0016) * (.8 + .5 * sin(vUv.y * 9. + vUv.x * 4.)); float a = fract(uTime / 70. + .5), b = fract(uTime / 70.);
        float w = abs(2. * a - 1.); vec3 c = mix(texture2D(uSky, vUv - flow * (a - .5) * uAlive).rgb, texture2D(uSky, vUv - flow * (b - .5) * uAlive).rgb, w);
        vec2 px = vec2(vUv.x * 3272. - 800., 960. - vUv.y * 1720.);
        if (uAurora > .002) { // slow folded curtains, brightest along their lower hem
          vec3 a3 = vec3(0.); for (int i = 0; i < 3; i++) { float k = float(i), x = px.x * .0011 + k * 1.7, hem = 60. - k * 150. + 190. * (wf(vec2(x * 1.6 + uTime * .018, k * 5.)) - .5) * 2. + 60. * sin(x * 2.3 + uTime * .05);
            float h = (hem - px.y) / (330. + k * 60.), u = px.x * .030 + wf(vec2(x * 3., uTime * .03)) * 9., ray = .12 + .5 * wn(vec2(u, k * 3. + uTime * .06)) + .5 * pow(wn(vec2(u * 2.7, k + uTime * .10)), 2.), lum = smoothstep(-.10, .06, h) * exp(-max(h, 0.) * 2.9) * ray * (.35 + .9 * wn(vec2(x * 2.2 - uTime * .03, k)));
            a3 += lum * mix(vec3(.035, .30, .19), vec3(.12, .10, .30), smoothstep(.1, 1., h)); }
          c += a3 * uAurora * .56; }
        if (uCloud > .002) { vec2 q = px * vec2(.0016, .0036) - vec2(uTime * (.006 + .011 * uGale), 0.); float d = wf(q + wf(q * 1.7 + uTime * .008) * .9), body = smoothstep(.30, .72, d), lit = smoothstep(.42, .80, wf(q * 1.4 + 4.));
          vec3 roof = mix(vec3(.0045, .010, .019), vec3(.028, .046, .070), lit * body + .12); c = mix(c, roof, uCloud * (.45 + .5 * body));
          vec2 b = (px - vec2(uBolt.x, 80.)) / vec2(620., 420.); c += uFlash * vec3(.16, .21, .32) * (.12 + exp(-dot(b, b) * 1.6)) * (.25 + body * lit * 1.6); }
        if (uBolt.z > .001) { float y = px.y + 260., x = uBolt.x + (wn(vec2(y * .021, uBolt.y)) - .5) * 150. + (wn(vec2(y * .085, uBolt.y + 7.)) - .5) * 42., e = abs(px.x - x), fork = uBolt.x + (px.y - 90.) * .62 + (wn(vec2(y * .05, uBolt.y + 3.)) - .5) * 70., e2 = abs(px.x - fork);
          float on = smoothstep(-300., -220., px.y); c += uBolt.z * on * vec3(.75, .85, 1.) * (exp(-e * e * .30) * 1.8 + exp(-e * .045) * .16 + step(90., px.y) * smoothstep(330., 200., px.y) * exp(-e2 * e2 * .6) * .8); }
        c *= mix(vec3(1.), uTone, .7); float low = smoothstep(-200., 640., px.y); c = mix(c, uFogColor * (1. + uFlash * 1.5), uFog * low * .62 * (.6 + .7 * wf(vec2(px.x * .0022 - uTime * .02, px.y * .006))));
        gl_FragColor = vec4(c, 1.);
      }` });
  const mesh = new Mesh(g, m); mesh.position.set(((X0 + X1) / 2 - PHOTO.cx) * k, (PHOTO.horizon - (Y0 + Y1) / 2) * k, -D); mesh.renderOrder = -10; mesh.name = 'Sky'; mesh.frustumCulled = false; return mesh;
}
