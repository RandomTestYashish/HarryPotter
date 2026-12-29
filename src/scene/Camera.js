import { PerspectiveCamera } from 'three';

/**
 * The solved Reference 1 camera: level, with vertical lens shift. The view is a window cut out of
 * "photo space" (pixels of Reference 1), so framing is expressed in the same units as the model.
 * Movement is pure parallax around the castle's plane, so verticals never tilt.
 */
export const PHOTO = { focal: 1800, cx: 836, horizon: 660, width: 1672, height: 941, distance: 180 };
const LOOK = { x: 6, y: 1.8 };
const NEAR = 14, FAR = 2400;

export class CastleCamera extends PerspectiveCamera {
  constructor() {
    super(); this.near = NEAR; this.far = FAR; this.matrixAutoUpdate = true;
    this.window = { x0: 0, x1: 1672, y0: 0, y1: 941 }; this.pointer = { x: 0, y: 0 }; this.eased = { x: 0, y: 0 };
    this.look = { x: 0, y: 0, vx: 0, vy: 0, held: false }; // where the visitor has dragged to
  }
  /** Choose which part of photo space the viewport shows. 16:9 is exactly Reference 1. */
  frame(aspect) {
    const { width: W, height: H } = PHOTO, ref = W / H; let w, cx = W / 2, y0;
    if (Math.abs(aspect - ref) < .006) { this.window = { x0: 0, x1: W, y0: 0, y1: H }; return; }
    if (aspect > ref) { w = W; const h = w / aspect; y0 = Math.max(0, Math.min(H - h, 95 - (h - 716) * .42)); }
    else {
      // narrower screens crop towards the keep, then open up sky above and the lake below (Reference 2)
      const k = Math.min(1, (ref - aspect) / (ref - .5)); w = W - 640 * k ** 1.15; cx = W / 2 + 12 * k;
      const extra = w / aspect - H; y0 = extra > 0 ? -extra * .42 : -extra * .3;
    }
    this.window = { x0: cx - w / 2, x1: cx + w / 2, y0, y1: y0 + w / aspect };
  }
  grab() { Object.assign(this.look, { held: true, vx: 0, vy: 0 }); }
  /** Move with the hand, stiffening towards the edge of what the model was built to show. */
  pull(dx, dy, dt) {
    const l = this.look, give = (v, d, m) => d * (v * d > 0 ? Math.max(0, 1 - (v / m) ** 2) : 1), x = give(l.x, dx, LOOK.x), y = give(l.y, dy, LOOK.y);
    l.x = Math.max(-LOOK.x, Math.min(LOOK.x, l.x + x)); l.y = Math.max(-LOOK.y, Math.min(LOOK.y, l.y + y)); l.vx = l.vx * .6 + x / dt * .4; l.vy = l.vy * .6 + y / dt * .4;
  }
  release(rest) { this.look.held = false; if (rest > .09) this.look.vx = this.look.vy = 0; }
  _glide(dt) {
    const l = this.look; if (l.held) return; const f = Math.exp(-dt * 2.6), home = Math.exp(-dt * .22);
    for (const [k, v] of [['x', 'vx'], ['y', 'vy']]) { l[k] = Math.max(-LOOK[k], Math.min(LOOK[k], l[k] + Math.max(-9, Math.min(9, l[v])) * dt)) * home; l[v] *= f; }
  }
  setHome() { this._apply(0, 0, 0); }
  update(t, dt, motion) {
    this._glide(dt); const s = this.smooth ??= { x: 0, y: 0 }, q = 1 - Math.exp(-dt * 11); s.x += (this.look.x - s.x) * q; s.y += (this.look.y - s.y) * q;
    const k = 1 - Math.exp(-dt * 1.6); this.eased.x += (this.pointer.x - this.eased.x) * k; this.eased.y += (this.pointer.y - this.eased.y) * k;
    const ramp = motion * Math.min(1, t / 14) ** 2 * (3 - 2 * Math.min(1, t / 14));
    this._apply(ramp * 1.7 * Math.sin(t * .055) + motion * this.eased.x * 2.1 + s.x, ramp * .5 * Math.sin(t * .041) - motion * this.eased.y * .8 + s.y, ramp * 2.4 * (1 - Math.cos(t * .048)));
  }
  _apply(x, y, z) {
    const { focal: f, cx, horizon, distance: D } = PHOTO, w = this.window, n = NEAR / f, s = f / D;
    this.position.set(x, y, -z);
    // shift the lens so the castle plane stays framed while nearer/farther things slide
    const a = x * s, b = y * s;
    this.projectionMatrix.makePerspective((w.x0 - a - cx) * n, (w.x1 - a - cx) * n, (horizon - w.y0 - b) * n, (horizon - w.y1 - b) * n, NEAR, FAR, this.coordinateSystem);
    this.projectionMatrixInverse.copy(this.projectionMatrix).invert(); this.updateMatrixWorld(true);
  }
  updateProjectionMatrix() { if (this.window) this._apply(this.position.x, this.position.y, -this.position.z); }
}
