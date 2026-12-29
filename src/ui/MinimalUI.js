/** The title, a hairline loader, and a still-image fallback. The title shrinks into the corner as the visitor scrolls. */
export class MinimalUI {
  constructor(root, { hidden = false } = {}) {
    this.root = root;
    root.innerHTML = `<div class="loader"><span></span></div>${hidden ? '' : '<div class="mark"><h1>Harry Potter <span>and the Philosopher’s Stone</span></h1></div><p class="fan">Unofficial fan tribute</p>'}`;
    this.bar = root.querySelector('.loader span');
  }
  progress(p) { this.bar.style.transform = `scaleX(${p})`; }
  ready() { document.body.classList.add('ready'); }
  showHint() {
    if (!this.root.querySelector('.mark')) return;
    this.hint = document.createElement('p'); this.hint.className = 'hint'; this.hint.textContent = 'Scroll down to the lake. Drag to look around.';
    this.root.append(this.hint);
  }
  hideHint() { this.hint?.classList.add('gone'); }
  fail(message, poster) {
    document.body.classList.add('failed');
    document.body.style.backgroundImage = `url(${poster})`;
    this.root.querySelectorAll('.mark, .fan').forEach((e) => e.remove()); this.hint?.remove();
    const p = document.createElement('p'); p.className = 'note'; p.setAttribute('role', 'status'); p.textContent = message;
    this.root.append(p);
  }
}
