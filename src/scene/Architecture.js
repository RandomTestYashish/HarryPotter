import { Color, DoubleSide, MeshBasicMaterial, MeshStandardMaterial, Vector2 } from 'three';
import { castOnto } from './Projection.js';
import { hillMaterial } from './CastleModel.js';

/** PBR stone, slate and rock lit by the Cycles lightmap, plus emissive window glass. */
export function architectureMaterials(t) {
  const lm = { lightMap: t.lmCastle, lightMapIntensity: 8 * Math.PI, side: DoubleSide, metalness: 0 };
  const std = (o, how) => castOnto(new MeshStandardMaterial({ ...lm, ...o }), how);
  const glass = new MeshBasicMaterial({ vertexColors: true, side: DoubleSide });
  castOnto(glass); const patch = glass.onBeforeCompile;
  glass.onBeforeCompile = (s) => { patch(s); s.fragmentShader = s.fragmentShader.replace('outgoingLight = castPlate', `
      float cell = fract(sin(dot(floor(vRest.xy * .9), vec2(12.99, 78.23))) * 43758.5); outgoingLight *= 1.15 * flicker(cell) * (1. + stir(photoPixel(vRest)));
      outgoingLight = castPlate`); };
  return {
    stone: std({ map: t.stone, normalMap: t.stoneN, normalScale: new Vector2(.9, .9), roughness: .92 }),
    trim: std({ map: t.stone, normalMap: t.stoneN, normalScale: new Vector2(.4, .4), roughness: .85, color: new Color(1.35, 1.3, 1.2) }),
    roof: std({ map: t.slate, normalMap: t.slateN, normalScale: new Vector2(.8, .8), roughness: .62, color: new Color(.34, .44, .55) }),
    metal: std({ color: 0x15181b, roughness: .4 }), wood: std({ color: 0x2a1608, roughness: .75 }), dark: castOnto(new MeshBasicMaterial({ color: 0x030304, side: DoubleSide })), glass,
    crag: std({ map: t.rock, normalMap: t.rockN, normalScale: new Vector2(1.1, 1.1), lightMap: t.lmCrag, lightMapIntensity: 8 * Math.PI, roughness: .95 }, { dull: .38 }), hill: hillMaterial(),
  };
}
