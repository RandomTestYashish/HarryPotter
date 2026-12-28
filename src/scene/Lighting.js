import { DirectionalLight, Group, HemisphereLight } from 'three';

/**
 * The 90 warm uplights and window spill are baked in Cycles (direct + bounce + occlusion).
 * What stays live is the cool moonlight, which gives normal maps something to catch.
 */
export function Lighting() {
  const g = new Group(); const moon = new DirectionalLight(0x7fa6d8, .16); moon.position.set(-90, 120, 60);
  g.add(moon, new HemisphereLight(0x1d4468, 0x0a0d08, .22)); g.name = 'Lighting'; return g;
}
