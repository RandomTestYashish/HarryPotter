import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, DoubleSide, Group, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, NormalBlending, Points, ShaderMaterial, Vector3 } from 'three';

/** Uniforms every surface reads. Moods are blended by easing these numbers, so one weather melts into the next. */
export const sky = {
  uFog: { value: 0 }, uFogColor: { value: new Color(.02, .035, .055) }, uSnow: { value: 0 }, uWet: { value: 0 }, uCloud: { value: 0 }, uAurora: { value: 0 },
  uFlash: { value: 0 }, uBolt: { value: new Vector3(0, 0, 0) }, uTone: { value: new Vector3(1, 1, 1) }, uGale: { value: 0 },
};
const MOODS = { //      fog  snow wet cloud aurora rain flakes gale storm  tone               fog colour           bloom
  clear:  { label: 'Clear night', fog: 0, snow: 0, wet: 0, cloud: 0, aurora: 0, rain: 0, flakes: 0, gale: 0, storm: 0, tone: [1, 1, 1], air: [.02, .035, .055], bloom: 0 },
  mist:   { label: 'Mist', fog: 1, snow: 0, wet: .2, cloud: .45, aurora: 0, rain: 0, flakes: 0, gale: 0, storm: 0, tone: [.94, .97, 1], air: [.050, .072, .098], bloom: .22 },
  rain:   { label: 'Rain', fog: .42, snow: 0, wet: 1, cloud: .85, aurora: 0, rain: .8, flakes: 0, gale: .5, storm: 0, tone: [.84, .90, 1], air: [.022, .036, .054], bloom: .12 },
  storm:  { label: 'Thunderstorm', fog: .5, snow: 0, wet: 1, cloud: 1, aurora: 0, rain: 1, flakes: 0, gale: 1.6, storm: 1, tone: [.74, .82, .95], air: [.016, .027, .043], bloom: .12 },
  snow:   { label: 'Snow', fog: .38, snow: 1, wet: 0, cloud: .6, aurora: 0, rain: 0, flakes: 1, gale: .15, storm: 0, tone: [.95, .98, 1.04], air: [.052, .074, .105], bloom: .10 },
  aurora: { label: 'Aurora', fog: .06, snow: 0, wet: 0, cloud: 0, aurora: 1, rain: 0, flakes: 0, gale: 0, storm: 0, tone: [.93, 1.02, 1.03], air: [.016, .044, .050], bloom: .06 },
};
export const WEATHERS = Object.entries(MOODS).map(([id, m]) => ({ id, label: m.label }));

export const weatherNoise = /* glsl */`
  float wh(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
  float wn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(wh(i), wh(i + vec2(1, 0)), f.x), mix(wh(i + vec2(0, 1)), wh(i + 1.), f.x), f.y); }
  float wf(vec2 p) { return wn(p) * .5 + wn(p * 2.1 + 3.7) * .27 + wn(p * 4.3 + 9.1) * .15 + wn(p * 8.7) * .08; }`;
/** Expects uTime to be declared by the host shader. */
export const weatherGLSL = /* glsl */`
  uniform float uFog, uSnow, uWet, uFlash; uniform vec3 uFogColor, uTone; ${weatherNoise}
  vec3 weather(vec3 c, vec3 pos, float up) { // up: how far the surface faces the sky, -1 to 1
    if (uSnow > .002) { float patchy = wf(vec2(pos.x * .55 + pos.z * .21, pos.y * .8)), s = uSnow * smoothstep(.16, .52, up + (patchy - .5) * .45);
      c = mix(c, vec3(.050, .078, .125) * (.75 + .5 * patchy) + c * 1.05, s * .92); }
    c *= uTone; c = mix(c, c * c * 1.5 + c * .62, uWet * .45);
    c = c * (1. + uFlash * .75) + uFlash * vec3(.020, .029, .048) * (.7 + up);
    float far = 1. - exp(-max(0., -pos.z - 40.) / 150.), low = 1. - smoothstep(-24., 34., pos.y), drift = wf(vec2(pos.x * .022 - uTime * .035, pos.y * .05 + uTime * .006));
    float f = uFog * clamp(far * (.30 + 1.15 * low) * (.35 + 1.25 * drift), 0., .93); return mix(c, uFogColor * (1. + uFlash * 2.5), f);
  }`;

/** Falling rain and snow, drawn in screen space in front of everything. */
export class Weather extends Group {
  constructor(small) {
    super(); this.name = 'Weather'; this.now = { ...MOODS.clear, tone: [1, 1, 1], air: [...MOODS.clear.air] }; this.goal = MOODS.clear; this.mood = 'clear'; this.next = 3; this.strike = 99;
    let k = 5; const r = () => (k = (k * 16807) % 2147483647) / 2147483647, nR = small ? 700 : 1500, nS = small ? 320 : 620;
    this.u = { uTime: { value: 0 }, uAspect: { value: 1.78 }, uAmount: { value: 0 }, uFlakes: { value: 0 }, uLean: { value: .1 }, uSlide: { value: 0 }, uPx: { value: 720 }, uFlash: sky.uFlash };
    const g = new InstancedBufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    g.setAttribute('aSeed', new InstancedBufferAttribute(new Float32Array(nR * 4).map(r), 4)); g.instanceCount = nR;
    this.rain = new Mesh(g, new ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, side: DoubleSide, blending: AdditiveBlending, uniforms: this.u,
      vertexShader: /* glsl */`attribute vec4 aSeed; uniform float uTime, uAspect, uAmount, uLean, uSlide, uPx; varying float vA; varying vec2 vQ;
        void main() { float d = .25 + .75 * aSeed.z * aSeed.z, len = (.07 + .13 * d), y = 1.25 - fract(aSeed.y + uTime * (1.1 + 1.5 * d) + uSlide * d) * 2.6, x = (fract(aSeed.x + uTime * .02) * 2.4 - 1.2) * uAspect + (1. - y) * -uLean;
          vec2 dir = normalize(vec2(uLean, 1.)), p = vec2(x, y) + dir * position.y * len + vec2(dir.y, -dir.x) * position.x * (.30 + .7 * d) / uPx * 2.;
          vQ = position.xy; vA = step(aSeed.w, uAmount) * (.05 + .13 * d); gl_Position = vec4(p.x / uAspect, p.y, 0., 1.); }`,
      fragmentShader: 'varying float vA; varying vec2 vQ; uniform float uFlash; void main() { float a = vA * smoothstep(0., .35, vQ.y) * smoothstep(1., .6, vQ.y) * (1. - vQ.x * vQ.x); gl_FragColor = vec4(vec3(.42, .56, .74) * a * (1. + uFlash * 2.5), 1.); }' }));
    const s = new BufferGeometry(); s.setAttribute('position', new BufferAttribute(new Float32Array(nS * 3).map(r), 3)); s.setAttribute('aSeed', new BufferAttribute(new Float32Array(nS * 2).map(r), 2));
    this.flakes = new Points(s, new ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, blending: NormalBlending, uniforms: this.u,
      vertexShader: /* glsl */`attribute vec2 aSeed; uniform float uTime, uAspect, uFlakes, uSlide, uPx, uLean; varying float vA;
        void main() { float d = .12 + .88 * pow(position.z, 2.6), q = aSeed.x * 6.283, y = 1.1 - fract(position.y + uTime * (.035 + .10 * d) + uSlide * d * .5) * 2.2;
          float x = position.x * 2.3 - 1.15 + (sin(uTime * (.35 + aSeed.y * .5) + q) * .05 + sin(uTime * .9 + q * 3.) * .012) * d - uTime * uLean * .10 * d; x = mod(x + 1.15, 2.3) - 1.15;
          gl_Position = vec4(x, y, 0., 1.); gl_PointSize = uPx / 720. * (2.2 + 9. * d); vA = step(aSeed.y, uFlakes) * mix(.75, .42, d); }`,
      fragmentShader: 'varying float vA; void main() { float d = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(vec3(.62, .72, .86), vA * smoothstep(1., .15, d)); }' }));
    for (const o of [this.rain, this.flakes]) { o.frustumCulled = false; o.renderOrder = 40; o.visible = false; this.add(o); }
  }
  set(id, instant) { if (!MOODS[id]) return; this.mood = id; this.goal = MOODS[id]; this.next = 1.6; if (instant) this._ease(1); }
  _ease(k) {
    const n = this.now, g = this.goal, mix = (a, b) => a + (b - a) * k; for (const p of ['fog', 'snow', 'wet', 'cloud', 'aurora', 'rain', 'flakes', 'gale', 'storm', 'bloom']) n[p] = mix(n[p], g[p]);
    n.tone = n.tone.map((v, i) => mix(v, g.tone[i])); n.air = n.air.map((v, i) => mix(v, g.air[i]));
  }
  resize(w, h, dpr) { this.u.uAspect.value = w / h; this.u.uPx.value = h * dpr; }
  update(dt, time, travel, alive) {
    this._ease(1 - Math.exp(-dt * 1.3)); const n = this.now, u = this.u;
    sky.uFog.value = n.fog; sky.uFogColor.value.setRGB(...n.air); sky.uSnow.value = n.snow; sky.uWet.value = n.wet; sky.uCloud.value = n.cloud; sky.uAurora.value = n.aurora; sky.uTone.value.set(...n.tone); sky.uGale.value = n.gale;
    u.uTime.value = time; u.uAmount.value = n.rain; u.uFlakes.value = n.flakes; u.uLean.value = .06 + n.gale * .13; u.uSlide.value = travel * .8; this.rain.visible = n.rain > .02; this.flakes.visible = n.flakes > .02;
    // lightning: a soft double pulse every 7 to 15 seconds, never for visitors who prefer reduced motion
    if (n.storm > .6 && alive > 0) { this.next -= dt; if (this.next <= 0) { this.next = 7 + Math.random() * 8; this.strike = 0; sky.uBolt.value.set(Math.random() < .5 ? 80 + Math.random() * 560 : 1130 + Math.random() * 460, Math.random() * 50, 0); } }
    this.strike += dt; const t = this.strike, f = t < 3 ? Math.exp(-t * 9) * .75 + (t > .22 ? Math.exp(-(t - .22) * 4.2) : 0) : 0; sky.uFlash.value = f * n.storm; sky.uBolt.value.z = t < .55 ? n.storm * (t < .22 ? 1 - t * 2.5 : 1 - (t - .22) * 3) : 0;
  }
}
