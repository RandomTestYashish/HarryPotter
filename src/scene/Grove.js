import { BufferAttribute, DoubleSide, Group, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, ShaderMaterial } from 'three';
import { projectionGLSL, shared } from './Projection.js';

/** Whole trees with trunks, limbs and leaf sprays, built in tools/blender/build_trees.py and planted by build_castle.py. */
const KINDS = ['oak', 'ash', 'elm', 'fir', 'shrub'], ROW = 10; // x y z size turn r g b kind outside
export function Grove(buffer, meta, plan, leaves, { everywhere = false, small = false } = {}) {
  const g = new Group(); g.name = 'Grove'; const data = new Float32Array(plan), rows = data.length / ROW; let count = 0;
  const material = new ShaderMaterial({ side: DoubleSide, alphaToCoverage: true, uniforms: { ...shared, uLeaves: { value: leaves } },
    vertexShader: /* glsl */`attribute vec4 aPlace, aTint; attribute vec2 uv2; attribute float ao, aOut; uniform float uTime, uWind, uGale; varying vec3 vRest, vN, vTint; varying vec2 vUv; varying float vAo;
      void main() { float c = cos(aTint.x), s = sin(aTint.x); mat2 R = mat2(c, -s, s, c); vec3 p = position; p.xz = R * p.xz; vec3 n = normal; n.xz = R * n.xz; vN = n; vUv = uv2; vAo = ao; vTint = mix(mix(aTint.yzw, vec3(dot(aTint.yzw, vec3(.3, .55, .15))) * vec3(.80, 1.02, .82), .55) * 4.6, vec3(.0125, .0135, .0235) * (.75 + .5 * fract(aTint.x * 7.)), aOut);
        vec3 w = p * aPlace.w + aPlace.xyz; vRest = w; float sway = sin(uTime * .9 + aPlace.x * .11 + aPlace.z * .07) * .6 + sin(uTime * 2.3 + aPlace.x + p.y * 4.) * .25 + sin(uTime * 5. + dot(p, vec3(19., 23., 17.))) * .10;
        w += uWind * (1. + uGale * 1.8) * sway * p.y * p.y * aPlace.w * vec3(.016, 0., .008); gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.); }`,
    fragmentShader: /* glsl */`uniform sampler2D uLeaves; varying vec3 vRest, vN, vTint; varying vec2 vUv; varying float vAo; ${projectionGLSL.replace('/*leaf*/', 'n = normalize(vN + vec3(0., .35, .2)); dull = .30;')}
      void main() { vec4 t = texture2D(uLeaves, vUv); float bark = step(.5, vUv.x) * step(.5, vUv.y), a = mix(clamp((t.a - .42) / max(fwidth(t.a), .08) + .5, 0., 1.), 1., bark); if (a < .04) discard;
        vec3 n = normalize(vN); float moon = .5 + .5 * dot(n, normalize(vec3(-.45, .78, .42))); vec3 c = t.rgb * mix(vTint, vec3(.055, .060, .070) + vTint * .5, bark) * vAo * (.25 + 1.05 * moon * moon); gl_FragColor = vec4(castPlate(vRest, c), a); }` });
  KINDS.forEach((name, k) => {
    const pick = []; for (let i = 0; i < rows; i++) if (data[i * ROW + 8] === k && (everywhere || data[i * ROW + 9] > .5) && !(small && i % 2)) pick.push(i); if (!pick.length) return;
    const m = meta[name], geo = new InstancedBufferGeometry(), at = (T, key, n, norm, as = key) => geo.setAttribute(as, new BufferAttribute(new T(buffer, m[key][0], m[key][1]), n, norm)); at(Float32Array, 'position', 3); at(Int8Array, 'normal', 4, true); at(Uint16Array, 'uv', 2, true, 'uv2'); at(Uint8Array, 'ao', 4, true); geo.setIndex(new BufferAttribute(new Uint16Array(buffer, m.index[0], m.index[1]), 1));
    const A = new Float32Array(pick.length * 4), B = new Float32Array(pick.length * 4), O = new Float32Array(pick.length); pick.forEach((i, j) => { const q = i * ROW; A.set(data.subarray(q, q + 4), j * 4); B.set(data.subarray(q + 4, q + 8), j * 4); O[j] = data[q + 9]; });
    geo.setAttribute('aPlace', new InstancedBufferAttribute(A, 4)); geo.setAttribute('aTint', new InstancedBufferAttribute(B, 4)); geo.setAttribute('aOut', new InstancedBufferAttribute(O, 1)); geo.instanceCount = pick.length; count += pick.length;
    const mesh = new Mesh(geo, material); mesh.frustumCulled = false; mesh.name = `Grove_${name}`; g.add(mesh);
  });
  g.userData.count = count; return g;
}
