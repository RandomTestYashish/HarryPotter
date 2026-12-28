import { DepthTexture, FloatType, MirroredRepeatWrapping, WebGLRenderTarget, NearestFilter, Vector2 } from 'three';
import { PHOTO } from './Camera.js';

/**
 * Camera projection ("matte projection"): the reference plate is cast from the solved camera onto the real geometry
 * as its surface colour. A depth pass from the same camera tells which surfaces the plate can actually see;
 * anything it cannot see falls back to the baked PBR shading.
 */
export const shared = {
  uPlate: { value: null }, uMask: { value: null }, uDepth: { value: null }, uProjection: { value: 1 }, uTime: { value: 0 }, uAlive: { value: 0 }, uWind: { value: 0 },
  uNearFar: { value: new Vector2(14, 2400) }, uDepthReady: { value: 0 },
};

export const projectionGLSL = /* glsl */`
  uniform sampler2D uPlate, uMask, uDepth; uniform float uProjection, uTime, uAlive, uDepthReady; uniform vec2 uNearFar;
  vec2 photoPixel(vec3 p) { return vec2(p.x, -p.y) / -p.z * ${PHOTO.focal.toFixed(1)} + vec2(${PHOTO.cx.toFixed(1)}, ${PHOTO.horizon.toFixed(1)}); }
  float flicker(float phase) {
    float s = phase * 91.7; float slow = sin(uTime * (.35 + phase * .5) + s) * .5 + sin(uTime * (1.3 + phase) + s * 2.3) * .3 + sin(uTime * 5.1 + s * 3.7) * .12;
    return 1. + uAlive * (.13 * slow - .03);
  }
  vec3 castPlate(vec3 restPos, vec3 model) {
    if (uProjection < .001) return model;
    vec2 px = photoPixel(restPos), size = vec2(${PHOTO.width}., ${PHOTO.height}.), uv = vec2(px.x, size.y - px.y) / size;
    vec2 out2 = max(max(-px, px - size), 0.); float inside = 1. - smoothstep(0., 90., max(out2.x, out2.y));
    if (inside <= 0. || -restPos.z < 1.) return model;
    vec3 plate = texture2D(uPlate, uv).rgb; vec4 mask = texture2D(uMask, uv);
    plate *= mix(1., flicker(mask.g), smoothstep(.05, .6, mask.r));
    vec2 q = clamp(uv, .001, .999), e = vec2(1.6, 0.) / size.x;   // farthest of five taps: leaf edges must not count as hidden
    float z = max(texture2D(uDepth, q).r, max(max(texture2D(uDepth, q + e.xy).r, texture2D(uDepth, q - e.xy).r), max(texture2D(uDepth, q + e.yx * 1.777).r, texture2D(uDepth, q - e.yx * 1.777).r))) * 2. - 1.;
    float seen = 2. * uNearFar.x * uNearFar.y / (uNearFar.y + uNearFar.x - z * (uNearFar.y - uNearFar.x));
    float hidden = uDepthReady * smoothstep(.8, 2.2, -restPos.z - seen) * step(max(out2.x, out2.y), 0.);
    vec3 fill = mix(model, textureLod(uPlate, uv, 4.).rgb, .8);
    return mix(model, mix(plate, fill, hidden), inside * uProjection);
  }`;

/** Adds the projection stage to a built-in material. */
export function castOnto(material) {
  material.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, shared);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRest;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRest = (modelMatrix * vec4(position, 1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vRest;\n${projectionGLSL}`)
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
