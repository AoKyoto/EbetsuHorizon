// The player's garage: four cars, and paint, rim, wing and underglow choices.
import * as THREE from 'three';
import { createBlinkers } from './lights.js';

export const CAR_NAMES = { integra: 'Integra Type R', silvia: 'Silvia S13', ae86: 'Corolla AE86', supra: 'Toyota Supra', skyline: 'Skyline GT500', gt: 'Horizon GT' };
// Top speeds in km/h for stock, sport and race engines, and how much harder they pull.
// Cars not listed here share the ordinary 126 to 160 km/h.
export const PERFORMANCE = { skyline: { kmh: [215, 232, 250], power: 1.5 }, supra: { kmh: [170, 187, 205], power: 1.2 } };
export const COLORS = { red: 0xc4121c, white: 0xeeeeea, black: 0x0b0c0e, blue: 0x0b4fc4, yellow: 0xf2b705, purple: 0x5a1e9e, pink: 0xf0619a, green: 0x11804a, silver: 0xaab0b6, gold: 0xc59a3a };

// frontSign is +1 when the model faces +Z and -1 when it already faces the game's forward, -Z.
const FILES = {
  integra: { url: './honda_integra_dc2_type-r_1995.glb', frontSign: 1, length: 4.5, wheels: /rubber|wheel_metal|brake_disc/i, paint: /^Material$/, rims: /^wheel_metal/ },
  silvia: { url: './toon_japan__nissan_silvia_s13.glb', frontSign: -1, length: 4.4, wheels: /^(tire|disk|rims)$/i, paint: /^Paint$/, rims: /^Rims$/ },
  ae86: { url: './toon_japan__toyota_corolla_ae86.glb', frontSign: -1, length: 4.2, wheels: /^(tire|disk|rims)$/i, paint: /^Paint$/, rims: /^Rims$/ },
  // These two keep their wheels in named parts. `turn` points the model's nose along its z axis.
  supra: { url: './toyota_supra_-_low_poly_reuploaded.glb', frontSign: -1, turn: -Math.PI / 2, length: 4.5, paint: /^Main_Colour$/, rims: /^Rims$/,
    wheelParts: /^Tire[ _]/, rimMaterial: /^Rim_Shinny$/ },
  skyline: { url: './nissan_skyline_gt500.glb', frontSign: 1, length: 4.65, paint: /^body$/, rims: /^(outer|inner)_rim$/,
    wheelParts: /wheel_wheel|Tyre|^RIM_|_rotor/ }
};

// Gets a loaded file ready for rigWheels, which wants to know the wheel meshes.
export function readyModel(id, gltf) {
  const spec = FILES[id];
  if (!spec.wheelParts) return { model: gltf.scene, wheels: spec.wheels };
  const model = new THREE.Group(), marked = new Set(), rimCopies = new Map();
  gltf.scene.rotation.y = spec.turn || 0;
  model.add(gltf.scene);
  gltf.scene.traverse(o => {
    if (!o.isMesh) return;
    let part = o;
    while (part && !spec.wheelParts.test(part.name)) part = part.parent;
    if (!part) return;
    marked.add(o);
    // Wheel rims get their own material, so painting them leaves the exhaust alone.
    if (spec.rimMaterial?.test(o.material.name)) {
      if (!rimCopies.has(o.material)) { const copy = o.material.clone(); copy.name = 'Rims'; rimCopies.set(o.material, copy); }
      o.material = rimCopies.get(o.material);
    }
  });
  return { model, wheels: o => marked.has(o) };
}

// An original 1990s-style sports coupé, built here so that it needs no model file.
function buildCoupe() {
  const material = (name, color, extra = {}) => { const m = new THREE.MeshStandardMaterial({ color, roughness: .4, ...extra }); m.name = name; return m; };
  const paint = new THREE.MeshPhysicalMaterial({ color: COLORS.red, roughness: .35, metalness: .35, clearcoat: 1, clearcoatRoughness: .08 }); paint.name = 'Paint';
  const glass = material('Windows', 0x10202c, { roughness: .08, metalness: .6 }), black = material('Black', 0x0c0d0f), rubber = material('Tire', 0x111111, { roughness: .9 });
  const rim = material('Rims', 0xaab0b6, { metalness: .85, roughness: .3 });
  const head = material('Head', 0xffffff, { emissive: 0xfff3d0, emissiveIntensity: .6 }), tail = material('Tail', 0xaa0d0d, { emissive: 0xaa0000, emissiveIntensity: .5 });
  const model = new THREE.Group(), body = new THREE.Group(); model.add(body);
  const add = (geometry, m, x, y, z, parent = body) => { const mesh = new THREE.Mesh(geometry, m); mesh.position.set(x, y, z); parent.add(mesh); return mesh; };
  // Side profiles are drawn with +x as the nose, then swept across the width of the car.
  const sweep = (shape, width, bevel) => new THREE.ExtrudeGeometry(shape, { depth: width - bevel * 2, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 3, curveSegments: 14 })
    .translate(0, 0, -(width / 2 - bevel)).rotateY(Math.PI / 2);
  const lower = new THREE.Shape();
  lower.moveTo(-2.18, .34); lower.lineTo(-1.8, .3);
  lower.absarc(-1.35, .34, .45, Math.PI, 0, true); lower.lineTo(.9, .28);
  lower.absarc(1.35, .34, .45, Math.PI, 0, true); lower.lineTo(2.16, .3);
  lower.quadraticCurveTo(2.3, .48, 2.14, .66); lower.quadraticCurveTo(1.5, .88, .75, .96);
  lower.lineTo(-1.35, 1.0); lower.quadraticCurveTo(-2.05, 1.06, -2.2, .92); lower.lineTo(-2.18, .34);
  add(sweep(lower, 1.86, .12), paint, 0, 0, 0);
  const cabin = new THREE.Shape();
  cabin.moveTo(.82, .93); cabin.quadraticCurveTo(.2, 1.38, -.25, 1.4); cabin.quadraticCurveTo(-.95, 1.38, -1.55, .97); cabin.lineTo(.82, .93);
  add(sweep(cabin, 1.58, .1), glass, 0, 0, 0);
  add(new THREE.BoxGeometry(1.4, .06, .72), paint, 0, 1.395, .32);                    // roof skin
  for (const x of [-.8, .8]) add(new THREE.BoxGeometry(.06, .42, .09), paint, x * .99, 1.18, .5);
  for (const x of [-.96, .96]) add(new THREE.BoxGeometry(.18, .11, .24), paint, x, 1.06, -.62);   // mirrors
  for (const x of [-.6, .6]) { add(new THREE.BoxGeometry(.48, .12, .08), head, x, .62, -2.2); add(new THREE.BoxGeometry(.6, .14, .06), tail, x, .8, 2.23); }
  add(new THREE.BoxGeometry(1.1, .14, .06), black, 0, .46, -2.27);
  add(new THREE.BoxGeometry(1.75, .16, .25), black, 0, .34, 2.08);
  add(new THREE.BoxGeometry(.42, .2, .03), material('Plate', 0xe8efe2), 0, .58, 2.25);
  for (const x of [-.55, -.38]) add(new THREE.CylinderGeometry(.07, .07, .22, 12).rotateX(Math.PI / 2), rim, x, .3, 2.2);
  const wheels = [];
  for (const x of [-.82, .82]) for (const z of [-1.35, 1.35]) {
    const pivot = new THREE.Group(), spin = new THREE.Group(); pivot.position.set(x, .34, z); pivot.add(spin); model.add(pivot);
    add(new THREE.CylinderGeometry(.34, .34, .27, 24).rotateZ(Math.PI / 2), rubber, 0, 0, 0, spin);
    const face = Math.sign(x) * .14;
    add(new THREE.CylinderGeometry(.25, .25, .02, 24).rotateZ(Math.PI / 2), black, face, 0, 0, spin);
    add(new THREE.TorusGeometry(.235, .022, 8, 28).rotateY(Math.PI / 2), rim, face, 0, 0, spin);
    for (let k = 0; k < 5; k++) add(new THREE.BoxGeometry(.035, .46, .055), rim, face, 0, 0, spin).rotation.x = k * Math.PI / 5;
    add(new THREE.CylinderGeometry(.07, .07, .06, 12).rotateZ(Math.PI / 2), rim, face, 0, 0, spin);
    wheels.push({ pivot, spin, radius: .34, front: z < 0, driven: z > 0 });
  }
  const holder = new THREE.Group(); holder.add(model);
  return { holder, model, wheels, frontSign: -1, paint: /^Paint$/, rims: /^Rims$/ };
}

export function createGarage(car, loader, { fit, dress, clearcoat, rigWheels }) {
  const slot = new THREE.Group(), extras = new THREE.Group(); car.add(slot, extras);
  const cache = {};
  const blinkers = createBlinkers(extras);
  let wanted = 'integra', current = null, look = { paint: 'factory', rims: 'factory', wing: 'off', glow: 'off' };

  // Big rear wing.
  const carbon = new THREE.MeshStandardMaterial({ color: 0x14161a, roughness: .35, metalness: .5 });
  const wing = new THREE.Group(); extras.add(wing);
  const part = (w, h, d, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), carbon); m.position.set(x, y, z); m.castShadow = true; wing.add(m); return m; };
  part(1.85, .05, .36, 0, .34, 0).rotation.x = -.14;
  for (const x of [-.58, .58]) part(.05, .36, .16, x, .16, 0);
  for (const x of [-.94, .94]) part(.04, .2, .42, x, .34, 0);
  // Coloured light under the car.
  const fade = document.createElement('canvas'); fade.width = fade.height = 64;
  const g = fade.getContext('2d'), gradient = g.createRadialGradient(32, 32, 4, 32, 32, 32);
  gradient.addColorStop(0, '#fff'); gradient.addColorStop(.6, '#fff8'); gradient.addColorStop(1, '#fff0');
  g.fillStyle = gradient; g.fillRect(0, 0, 64, 64);
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(3.8, 6.2).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(fade), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -2 }));
  glow.position.y = .07; extras.add(glow);

  function prepare(id, gltf) {
    const spec = FILES[id], { model, wheels: wheelMeshes } = readyModel(id, gltf);
    const wheels = rigWheels(model, wheelMeshes, spec.frontSign);
    // Everything except the wheels goes on a chassis that can lean and bounce over them.
    const pivots = new Set(wheels.map(w => w.pivot)), centre = new THREE.Vector3();
    for (const p of pivots) centre.addScaledVector(p.position, 1 / pivots.size);
    const chassis = new THREE.Group(); chassis.position.copy(centre);
    for (const child of [...model.children]) if (!pivots.has(child)) { child.position.sub(centre); chassis.add(child); }
    model.add(chassis);
    const holder = fit(model, spec.length);
    if (spec.frontSign > 0) holder.rotation.y = Math.PI;
    if (id === 'integra') clearcoat(holder);
    return finish({ holder, wheels, chassis, scale: holder.scale.x, frontSign: spec.frontSign, paint: spec.paint, rims: spec.rims });
  }
  function finish(entry) {
    dress(entry.holder);
    entry.materials = { paint: new Set(), rims: new Set() };
    entry.holder.traverse(o => {
      if (!o.isMesh) return;
      for (const kind of ['paint', 'rims']) if (entry[kind].test(o.material.name)) { o.material.userData.factory ??= o.material.color.clone(); entry.materials[kind].add(o.material); }
    });
    // Find the height of the boot lid so the wing sits on it.
    entry.holder.updateMatrixWorld(true);
    const ray = new THREE.Raycaster(new THREE.Vector3(0, 5, 1.78), new THREE.Vector3(0, -1, 0));
    entry.deck = ray.intersectObject(entry.holder, true)[0]?.point.y ?? 1;
    entry.rest = entry.chassis.position.y;
    return entry;
  }
  function show(entry) {
    current = entry; slot.clear(); blinkers.fit(entry.holder); slot.add(entry.holder); dressUp();
  }
  function dressUp() {
    if (current) for (const kind of ['paint', 'rims']) for (const material of current.materials[kind]) {
      if (look[kind] === 'factory') material.color.copy(material.userData.factory); else material.color.set(COLORS[look[kind]]);
    }
    wing.visible = look.wing === 'on' && !!current;
    if (current) wing.position.set(0, current.deck - .02, 1.85);
    glow.visible = look.glow !== 'off';
    if (glow.visible) glow.material.color.set(COLORS[look.glow]);
  }
  function select(id) {
    wanted = id;
    if (cache[id]) return show(cache[id]);
    if (id === 'gt') {
      // The coupé is built already facing forward and at full size.
      const coupe = buildCoupe();
      const chassis = coupe.model.children[0];
      return show(cache.gt = finish({ ...coupe, chassis, scale: 1 }));
    }
    loader.load(FILES[id].url, gltf => {
      cache[id] ??= prepare(id, gltf);
      if (wanted === id) show(cache[id]);
    }, undefined, error => console.warn('Car model unavailable:', id, error));
  }

  return {
    select,
    lights(signal, elapsed) { blinkers.set(current ? signal : 0, elapsed); },
    style(changes) { Object.assign(look, changes); dressUp(); },
    get ready() { return !!current; },
    get wheels() { return current?.wheels ?? []; },
    get scale() { return current?.scale ?? 1; },
    get frontSign() { return current?.frontSign ?? 1; },
    // roll and dive are for a model facing +Z; bump is in metres.
    lean(dive, roll, bump, drop = 0) {
      wing.rotation.set(-dive, 0, -roll);
      if (!current) return;
      current.chassis.rotation.set(dive * current.frontSign, 0, roll * current.frontSign);
      current.chassis.position.y = current.rest + (bump - drop) / current.scale;
    }
  };
}
