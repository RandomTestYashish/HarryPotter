import { shared } from './Projection.js';

/** Pointer behaviour: hover warms nearby windows, dragging looks around with inertia, a click sends light through the castle. */
export class Interaction {
  constructor(canvas, camera, sparkles, onFirstUse = () => {}) {
    this.camera = camera; this.sparkles = sparkles; this.canvas = canvas; this.active = null; this.glow = 0; this.idle = 9; this.wave = 9; this.used = false; this.onFirstUse = onFirstUse;
    const at = (e) => { const r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top, w: r.width, h: r.height }; };
    canvas.addEventListener('pointerdown', (e) => {
      if (this.active !== null || e.button > 0) return; const p = at(e); this.active = e.pointerId; this.from = this.prev = p; this.moved = 0; this.stamp = e.timeStamp;
      camera.grab(); canvas.setPointerCapture?.(e.pointerId); if (e.pointerType !== 'mouse') sparkles.lift(); sparkles.trail(p.x, p.y);
    });
    canvas.addEventListener('pointermove', (e) => {
      if (this.active !== null && e.pointerId !== this.active) return; const p = at(e); this._light(p); sparkles.trail(p.x, p.y);
      if (this.active === null) { camera.pointer.x = p.x / p.w * 2 - 1; camera.pointer.y = p.y / p.h * 2 - 1; return; }
      const dx = p.x - this.prev.x, dy = p.y - this.prev.y, s = 1 / Math.min(p.w, 1400); this.prev = p; this.moved += Math.hypot(dx, dy);
      camera.pull(-dx * s * 13, dy * s * 7, Math.max(.004, (e.timeStamp - this.stamp) / 1000)); this.stamp = e.timeStamp; if (this.moved > 24) this._first();
    });
    const end = (e, click) => {
      if (e.pointerId !== this.active) return; this.active = null; camera.release((e.timeStamp - this.stamp) / 1000); const p = at(e);
      if (click && this.moved < 8) { this._light(p); shared.uWave.value.set(this.px, this.py, 0, 1); this.wave = 0; sparkles.burst(p.x, p.y); this._first(); }
      if (e.pointerType !== 'mouse') { sparkles.lift(); this.idle = 1; }
    };
    canvas.addEventListener('pointerup', (e) => end(e, true)); canvas.addEventListener('pointercancel', (e) => end(e, false)); canvas.addEventListener('pointerleave', () => { if (this.active === null) { sparkles.lift(); this.idle = 1; } });
  }
  /** The bolt lands: a ring of light and a scatter of embers from the keep. */
  welcome() { shared.uWave.value.set(880, 330, 0, 1); this.wave = 0; this.sparkles.burst(this.canvas.clientWidth / 2, this.canvas.clientHeight / 2, 1.8); }
  _first() { if (!this.used) { this.used = true; this.onFirstUse(); } }
  _light(p) { const w = this.camera.window; const k = (180 + this.camera.position.z) / 180; this.px = 836 + (w.x0 + p.x / p.w * (w.x1 - w.x0) - 836) * k; this.py = 660 + (w.y0 + p.y / p.h * (w.y1 - w.y0) - 660) * k; this.idle = 0; }
  update(dt) {
    this.idle += dt; const want = this.idle < 1 ? 1 : 0; this.glow += (want - this.glow) * (1 - Math.exp(-dt * (want ? 5 : 1.4)));
    const t = shared.uTouch.value, k = 1 - Math.exp(-dt * 9); if (this.px !== undefined) { if (this.glow < .02) t.set(this.px, this.py, 0); t.x += (this.px - t.x) * k; t.y += (this.py - t.y) * k; t.z = this.glow; }
    this.wave += dt; const v = shared.uWave.value; v.z = this.wave * 620; v.w = Math.max(0, 1 - this.wave / 2.4) ** 1.5;
  }
}
