/** Floating weather switch. A radio group, so arrow keys work and screen readers announce it. */
const P = {
  clear: '<path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5Z"/><path d="M17 4v3M15.5 5.5h3"/>',
  mist: '<path d="M4 8h11M8 12h12M4 16h9M16 16h4M18 8h2"/>',
  rain: '<path d="M7 14a4 4 0 0 1 .5-8 5 5 0 0 1 9.3 1.5A3.3 3.3 0 0 1 17 14"/><path d="M8.5 17l-1 3M12.5 16l-1.3 4M16.5 17l-1 3"/>',
  storm: '<path d="M7 14a4 4 0 0 1 .5-8 5 5 0 0 1 9.3 1.5A3.3 3.3 0 0 1 17 14"/><path d="M13 11l-3 5h4l-3 5"/>',
  snow: '<path d="M12 3v18M4.2 7.5l15.6 9M19.8 7.5l-15.6 9M9.5 4.5L12 7l2.5-2.5M9.5 19.5L12 17l2.5 2.5"/>',
  aurora: '<path d="M3 17c3-3 5 1 9-1.5s6 .5 9-2.5"/><path d="M5 12V6M8.5 12.5V4M12 11.5V5M15.5 11V3.5M19 9.5V6"/>',
};
export class WeatherPicker {
  constructor(root, list, current, onPick) {
    const el = this.el = document.createElement('div'); el.className = 'weather'; el.setAttribute('role', 'radiogroup'); el.setAttribute('aria-label', 'Weather');
    el.innerHTML = list.map(({ id, label }) => `<button type="button" role="radio" data-id="${id}" aria-label="${label}"><svg viewBox="0 0 24 24" aria-hidden="true">${P[id]}</svg><span>${label}</span></button>`).join('');
    root.append(el); this.mark(current); const pick = (b, focus) => { this.mark(b.dataset.id); if (focus) b.focus(); onPick(b.dataset.id); };
    el.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) pick(b); });
    el.addEventListener('keydown', (e) => { const d = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key]; if (!d) return; e.preventDefault(); const all = [...el.children], i = all.indexOf(document.activeElement); pick(all[(i + d + all.length) % all.length], true); });
  }
  mark(id) { for (const b of this.el.children) { const on = b.dataset.id === id; b.setAttribute('aria-checked', on); b.tabIndex = on ? 0 : -1; if (on) this.el.style.setProperty('--lit', [...this.el.children].indexOf(b)); } }
}
