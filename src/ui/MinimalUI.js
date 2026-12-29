/** The credit line, the hint, and a still-image fallback. */
export class MinimalUI {
  constructor(root, { hidden = false } = {}) {
    this.root = root;
    root.innerHTML = hidden ? '' : '<h1 class="sr">The castle at midnight, an unofficial Harry Potter fan tribute</h1><p class="fan">Unofficial fan tribute</p>';
  }
  ready() { document.body.classList.add('ready'); }
  showHint() {
    if (!this.root.querySelector('.fan')) return;
    this.hint = document.createElement('p'); this.hint.className = 'hint'; this.hint.textContent = 'Scroll down to the lake. Drag to look around.';
    this.root.append(this.hint);
  }
  hideHint() { this.hint?.classList.add('gone'); }
  fail(message, poster) {
    document.body.classList.add('failed');
    document.body.style.backgroundImage = `url(${poster})`;
    this.root.querySelectorAll('.fan, .weather').forEach((e) => e.remove()); this.hint?.remove();
    const p = document.createElement('p'); p.className = 'note'; p.setAttribute('role', 'status'); p.textContent = message;
    this.root.append(p);
  }
}
