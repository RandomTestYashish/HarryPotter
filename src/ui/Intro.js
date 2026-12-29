/**
 * Opening: a jagged bolt is drawn in gold as the scene loads, flares, then tears open and the castle is on the other side.
 * The bolt is this site's own drawing. The curtain is one even-odd path: a huge rectangle with the bolt cut out of it.
 */
const BOLT = 'M7 -60 L-21 -15 L-6 -17 L-19 17 L-6 14 L-13 62 L16 3 L4 5.500 L21 -27 L8.500 -24.500 L27 -60 Z'.replace(/500/g, '5');
export class Intro {
  constructor(root) {
    const el = this.el = document.createElement('div'); el.className = 'intro'; el.setAttribute('role', 'status'); el.setAttribute('aria-label', 'Loading');
    el.innerHTML = `<svg aria-hidden="true"><defs><linearGradient id="bolt" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe9b8"/><stop offset=".5" stop-color="#f2b85c"/><stop offset="1" stop-color="#b8641c"/></linearGradient></defs>
      <g><path class="veil" fill-rule="evenodd" d="M-9000 -9000 H9000 V9000 H-9000 Z ${BOLT}"/><path class="heart" d="${BOLT}"/><path class="halo" d="${BOLT}"/><path class="edge" pathLength="1" d="${BOLT}"/></g></svg>`;
    root.append(el); this.g = el.querySelector('g'); this.edge = el.querySelector('.edge'); this.halo = el.querySelector('.halo'); this.heart = el.querySelector('.heart'); this.shown = 0; this.goal = 0; this.place(1);
    const draw = () => { if (this.gone) return; this.shown += (this.goal - this.shown) * .09; this.edge.style.strokeDashoffset = 1 - this.shown; this.raf = requestAnimationFrame(draw); }; draw();
    this.fit = () => this.place(1); addEventListener('resize', this.fit);
  }
  place(k, turn = 0) { const u = Math.min(innerHeight * .0042, innerWidth * .0085); this.g.setAttribute('transform', `translate(${innerWidth / 2} ${innerHeight / 2}) rotate(${turn}) scale(${u * k})`); }
  progress(p) { this.goal = Math.max(this.goal, p); }
  /** Resolves when the castle is fully revealed. onOpen fires as the bolt starts to tear. */
  async open(onOpen) {
    this.goal = 1; const wait = (ms) => new Promise((r) => setTimeout(r, ms)); await wait(620);
    this.shown = 1; this.edge.style.strokeDashoffset = 0; this.el.classList.add('charged'); await wait(520); this.el.classList.add('open'); onOpen(); removeEventListener('resize', this.fit);
    const t0 = performance.now(), T = 1500; await new Promise((done) => { const step = (now) => {
      const p = Math.min(1, (now - t0) / T), e = p < .16 ? 1 - .10 * Math.sin(p / .16 * Math.PI) : Math.exp(((p - .16) / .84) ** 1.7 * 4.6); // draw breath, then burst
      this.place(e, (e - 1) * -.06); this.edge.style.opacity = 1 - Math.max(0, (p - .45) / .4); this.halo.style.opacity = .6 * Math.max(0, 1 - Math.max(0, p - .22) / .28); if (p < 1) requestAnimationFrame(step); else done(); }; requestAnimationFrame(step); });
    this.remove();
  }
  remove() { this.gone = true; cancelAnimationFrame(this.raf); this.el.remove(); }
}
