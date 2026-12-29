import { Camera, HalfFloatType, Matrix4, Mesh, Group, PlaneGeometry, ShaderMaterial, Vector2, WebGLRenderTarget } from 'three';
import { shared } from './Projection.js';
import { LEVEL, weatherGLSL } from './Weather.js';

/** Living water: the whole scene is rendered a second time in the mirror of the lake, then broken up by waves, wakes and raindrops. */
const FLIP = new Matrix4().set(1, 0, 0, 0, 0, -1, 0, 2 * LEVEL, 0, 0, 1, 0, 0, 0, 0, 1);
export function Lake(boats) {
  const g = new Group(); g.name = 'Lake'; g.visible = false; const rt = new WebGLRenderTarget(4, 4, { type: HalfFloatType }), mirror = new Camera(); mirror.matrixAutoUpdate = mirror.matrixWorldAutoUpdate = false;
  const water = new Mesh(new PlaneGeometry(560, 92), new ShaderMaterial({ uniforms: { ...shared, uImage: { value: rt.texture }, uRes: { value: new Vector2(1, 1) }, uBoats: { value: boats.userData.spots }, uCourse: { value: boats.userData.course } },
    vertexShader: 'varying vec3 vW; void main() { vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: /* glsl */`varying vec3 vW; uniform sampler2D uImage; uniform vec2 uRes; uniform vec3 uBoats[12], uCourse[12]; uniform float uTime, uAlive, uGale; ${weatherGLSL}
      float swell(vec2 p) { float t = uTime * (.55 + uGale * .30); return wn(p * vec2(.16, .42) + vec2(t * .5, t * .35)) * 1.5 + wn(p * vec2(.46, 1.35) - vec2(t * .7, -t * .8)) * .62 + wn(p * vec2(1.25, 3.4) + vec2(t * 1.1, t * 1.5)) * .26 + wn(p * vec2(3.2, 7.6) - t * 1.9) * .10; }
      vec2 rings(vec2 p, float rate) { vec2 id = floor(p), f = fract(p) - .5, o = vec2(wh(id), wh(id + 7.)) - .5; float cyc = uTime * rate + wh(id + 3.) * 9., life = fract(cyc); f -= o * .5 * fract(floor(cyc) * .618); float r = length(f), w = (r - life * .42) * 26.; return f / max(r, .02) * sin(w * 1.6) * exp(-w * w * .35) * (1. - life); }
      void main() {
        vec2 p = vW.xz; float D = -vW.z, e = .07 + D * .0012, h = swell(p); vec2 s = vec2(swell(p + vec2(e, 0.)) - h, swell(p + vec2(0., e)) - h) / e * (.050 + .060 * uGale); float churn = 0., shade = 1.;
        for (int i = 0; i < 12; i++) { float L = uBoats[i].z; if (L < .05) continue; vec2 q = p - uBoats[i].xy, f = uCourse[i].xy; float along = dot(q, f), across = dot(q, vec2(-f.y, f.x)), hull = length(vec2(along / L, across / (L * .30))); // lapping rings, a thin V of wake, contact shadow
          s += normalize(q + 1e-4) * sin(hull * 15. - uTime * 3.2) * exp(-hull * 1.9) * .085; float back = -along / L, v = abs(abs(across) - (.22 + max(back, 0.) * .26) * L) / (L * .055); float wake = exp(-v * v) * smoothstep(-.6, .3, back) * exp(-max(back, 0.) * .75); s += vec2(-f.y, f.x) * sign(across) * wake * .13; churn += wake * wn(p * 5. + uTime) * .5; shade *= 1. - .62 * smoothstep(1.12, .80, hull); }
        if (uWet > .01) { float k = uWet * smoothstep(.2, .9, uWet) * smoothstep(120., 30., D); s += (rings(p * .95, 1.5) + rings(p * 1.45 + 11.3, 1.9) + .8 * rings(p * 2.3 + 4.1, 2.3)) * .26 * k; }
        vec3 v = normalize(vW - uEye), n = normalize(vec3(-s.x, 1., -s.y)); float graze = pow(1. - clamp(dot(-v, n), 0., 1.), 3.), F = mix(.20, .82, graze); vec2 uv = gl_FragCoord.xy / uRes, off = vec2(-s.x * .16, -s.y * .30) * min(1., 62. / D);
        vec3 r = vec3(0.); float tot = 0., rnd = wh(gl_FragCoord.xy * .37); for (int i = 0; i < 9; i++) { float t = (float(i) + rnd) / 9. - .5, w = 1. - abs(t) * 1.5; r += texture2D(uImage, clamp(uv + off + vec2(t * s.x * .06, t * (.030 + .030 * uGale)) , .002, .998)).rgb * w; tot += w; } r /= tot; // light smears towards the eye on moving water
        vec3 deep = vec3(.0012, .0036, .0075) * (.7 + .5 * h), c = deep * uTone + r * F * shade; c += uAurora * vec3(.0016, .0135, .0095) * (.25 + graze) * (.55 + .5 * h); c += churn * (vec3(.012, .018, .026) + r * .5); c += uFlash * vec3(.05, .065, .10) * smoothstep(.02, .22, length(s)) ; c += uGale * vec3(.010, .015, .022) * smoothstep(1.72, 2.1, h + wn(p * 4.) * .3);
        gl_FragColor = vec4(haze(c, vW, r * .4), 1.);
      }` })); water.rotation.x = -Math.PI / 2; water.position.set(0, LEVEL, -57); water.renderOrder = 1; g.add(water, boats);
  g.userData.resize = (w, h, dpr, small) => { const k = small ? .42 : .55; rt.setSize(Math.max(2, Math.round(w * dpr * k)), Math.max(2, Math.round(h * dpr * k))); water.material.uniforms.uRes.value.set(w * dpr, h * dpr); };
  g.userData.reflect = (renderer, scene, camera, hide) => {
    mirror.projectionMatrix.copy(camera.projectionMatrix); mirror.projectionMatrixInverse.copy(camera.projectionMatrixInverse); mirror.matrixWorld.multiplyMatrices(FLIP, camera.matrixWorld); mirror.matrixWorldInverse.multiplyMatrices(camera.matrixWorldInverse, FLIP);
    const seen = hide.map((o) => o.visible); hide.forEach((o) => { o.visible = false; }); water.visible = false; shared.uMirror.value = 1; shared.uEye.value.set(camera.position.x, 2 * LEVEL - camera.position.y, camera.position.z);
    renderer.setRenderTarget(rt); renderer.clear(); renderer.render(scene, mirror); renderer.setRenderTarget(null); shared.uMirror.value = 0; shared.uEye.value.copy(camera.position); water.visible = true; hide.forEach((o, i) => { o.visible = seen[i]; });
  };
  return g;
}
