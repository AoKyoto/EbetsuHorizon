import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as W from './world.js';
import { buildEnvironment } from './environment.js';
import { createGraphics, QUALITY, TIMES } from './graphics.js';

const mount = document.querySelector('#game');
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(65, innerWidth / innerHeight, .3, 3000);
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.outputColorSpace = THREE.SRGBColorSpace;
mount.appendChild(renderer.domElement);

const env = buildEnvironment(scene);
const graphics = createGraphics(renderer, scene, camera, env);
const mat = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: .8, ...extra });
const unitBox = new THREE.BoxGeometry(1, 1, 1);

// ---------- Loading manager ----------
const loaderEl = document.getElementById('loader');
const fillEl = document.getElementById('loaderFill');
const textEl = document.getElementById('loaderText');
const percentEl = document.getElementById('loaderPercent');

const manager = new THREE.LoadingManager();
manager.onProgress = (url, loaded, total) => {
  const pct = Math.round((loaded / total) * 100);
  fillEl.style.width = pct + '%';
  percentEl.textContent = pct + '%';
  const name = url.split('/').pop().replace(/_/g, ' ').replace('.glb', '');
  textEl.textContent = name.length > 40 ? 'Loading models\u2026' : 'Loading ' + name;
};
manager.onLoad = () => {
  textEl.textContent = 'Ready';
  fillEl.style.width = '100%';
  percentEl.textContent = '100%';
  setTimeout(() => loaderEl.classList.add('hide'), 400);
};
manager.onError = (url) => console.warn('Failed to load:', url);

const gltfLoader = new GLTFLoader(manager);

// Scale a model to a given length and put its wheels on the ground, centred.
function fit(model, length) {
  model.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(model), size = bounds.getSize(new THREE.Vector3()), center = bounds.getCenter(new THREE.Vector3());
  const inner = new THREE.Group(); inner.add(model); inner.position.set(-center.x, -bounds.min.y, -center.z);
  const holder = new THREE.Group(); holder.add(inner); holder.scale.setScalar(length / Math.max(size.x, size.y, size.z));
  return holder;
}
function dress(object, strength = 1) {
  object.traverse(o => { if (!o.isMesh) return; o.castShadow = true; o.receiveShadow = true; if ('envMapIntensity' in o.material) o.material.envMapIntensity = strength; });
}
// Glossy clear-coated paint for the player's car.
function clearcoat(model) {
  model.traverse(o => {
    if (!o.isMesh || !/^(Material|nothing\\.|Material\\.004)$/.test(o.material.name)) return;
    const m = new THREE.MeshPhysicalMaterial(); THREE.MeshStandardMaterial.prototype.copy.call(m, o.material);
    m.defines = { STANDARD: '', PHYSICAL: '' }; m.clearcoat = 1; m.clearcoatRoughness = .08; m.roughness = Math.min(m.roughness, .45); o.material = m;
  });
}
// Car models keep all wheels of one material in a single mesh. Split them into four
// wheels, each with its own pivot, so they can spin and the front pair can steer.
function rigWheels(model, pattern, frontSign) {
  model.updateMatrixWorld(true);
  const parts = []; model.traverse(o => { if (o.isMesh && pattern.test(o.material.name)) parts.push(o) });
  if (!parts.length) return [];
  const all = new THREE.Box3(); parts.forEach(p => all.expandByObject(p)); const mid = all.getCenter(new THREE.Vector3());
  const quads = [[], [], [], []];
  for (const part of parts) {
    const geo = part.geometry.index ? part.geometry.toNonIndexed() : part.geometry.clone();
    geo.applyMatrix4(part.matrixWorld);
    const pos = geo.attributes.position, buckets = [[], [], [], []];
    for (let i = 0; i < pos.count; i += 3) {
      const x = (pos.getX(i) + pos.getX(i + 1) + pos.getX(i + 2)) / 3, z = (pos.getZ(i) + pos.getZ(i + 1) + pos.getZ(i + 2)) / 3;
      buckets[(x > mid.x ? 1 : 0) + (z > mid.z ? 2 : 0)].push(i, i + 1, i + 2);
    }
    buckets.forEach((ids, q) => {
      if (!ids.length) return;
      const piece = new THREE.BufferGeometry();
      for (const [name, attr] of Object.entries(geo.attributes)) {
        const data = []; for (const i of ids) for (let c = 0; c < attr.itemSize; c++) data.push(attr[['getX', 'getY', 'getZ', 'getW'][c]](i));
        piece.setAttribute(name, new THREE.Float32BufferAttribute(data, attr.itemSize));
      }
      quads[q].push(new THREE.Mesh(piece, part.material));
    });
    part.removeFromParent();
  }
  return quads.map((meshes, q) => {
    if (!meshes.length) return null;
    const box = new THREE.Box3(); meshes.forEach(m => { m.geometry.computeBoundingBox(); box.union(m.geometry.boundingBox) });
    const center = box.getCenter(new THREE.Vector3()), pivot = new THREE.Group(), spin = new THREE.Group();
    pivot.position.copy(center); pivot.add(spin);
    for (const m of meshes) { m.geometry.translate(-center.x, -center.y, -center.z); spin.add(m) }
    model.add(pivot);
    const front = (q >= 2 ? 1 : -1) === frontSign;
    return { pivot, spin, radius: (box.max.y - box.min.y) / 2, front, driven: !front };
  }).filter(Boolean);
}
// Front axle steers; rear axle is the driven axle (RWD). All four wheels still roll naturally.
function turnWheels(wheels, scale, frontSign, speed, angle, dt) {
  for (const w of wheels) {
    w.spin.rotation.x += frontSign * speed * dt / (w.radius * scale);
    if (w.front) w.pivot.rotation.y = -angle;
  }
}
function boxCar(color) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(2, .7, 4.3), mat(color)); body.position.y = .75; g.add(body);
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.6, .65, 2), mat(0x263b49)); cabin.position.set(0, 1.4, .1); g.add(cabin);
  return g;
}

const headlights = new THREE.Group();
for (const x of [-.65, .65]) {
  const lamp = new THREE.SpotLight(0xfff2d6, 0, 70, .48, .6, 1.2); lamp.position.set(x, .75, -2.1); lamp.target.position.set(x, -.2, -20); headlights.add(lamp, lamp.target);
}
// Player: Honda Integra DC2. The source model faces +Z, so it is turned around.
const car = new THREE.Group(); car.rotation.order = 'YXZ'; car.add(boxCar(0xe8e8e4), headlights); scene.add(car);
let playerWheels = [], playerScale = 1;
gltfLoader.load('./honda_integra_dc2_type-r_1995.glb', (gltf) => {
  const model = gltf.scene;
  playerWheels = rigWheels(model, /rubber|wheel_metal|brake_disc/i, 1);
  const holder = fit(model, 4.5); holder.rotation.y = Math.PI; playerScale = holder.scale.x;
  clearcoat(holder); dress(holder); car.clear(); car.add(holder); car.add(headlights);
}, undefined, (error) => console.error('Could not load the Integra GLB:', error));

// Traffic follows fixed loops in the left lane and waits for cars ahead.
const trafficFiles = ['./toon_japan__nissan_silvia_s13.glb', './toon_japan__toyota_corolla_ae86.glb', './japanese_police_car_low_poly.glb'];
const traffic = trafficFiles.map((url, i) => {
  const state = W.createTraffic(i, 11 + i * 1.5);
  const view = new THREE.Group(); view.add(boxCar([0x294d77, 0xf0f0e8, 0x22252a][i])); scene.add(view);
  const vehicle = { state, view, wheels: [], scale: 1 };
  gltfLoader.load(url, (gltf) => {
    const model = gltf.scene;
    if (url.includes('police')) {
      // This file holds two cars side by side; keep one.
      model.updateMatrixWorld(true);
      const extra = []; model.traverse(o => { if (o.isMesh && new THREE.Box3().setFromObject(o).getCenter(new THREE.Vector3()).x > 0) extra.push(o) });
      extra.forEach(o => o.removeFromParent());
    }
    vehicle.wheels = rigWheels(model, /^(tire|disk|rims)$/i, -1);
    const holder = fit(model, 4.3); vehicle.scale = holder.scale.x;
    dress(holder); view.clear(); view.add(holder);
  }, undefined, error => console.warn('Traffic model unavailable:', url, error));
  return vehicle;
});

// Road signs from the sign pack. Plain posts stand in until the large file arrives.
const signViews = W.SIGNS.map(sign => {
  const g = new THREE.Group(); g.position.set(sign.x, W.heightAt(sign.x, sign.z), sign.z); g.rotation.y = sign.yaw;
  const post = new THREE.Mesh(unitBox, mat(0xc9ccc8)); post.scale.set(.1, 3, .1); post.position.y = 1.5; g.add(post);
  scene.add(g); return g;
});
gltfLoader.load('./japanese_road_signs_28_road_signs_and_more.glb', (gltf) => {
  gltf.scene.updateMatrixWorld(true);
  const templates = {};
  W.SIGNS.forEach((sign, i) => {
    if (!(sign.type in templates)) {
      const source = gltf.scene.getObjectByName(sign.type);
      if (!source) { console.warn('Sign not found in pack:', sign.type); templates[sign.type] = null; return; }
      const copy = source.clone(true);
      source.matrixWorld.decompose(copy.position, copy.quaternion, copy.scale);
      const small = []; copy.traverse(o => { if (o.isMesh && /bolt/i.test(o.material.name)) small.push(o) });
      small.forEach(o => o.removeFromParent());   // skip tiny bolts and clamps to save draw calls
      copy.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(copy), center = box.getCenter(new THREE.Vector3());
      copy.position.sub(new THREE.Vector3(center.x, box.min.y, center.z));
      const template = new THREE.Group(); template.add(copy); template.scale.setScalar(1.4); templates[sign.type] = template;
    }
    if (templates[sign.type]) { signViews[i].clear(); signViews[i].add(templates[sign.type].clone(true)); dress(signViews[i]); }
  });
}, undefined, error => console.warn('Sign pack unavailable:', error));

gltfLoader.load('./vending_machine2k_retro-futuristic.glb', (gltf) => {
  const holder = fit(gltf.scene, 2.5); holder.position.set(W.VENDING.x, 0, W.VENDING.z); holder.rotation.y = Math.PI / 2; dress(holder); scene.add(holder);
}, undefined, error => console.warn('Vending machine unavailable:', error));

// ---------- Cherry Mountain (landmark near the northern pass) ----------
gltfLoader.load('./cherry_mountain_-_super_drift_3d.glb', (gltf) => {
  const model = gltf.scene;
  // Place it north-west of the mountain pass as a scenic landmark
  const holder = fit(model, 180);
  holder.position.set(-40, W.heightAt(-40, -480) - 2, -480);
  holder.rotation.y = Math.PI * 0.15;
  dress(holder, 0.9);
  scene.add(holder);
}, undefined, error => console.warn('Cherry mountain unavailable:', error));

// ---------- Minimap ----------
const map = document.createElement('canvas'); map.width = map.height = 180;
map.style.cssText = 'position:fixed;right:18px;top:158px;width:150px;height:150px;border-radius:10px;background:#0b1a22b0;pointer-events:none';
document.body.appendChild(map);
const mapCtx = map.getContext('2d');
const mapX = x => 90 + x * .19, mapY = z => 90 + (z + 130) * .19;
function drawMap() {
  mapCtx.clearRect(0, 0, 180, 180); mapCtx.strokeStyle = '#cfd8dc'; mapCtx.lineWidth = 2; mapCtx.beginPath();
  for (const [ax, az, bx, bz] of W.SEGMENTS) { mapCtx.moveTo(mapX(ax), mapY(az)); mapCtx.lineTo(mapX(bx), mapY(bz)); }
  mapCtx.stroke();
  mapCtx.fillStyle = '#7ec8ff'; for (const { state } of traffic) mapCtx.fillRect(mapX(state.x) - 2, mapY(state.z) - 2, 4, 4);
  mapCtx.save(); mapCtx.translate(mapX(player.x), mapY(player.z)); mapCtx.rotate(-player.heading); mapCtx.fillStyle = '#ff5545';
  mapCtx.beginPath(); mapCtx.moveTo(0, -7); mapCtx.lineTo(5, 5); mapCtx.lineTo(-5, 5); mapCtx.fill(); mapCtx.restore();
}

// ---------- Controls and HUD ----------
const saved = (key, fallback, allowed) => { try { const v = localStorage.getItem(key); return v in allowed ? v : fallback } catch { return fallback } };
const store = (key, value) => { try { localStorage.setItem(key, value) } catch { } };
let quality = saved('hd-quality', 'medium', QUALITY), timeOfDay = saved('hd-time', 'day', TIMES);
const bar = document.createElement('div'); bar.style.cssText = 'position:fixed;right:24px;top:116px;display:flex;gap:6px;z-index:5';
const button = () => { const b = document.createElement('button'); b.type = 'button'; b.className = 'language-toggle'; b.style.cssText = 'position:static;transform:none'; bar.appendChild(b); return b; };
const timeButton = button(), qualityButton = button(); document.body.appendChild(bar);
const next = (list, current) => { const keys = Object.keys(list); return keys[(keys.indexOf(current) + 1) % keys.length] };
function cycleTime() { timeOfDay = next(TIMES, timeOfDay); store('hd-time', timeOfDay); applyTime(); updateLanguage(); }
function cycleQuality() { quality = next(QUALITY, quality); store('hd-quality', quality); graphics.setQuality(quality); updateLanguage(); }
function applyTime() { graphics.setTime(timeOfDay); for (const l of headlights.children) if (l.isSpotLight) l.intensity = graphics.lamps > .9 ? 220 : 0; }
timeButton.addEventListener('click', () => { cycleTime(); timeButton.blur() }); qualityButton.addEventListener('click', () => { cycleQuality(); qualityButton.blur() });
const player = { ...W.START, speed: 0, wheelAngle: 0, isPlayer: true };
let cameraMode = 0; const keys = {};
// Touch controls: a draggable virtual steering wheel plus floating pedals.
const touch = { throttle: false, brake: false, steer: 0, pointer: null, centerX: 0, centerY: 0, angle: 0 };
const touchHud = document.createElement('div'); touchHud.id = 'mobileControls';
touchHud.innerHTML = `
  <div class="steering-area"><div class="steering-wheel" id="steeringWheel" role="slider" aria-label="Steering" aria-valuemin="-100" aria-valuemax="100" aria-valuenow="0"><span class="wheel-grip"></span><span class="wheel-hub">EH</span></div><small>STEER</small></div>
  <div class="pedals"><button class="touch-pedal brake-pedal" id="touchBrake" type="button">BRAKE<br><small>REVERSE</small></button><button class="touch-pedal gas-pedal" id="touchGas" type="button">GAS</button></div>`;
document.body.appendChild(touchHud);

// Detect touch-first devices and select the matching control scheme automatically.
const mobileDevice = window.matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0;
document.documentElement.classList.toggle('touch-device', mobileDevice);
touchHud.style.display = mobileDevice ? 'flex' : 'none';
const deviceIndicator = document.createElement('div');
deviceIndicator.textContent = mobileDevice ? 'MOBILE · TOUCH CONTROLS' : 'DESKTOP · KEYBOARD';
deviceIndicator.style.cssText = 'position:fixed;left:24px;top:82px;z-index:6;padding:6px 9px;border:1px solid #ffffff66;border-radius:3px;background:#14232c88;color:#fff;font:700 9px Arial,sans-serif;letter-spacing:1px;text-shadow:0 1px 4px #000;pointer-events:none';
document.body.appendChild(deviceIndicator);
const steeringWheel = document.querySelector('#steeringWheel');
function setTouchSteer(value) {
  touch.steer = Math.max(-1, Math.min(1, value));
  steeringWheel.style.setProperty('--wheel-turn', (touch.steer * 135) + 'deg');
  steeringWheel.setAttribute('aria-valuenow', String(Math.round(touch.steer * 100)));
}
steeringWheel.addEventListener('pointerdown', e => {
  e.preventDefault(); touch.pointer = e.pointerId; steeringWheel.setPointerCapture(e.pointerId);
  const r = steeringWheel.getBoundingClientRect(); touch.centerX = r.left + r.width / 2; touch.centerY = r.top + r.height / 2;
  const a = Math.atan2(e.clientY - touch.centerY, e.clientX - touch.centerX); touch.angle = a; setTouchSteer(Math.sin(a));
});
steeringWheel.addEventListener('pointermove', e => {
  if (touch.pointer !== e.pointerId) return;
  const dx = e.clientX - touch.centerX, dy = e.clientY - touch.centerY;
  setTouchSteer(Math.max(-1, Math.min(1, dx / 64)));
});
function releaseSteering(e) { if (touch.pointer !== e.pointerId) return; touch.pointer = null; setTouchSteer(0); }
steeringWheel.addEventListener('pointerup', releaseSteering);
steeringWheel.addEventListener('pointercancel', releaseSteering);
function bindPedal(id, property) {
  const el = document.querySelector(id);
  const down = e => { e.preventDefault(); el.setPointerCapture(e.pointerId); touch[property] = true; el.classList.add('pressed'); };
  const up = () => { touch[property] = false; el.classList.remove('pressed'); };
  el.addEventListener('pointerdown', down); el.addEventListener('pointerup', up);
  el.addEventListener('pointercancel', up); el.addEventListener('lostpointercapture', up);
}
bindPedal('#touchGas', 'throttle'); bindPedal('#touchBrake', 'brake');
let language = 'en';
const text = (id, value) => document.querySelector(id).textContent = value;
function updateLanguage() {
  const ja = language === 'ja';
  document.documentElement.lang = language;
  text('#locationMain', ja ? '\u5317\u6d77\u9053\u30fb\u56fd\u9053230\u53f7' : 'HOKKAIDO \u00b7 ROUTE 230');
  text('#locationSub', ja ? '\u5b9a\u5c71\u6e13\u30a8\u30ea\u30a2 \u00b7 \u30a4\u30f3\u30c6\u30b0\u30e9 \u30bf\u30a4\u30d7R' : 'JOZANKEI AREA \u00b7 INTEGRA TYPE R');
  text('#helpText', ja ? 'W / \u2191 \u524d\u9032\u3000 S / \u2193 \u30d6\u30ec\u30fc\u30ad\u30fb\u5f8c\u9000\u3000 A D / \u2190 \u2192 \u64cd\u8235\u3000 C \u30ab\u30e1\u30e9\u3000 R \u30ea\u30bb\u30c3\u30c8\u3000 T \u6642\u9593\u3000 G \u753b\u8cea' : 'W / \u2191 DRIVE\u3000 S / \u2193 BRAKE \u00b7 REVERSE\u3000 A D / \u2190 \u2192 STEER\u3000 C CAMERA\u3000 R RESET\u3000 T TIME\u3000 G GRAPHICS');
  text('#cameraLabel', ja ? (cameraMode ? '\u8eca\u5185\u8996\u70b9' : '\u8ffd\u5f93\u30ab\u30e1\u30e9') : (cameraMode ? 'COCKPIT CAMERA' : 'CHASE CAMERA'));
  text('#languageToggle', ja ? 'English' : '\u65e5\u672c\u8a9e');
  timeButton.textContent = (ja ? { day: '\u663c', evening: '\u5915', night: '\u591c' } : { day: 'DAY', evening: 'DUSK', night: 'NIGHT' })[timeOfDay];
  qualityButton.textContent = (ja ? { low: '\u753b\u8cea \u4f4e', medium: '\u753b\u8cea \u4e2d', high: '\u753b\u8cea \u9ad8' } : { low: 'LOW', medium: 'MEDIUM', high: 'HIGH' })[quality];
}
document.querySelector('#languageToggle').addEventListener('click', () => { language = language === 'en' ? 'ja' : 'en'; updateLanguage(); });
addEventListener('keydown', e => {
  const key = e.key.toLowerCase(); if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) e.preventDefault(); keys[key] = true;
  if (key === 'c' && !e.repeat) { cameraMode = 1 - cameraMode; updateLanguage(); }
  if (key === 't' && !e.repeat) cycleTime();
  if (key === 'g' && !e.repeat) cycleQuality();
  if (key === 'r') Object.assign(player, W.START, { speed: 0, wheelAngle: 0 });
});
addEventListener('keyup', e => keys[e.key.toLowerCase()] = false);
addEventListener('blur', () => { for (const key in keys) keys[key] = false });
graphics.setQuality(quality); applyTime(); updateLanguage();

// ---------- Loop ----------
const clock = new THREE.Clock();
function animate() {
  requestAnimationFrame(animate); const dt = Math.min(clock.getDelta(), .04);
  const states = [player, ...traffic.map(t => t.state)];
  for (const vehicle of traffic) {
    const s = vehicle.state;
    W.stepTraffic(s, dt, states);
    vehicle.view.position.set(s.x, 0, s.z); vehicle.view.rotation.y = s.heading;
    turnWheels(vehicle.wheels, vehicle.scale, -1, s.speed, 0, dt);
  }
  const input = {
    throttle: keys.w || keys.arrowup || touch.throttle,
    brake: keys.s || keys.arrowdown || touch.brake,
    steer: Math.max(-1, Math.min(1, (keys.d || keys.arrowright ? 1 : 0) - (keys.a || keys.arrowleft ? 1 : 0) + touch.steer))
  };
  W.stepCar(player, input, dt, traffic.map(t => t.state));
  const sin = Math.sin(player.heading), cos = Math.cos(player.heading);
  // The car sits on the terrain and tilts with it.
  const ground = (x, z) => W.heightAt(x, z);
  const front = ground(player.x - sin * 1.4, player.z - cos * 1.4), back = ground(player.x + sin * 1.4, player.z + cos * 1.4);
  const left = ground(player.x - cos * .8, player.z + sin * .8), right = ground(player.x + cos * .8, player.z - sin * .8);
  const y = (front + back) / 2, pitch = Math.atan2(front - back, 2.8);
  car.position.set(player.x, y + .05, player.z); car.rotation.set(pitch, player.heading, Math.atan2(right - left, 1.6));
  turnWheels(playerWheels, playerScale, 1, player.speed, player.wheelAngle, dt);
  if (cameraMode === 0) {
    // Locked chase camera: always the same distance behind the car.
    const cx = player.x + sin * 8.5, cz = player.z + cos * 8.5;
    camera.position.set(cx, Math.max(y + 3.8 + (back - y) * .8, W.heightAt(cx, cz) + 1.6), cz);
    camera.lookAt(player.x - sin * 4, y + 1 + (front - y) * .8, player.z - cos * 4);
  } else { camera.position.set(player.x, y + 1.4, player.z); camera.rotation.set(pitch, player.heading, 0, 'YXZ'); }
  text('#speed', String(Math.round(Math.abs(player.speed) * 3.6)).padStart(3, '0'));
  text('#gear', player.speed < -.3 ? 'R' : player.speed > .3 ? 'D' : 'N');
  drawMap(); graphics.render(car.position, clock.elapsedTime);
}
animate();
addEventListener('resize', () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); graphics.resize() });
