import { CastleScene } from './scene/CastleScene.js';
import { MinimalUI } from './ui/MinimalUI.js';

// ?look=model  baked PBR model without the reference plate   ?look=clay  bare geometry   ?still  frozen frame   ?ui=0  no text
const q = new URLSearchParams(location.search), poster = `${import.meta.env.BASE_URL}textures/poster.webp`;
const ui = new MinimalUI(document.getElementById('ui'), { hidden: q.get('ui') === '0' });

async function boot() {
  let app;
  try { app = new CastleScene(document.getElementById('scene'), { still: q.has('still'), look: q.get('look') ?? 'plate', dpr: q.has('dpr') ? +q.get('dpr') : undefined, onProgress: (p) => ui.progress(p), onFirstUse: () => ui.hideHint() }); }
  catch (e) { console.error(e); return ui.fail('This view is a still image, because WebGL is not available in this browser.', poster); }
  try {
    await app.load(); ui.ready(); addEventListener('scroll', () => { document.body.classList.add('scrolled'); if (scrollY > 60) ui.hideHint(); }, { passive: true }); if (app.motion) ui.showHint(); app.start(); window.__castle = app;
    app.canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); app.renderer.setAnimationLoop(null); ui.fail('The 3D view stopped. Reload the page to bring it back.', poster); });
  } catch (e) { console.error(e); ui.fail('The 3D scene did not load. Check your connection and reload.', poster); }
}
boot();
