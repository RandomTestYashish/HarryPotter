import { AdditiveBlending, BufferAttribute, BufferGeometry, DoubleSide, DynamicDrawUsage, Group, Mesh, Points, ShaderMaterial, Vector2 } from 'three';

/**
 * A spell drawn by the pointer: a hair-thin thread at the tip that widens into a dense, curling tail and burns out.
 * Lives in screen space (CSS pixels). Two draw calls: a ribbon and its embers.
 */
const LIFE = .85, RIBS = 72, POOL = 640, SPACING = 2.6;
const screen = 'uniform vec2 uView; vec4 place(vec2 p) { return vec4(p / uView * vec2(2., -2.) + vec2(-1., 1.), 0., 1.); }';
export class Sparkles extends Group {
  constructor() {
    super(); this.name = 'Spell'; this.visible = false; this.u = { uView: { value: new Vector2(1, 1) }, uDpr: { value: 1 }, uTime: { value: 0 } }; this.path = []; this.clock = 0; this.carry = 0;
    const dyn = (n, c) => new BufferAttribute(new Float32Array(n * c), c).setUsage(DynamicDrawUsage), add = { transparent: true, depthTest: false, depthWrite: false, blending: AdditiveBlending, uniforms: this.u };
    const g = new BufferGeometry(); g.setAttribute('position', dyn(RIBS * 2, 3)); g.setAttribute('aRib', dyn(RIBS * 2, 3)); const ix = []; for (let i = 0; i < RIBS - 1; i++) ix.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); g.setIndex(ix);
    this.ribbon = new Mesh(g, new ShaderMaterial({ ...add, side: DoubleSide,
      vertexShader: `attribute vec3 aRib; varying vec3 vR; ${screen} void main() { vR = aRib; gl_Position = place(position.xy); }`, // aRib: age 0..1, side -1..1, length along the path
      fragmentShader: /* glsl */`varying vec3 vR; uniform float uTime;
        float h(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); } float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + 1.), f.x), f.y); }
        void main() { float a = vR.x, v = vR.y, s = vR.z * .026, open = smoothstep(.02, .55, a), burn = pow(1. - a, 1.25); // strands start as one thread and unwind
          float s1 = sin(s * 2.1 - uTime * 5.) * .62 * open, s2 = sin(s * 2.1 - uTime * 5. + 2.1) * .62 * open, s3 = sin(s * 2.1 - uTime * 5. + 4.2) * .62 * open, k = mix(5., 60., open);
          float thread = exp(-(v - s1) * (v - s1) * k) + .75 * exp(-(v - s2) * (v - s2) * k) + .55 * exp(-(v - s3) * (v - s3) * k), smoke = exp(-v * v * 3.4) * n(vec2(s * 5. - uTime * 2.4, v * 2.6 + uTime)) * .75;
          vec3 c = mix(vec3(1., .80, .46), vec3(1., .46, .10), smoothstep(0., .35, a)); c = mix(c, vec3(.70, .20, .03), smoothstep(.35, 1., a));
          gl_FragColor = vec4(c * (thread * .66 + smoke * open * 1.7) * burn * smoothstep(1., .72, abs(v)), 1.); }` }));
    const p = new BufferGeometry(); p.setAttribute('position', dyn(POOL, 3)); p.setAttribute('aLook', dyn(POOL, 3));
    this.embers = new Points(p, new ShaderMaterial({ ...add,
      vertexShader: `attribute vec3 aLook; uniform float uDpr; varying vec2 vL; ${screen} void main() { vL = aLook.yz; gl_Position = place(position.xy); gl_PointSize = aLook.y > .003 ? aLook.x * uDpr : 0.; }`,
      fragmentShader: 'varying vec2 vL; void main() { float d = length(gl_PointCoord - .5) * 2.; vec3 c = mix(vec3(.75, .24, .035), vec3(1., .66, .24), vL.y); gl_FragColor = vec4(c * (exp(-d * d * 20.) * 1.1 + exp(-d * d * 4.5) * .20) * vL.x * smoothstep(1., .7, d), 1.); }' }));
    for (const o of [this.ribbon, this.embers]) { o.frustumCulled = false; o.renderOrder = 1000; /* in front of boats, rain and everything else */ this.add(o); }
    this.pool = Array.from({ length: POOL }, () => ({ life: 0 })); this.next = 0;
  }
  _ember(x, y, vx, vy, span, size, curl = 0) { Object.assign(this.pool[this.next], { x, y, vx, vy, life: span, span, size, curl, heat: Math.random(), seed: Math.random() * 6.283 }); this.next = (this.next + 1) % POOL; this.visible = true; }
  trail(x, y) {
    const l = this.path[this.path.length - 1], r = Math.random; if (l && !l.cut) {
      const dx = x - l.x, dy = y - l.y, d = Math.hypot(dx, dy); if (d < 1.5) return; if (d > 500) { this.path.length = 0; }
      else { // follow a curve through the last points, so quick flicks stay smooth
        const p = this.path[this.path.length - 2] ?? l, n = Math.min(10, Math.ceil(d / 14)), mx = l.x + (l.x - p.x) * .28, my = l.y + (l.y - p.y) * .28, t0 = l.t;
        for (let i = 1; i < n; i++) { const t = i / n, q = 1 - t; this.path.push({ x: q * q * l.x + 2 * q * t * (mx + dx * .22) + t * t * x, y: q * q * l.y + 2 * q * t * (my + dy * .22) + t * t * y, t: t0 + (this.clock - t0) * t, s: l.s + d * t }); }
        for (this.carry += d; this.carry > SPACING; this.carry -= SPACING) { const k = r(), a = r() * 6.283, v = 3 + r() * 16; this._ember(l.x + dx * k, l.y + dy * k, dx * .25 + Math.cos(a) * v, dy * .25 + Math.sin(a) * v - 4, .45 + r() * .75, 3 + r() ** 2 * 9, (r() - .5) * 90); }
        this.path.push({ x, y, t: this.clock, s: l.s + d }); this.visible = true; return; } }
    this.path = [{ x, y, t: this.clock, s: 0 }];
  }
  burst(x, y, power = 1) { for (let i = 0; i < 46 * power; i++) { const a = Math.random() * 6.283, s = (20 + Math.random() ** 2 * 170) * power; this._ember(x, y, Math.cos(a) * s, Math.sin(a) * s, .5 + Math.random() * .9, 4 + Math.random() ** 2 * 9, (Math.random() - .5) * 160); } }
  lift() { const l = this.path[this.path.length - 1]; if (l) l.cut = true; }
  resize(w, h, dpr) { this.u.uView.value.set(w, h); this.u.uDpr.value = dpr; }
  update(dt) {
    this.clock += dt; if (!this.visible) return; this.u.uTime.value = this.clock; while (this.path.length && this.clock - this.path[0].t > LIFE) this.path.shift();
    const P = this.ribbon.geometry.attributes.position, A = this.ribbon.geometry.attributes.aRib, n = this.path.length; this.ribbon.visible = n > 2; let alive = n > 2;
    if (n > 2) for (let i = 0; i < RIBS; i++) { // rib 0 = tip
      const f = (1 - i / (RIBS - 1)) * (n - 1), j = Math.min(n - 2, Math.floor(f)), k = f - j, a = this.path[j], b = this.path[j + 1], o = this.path[Math.max(0, j - 2)], e = this.path[Math.min(n - 1, j + 3)];
      const old = Math.min(1, (this.clock - (a.t + (b.t - a.t) * k)) / LIFE), end = Math.max(0, i / (RIBS - 1) - .72) / .28, age = old + (1 - old) * end * end * (3 - 2 * end), s = a.s + (b.s - a.s) * k; let tx = e.x - o.x, ty = e.y - o.y; const m = Math.hypot(tx, ty) || 1; tx /= m; ty /= m;
      const wide = .9 + 30 * age ** .9, sway = Math.sin(s * .021 - this.clock * 3.4) * 11 * age ** 1.4, x = a.x + (b.x - a.x) * k - ty * sway, y = a.y + (b.y - a.y) * k + tx * sway - 9 * age * age;
      P.setXYZ(i * 2, x - ty * wide, y + tx * wide, 0); P.setXYZ(i * 2 + 1, x + ty * wide, y - tx * wide, 0); A.setXYZ(i * 2, age, -1, s); A.setXYZ(i * 2 + 1, age, 1, s); }
    P.needsUpdate = A.needsUpdate = true;
    const E = this.embers.geometry.attributes.position, L = this.embers.geometry.attributes.aLook, drag = Math.exp(-dt * 2.4);
    this.pool.forEach((q, i) => { if (q.life <= 0) return L.setXYZ(i, 0, 0, 0);
      q.life -= dt; alive = true; const t = Math.max(0, q.life / q.span), c = q.curl * dt * .035, vx = q.vx * drag - q.vy * c, vy = q.vy * drag + q.vx * c - 10 * dt; q.vx = vx; q.vy = vy; q.x += vx * dt; q.y += vy * dt; // embers curl as they rise
      E.setXYZ(i, q.x, q.y, 0); L.setXYZ(i, q.size * (.55 + 1.35 * (1 - t)), Math.min(1, (1 - t) * 9) * t ** 1.2 * (.78 + .22 * Math.sin(q.life * 24 + q.seed)), q.heat * t); });
    E.needsUpdate = L.needsUpdate = true; this.visible = alive;
  }
}
