import { FileLoader, HalfFloatType, LinearMipmapLinearFilter, LoadingManager, NoToneMapping, RepeatWrapping, Scene, SRGBColorSpace, TextureLoader, Vector2, WebGLRenderer, WebGLRenderTarget, NoColorSpace, Timer } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { CastleCamera } from './Camera.js';
import { CastleModel } from './CastleModel.js';
import { Environment } from './Environment.js';
import { Interaction } from './Interaction.js';
import { Lighting } from './Lighting.js';
import { captureDepth, plateWrap, shared } from './Projection.js';
import { Weather } from './Weather.js';
import { Sparkles } from './Sparkles.js';

const BASE = import.meta.env.BASE_URL;

export class CastleScene {
  constructor(canvas, { still = false, look = 'plate', dpr, onProgress = () => {}, onFirstUse, weather = 'clear', exact = false } = {}) {
    this.canvas = canvas; this.still = still; this.onProgress = onProgress; this.onFirstUse = onFirstUse; this.firstWeather = weather; this.look = look; this.time = 0; this.travel = 0;
    this.small = Math.min(innerWidth, innerHeight) < 600; this.motion = still || matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 1;
    this.renderer = new WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    this.renderer.toneMapping = NoToneMapping; this.renderer.setClearColor(0x04101d); this.maxDpr = dpr ?? Math.min(devicePixelRatio, this.small ? 1.75 : 2); this.dpr = this.maxDpr;
    this.scene = new Scene(); this.camera = new CastleCamera(); this.camera.exact = exact; this.clock = new Timer();
  }
  async load() {
    const mgr = new LoadingManager(); mgr.onProgress = (_, a, b) => this.onProgress(a / b);
    const tl = new TextureLoader(mgr), aniso = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
    const tex = async (n, { srgb = true, repeat = false, channel = 0, flip = !repeat } = {}) => {
      const t = await tl.loadAsync(`${BASE}textures/${n}.webp`); t.colorSpace = srgb ? SRGBColorSpace : NoColorSpace; t.flipY = flip; t.channel = channel; t.minFilter = LinearMipmapLinearFilter; t.anisotropy = aniso;
      if (repeat) t.wrapS = t.wrapT = RepeatWrapping; return t; };
    const files = new FileLoader(mgr), bin = new FileLoader(mgr).setResponseType('arraybuffer');
    const [gltf, json, foliage, plate, mask, sky, stone, stoneN, slate, slateN, lmCastle, lmCrag, lake, boats, boatMeta, trees, treeMeta, grove, leaves, photoRock] = await Promise.all([
      new GLTFLoader(mgr).setMeshoptDecoder(MeshoptDecoder).loadAsync(`${BASE}models/castle.glb`), files.loadAsync(`${BASE}models/scene.json`), bin.loadAsync(`${BASE}models/foliage.bin`), tex('plate'), tex('lightmask', { srgb: false }), tex('sky'),
      tex('stone_albedo', { repeat: true }), tex('stone_normal', { repeat: true, srgb: false }), tex('slate_albedo', { repeat: true }), tex('slate_normal', { repeat: true, srgb: false }),
      tex('lightmap-castle', { channel: 1, flip: false }), tex('lightmap-crag', { channel: 1, flip: false }), tex('lake'), bin.loadAsync(`${BASE}models/boats.bin`), files.loadAsync(`${BASE}models/boats.json`), bin.loadAsync(`${BASE}models/trees.bin`), files.loadAsync(`${BASE}models/trees.json`), bin.loadAsync(`${BASE}models/grove.bin`), tex('leaves', { flip: false }), tex('crag_albedo', { repeat: true })]);
    shared.uPlate.value = plateWrap(plate); shared.uMask.value = plateWrap(mask); shared.uLake.value = plateWrap(lake); shared.uProjection.value = this.look === 'model' ? 0 : 1;
    const data = JSON.parse(json);
    this.castle = CastleModel(gltf, { stone, stoneN, slate, slateN, lmCastle, lmCrag, photoRock });
    this.env = Environment({ sky, trees, treeMeta: JSON.parse(treeMeta), grove, leaves, look: this.look, boats, boatMeta: JSON.parse(boatMeta), small: this.small, foliage, data, density: this.small ? .7 : 1 });
    this.sparkles = new Sparkles(); this.weather = new Weather(this.small, shared); this.weather.set(this.firstWeather, true); this.scene.add(this.weather, Lighting(), this.castle, this.env, this.sparkles);
    if (this.look === 'clay') { const { clay } = await import('./clay.js'); clay(this); }
    const rt = new WebGLRenderTarget(4, 4, { type: HalfFloatType, samples: 4 });
    this.composer = new EffectComposer(this.renderer, rt); this.composer.addPass(new RenderPass(this.scene, this.camera));
    // the plate already carries photographic glow; the modelled look needs its own
    this.bloom = new UnrealBloomPass(new Vector2(4, 4), this.look === 'model' ? .28 : .05, .35, .72); this.baseBloom = this.bloom.strength; if (this.look !== 'clay') this.composer.addPass(this.bloom); this.composer.addPass(new OutputPass());
    this.env.flies.visible = false; this.env.sky.visible = false; this.weather.visible = false; captureDepth(this.renderer, this.scene, this.camera, this.small ? 1024 : 2048);
    const built = []; this.castle.updateMatrixWorld(true); this.castle.traverse((o) => { if (o.isMesh && o.material !== this.castle.userData.mats.hill) built.push(o); }); this.weather.survey(this.renderer, this.scene, built); this.env.flies.visible = this.look !== 'clay'; this.env.sky.visible = true; this.weather.visible = true;
    this.resize(); addEventListener('resize', () => this.resize()); if (!this.motion) addEventListener('scroll', () => this.render(0), { passive: true });
    if (this.motion) this.interaction = new Interaction(this.canvas, this.camera, this.sparkles, this.onFirstUse);
    this.render(0); return this;
  }
  /** Arrival must be set before the first visible frame. */
  hold() { if (this.motion) { this.camera.arrive = 0; this.camera.held = true; this.render(0); } }
  resize() {
    const w = this.canvas.clientWidth || innerWidth, h = this.canvas.clientHeight || innerHeight;
    this.renderer.setPixelRatio(this.dpr); this.renderer.setSize(w, h, false); this.composer.setPixelRatio(this.dpr); this.composer.setSize(w, h);
    this.sparkles.resize(w, h, this.dpr); this.env.lake.userData.resize(w, h, this.dpr, this.small); this.camera.frame(w / h); this.camera.updateProjectionMatrix();
    this.viewH = h; if (!this.motion) this.render(0);
  }
  /** Arrival: the view settles back from close range while light runs through the windows. */
  land() { if (!this.motion) return; this.camera.arrive = 0; this.camera.held = false; this.interaction?.welcome(); }
  setWeather(id) { this.weather.set(id, !this.motion); if (!this.motion) this.render(0); }
  /** How far down the page the visitor is, eased at both ends. */
  scrolled() { const m = document.documentElement.scrollHeight - innerHeight, p = m > 0 ? Math.min(1, Math.max(0, scrollY / m)) : 0; return p * p * (3 - 2 * p); }
  render(dt) {
    this.time += dt; shared.uTime.value = this.time; const a = this.motion * Math.min(1, this.time / 5); shared.uAlive.value = a; shared.uWind.value = a;
    const goal = this.scrolled(), gap = goal - this.travel; this.travel = this.motion ? this.travel + gap * (1 - Math.exp(-dt * 4.5)) : goal; if (Math.abs(gap) < 2e-4) this.travel = goal;
    this.camera.setTravel(this.travel); shared.uTravel.value = this.travel; const win = this.camera.window; this.env.lake.visible = win.y1 > 1000; this.env.flies.material.uniforms.uScale.value = this.viewH * this.dpr / (win.y1 - win.y0);
    document.documentElement.style.setProperty('--travel', this.travel.toFixed(3)); this.interaction?.update(dt); this.sparkles.update(dt); const px = this.viewH * this.dpr / (win.y1 - win.y0); this.weather.update(dt, this.time, this.travel, a, px); this.env.boats.userData.halo.material.uniforms.uScale.value = px; if (this.bloom) this.bloom.strength = this.baseBloom + this.weather.now.bloom; this.camera.update(this.time, dt, this.motion); shared.uEye.value.copy(this.camera.position);
    if (this.env.lake.visible) { this.env.boats.userData.update(this.time, a, this.travel); this.env.lake.userData.reflect(this.renderer, this.scene, this.camera, [this.weather, this.sparkles]); }
    this.composer.render(dt);
  }
  start() {
    if (!this.motion) return this.render(0); this.clock.update(); let slow = 0, frames = 0;
    this.renderer.setAnimationLoop(() => {
      this.clock.update(); const dt = this.clock.getDelta(); this.render(Math.min(dt, .1));
      if (++frames > 40) { slow = dt > 1 / 32 ? slow + 1 : Math.max(0, slow - 1); if (slow > 24 && this.dpr > .75) { this.dpr = Math.max(.75, this.dpr * .8); slow = 0; frames = 0; this.resize(); } } // hold frame rate on weak GPUs
    });
    document.addEventListener('visibilitychange', () => this.clock.update());
  }
}
