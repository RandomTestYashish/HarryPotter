import { Color, DoubleSide, MeshBasicMaterial, MeshStandardMaterial, Vector2 } from 'three';
import { castOnto } from './Projection.js';
import { hillMaterial } from './CastleModel.js';

/** PBR stone, slate and rock lit by the Cycles lightmap, plus emissive window glass. */
export function architectureMaterials(t) {
  const lm = { lightMap: t.lmCastle, lightMapIntensity: 8 * Math.PI, side: DoubleSide, metalness: 0 };
  const std = (o, how) => castOnto(new MeshStandardMaterial({ ...lm, ...o }), how);
  const looks = { stone: { map: t.stone, normalMap: t.stoneN, normalScale: new Vector2(.9, .9), roughness: .92 }, trim: { map: t.stone, normalMap: t.stoneN, normalScale: new Vector2(.4, .4), roughness: .85, color: new Color(1.35, 1.3, 1.2) }, roof: { map: t.slate, normalMap: t.slateN, normalScale: new Vector2(.8, .8), roughness: .62, color: new Color(.34, .44, .55) } };
  const light = (m, how) => { castOnto(m, how); const patch = m.onBeforeCompile; m.onBeforeCompile = (s) => { patch(s); s.fragmentShader = s.fragmentShader.replace('outgoingLight = castPlate', `
      float cell = fract(sin(dot(floor(vRest.xy * .9), vec2(12.99, 78.23))) * 43758.5); outgoingLight *= 1.15 * flicker(cell) * (1. + stir(photoPixel(vRest)));
      outgoingLight = castPlate`); }; m.customProgramCacheKey = () => (how?.own ? 'glass-own' : 'glass'); return m; }, pane = (how) => light(new MeshBasicMaterial({ vertexColors: true, side: DoubleSide }), how), own = { own: true }, ward = (k, r, g, b) => std({ ...looks[k], color: (looks[k].color ?? new Color(1, 1, 1)).clone().multiply(new Color(r, g, b)) }, own);
  return {
    ward_stone: ward('stone', .98, .74, .52), ward_trim: ward('trim', .95, .72, .52), ward_roof: ward('roof', .8, .8, .8), ward_glass: pane(own), glass: pane(),
    stone: std(looks.stone), trim: std(looks.trim), roof: std(looks.roof),
    metal: std({ color: 0x15181b, roughness: .4 }), wood: std({ color: 0x2a1608, roughness: .75 }), dark: castOnto(new MeshBasicMaterial({ color: 0x030304, side: DoubleSide })),
crag: std({ lightMap: t.lmCrag, roughness: .95 }, { dull: .38, rock: t.photoRock }), hill: hillMaterial(),
  };
}
