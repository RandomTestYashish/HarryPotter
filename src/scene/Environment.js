import { Group } from 'three';
import { Sky } from './Atmosphere.js';
import { Fireflies } from './Particles.js';
import { Vegetation } from './Landscape.js';
import { Boats } from './Boats.js';
import { Grove } from './Grove.js';
import { Lake } from './Lake.js';

/** Everything around the building: sky, planting, fireflies and - once the visitor scrolls - the lake of Reference 2. */
export function Environment({ sky, trees, treeMeta, grove, leaves, look, boats, boatMeta, small, foliage, data, density }) {
  const g = new Group(); g.sky = Sky(sky); const modelled = look !== 'plate'; // the photo supplies the planting inside its own frame; elsewhere, and in the pure model, whole trees stand
  g.trees = Vegetation(foliage, data.leaf, density); g.trees.visible = !modelled; g.grove = Grove(trees, treeMeta, grove, leaves, { everywhere: modelled, small }); g.flies = Fireflies(data.fireflies); g.boats = Boats(boats, boatMeta, small); g.lake = Lake(g.boats);
  g.add(g.sky, g.trees, g.grove, g.flies, g.lake); return g;
}
