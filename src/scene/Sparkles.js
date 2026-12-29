import { AdditiveBlending, BufferAttribute, BufferGeometry, DynamicDrawUsage, Points, ShaderMaterial, Vector2 } from 'three';

/** Gold dust dragged behind the pointer. Lives in screen space (CSS pixels), one draw call, fixed pool. */
const POOL = 520, SPACING = 4.5;
export class Sparkles extends Points {
  constructor() {
    const g = new BufferGeometry(), attr = (n) => new BufferAttribute(new Float32Array(POOL * n), n).setUsage(DynamicDrawUsage);
    g.setAttribute('position', attr(3)); g.setAttribute('aLook', attr(3)); // aLook: size, brightness, warmth
    super(g, new ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, blending: AdditiveBlending, uniforms: { uView: { value: new Vector2(1, 1) }, uDpr: { value: 1 } },
      vertexShader: /* glsl */`attribute vec3 aLook; uniform vec2 uView; uniform float uDpr; varying vec2 vLook;
        void main() { vLook = aLook.yz; gl_Position = vec4(position.xy / uView * vec2(2., -2.) + vec2(-1., 1.), 0., 1.); gl_PointSize = aLook.y > .003 ? aLook.x * uDpr : 0.; }`,
      fragmentShader: /* glsl */`varying vec2 vLook;
        void main() { vec2 p = (gl_PointCoord - .5) * 2.; float d = length(p), core = exp(-d * d * 22.), glow = exp(-d * d * 5.) * .22;
          float rays = (exp(-abs(p.x) * 26.) * exp(-abs(p.y) * 4.5) + exp(-abs(p.y) * 26.) * exp(-abs(p.x) * 4.5)) * .75;
          vec3 c = mix(vec3(.62, .80, 1.), vec3(1., .66, .22), vLook.y); gl_FragColor = vec4(c * (core * 1.2 + glow + rays) * vLook.x * smoothstep(1., .7, d), 1.); }` }));
    this.name = 'Sparkles'; this.frustumCulled = false; this.renderOrder = 50; this.visible = false;
    this.pool = Array.from({ length: POOL }, () => ({ life: 0 })); this.next = 0; this.last = null; this.carry = 0;
  }
  _emit(x, y, vx, vy, span, size) {
    Object.assign(this.pool[this.next], { x, y, vx, vy, life: span, span, size, warm: Math.random() < .82 ? 1 : .15, seed: Math.random() * 40 });
    this.next = (this.next + 1) % POOL; this.visible = true;
  }
  /** Lay dust evenly along the pointer's path, inheriting a little of its speed. */
  trail(x, y, lively = 1) {
    const l = this.last, r = Math.random; this.last = { x, y }; if (!l) return;
    const dx = x - l.x, dy = y - l.y, d = Math.hypot(dx, dy); if (d > 400) return;
    for (this.carry += d * lively; this.carry > SPACING; this.carry -= SPACING) {
      const k = r(), a = r() * 6.283, s = 4 + r() * 14;
      this._emit(l.x + dx * k + (r() - .5) * 7, l.y + dy * k + (r() - .5) * 7, dx * 1.4 + Math.cos(a) * s, dy * 1.4 + Math.sin(a) * s, .8 + r() * 1.1, 13 + r() ** 3 * 34);
    }
  }
  burst(x, y) { for (let i = 0; i < 60; i++) { const a = Math.random() * 6.283, s = 30 + Math.random() ** 2 * 210; this._emit(x, y, Math.cos(a) * s, Math.sin(a) * s, .7 + Math.random() * .9, 14 + Math.random() ** 2 * 32); } }
  lift() { this.last = null; }
  resize(w, h, dpr) { this.material.uniforms.uView.value.set(w, h); this.material.uniforms.uDpr.value = dpr; }
  update(dt) {
    if (!this.visible) return; const P = this.geometry.attributes.position, L = this.geometry.attributes.aLook, drag = Math.exp(-dt * 3.2); let alive = false;
    this.pool.forEach((q, i) => {
      if (q.life > 0) {
        q.life -= dt; q.vx *= drag; q.vy = q.vy * drag + 26 * dt; q.x += q.vx * dt; q.y += q.vy * dt; alive = true; const t = Math.max(0, q.life / q.span);
        P.setXYZ(i, q.x, q.y, 0); L.setXYZ(i, q.size * (.5 + .5 * t), 1.5 * t ** 1.3 * (.7 + .3 * Math.sin(q.life * 21 + q.seed)), q.warm);
      } else L.setXYZ(i, 0, 0, 0);
    });
    P.needsUpdate = L.needsUpdate = true; this.visible = alive;
  }
}
