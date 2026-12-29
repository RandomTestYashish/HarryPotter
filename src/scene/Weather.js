import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, DepthTexture, DoubleSide, FloatType, Group, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, NearestFilter, NormalBlending, OrthographicCamera, Points, ShaderMaterial, Triangle, Vector3, WebGLRenderTarget } from 'three';

export const LEVEL = -22.4; // height of the lake
const ROOF = { x: 190, z0: -52, z1: -232, top: 90, span: 125 }; // the volume seen by the sky map

/** Uniforms every surface reads. Moods are blended by easing these numbers, so one weather melts into the next. */
export const sky = {
  uFog: { value: 0 }, uFogColor: { value: new Color(.02, .035, .055) }, uSnow: { value: 0 }, uWet: { value: 0 }, uCloud: { value: 0 }, uAurora: { value: 0 }, uGale: { value: 0 }, uTone: { value: new Vector3(1, 1, 1) },
  uFlash: { value: 0 }, uBolt: { value: new Vector3() }, uBoltPos: { value: new Vector3(0, 200, -600) }, uSkyMap: { value: null }, uEye: { value: new Vector3() }, uMirror: { value: 0 },
};
const MOODS = {
  clear:  { label: 'Clear night', fog: 0, snow: 0, wet: 0, cloud: 0, aurora: 0, rain: 0, flakes: 0, gale: 0, storm: 0, tone: [1, 1, 1], air: [.02, .035, .055], bloom: 0 },
  mist:   { label: 'Mist', fog: 1, snow: 0, wet: .25, cloud: .45, aurora: 0, rain: 0, flakes: 0, gale: 0, storm: 0, tone: [.94, .97, 1], air: [.046, .066, .090], bloom: .16 },
  rain:   { label: 'Rain', fog: .40, snow: 0, wet: .9, cloud: .85, aurora: 0, rain: .62, flakes: 0, gale: .5, storm: 0, tone: [.86, .92, 1], air: [.020, .033, .050], bloom: .10 },
  storm:  { label: 'Thunderstorm', fog: .46, snow: 0, wet: 1, cloud: 1, aurora: 0, rain: 1, flakes: 0, gale: 1.6, storm: 1, tone: [.76, .84, .96], air: [.014, .024, .039], bloom: .10 },
  snow:   { label: 'Snow', fog: .34, snow: 1, wet: 0, cloud: .6, aurora: 0, rain: 0, flakes: 1, gale: .2, storm: 0, tone: [.95, .98, 1.04], air: [.046, .066, .096], bloom: .08 },
  aurora: { label: 'Aurora', fog: .06, snow: 0, wet: 0, cloud: 0, aurora: 1, rain: 0, flakes: 0, gale: 0, storm: 0, tone: [.95, 1.01, 1.02], air: [.016, .044, .050], bloom: .06 },
};
export const WEATHERS = Object.entries(MOODS).map(([id, m]) => ({ id, label: m.label }));

export const weatherNoise = /* glsl */`
  float wh(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
  float wn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(wh(i), wh(i + vec2(1, 0)), f.x), mix(wh(i + vec2(0, 1)), wh(i + 1.), f.x), f.y); }
  float wf(vec2 p) { return wn(p) * .5 + wn(p * 2.1 + 3.7) * .27 + wn(p * 4.3 + 9.1) * .15 + wn(p * 8.7) * .08; }`;
export const openGLSL = /* glsl */`uniform sampler2D uSkyMap;
  float openSky(vec3 p) { // 1 where rain and snow can fall straight in, 0 under cover: read from a height map taken from above
    vec2 uv = vec2((p.x + ${ROOF.x}.) / ${ROOF.x * 2}., (p.z - (${ROOF.z1}.)) / ${ROOF.z0 - ROOF.z1}.); if (any(lessThan(uv, vec2(.002))) || any(greaterThan(uv, vec2(.998)))) return 1.;
    float o = 0.; for (int i = 0; i < 4; i++) { vec2 d = vec2(i < 2 ? -1. : 1., i == 0 || i == 2 ? -1. : 1.) * vec2(.0011, .0022); o += smoothstep(1.7, .25, ${ROOF.top}. - texture2D(uSkyMap, vec2(uv.x + d.x, 1. - uv.y - d.y)).r * ${ROOF.span}. - p.y); } return o * .25; }`;
/** Host shaders declare uTime. n: surface normal, glow: light already falling here from windows and lamps, open: exposure to the sky. */
export const weatherGLSL = /* glsl */`
  uniform float uFog, uSnow, uWet, uFlash, uAurora; uniform vec3 uFogColor, uTone, uBoltPos, uEye; ${weatherNoise}
  float dull = 1.; // leaves and rock answer lightning less than dressed stone
  vec3 haze(vec3 c, vec3 pos, vec3 glow) {
    float far = 1. - exp(-max(0., distance(pos, uEye) - 38.) / 150.), low = 1. - smoothstep(-24., 36., pos.y), drift = wf(vec2(pos.x * .022 - uTime * .035 + pos.z * .013, pos.y * .055 + pos.z * .02 + uTime * .006));
    float f = uFog * clamp(far * (.26 + 1.2 * low) * (.25 + 1.45 * drift), 0., .93); return mix(c, uFogColor * (1. + uFlash * 2.2) + glow * .55, f); }
  vec3 weather(vec3 c, vec3 pos, vec3 n, vec3 glow, float open) {
    vec3 v = normalize(pos - uEye); float wall = 1. - abs(n.y), lum = dot(c, vec3(.3, .55, .15)), grain = clamp(lum / (dot(glow, vec3(.3, .55, .15)) + .012), .25, 1.9);
    c *= uTone;
    if (uWet > .002) { // soaked: darker stone, water running down the walls, a sheen that catches the windows and the sky
      float w = uWet * (.25 + .75 * open), u = pos.x * n.z - pos.z * n.x, r = wn(vec2(u * 2.6, pos.y * .30 + uTime * 1.3)) * .6 + wn(vec2(u * 8.5, pos.y * .9 + uTime * 3.1)) * .4, run = smoothstep(.52, .74, r) * wall;
      float fres = pow(1. - clamp(dot(-v, n), 0., 1.), 3.), pool = max(n.y, 0.) * (.5 + .5 * wn(pos.xz * 1.7 + uTime * .5));
      c *= mix(1., .66, w * .8); c += w * ((run * .75 + fres * .55 + pool * .7) * glow + (run * .45 + fres * .8 + pool) * vec3(.0075, .0125, .0200)); }
    if (uSnow > .002) { // lies only where it can land; lit blue by the sky and gold by nearby windows
      float p = wf(vec2(pos.x * .9 + pos.z * .4, pos.y * 1.1 + pos.z * .5)), lay = smoothstep(.24, .60, n.y + (p - .5) * .42), dust = wall * smoothstep(.56, .80, p) * .22, s = open * min(1., uSnow * 1.15 * (lay + dust));
      c = mix(c, vec3(.056, .083, .128) * (.50 + .45 * p) * (.55 + .45 * n.y) * (.62 + .36 * min(grain, 1.5)) + glow * .95, s * .95); }
    if (uFlash > .002) { // lightning is a real direction: faces turned to the bolt flare, the rest stay in shadow
      vec3 L = normalize(uBoltPos - pos); float d = max(dot(n, L), 0.), top = max(n.y, 0.) * .22 * open; c += dull * uFlash * vec3(.135, .175, .265) * (d * 1.15 + top + .07) * (.18 + .62 * grain) * (1. + uSnow);
      c += uFlash * uWet * vec3(.5, .6, .8) * pow(max(dot(reflect(v, n), L), 0.), 18.) * .8; }
    c += uAurora * vec3(.0016, .0125, .0088) * (.35 + 1.1 * max(n.y, 0.) + .35 * wall) * (.3 + .7 * open) * (.4 + .6 * grain);
    return haze(c, pos, glow);
  }`;
const fall = /* glsl */`uniform sampler2D uPlate; uniform float uTime, uLean, uTravel, uFlash, uProjection; 
  vec3 lit(vec3 w) { vec2 px = vec2(w.x, -w.y) / -w.z * 1800. + vec2(836., 660.), uv = vec2(px.x / 1672., 1. - px.y / 941.); vec2 e = smoothstep(vec2(-.05), vec2(.05), uv) * smoothstep(vec2(1.05), vec2(.95), uv);
    return vec3(.105, .145, .205) + uFlash * vec3(.55, .65, .85) + textureLod(uPlate, clamp(uv, 0., 1.), 5.).rgb * 1.7 * e.x * e.y * smoothstep(75., 150., -w.z); }`;

export class Weather extends Group {
  constructor(small, shared) {
    super(); this.name = 'Weather'; this.now = { ...MOODS.clear, tone: [1, 1, 1], air: [...MOODS.clear.air] }; this.goal = MOODS.clear; this.mood = 'clear'; this.next = 3; this.strike = 99; this.small = small;
    let k = 5; const r = this.rand = () => (k = (k * 16807) % 2147483647) / 2147483647, nR = small ? 2600 : 6500, nS = small ? 2600 : 6500;
    this.u = { ...shared, uAmount: { value: 0 }, uFlakes: { value: 0 }, uLean: { value: .1 }, uScale: { value: 1 } };
    const vol = /* glsl */`vec3 place(vec3 s, float speed, float height) { float D = 19. + 165. * pow(s.z, 1.35), x = (fract(s.x + uTime * uLean * .012) * 3400. - 864.) ; return vec3((x - 836.) / 1800. * D, ${LEVEL.toFixed(1)} + height * (1. - fract(s.y + uTime * speed / height)), -D); }`;
    // rain falls through the scene itself, so towers and boats stand in front of it
    const g = new InstancedBufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('aSeed', new InstancedBufferAttribute(new Float32Array(nR * 4).map(r), 4)); g.instanceCount = nR;
    this.rain = new Mesh(g, new ShaderMaterial({ transparent: true, depthWrite: false, side: DoubleSide, blending: AdditiveBlending, uniforms: this.u,
      vertexShader: `attribute vec4 aSeed; uniform float uAmount, uScale; varying float vA; varying vec2 vQ; varying vec3 vC; ${fall} ${vol}
        void main() { vec3 w = place(aSeed.xyz, 62. + 26. * aSeed.w, 104.); float D = -w.z; vec3 dir = normalize(vec3(-uLean, 1., 0.)); w.x -= uLean * (w.y - 20.); vC = lit(w);
          w += dir * position.y * (1.5 + 2.1 * aSeed.w) + vec3(position.x * max(.012 + D * .0002, .62 * D / (1800. * uScale)), 0., 0.); vQ = position.xy; vA = step(fract(aSeed.w * 7.3), uAmount) * mix(.62, .26, smoothstep(20., 140., D)); gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.); }`,
      fragmentShader: 'varying float vA; varying vec2 vQ; varying vec3 vC; void main() { gl_FragColor = vec4(vC * vA * smoothstep(0., .3, vQ.y) * smoothstep(1., .5, vQ.y) * max(0., 1. - vQ.x * vQ.x), 1.); }' }));
    const s = new BufferGeometry(); s.setAttribute('position', new BufferAttribute(new Float32Array(nS * 3).map(r), 3)); s.setAttribute('aSeed', new BufferAttribute(new Float32Array(nS * 2).map(r), 2));
    this.flakes = new Points(s, new ShaderMaterial({ transparent: true, depthWrite: false, blending: NormalBlending, uniforms: this.u,
      vertexShader: `attribute vec2 aSeed; uniform float uFlakes, uScale; varying float vA; varying vec3 vC; ${fall} ${vol}
        void main() { vec3 w = place(position, 3.2 + 2.6 * aSeed.x, 96.); float q = aSeed.y * 6.283, D = -w.z; w.x += sin(uTime * (.5 + aSeed.x * .6) + q + w.y * .16) * 1.5 - uLean * (w.y - 20.) * 1.4; w.z += cos(uTime * .6 + q) * .8; vC = lit(w) * 1.55; vec4 mv = viewMatrix * vec4(w, 1.); gl_Position = projectionMatrix * mv;
          float px = uScale * 1800. * (.085 + .10 * aSeed.x) / -mv.z; gl_PointSize = max(px, 1.6); vA = step(aSeed.y, uFlakes) * min(1., px / 1.6) * mix(.85, .6, smoothstep(30., 150., D)); }`,
      fragmentShader: 'varying float vA; varying vec3 vC; void main() { float d = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(vC, vA * smoothstep(1., .2, d)); }' }));
    for (const o of [this.rain, this.flakes]) { o.frustumCulled = false; o.renderOrder = 40; o.visible = false; this.add(o); }
  }
  /** Photograph the scene's height from above, then scatter splash sites over every surface that faces up. */
  survey(renderer, scene, meshes) {
    const w = this.small ? 1024 : 2048, rt = new WebGLRenderTarget(w, w / 2, { depthTexture: new DepthTexture(w, w / 2, FloatType) }), cam = new OrthographicCamera(-ROOF.x, ROOF.x, (ROOF.z0 - ROOF.z1) / 2, (ROOF.z1 - ROOF.z0) / 2, 0, ROOF.span);
    rt.depthTexture.minFilter = rt.depthTexture.magFilter = NearestFilter; cam.position.set(0, ROOF.top, (ROOF.z0 + ROOF.z1) / 2); cam.up.set(0, 0, -1); cam.lookAt(0, 0, (ROOF.z0 + ROOF.z1) / 2); cam.updateMatrixWorld();
    renderer.setRenderTarget(rt); renderer.clear(); renderer.render(scene, cam); renderer.setRenderTarget(null); sky.uSkyMap.value = rt.depthTexture;
    const T = new Triangle(), n = new Vector3(), tris = []; let sum = 0; for (const m of meshes) { const p = m.geometry.attributes.position, ix = m.geometry.index, a = new Vector3(), b = new Vector3(), c = new Vector3();
      for (let i = 0; i < ix.count; i += 3) { a.fromBufferAttribute(p, ix.getX(i)).applyMatrix4(m.matrixWorld); b.fromBufferAttribute(p, ix.getX(i + 1)).applyMatrix4(m.matrixWorld); c.fromBufferAttribute(p, ix.getX(i + 2)).applyMatrix4(m.matrixWorld); T.set(a, b, c); T.getNormal(n); if (n.y < .30 || a.z < -215 || a.y < -20) continue; const s = Math.min(6, T.getArea()) ; if (s < .01) continue; sum += s; tris.push([sum, a.clone(), b.clone(), c.clone()]); } }
    const N = this.small ? 1200 : 3000, P = new Float32Array(N * 3), Q = new Float32Array(N); for (let i = 0; i < N; i++) { const t = this.rand() * sum; let lo = 0, hi = tris.length - 1; while (lo < hi) { const mid = (lo + hi) >> 1; if (tris[mid][0] < t) lo = mid + 1; else hi = mid; } let u = this.rand(), v = this.rand(); if (u + v > 1) { u = 1 - u; v = 1 - v; } const [, a, b, c] = tris[lo]; n.copy(a).addScaledVector(b.clone().sub(a), u).addScaledVector(c.clone().sub(a), v); P.set([n.x, n.y + .10, n.z + .05], i * 3); Q[i] = this.rand(); }
    const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(P, 3)); g.setAttribute('aSeed', new BufferAttribute(Q, 1));
    this.splash = new Points(g, new ShaderMaterial({ transparent: true, depthWrite: false, blending: AdditiveBlending, uniforms: this.u,
      vertexShader: `attribute float aSeed; uniform float uAmount, uScale; varying float vL, vA; varying vec3 vC; ${fall} ${openGLSL}
        void main() { float t = uTime * (2.2 + aSeed) + aSeed * 17., cyc = floor(t); vL = fract(t); vec3 w = position; vC = lit(w); vA = step(fract(aSeed * 13.7 + cyc * .37), uAmount * .8) * openSky(w); vec4 mv = viewMatrix * vec4(w, 1.); gl_Position = projectionMatrix * mv; gl_PointSize = uScale * 1800. * .62 / -mv.z; }`,
      fragmentShader: 'varying float vL, vA; varying vec3 vC; void main() { vec2 p = (gl_PointCoord - vec2(.5, .62)) * 2.; float r = length(p * vec2(1., 1.7)), ring = exp(-pow((r - vL * .85) * 9., 2.)), drops = exp(-pow((length(p + vec2(0., .5 * vL)) - vL * .7) * 7., 2.)) * step(p.y, 0.) * step(.45, fract(atan(p.x, -p.y) * 2.3)); gl_FragColor = vec4(vC * (ring * .7 + drops * .9) * (1. - vL) * vA * 1.1, 1.); }' }));
    this.splash.frustumCulled = false; this.splash.renderOrder = 39; this.splash.visible = false; this.add(this.splash);
  }
  set(id, instant) { if (!MOODS[id]) return; this.mood = id; this.goal = MOODS[id]; this.next = 1.6; if (instant) this._ease(1, 1); }
  _ease(k, slow) {
    const n = this.now, g = this.goal, mix = (a, b, q = k) => a + (b - a) * q; for (const p of ['fog', 'wet', 'cloud', 'aurora', 'rain', 'flakes', 'gale', 'storm', 'bloom']) n[p] = mix(n[p], g[p]);
    n.snow = mix(n.snow, g.snow, slow); n.tone = n.tone.map((v, i) => mix(v, g.tone[i])); n.air = n.air.map((v, i) => mix(v, g.air[i]));
  }
  update(dt, time, travel, alive, scale) {
    this._ease(1 - Math.exp(-dt * 1.3), 1 - Math.exp(-dt * (this.goal.snow ? .22 : .6))); const n = this.now, u = this.u; // snow builds up slowly
    sky.uFog.value = n.fog; sky.uFogColor.value.setRGB(...n.air); sky.uSnow.value = n.snow; sky.uWet.value = n.wet; sky.uCloud.value = n.cloud; sky.uAurora.value = n.aurora; sky.uTone.value.set(...n.tone); sky.uGale.value = n.gale;
    u.uAmount.value = n.rain; u.uFlakes.value = n.flakes; u.uLean.value = .05 + n.gale * .15; u.uScale.value = scale; this.rain.visible = n.rain > .02; if (this.splash) this.splash.visible = n.rain > .02; this.flakes.visible = n.flakes > .02;
    // lightning: a soft double pulse every 7 to 15 seconds, never for visitors who prefer reduced motion
    if (n.storm > .6 && alive > 0) { this.next -= dt; if (this.next <= 0) { this.next = 7 + Math.random() * 8; this.strike = 0; const x = Math.random() < .5 ? 60 + Math.random() * 560 : 1120 + Math.random() * 480, near = Math.random() < .55; sky.uBolt.value.set(x, Math.random() * 50, 0); sky.uBoltPos.value.set((x - 836) / 3 * (near ? .55 : 1), 190, near ? 40 : -520); } }
    this.strike += dt; const t = this.strike, f = t < 3 ? Math.exp(-t * 9) * .75 + (t > .22 ? Math.exp(-(t - .22) * 4.2) : 0) : 0; sky.uFlash.value = f * n.storm; sky.uBolt.value.z = t < .55 ? n.storm * (t < .22 ? 1 - t * 2.5 : 1 - (t - .22) * 3) : 0;
  }
}
