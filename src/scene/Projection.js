import { DepthTexture, FloatType, MirroredRepeatWrapping, WebGLRenderTarget, NearestFilter, Vector2, Vector3, Vector4 } from 'three';
import { PHOTO } from './Camera.js';
import { LEVEL, openGLSL, sky, weatherGLSL } from './Weather.js';

/**
 * Camera projection ("matte projection"): the reference plate is cast from the solved camera onto the real geometry
 * as its surface colour. A depth pass from the same camera tells which surfaces the plate can actually see;
 * anything it cannot see falls back to the baked PBR shading.
 */
export const shared = {
  ...sky,
  uPlate: { value: null }, uMask: { value: null }, uLake: { value: null }, uTravel: { value: 0 }, uDepth: { value: null }, uProjection: { value: 1 }, uTime: { value: 0 }, uAlive: { value: 0 }, uWind: { value: 0 },
  uNearFar: { value: new Vector2(14, 2400) }, uDepthReady: { value: 0 },
  uTouch: { value: new Vector3() }, uWave: { value: new Vector4() }, // photo px: hover glow (x, y, amount), click ring (x, y, radius, amount)
};

export const projectionGLSL = /* glsl */`
  uniform sampler2D uPlate, uMask, uDepth, uLake; uniform float uTravel, uProjection, uTime, uAlive, uDepthReady; uniform vec2 uNearFar; uniform vec3 uTouch; uniform vec4 uWave;
  ${weatherGLSL}
  ${openGLSL} uniform float uMirror;
  vec2 photoPixel(vec3 p) { return vec2(p.x, -p.y) / -p.z * ${PHOTO.focal.toFixed(1)} + vec2(${PHOTO.cx.toFixed(1)}, ${PHOTO.horizon.toFixed(1)}); }
  float flicker(float phase) {
    float s = phase * 91.7; float slow = sin(uTime * (.35 + phase * .5) + s) * .5 + sin(uTime * (1.3 + phase) + s * 2.3) * .3 + sin(uTime * 5.1 + s * 3.7) * .12;
    return 1. + uAlive * (.13 * slow - .03);
  }
  float stir(vec2 px) { // extra light from the visitor: a soft pool under the pointer and a ring spreading from a click
    vec2 a = px - uTouch.xy; float r = (length(px - uWave.xy) - uWave.z) / 95.;
    return uTouch.z * .3 * exp(-dot(a, a) / 14000.) + uWave.w * 1.5 * exp(-r * r);
  }
  vec3 castHero(vec3 restPos, vec3 model);
  vec3 castScene(vec3 restPos, vec3 model);
  vec3 castPlate(vec3 restPos, vec3 model) {
    if (uMirror > .5 && restPos.y < ${LEVEL.toFixed(1)}) discard; vec3 n = cross(dFdx(restPos), dFdy(restPos)); n /= max(length(n), 1e-7); if (dot(n, restPos - uEye) > 0.) n = -n; /*leaf*/
    vec3 c = castScene(restPos, model); if (uFog + uSnow + uWet + uFlash + uAurora < .002) return c;
    vec2 px = photoPixel(restPos), uv = clamp(vec2(px.x / ${PHOTO.width}., 1. - px.y / ${PHOTO.height}.), .01, .99), away = max(max(-px, px - vec2(${PHOTO.width}., ${PHOTO.height}.)), 0.);
    vec3 glow = mix(c * .5, textureLod(uPlate, uv, 5.).rgb, uProjection) * smoothstep(120., 0., max(away.x, away.y)); return weather(c, restPos, n, glow, openSky(restPos + n * .7 + vec3(0., .25, 0.)));
  }
  vec3 castScene(vec3 restPos, vec3 model) { // Reference 1 above, the far bank of Reference 2 from the foot of the trees down
    if (uProjection < .001) return model; vec3 c = castHero(restPos, model); vec2 px = photoPixel(restPos); float foot = mix(941., 872., min(1., uTravel * 2.)), bank = smoothstep(foot, foot + 93., px.y);
    return bank > 0. ? mix(c, texture2D(uLake, vec2((px.x + 900.) / 3500., 1. - (px.y - 850.) / 950.)).rgb, bank * uProjection) : c;
  }
  vec3 castHero(vec3 restPos, vec3 model) {
    vec2 px = photoPixel(restPos), size = vec2(${PHOTO.width}., ${PHOTO.height}.), uv = vec2(px.x, size.y - px.y) / size;
    vec2 out2 = max(max(-px, px - size), 0.); float inside = 1. - smoothstep(0., out2.x > out2.y ? 16. : 90., max(out2.x, out2.y));
    if (inside <= 0. || -restPos.z < 1.) return model;
    vec3 plate = texture2D(uPlate, uv).rgb; vec4 mask = texture2D(uMask, uv);
    float more = stir(px); plate *= mix(1., flicker(mask.g), smoothstep(.05, .6, mask.r)) * (1. + more * (smoothstep(.02, .5, mask.r) * .9 + .28));
    vec2 q = clamp(uv, .001, .999), e = vec2(1.6, 0.) / size.x;   // farthest of five taps: leaf edges must not count as hidden
    float z = max(texture2D(uDepth, q).r, max(max(texture2D(uDepth, q + e.xy).r, texture2D(uDepth, q - e.xy).r), max(texture2D(uDepth, q + e.yx * 1.777).r, texture2D(uDepth, q - e.yx * 1.777).r))) * 2. - 1.;
    float seen = 2. * uNearFar.x * uNearFar.y / (uNearFar.y + uNearFar.x - z * (uNearFar.y - uNearFar.x));
    float hidden = uDepthReady * smoothstep(.8, 2.2, -restPos.z - seen) * step(max(out2.x, out2.y), 0.);
    vec3 fill = mix(model, textureLod(uPlate, uv, 4.).rgb, .8);
    return mix(model, mix(plate, fill, hidden), inside * uProjection);
  }`;

/** Adds the projection stage to a built-in material. plainWhenHidden: use only the material's own colour where the photo cannot see. */
export function castOnto(material, { plainWhenHidden = false, dull = 1 } = {}) {
  material.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, shared);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRest;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRest = (modelMatrix * vec4(position, 1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vRest;\n${(plainWhenHidden ? projectionGLSL.replace('rgb, .8)', 'rgb, 0.)') : projectionGLSL).replace('/*leaf*/', `dull = ${dull.toFixed(2)};`)}`)
      .replace('#include <opaque_fragment>', 'outgoingLight = castPlate(vRest, outgoingLight);\n#include <opaque_fragment>');
  };
  return material;
}

/** One-off depth render from the reference camera. */
export function captureDepth(renderer, scene, camera, size = 2048) {
  const w = size, h = Math.round(size * PHOTO.height / PHOTO.width), rt = new WebGLRenderTarget(w, h, { depthTexture: new DepthTexture(w, h, FloatType) });
  rt.depthTexture.minFilter = rt.depthTexture.magFilter = NearestFilter;
  const keep = camera.window, p = camera.position.clone(); camera.window = { x0: 0, x1: PHOTO.width, y0: 0, y1: PHOTO.height }; camera.setHome();
  const amount = shared.uProjection.value; shared.uProjection.value = 0; shared.uDepthReady.value = 0;
  renderer.setRenderTarget(rt); renderer.clear(); renderer.render(scene, camera); renderer.setRenderTarget(null);
  shared.uProjection.value = amount; shared.uDepth.value = rt.depthTexture; shared.uDepthReady.value = 1; camera.window = keep; camera.position.copy(p); camera.updateProjectionMatrix();
}
export const plateWrap = (t) => { t.wrapS = t.wrapT = MirroredRepeatWrapping; return t; };
