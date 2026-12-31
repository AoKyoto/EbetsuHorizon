// Everything that makes up the landscape. Positions that matter for collisions come from world.js.
import * as THREE from 'three';
import { Water } from 'three/addons/objects/Water.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import * as W from './world.js';
import * as T from './textures.js';

const dummy = new THREE.Object3D(), tint = new THREE.Color();
let seed = 42;
const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const repeat = (set, x, y = x) => { for (const t of Object.values(set)) t.repeat.set(x, y); return set; };
const standard = (options) => new THREE.MeshStandardMaterial({ roughness: .9, ...options });

export function buildEnvironment(scene) {
  const chunks = [];       // { mesh, x, z, near, far } distance-culled groups
  const night = [];        // materials that glow after dark
  const glow = (color, strength = 2.2, options = {}) => { const m = standard({ color, emissive: color, emissiveIntensity: 0, ...options }); night.push([m, strength]); return m; };

  // Instances grouped into map cells so off-screen and distant cells are skipped.
  function scatter(geometry, material, items, place, { near = 0, far = 1e9, cell = 160, shadow = false, ao = true } = {}) {
    const cells = new Map();
    for (const item of items) {
      const key = Math.floor(item.x / cell) + ',' + Math.floor(item.z / cell);
      (cells.get(key) || cells.set(key, []).get(key)).push(item);
    }
    for (const list of cells.values()) {
      const mesh = new THREE.InstancedMesh(geometry, material, list.length);
      list.forEach((item, i) => {
        dummy.position.set(item.x, 0, item.z); dummy.rotation.set(0, 0, 0); dummy.scale.set(1, 1, 1);
        place(item, dummy); dummy.updateMatrix(); mesh.setMatrixAt(i, dummy.matrix);
        if (item.tint !== undefined) mesh.setColorAt(i, tint.setScalar(item.tint));
      });
      mesh.computeBoundingSphere();
      mesh.castShadow = shadow; mesh.receiveShadow = true; mesh.userData.noAO = !ao;
      scene.add(mesh);
      const c = mesh.boundingSphere.center;
      chunks.push({ mesh, x: c.x, z: c.z, radius: mesh.boundingSphere.radius, near, far });
    }
  }
  function add(geometry, material, { shadow = false, receive = true } = {}) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = shadow; mesh.receiveShadow = receive; scene.add(mesh); return mesh;
  }

  // Static pieces that share a material are merged into one draw call at the end.
  const batches = new Map();
  function batch(geometry, material, { shadow = false, matrix } = {}) {
    const g = geometry.index ? geometry.toNonIndexed() : geometry.clone();
    if (matrix) g.applyMatrix4(matrix);
    const key = material.uuid + shadow;
    (batches.get(key) || batches.set(key, { material, shadow, list: [] }).get(key)).list.push(g);
  }
  const at = (x, y, z, sx = 1, sy = 1, sz = 1, turn = 0) =>
    new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), turn), new THREE.Vector3(sx, sy, sz));
  const tinted = new Map();
  const shade = (base, color) => {
    const key = base.uuid + color;
    if (!tinted.has(key)) { const m = base.clone(); m.color.set(color); tinted.set(key, m); }
    return tinted.get(key);
  };

  // ---------- Terrain ----------
  const axis = (min, max, innerMin, innerMax) => {
    const out = [];
    for (let v = min; v < innerMin; v += 24) out.push(v);
    for (let v = innerMin; v < innerMax; v += 4) out.push(v);
    for (let v = innerMax; v <= max; v += 24) out.push(v);
    return out;
  };
  const xs = axis(-1200, 1200, -360, 360), zs = axis(-1340, 1100, -620, 340);
  const position = [], uv = [], color = [], index = [];
  const meadow = new THREE.Color(0x6f8f43), lush = new THREE.Color(0x46702f), straw = new THREE.Color(0x9a9a55),
    stone = new THREE.Color(0x77736a), sand = new THREE.Color(0xb5a783), snow = new THREE.Color(0xe8edf2), forest = new THREE.Color(0x2f4a30), c = new THREE.Color();
  for (const z of zs) for (const x of xs) {
    const h = W.heightAt(x, z), road = W.distanceToRoad(x, z);
    position.push(x, h - (road < 8 ? .12 : 0), z); uv.push(x / 9, z / 9);
    const slope = Math.hypot(W.heightAt(x + 3, z) - h, W.heightAt(x, z + 3) - h) / 3;
    c.copy(lush).lerp(meadow, W.smooth(W.noise(x / 60, z / 60), .3, .7)).lerp(straw, W.smooth(W.noise(x / 23 + 9, z / 23), .62, .85) * .7);
    c.lerp(forest, W.smooth(h, 28, 55));
    c.lerp(stone, W.smooth(slope, .55, 1));
    c.lerp(snow, W.smooth(h + W.noise(x / 30, z / 30) * 24, 112, 135));
    c.lerp(sand, 1 - W.smooth(h, W.SEA_LEVEL + .5, W.SEA_LEVEL + 3));
    color.push(c.r, c.g, c.b);
  }
  for (let j = 0; j < zs.length - 1; j++) for (let i = 0; i < xs.length - 1; i++) {
    const a = j * xs.length + i, b = a + 1, d = a + xs.length, e = d + 1;
    index.push(a, d, b, b, d, e);
  }
  const land = new THREE.BufferGeometry();
  land.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  land.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  land.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  land.setIndex(index); land.computeVertexNormals();
  add(land, standard({ ...T.ground(), vertexColors: true, roughness: 1 }));

  // ---------- Roads ----------
  // A ribbon that follows a centre line: from offset a to offset b (metres, + is right of travel).
  function ribbon(path, heights, a, b, lift, vScale = 12, u0 = 0, u1 = 1) {
    const p = [], t = [], n = [], ids = [];
    let length = 0;
    path.forEach(([x, z], i) => {
      const prev = path[Math.max(i - 1, 0)], next = path[Math.min(i + 1, path.length - 1)];
      const dx = next[0] - prev[0], dz = next[1] - prev[1], l = Math.hypot(dx, dz) || 1;
      if (i) length += Math.hypot(x - path[i - 1][0], z - path[i - 1][1]);
      for (const [off, u] of [[a, u0], [b, u1]]) {
        p.push(x - dz / l * off, heights[i] + lift, z + dx / l * off); t.push(u, length / vScale); n.push(0, 1, 0);
      }
      if (i) { const k = i * 2; ids.push(k - 2, k - 1, k, k - 1, k + 1, k); }
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(t, 2));
    g.setIndex(ids); g.computeVertexNormals(); return g;
  }
  const asphalt = standard({ ...T.asphalt(), color: 0xc9ccd2 });
  const gravel = standard({ ...repeat(T.rock(), 1, 3), color: 0x9a9284, roughness: 1 });
  const concrete = standard({ ...T.concrete(), side: THREE.DoubleSide });
  const paint = standard({ color: 0xdedbd0, roughness: .65 }), amber = standard({ color: 0xd9a636, roughness: .65 });
  const [first, , , last] = W.GRID;
  const straight = (ax, az, bx, bz, step = 20) => {
    const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / step));
    return Array.from({ length: n + 1 }, (_, i) => [ax + (bx - ax) * i / n, az + (bz - az) * i / n]);
  };
  const flat = (path, y = 0) => path.map(() => y);
  W.GRID.forEach(v => {
    const ns = straight(v, first - 6, v, last + 6), ew = straight(first - 6, v, last + 6, v);
    batch(ribbon(ns, flat(ns), -6, 6, .03), asphalt);
    batch(ribbon(ew, flat(ew), -6, 6, .022), asphalt);
    for (let i = 0; i < 3; i++) {
      const a = W.GRID[i], b = W.GRID[i + 1];
      for (const side of [-1, 1]) {
        for (const [run] of [[straight(v, a + 7, v, b - 7)], [straight(a + 7, v, b - 7, v)]])
          batch(ribbon(run, flat(run), side * 6, side * 7.5, .012, 4), gravel);
        for (const run of [straight(v + side * 5.6, a + 7, v + side * 5.6, b - 7), straight(a + 7, v + side * 5.6, b - 7, v + side * 5.6)])
          batch(ribbon(run, flat(run), -.09, .09, .045), paint);
      }
      for (let p = a + 14; p < b - 16; p += 10) for (const run of [straight(v, p, v, p + 5), straight(p, v, p + 5, v)])
        batch(ribbon(run, flat(run), -.09, .09, .045), amber);
    }
  });
  const bars = [];
  for (const x of W.GRID) for (const z of W.GRID) {
    for (let k = -4.5; k <= 4.5; k += 1.5) {
      if (z > first) bars.push({ x: x + k, z: z - 8.6, w: .7, d: 2.5 });
      if (z < last) bars.push({ x: x + k, z: z + 8.6, w: .7, d: 2.5 });
      if (x > first) bars.push({ x: x - 8.6, z: z + k, w: 2.5, d: .7 });
      if (x < last) bars.push({ x: x + 8.6, z: z + k, w: 2.5, d: .7 });
    }
    if (x > first) bars.push({ x: x - 10.6, z: z - 2.8, w: .45, d: 5.4 });
    if (x < last) bars.push({ x: x + 10.6, z: z + 2.8, w: .45, d: 5.4 });
  }
  const unit = new THREE.BoxGeometry(1, 1, 1);
  for (const b of bars) batch(unit, paint, { matrix: at(b.x, .045, b.z, b.w, .008, b.d) });

  const H = W.TOUGE_HEIGHT;
  batch(ribbon(W.TOUGE, H, -6, 6, .05), asphalt);
  for (const side of [-1, 1]) {
    batch(ribbon(W.TOUGE, H, side * 5.5, side * 5.68, .07), paint);
    batch(ribbon(W.TOUGE, H, side * 6, side * 7.3, .028, 4), gravel);
    batch(ribbon(W.TOUGE, H, side * 7.3, side * 7.85, .02, 3), concrete);   // drainage gutter
  }
  for (let i = 0; i < W.TOUGE.length - 1; i += 3) batch(ribbon(W.TOUGE.slice(i, i + 2), H.slice(i, i + 2), -.09, .09, .07), amber);

  // Damp patches: dark, smooth, clear-coated, reflecting the sky.
  const wet = new THREE.MeshPhysicalMaterial({ color: 0x20262d, roughness: .08, clearcoat: 1, clearcoatRoughness: .05, transparent: true, depthWrite: false,
    alphaMap: T.sprite(128, (g, s) => {
      g.fillStyle = '#000'; g.fillRect(0, 0, s, s);
      for (let i = 0; i < 14; i++) { const x = s * (.3 + rand() * .4), y = s * (.3 + rand() * .4), r = s * (.1 + rand() * .15);
        const f = g.createRadialGradient(x, y, 0, x, y, r); f.addColorStop(0, '#aaa'); f.addColorStop(1, '#0000'); g.fillStyle = f; g.fillRect(0, 0, s, s); }
    }) });
  for (let i = 9; i < W.TOUGE.length - 3; i += 14) {
    const m = add(ribbon(W.TOUGE.slice(i, i + 3), H.slice(i, i + 3), 1.2, 5, .062, 1), wet);
    const uvs = m.geometry.attributes.uv, base = uvs.getY(0), span = uvs.getY(uvs.count - 1) - base;
    for (let k = 0; k < uvs.count; k++) uvs.setY(k, (uvs.getY(k) - base) / span);
  }

  // ---------- Roadside infrastructure ----------
  const steel = standard({ color: 0xc7ccce, metalness: .85, roughness: .42, side: THREE.DoubleSide });
  const railPosts = [];
  for (const run of W.RAILS) {
    const hs = run.map(([x, z]) => W.heightAt(x, z));
    for (const y of [.55, .82]) {
      const g = ribbon(run, hs, -.03, .03, y);
      batch(g, steel);
      const wall = g.clone(), p = wall.attributes.position;
      for (let i = 0; i < run.length; i++) { p.setXYZ(i * 2, run[i][0], hs[i] + y - .08, run[i][1]); p.setXYZ(i * 2 + 1, run[i][0], hs[i] + y + .08, run[i][1]); }
      wall.computeVertexNormals(); batch(wall, steel, { shadow: true });
    }
    run.forEach(([x, z], i) => { if (i % 1 === 0) railPosts.push({ x, z, y: hs[i] }); });
  }
  scatter(unit, steel, railPosts, (p, d) => { d.position.y = p.y + .45; d.scale.set(.12, .95, .12); });
  const posts = W.POSTS.map(p => ({ ...p, y: W.heightAt(p.x, p.z) }));
  scatter(unit, standard({ color: 0xf0eee4, roughness: .7 }), posts, (p, d) => { d.position.y = p.y + .55; d.scale.set(.18, 1.2, .18); });
  scatter(unit, glow(0xe0573c, 1.6), posts, (p, d) => { d.position.y = p.y + .95; d.scale.set(.22, .2, .22); });

  // Utility poles, wires and street lamps.
  const wood = standard({ color: 0x6b6a66, roughness: .95 });
  scatter(new THREE.CylinderGeometry(.14, .22, 10, 8), wood, W.POLES, (p, d) => { d.position.y = 5; }, { shadow: true, cell: 320 });
  scatter(unit, wood, W.POLES, (p, d) => { d.position.y = 9.4; d.scale.set(1.9, .14, .14); }, { cell: 320 });
  scatter(unit, steel, W.POLES, (p, d) => { d.position.set(p.x - 1, 7.1, p.z); d.scale.set(2, .08, .08); }, { far: 260 });
  scatter(new THREE.BoxGeometry(.55, .14, .3), glow(0xffd9a0, 4), W.POLES, (p, d) => { d.position.set(p.x - 2.1, 7.02, p.z); });
  const wires = [];
  for (const x of W.GRID) {
    const line = W.POLES.filter(p => p.street === x).sort((a, b) => a.z - b.z);
    for (let i = 1; i < line.length; i++) {
      const a = line[i - 1], b = line[i];
      if (b.z - a.z > 70) continue;
      for (const off of [-.8, 0, .8]) for (let k = 0; k < 6; k++) {
        const at = t => [a.x + off, 9.48 - Math.sin(Math.PI * t) * .45, a.z + (b.z - a.z) * t];
        wires.push(...at(k / 6), ...at((k + 1) / 6));
      }
    }
  }
  const wireGeo = new THREE.BufferGeometry(); wireGeo.setAttribute('position', new THREE.Float32BufferAttribute(wires, 3));
  scene.add(new THREE.LineSegments(wireGeo, new THREE.LineBasicMaterial({ color: 0x22272b, transparent: true, opacity: .7 })));

  // Rock shed over the pass, with portals at both ends.
  {
    const S = W.SHED, shed = new THREE.Group();
    shed.position.set(S.x, (S.y0 + S.y1) / 2, S.z);
    shed.rotation.order = 'YXZ'; shed.rotation.y = Math.atan2(S.dx, S.dz); shed.rotation.x = -Math.atan2(S.y1 - S.y0, S.length);
    const box = (w, h, d, x, y, z, material) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; shed.add(m); };
    for (const side of [-1, 1]) {
      box(.7, 5.6, S.length, side * S.half, 2.2, 0, concrete);
      for (const end of [-1, 1]) box(1.5, 6.4, 1.2, side * (S.half + .3), 2.6, end * S.length / 2, concrete);
      for (let z = -S.length / 2 + 4; z < S.length / 2 - 2; z += 6) box(.12, .25, 1.6, side * (S.half - .42), 3.6, z, glow(0xffb45c, 3));
    }
    box(S.half * 2 + 1.4, .7, S.length, 0, 5.3, 0, concrete);
    for (const end of [-1, 1]) box(S.half * 2 + 2.6, 1.3, 1.2, 0, 5.9, end * S.length / 2, concrete);
    const soil = standard({ color: 0x4e6136, roughness: 1 });
    box(S.half * 2 + .6, 1, S.length - 2, 0, 6.1, 0, soil);
    scene.add(shed);
  }

  // ---------- Settlements ----------
  const wall = standard(T.plaster()), tiles = standard({ ...repeat(T.roofTile(), 3, 2), side: THREE.DoubleSide, metalness: .15 });
  const gable = new THREE.BufferGeometry();
  {
    const A = [-.5, 0, -.5], B = [.5, 0, -.5], C = [0, 1, -.5], D = [-.5, 0, .5], E = [.5, 0, .5], F = [0, 1, .5];
    const faces = [[A, D, F, [0, 0], [1, 0], [1, 1]], [A, F, C, [0, 0], [1, 1], [0, 1]], [E, B, C, [0, 0], [1, 0], [1, 1]], [E, C, F, [0, 0], [1, 1], [0, 1]],
      [B, A, C, [0, 0], [1, 0], [.5, 1]], [D, E, F, [0, 0], [1, 0], [.5, 1]]];
    gable.setAttribute('position', new THREE.Float32BufferAttribute(faces.flatMap(f => [...f[0], ...f[1], ...f[2]]), 3));
    gable.setAttribute('uv', new THREE.Float32BufferAttribute(faces.flatMap(f => [...f[3], ...f[4], ...f[5]]), 2));
    gable.computeVertexNormals();
  }
  const walls = [0xe4ddcd, 0xa9705a, 0x8ea1ab, 0xc7b288, 0xb9bdb6], roofs = [0x39424d, 0x6e3b33, 0x2f4d5c, 0x45484a, 0x4b5a3f];
  const windows = [], doors = [], foundations = [];
  W.BUILDINGS.forEach((b, i) => {
    const h = Math.min(8.5, 3.2 + b.h * .32);
    batch(new THREE.BoxGeometry(b.w, h, b.d), shade(wall, walls[b.color]), { shadow: true, matrix: at(b.x, h / 2, b.z) });
    const alongX = b.w > b.d;
    batch(gable, shade(tiles, roofs[(b.color + i) % 5]), { shadow: true,
      matrix: at(b.x, h, b.z, (alongX ? b.d : b.w) + 1.2, Math.min(b.w, b.d) * .22, (alongX ? b.w : b.d) + 1, alongX ? Math.PI / 2 : 0) });
    foundations.push({ x: b.x, z: b.z, w: b.w + .3, d: b.d + .3 });
    for (let y = 1.9; y < h - 1; y += 3) for (const side of [-1, 1]) {
      for (let x = -b.w / 2 + 2.5; x <= b.w / 2 - 2.5; x += 4.2) windows.push({ x: b.x + x, z: b.z + side * (b.d / 2 + .04), y, w: 1.9, d: .1, lit: rand() < .55 });
      for (let z = -b.d / 2 + 2.5; z <= b.d / 2 - 2.5; z += 4.2) windows.push({ x: b.x + side * (b.w / 2 + .04), z: b.z + z, y, w: .1, d: 1.9, lit: rand() < .55 });
    }
    doors.push({ x: b.x + (b.x < 0 ? 1 : -1) * (b.w / 2 + .08), z: b.z });
  });
  const place = (w, d) => { d.position.y = w.y; d.scale.set(w.w, 1.3, w.d); };
  scatter(unit, standard({ color: 0x31485a, roughness: .12, metalness: .6 }), windows.filter(w => !w.lit), place, { cell: 600 });
  scatter(unit, glow(0xffc87a, 1.7, { color: 0x6b7f8c, roughness: .15, metalness: .4, emissive: 0xffc87a }), windows.filter(w => w.lit), place, { cell: 600 });
  scatter(unit, standard({ color: 0x4a3426 }), doors, (p, d) => { d.position.y = 1.15; d.scale.set(.14, 2.3, 1.3); }, { cell: 600 });
  scatter(unit, concrete, foundations, (f, d) => { d.position.y = .2; d.scale.set(f.w, .4, f.d); }, { cell: 600 });

  // ---------- Vegetation ----------
  const lumpy = (geometry, amount) => {      // shared vertices move together, so no cracks
    const p = geometry.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 1 + (W.noise(x * 3.1 + y * 5.3, z * 3.7 + y * 2.2) - .5) * amount;
      p.setXYZ(i, x * k, y * k, z * k);
    }
    geometry.computeVertexNormals(); return geometry;
  };
  const merge = parts => {
    const data = { position: [], normal: [], uv: [] };
    for (const part of parts) {
      const g = part.index ? part.toNonIndexed() : part;
      for (const k in data) data[k].push(...g.attributes[k].array);
    }
    const g = new THREE.BufferGeometry();
    for (const k in data) g.setAttribute(k, new THREE.Float32BufferAttribute(data[k], k === 'uv' ? 2 : 3));
    return g;
  };
  const fir = merge([[2.5, 3.4, 3.1], [2, 3, 4.9], [1.4, 2.7, 6.6]].map(([r, h, y]) => lumpy(new THREE.ConeGeometry(r, h, 9, 2), .32).translate(0, y, 0)));
  const firFar = new THREE.ConeGeometry(2.2, 6.8, 5).translate(0, 4.6, 0);
  const broad = merge([[0, 4.6, 0, 2.1], [1.1, 4, .5, 1.4], [-1, 4.1, -.6, 1.5], [.1, 5.7, -.2, 1.4]].map(([x, y, z, r]) => lumpy(new THREE.IcosahedronGeometry(r, 1), .4).translate(x, y, z)));
  const broadFar = new THREE.IcosahedronGeometry(2.3, 0).translate(0, 4.6, 0);
  const trunk = new THREE.CylinderGeometry(.2, .36, 3.6, 7).translate(0, 1.6, 0);
  const leaf = color => standard({ color, roughness: 1 });
  const bark = standard({ ...repeat(T.rock(), 1, 3), color: 0x6a4f3c }), birch = standard({ color: 0xd8d6cc, roughness: .9 });

  const trees = W.TREES.map(t => ({ ...t }));
  // Extra forest beyond the drivable area (nothing to collide with out there).
  for (let k = 0; k < 16000 && trees.length < 5200; k++) {
    const x = -340 + rand() * 1000, z = -900 + rand() * 1500;
    const inside = x > W.BOUNDS.minX - 4 && x < W.BOUNDS.maxX + 4 && z > W.BOUNDS.minZ - 4 && z < W.BOUNDS.maxZ + 4;
    if (!inside && W.noise(x / 75, z / 75) > .44 && W.heightAt(x, z) < 70) trees.push({ x, z });
  }
  for (const t of trees) {
    t.y = W.heightAt(t.x, t.z) - .25; t.s = .7 + rand() * .75; t.turn = rand() * 6.3; t.tint = .75 + rand() * .45;
    const n = W.noise(t.x / 90 + 4, t.z / 90);
    t.kind = n > .6 ? (rand() < .5 ? 'birch' : 'broad') : rand() < .12 ? 'broad' : 'fir';
  }
  const set = (t, d) => { d.position.y = t.y; d.rotation.y = t.turn; d.scale.set(t.s, t.s * (.9 + (t.turn % .3)), t.s); };
  const of = kind => trees.filter(t => t.kind === kind);
  for (const [kind, near, far, color] of [['fir', fir, firFar, 0x254832], ['broad', broad, broadFar, 0x4d7a35], ['birch', broad, broadFar, 0x86a843]]) {
    const material = leaf(color);
    scatter(near, material, of(kind), set, { far: 190, shadow: true, cell: 220 });
    scatter(far, material, of(kind), set, { near: 190, far: 900, ao: false, cell: 220 });
  }
  scatter(trunk, bark, trees.filter(t => t.kind !== 'birch'), set, { far: 230, cell: 220 });
  scatter(trunk, birch, of('birch'), set, { far: 230, cell: 220 });
  const blossoms = W.BLOSSOMS.map(t => ({ ...t, y: W.heightAt(t.x, t.z) - .2, s: .75 + rand() * .5, turn: rand() * 6.3, tint: .85 + rand() * .3 }));
  scatter(broad, standard({ color: 0xf2a9c0, roughness: 1 }), blossoms, set, { shadow: true });
  scatter(trunk, bark, blossoms, set);

  // Ground cover: points anywhere outside the roads, buildings and sea.
  const free = (x, z, gap) => W.distanceToRoad(x, z) > gap && !W.RECTS.some(r => x > r.minX - .5 && x < r.maxX + .5 && z > r.minZ - .5 && z < r.maxZ + .5);
  const spread = (count, gap, make) => {
    const out = [];
    for (let k = 0; out.length < count && k < count * 3; k++) {
      const x = -340 + rand() * 680, z = -600 + rand() * 930;
      if (free(x, z, gap)) out.push(make(x, z));
    }
    return out;
  };
  const cover = (x, z) => ({ x, z, y: W.heightAt(x, z), s: .6 + rand() * .9, turn: rand() * 6.3, tint: .75 + rand() * .4 });
  const tuft = (colors, heads) => T.sprite(128, (g, s) => {
    for (let i = 0; i < 46; i++) {
      const x = s * (.15 + rand() * .7), top = s * (.12 + rand() * .5);
      g.strokeStyle = colors[i % colors.length]; g.lineWidth = 2 + rand() * 2.5; g.beginPath(); g.moveTo(x, s);
      g.quadraticCurveTo(x, (s + top) / 2, x + (rand() - .5) * s * .35, top); g.stroke();
      if (heads && i % 3 === 0) { g.fillStyle = heads[i % heads.length]; g.beginPath(); g.arc(x + (rand() - .5) * 8, top + 4, 4 + rand() * 3, 0, 7); g.fill(); }
    }
  });
  const cross = merge([0, 1, 2, 3].map(i => i * Math.PI / 2).map(a => new THREE.PlaneGeometry(1.2, .8).translate(0, .38, 0).rotateY(a)));
  cross.attributes.normal.array.forEach((_, i, n) => { n[i] = i % 3 === 1 ? 1 : 0; });   // light tufts like the ground
  const blade = (map) => standard({ map, alphaTest: .4, roughness: 1, color: 0xd8e8c0 });
  const put = (p, d) => { d.position.y = p.y - .04; d.rotation.y = p.turn; d.scale.setScalar(p.s); };
  const grassMaterial = blade(tuft(['#5f8a34', '#7ca04a', '#94a85a']));
  const verge = [];
  for (const [ax, az, bx, bz] of W.SEGMENTS) {
    const l = Math.hypot(bx - ax, bz - az);
    for (let k = 0; k < l * 1.3; k++) {
      const t = rand(), off = (rand() < .5 ? -1 : 1) * (8 + rand() ** 2 * 9);
      const x = ax + (bx - ax) * t - (bz - az) / l * off, z = az + (bz - az) * t + (bx - ax) / l * off;
      if (free(x, z, 7.9)) verge.push(cover(x, z));
    }
  }
  const options = { cell: 80, far: 120, ao: false };
  scatter(cross, grassMaterial, verge, put, options);
  scatter(cross, grassMaterial, spread(9000, 9, cover), put, options);
  scatter(cross, blade(tuft(['#5d8038'], ['#f4f1e6', '#f2cc45'])), spread(2600, 9, cover), put, options);
  const lavender = [];
  for (let x = 262; x < 312; x += 2.4) for (let z = -120; z < 150; z += 1.1) lavender.push(cover(x + rand() * .3, z + rand() * .3));
  scatter(cross, blade(tuft(['#5f7a48'], ['#7c5fc4', '#9a7bdc', '#6a4bb0'])), lavender, put, { cell: 80, far: 260, ao: false });
  scatter(lumpy(new THREE.IcosahedronGeometry(.8, 1), .7).scale(1, .7, 1), leaf(0x3f6a30), spread(1700, 10.5, cover), (p, d) => { d.position.y = p.y + .2; d.rotation.y = p.turn; d.scale.setScalar(p.s * .8); }, { far: 220 });

  const stoneMaterial = standard({ ...T.rock(), color: 0xb3afa6 });
  const boulder = lumpy(new THREE.DodecahedronGeometry(1, 1), .7);
  const rocks = W.ROCKS.map(r => ({ ...r, y: W.heightAt(r.x, r.z), turn: rand() * 6.3 }));
  const shore = [];
  for (let z = -700; z < 450; z += 3.2) shore.push({ x: -385 - rand() * 28, z: z + rand() * 3, size: .7 + rand() ** 3 * 4, turn: rand() * 6.3 });
  for (const r of shore) r.y = W.heightAt(r.x, r.z);
  scatter(boulder, stoneMaterial, [...rocks, ...shore], (r, d) => { d.position.y = r.y + r.size * .2; d.rotation.set(0, r.turn, 0); d.scale.set(r.size, r.size * .75, r.size); }, { shadow: true });

  // ---------- Sea ----------
  const seaGeo = new THREE.PlaneGeometry(1400, 2600);
  const normals = T.waterNormals();
  const calmNormals = normals.clone(); calmNormals.repeat.set(60, 110);
  const calm = add(seaGeo, new THREE.MeshStandardMaterial({ color: 0x1d4a5e, roughness: .12, metalness: .55, normalMap: calmNormals, normalScale: new THREE.Vector2(.35, .35) }));
  calm.rotation.x = -Math.PI / 2; calm.position.set(-1040, W.SEA_LEVEL, -120);
  const mirror = new Water(seaGeo, { textureWidth: 512, textureHeight: 512, waterNormals: normals, waterColor: 0x0d3040, sunColor: 0xfff2dd, distortionScale: 2.2, fog: true });
  mirror.material.uniforms.size.value = 6;
  mirror.rotation.x = -Math.PI / 2; mirror.position.copy(calm.position); mirror.userData.noAO = true; scene.add(mirror);

  // ---------- Sky and clouds ----------
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1600, 48, 24), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: new THREE.Color() }, horizon: { value: new THREE.Color() }, ground: { value: new THREE.Color() }, sunDir: { value: new THREE.Vector3(0, 1, 0) }, sunColor: { value: new THREE.Color() } },
    vertexShader: 'varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
    fragmentShader: `uniform vec3 top,horizon,ground,sunDir,sunColor;varying vec3 p;
    void main(){vec3 d=normalize(p);float h=d.y;
      vec3 c=h>0.0?mix(horizon,top,pow(h,0.55)):mix(horizon,ground,min(1.0,-h*5.0));
      float s=max(dot(d,sunDir),0.0);c+=sunColor*(pow(s,900.0)*6.0+pow(s,12.0)*0.18);
      gl_FragColor=vec4(c,1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` }));
  sky.userData.noAO = true; sky.frustumCulled = false; scene.add(sky);
  const puff = T.sprite(256, (g, s) => {
    for (let i = 0; i < 70; i++) {
      const x = s * (.2 + rand() * .6), y = s * (.5 + (rand() - .5) * .22), r = s * (.06 + rand() * .11);
      const f = g.createRadialGradient(x, y, 0, x, y, r); f.addColorStop(0, 'rgba(255,255,255,.34)'); f.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = f; g.fillRect(x - r, y - r, r * 2, r * 2);
    }
  });
  const cloudMaterial = new THREE.SpriteMaterial({ map: puff, transparent: true, depthWrite: false, fog: false, opacity: .85 });
  const clouds = new THREE.Group();
  for (let i = 0; i < 34; i++) {
    const cloud = new THREE.Sprite(cloudMaterial), a = rand() * Math.PI * 2, r = 700 + rand() * 600, w = 180 + rand() * 260;
    cloud.position.set(Math.sin(a) * r, 130 + rand() * 210, Math.cos(a) * r); cloud.scale.set(w, w * .42, 1); clouds.add(cloud);
  }
  scene.add(clouds);
  const stars = new THREE.BufferGeometry();
  stars.setAttribute('position', new THREE.Float32BufferAttribute(Array.from({ length: 700 }, () => {
    const a = rand() * 6.283, y = .08 + rand() * .92, r = Math.sqrt(1 - y * y);
    return [Math.sin(a) * r * 1400, y * 1400, Math.cos(a) * r * 1400];
  }).flat(), 3));
  const starMaterial = new THREE.PointsMaterial({ color: 0xdfe8ff, size: 1.6, sizeAttenuation: false, fog: false });
  const starField = new THREE.Points(stars, starMaterial); scene.add(starField);

  for (const { material, shadow, list } of batches.values()) add(mergeGeometries(list), material, { shadow });

  return { chunks, night, sky, clouds, cloudMaterial, starField, calm, mirror, calmNormals };
}
