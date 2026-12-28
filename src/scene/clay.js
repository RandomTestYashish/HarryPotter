import { Color, DoubleSide, MeshStandardMaterial, DirectionalLight, HemisphereLight } from 'three';
/** QA view (?look=clay): bare geometry, no reference pixels and no textures. */
export function clay(app) {
  const c = (hex) => new MeshStandardMaterial({ color: hex, side: DoubleSide, roughness: 1 }), stone = c(0xb9ab97), roof = c(0x4e6478), rock = c(0x66705f), glass = c(0xffb23c), { mats } = app.castle.userData;
  app.castle.traverse((o) => { if (o.isMesh) o.material = o.material === mats.roof ? roof : o.material === mats.glass ? glass : o.material === mats.crag || o.material === mats.hill ? rock : stone; });
  app.env.sky.material.fragmentShader = 'void main() { gl_FragColor = vec4(.012, .03, .07, 1.); }'; app.env.sky.material.needsUpdate = true; app.env.trees.visible = new URLSearchParams(location.search).has('trees');
  const k = new DirectionalLight(0xffffff, 2.4); k.position.set(-80, 90, 70); app.scene.add(k, new HemisphereLight(0xffffff, 0x445566, .8)); app.scene.background = new Color(0x000000);
}
