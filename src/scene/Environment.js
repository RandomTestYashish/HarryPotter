import { Group } from 'three';
import { Sky } from './Atmosphere.js';
import { Fireflies } from './Particles.js';
import { Vegetation } from './Landscape.js';
import { Boats } from './Boats.js';
import { Lake } from './Lake.js';

/** Everything around the building: sky, planting, fireflies and - once the visitor scrolls - the lake of Reference 2. */
export function Environment({ sky, boats, boatMeta, small, foliage, data, density }) {
  const g = new Group(); g.sky = Sky(sky); g.trees = Vegetation(foliage, data.leaf, density); g.flies = Fireflies(data.fireflies); g.boats = Boats(boats, boatMeta, small); g.lake = Lake(g.boats);
  g.add(g.sky, g.trees, g.flies, g.lake); return g;
}
