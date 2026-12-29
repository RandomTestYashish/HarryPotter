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
    super(); this.near = NEAR; this.matrixAutoUpdate = true;
    this.window = { x0: 0, x1: 1672, y0: 0, y1: 941 }; this.pointer = { x: 0, y: 0 }; this.eased = { x: 0, y: 0 };
    this.look = { x: 0, y: 0, vx: 0, vy: 0, held: false }; // where the visitor has dragged to
  }
  /** Opening view: Reference 1 with extra sky for the title. ?ref restores the exact photographed framing for comparisons. */
  _hero(aspect) {
    if (!this.exact && aspect >= 1.2) { const h = aspect > 1.9 ? 960 : 1850 / aspect, w = h * aspect, y0 = -240 - Math.max(0, h - 1041) * .85; return { x0: PHOTO.width / 2 - w / 2, x1: PHOTO.width / 2 + w / 2, y0, y1: y0 + h }; }
    const { width: W, height: H } = PHOTO, ref = W / H; let w, cx = W / 2, y0;
    if (Math.abs(aspect - ref) < .006) return { x0: 0, x1: W, y0: 0, y1: H };
    if (aspect > ref) { w = W; const h = w / aspect; y0 = Math.max(0, Math.min(H - h, 95 - (h - 716) * .42)); }
    else { const k = Math.min(1, (ref - aspect) / (ref - .5)); w = W - 1030 * k ** 1.15; cx = W / 2 - 30 * k; const extra = w / aspect - H; y0 = extra > 0 ? -extra * .92 : -extra * .3; }
    return { x0: cx - w / 2, x1: cx + w / 2, y0, y1: y0 + w / aspect };
  }
  /** Scrolled view: the castle small and far off, the lake and boats of Reference 2 in front. */
  _lake(aspect) {
    let w = aspect >= 1 ? Math.min(3150, 1680 * aspect) : Math.min(1500, 2350 * aspect); const h = w / aspect, y1 = aspect < 1 ? 1650 : h - 90, cx = PHOTO.width / 2 + (aspect < 1 ? 20 : 0);
    return { x0: cx - w / 2, x1: cx + w / 2, y0: y1 - h, y1 };
  }
  frame(aspect) { this.hero = this._hero(aspect); this.lake = this._lake(aspect); this._blend(); }
  /** 0 = Reference 1, 1 = Reference 2. Size changes at a constant rate to the eye. */
  _blend() {
    const p = this.travel ?? 0, a = this.hero, b = this.lake, k = b.x1 - b.x0, j = a.x1 - a.x0, w = j * (k / j) ** p, q = Math.abs(k - j) < 1 ? p : (w - j) / (k - j), m = (c) => a[c] + (b[c] - a[c]) * q;
    this.window = { x0: m('x0'), x1: m('x1'), y0: m('y0'), y1: m('y1') };
    const r = this.arrive ?? 1; if (r < 1) { const z = .34 * (1 - r) ** 3, v = this.window, fx = 860, fy = 330; v.x0 += (fx - v.x0) * z; v.x1 += (fx - v.x1) * z; v.y0 += (fy - v.y0) * z; v.y1 += (fy - v.y1) * z; }
  }
  setTravel(p) { this.travel = p; if (this.hero) this._blend(); }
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
    if ((this.arrive ?? 1) < 1 && !this.held) { this.arrive = Math.min(1, this.arrive + dt / 3.4); this._blend(); }
    this._glide(dt); const s = this.smooth ??= { x: 0, y: 0 }, q = 1 - Math.exp(-dt * 11); s.x += (this.look.x - s.x) * q; s.y += (this.look.y - s.y) * q;
    const k = 1 - Math.exp(-dt * 1.6); this.eased.x += (this.pointer.x - this.eased.x) * k; this.eased.y += (this.pointer.y - this.eased.y) * k;
    const ramp = motion * Math.min(1, t / 14) ** 2 * (3 - 2 * Math.min(1, t / 14));
    this._apply(ramp * 1.7 * Math.sin(t * .055) + motion * this.eased.x * 2.1 + s.x, ramp * .5 * Math.sin(t * .041) - motion * this.eased.y * .8 + s.y, ramp * 2.4 * (1 - Math.cos(t * .048)) * (1 - (this.travel ?? 0)) - 7 * (this.travel ?? 0));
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
