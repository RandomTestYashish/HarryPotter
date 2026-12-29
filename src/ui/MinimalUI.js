/** One small mark, a hairline loader, and a still-image fallback. Nothing competes with the castle. */
export class MinimalUI {
  constructor(root, { hidden = false } = {}) {
    this.root = root;
    root.innerHTML = `<div class="loader"><span></span></div>${hidden ? '' : '<div class="mark"><h1>The Castle</h1><i>on the crag, past midnight</i></div>'}`;
    this.bar = root.querySelector('.loader span');
  }
  progress(p) { this.bar.style.transform = `scaleX(${p})`; }
  ready() { document.body.classList.add('ready'); }
  showHint() {
    if (!this.root.querySelector('.mark')) return;
    this.hint = document.createElement('p'); this.hint.className = 'hint'; this.hint.textContent = 'Drag to look around. Click to wake the lights.';
    this.root.append(this.hint);
  }
  hideHint() { this.hint?.classList.add('gone'); }
  fail(message, poster) {
    document.body.classList.add('failed');
    document.body.style.backgroundImage = `url(${poster})`;
    this.root.querySelector('.mark')?.remove(); this.hint?.remove();
    const p = document.createElement('p'); p.className = 'note'; p.setAttribute('role', 'status'); p.textContent = message;
    this.root.append(p);
  }
}
