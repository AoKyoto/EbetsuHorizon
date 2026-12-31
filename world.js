// Map layout, collisions and driving physics. No rendering here, so it can be tested on its own.
// Units are metres and seconds. North is -Z. Heading 0 faces north; positive heading turns left.

export const ROAD_HALF = 6;          // two 6 m lanes
export const BOUNDS = { minX: -320, maxX: 320, minZ: -580, maxZ: 320 };
export const GRID = [-240, -80, 80, 240];
export const START = { x: -83, z: 200, heading: 0 };

// ---------- Roads ----------
function catmullRom(points, step = 6) {
  const out = [];
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[Math.max(i - 1, 0)], p1 = points[i], p2 = points[i + 1], p3 = points[Math.min(i + 2, points.length - 1)];
    const n = Math.ceil(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / step);
    for (let j = 0; j < n; j++) {
      const t = j / n;
      out.push([0, 1].map(k => .5 * (2 * p1[k] + (p2[k] - p0[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t * t + (3 * p1[k] - p0[k] - 3 * p2[k] + p3[k]) * t * t * t)));
    }
  }
  out.push(points[points.length - 1]);
  return out;
}

// The mountain pass leaves the north side of town and loops back.
export const TOUGE = catmullRom([
  [-80, -240], [-80, -300], [-150, -350], [-170, -430], [-90, -475], [-20, -425],
  [25, -500], [115, -520], [175, -450], [115, -375], [80, -310], [80, -240]
]);

export const SEGMENTS = [];
for (const v of GRID) {
  SEGMENTS.push([v, GRID[0], v, GRID[3]]);   // north-south street
  SEGMENTS.push([GRID[0], v, GRID[3], v]);   // east-west street
}
for (let i = 0; i < TOUGE.length - 1; i++) SEGMENTS.push([...TOUGE[i], ...TOUGE[i + 1]]);

export function distanceToRoad(x, z) {
  let best = Infinity;
  for (const [ax, az, bx, bz] of SEGMENTS) {
    const dx = bx - ax, dz = bz - az;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
    best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t));
  }
  return best;
}

// ---------- Elevation ----------
// The town is level. The pass climbs and descends; the countryside rolls; mountains rise outside the map.
export const PASS_HEIGHT = 26, SEA_LEVEL = -3;
export const VOLCANO = { x: 780, z: -330, radius: 380, height: 210 };
const arc = [0];
for (let i = 1; i < TOUGE.length; i++) arc.push(arc[i - 1] + Math.hypot(TOUGE[i][0] - TOUGE[i - 1][0], TOUGE[i][1] - TOUGE[i - 1][1]));
export const TOUGE_HEIGHT = arc.map(a => PASS_HEIGHT * Math.sin(Math.PI * a / arc[arc.length - 1]) ** 2);

export const smooth = (v, a, b) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const hash = (x, z) => { const n = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return n - Math.floor(n); };
export function noise(x, z) {
  const i = Math.floor(x), j = Math.floor(z), u = smooth(x - i, 0, 1), v = smooth(z - j, 0, 1);
  return (hash(i, j) * (1 - u) + hash(i + 1, j) * u) * (1 - v) + (hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u) * v;
}
const fbm = (x, z) => noise(x, z) * .57 + noise(x * 2.1 + 7, z * 2.1 + 3) * .29 + noise(x * 4.3 + 1, z * 4.3 + 9) * .14;

// Nearest point of the pass: distance to it and its road height.
export function nearestPass(x, z) {
  if (z > -190 || z < -600 || x < -260 || x > 265) return { d: Infinity, h: 0 };
  const found = [];
  let best = Infinity;
  for (let i = 0; i < TOUGE.length - 1; i++) {
    const [ax, az] = TOUGE[i], [bx, bz] = TOUGE[i + 1], dx = bx - ax, dz = bz - az;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
    const d = Math.hypot(x - ax - dx * t, z - az - dz * t);
    found.push([d, TOUGE_HEIGHT[i] + (TOUGE_HEIGHT[i + 1] - TOUGE_HEIGHT[i]) * t]);
    best = Math.min(best, d);
  }
  // Where two stretches of road are about as close, mix their heights instead of stepping.
  let sum = 0, weight = 0;
  for (const [d, h] of found) { const w = Math.exp(-(d - best) / 2); sum += w * h; weight += w; }
  return { d: best, h: sum / weight };
}

export function heightAt(x, z) {
  const town = Math.hypot(Math.max(Math.abs(x) - 252, 0), Math.max(Math.abs(z) - 252, 0));
  let h = (fbm(x / 130, z / 130) - .42) * 26 * smooth(town, 0, 90);
  // Mountain ranges to the north, east and south.
  const beyond = Math.max(x - BOUNDS.maxX, BOUNDS.minZ - z, z - BOUNDS.maxZ, 0);
  h += smooth(beyond, 0, 320) * (30 + 130 * fbm(x / 210 + 20, z / 210 + 5) ** 1.6);
  // The land drops to the sea in the west.
  const coast = smooth(-x, 345, 430);
  h = h * (1 - coast) - 9 * coast;
  // A lone volcano on the eastern skyline.
  const rise = Math.max(0, 1 - Math.hypot(x - VOLCANO.x, z - VOLCANO.z) / VOLCANO.radius);
  h = Math.max(h, VOLCANO.height * rise ** 1.35);
  const pass = nearestPass(x, z);
  if (pass.d < 48) { const t = smooth(pass.d, ROAD_HALF + 4, 48); h = pass.h * (1 - t) + h * t; }
  return h;
}

// A rock shed (open-ended tunnel) over the straightest part of the pass.
export const SHED = (() => {
  let best = null;
  for (let i = 30; i < TOUGE.length - 36; i++) {
    const a = TOUGE[i], b = TOUGE[i + 6], length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    let bend = 0;
    for (let j = i; j <= i + 6; j++) bend = Math.max(bend, Math.abs((b[0] - a[0]) * (TOUGE[j][1] - a[1]) - (b[1] - a[1]) * (TOUGE[j][0] - a[0])) / length);
    if (!best || bend < best.bend) best = { bend, i, length, x: (a[0] + b[0]) / 2, z: (a[1] + b[1]) / 2, dx: (b[0] - a[0]) / length, dz: (b[1] - a[1]) / length,
      y0: TOUGE_HEIGHT[i], y1: TOUGE_HEIGHT[i + 6] };
  }
  return { ...best, half: 8.4 };
})();

// ---------- Scenery: the same data drives both the visuals and the hitboxes ----------
function seeded(seed) {
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
}

export const SIGNS = [];   // { type, x, z, yaw }  yaw points the face at oncoming drivers
function addSign(type, x, z, dirX, dirZ) {
  // Japan drives on the left, so signs stand on the left verge of the direction of travel.
  const off = ROAD_HALF + 1.2;
  SIGNS.push({ type, x: x + dirZ * off, z: z - dirX * off, yaw: Math.atan2(-dirX, -dirZ) });
}
for (const x of GRID) for (const z of GRID) {
  // East-west traffic stops; north-south streets have priority.
  if (x > GRID[0]) addSign('Stop', x - 11, z, 1, 0);
  if (x < GRID[3]) addSign('Stop', x + 11, z, -1, 0);
}
for (const x of GRID) {
  addSign('Speed_limit_50', x, 160, 0, -1);
  addSign('Speed_limit_40', x, -160, 0, 1);
}
addSign('Turn_left', -80, -215, 0, -1);
addSign('Turn_right', 80, -215, 0, -1);
addSign('Slow_down', -80, -285, 0, -1);
addSign('Slow_down', 80, -262, 0, -1);

export const BUILDINGS = [], TREES = [], BLOSSOMS = [], POSTS = [];
export const VENDING = { x: -90.5, z: 40 };
const random = seeded(1907);
const clear = (x, z, r) => distanceToRoad(x, z) > ROAD_HALF + 4 + r && Math.hypot(x - VENDING.x, z - VENDING.z) > r + 4 &&
  Math.hypot(x - SHED.x, z - SHED.z) > SHED.length / 2 + 12;

// Town blocks
for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
  const cx = (GRID[i] + GRID[i + 1]) / 2, cz = (GRID[j] + GRID[j + 1]) / 2;
  if (i === 1 && j === 1) {                 // the middle block is a cherry blossom park
    for (let k = 0; k < 40; k++) {
      const x = cx + (random() - .5) * 130, z = cz + (random() - .5) * 130;
      if (clear(x, z, 2.5)) BLOSSOMS.push({ x, z, r: .4 });
    }
    continue;
  }
  for (const ox of [-42, 42]) for (const oz of [-42, 42]) {
    const w = 18 + random() * 18, d = 18 + random() * 18, h = 6 + random() * 12;
    if (random() < .8) BUILDINGS.push({ x: cx + ox, z: cz + oz, w, d, h, color: Math.floor(random() * 5) });
    else for (let k = 0; k < 7; k++) TREES.push({ x: cx + ox + (random() - .5) * 30, z: cz + oz + (random() - .5) * 30, r: .45 });
  }
}
// Forest around the town and along the pass
for (let k = 0; k < 900; k++) {
  const x = BOUNDS.minX + random() * (BOUNDS.maxX - BOUNDS.minX), z = BOUNDS.minZ + random() * (BOUNDS.maxZ - BOUNDS.minZ);
  const inTown = x > -252 && x < 252 && z > -252 && z < 252;
  if (!inTown && clear(x, z, 3)) TREES.push({ x, z, r: .45 });
}
// Guide posts on both edges of the pass
for (let i = 2; i < TOUGE.length - 2; i += 3) {
  const [x, z] = TOUGE[i], [nx, nz] = TOUGE[i + 1];
  const len = Math.hypot(nx - x, nz - z) || 1;
  for (const side of [-1, 1]) {
    const px = x + side * (nz - z) / len * 7.4, pz = z - side * (nx - x) / len * 7.4;
    if (distanceToRoad(px, pz) > ROAD_HALF + .8 && pz < -260) POSTS.push({ x: px, z: pz, r: .15 });
  }
}

// Guardrails where the ground falls away beside the pass.
export const RAILS = [];        // runs of points [x, z]
for (const side of [-1, 1]) {
  let run = [];
  const end = () => { if (run.length > 1) RAILS.push(run); run = []; };
  for (let i = 0; i < TOUGE.length - 1; i++) {
    const [x, z] = TOUGE[i], [nx, nz] = TOUGE[i + 1], len = Math.hypot(nx - x, nz - z) || 1;
    const rx = side * -(nz - z) / len, rz = side * (nx - x) / len;
    const px = x + rx * 8.2, pz = z + rz * 8.2;
    const drop = TOUGE_HEIGHT[i] - heightAt(x + rx * 30, z + rz * 30);
    const inShed = Math.hypot(x - SHED.x, z - SHED.z) < SHED.length / 2 + 4;
    if (pz < -268 && !inShed && (drop > 1.5 || TOUGE_HEIGHT[i] > 14) && distanceToRoad(px, pz) > 7.6) run.push([px, pz]);
    else end();
  }
  end();
}
export const ROCKS = [];
for (let k = 0; k < 2600 && ROCKS.length < 130; k++) {
  const x = BOUNDS.minX + random() * 640, z = BOUNDS.minZ + random() * 330, size = .5 + random() ** 2 * 1.6;
  if (clear(x, z, size) && heightAt(x, z) > 1) ROCKS.push({ x, z, r: size * .8, size });
}
export const POLES = [];
for (const x of GRID) for (let z = GRID[0] + 24; z < GRID[3]; z += 32) {
  if (GRID.some(g => Math.abs(z - g) < 18)) continue;
  const pole = { x: x + 8.8, z, r: .22, street: x };
  if (Math.hypot(pole.x - VENDING.x, pole.z - VENDING.z) > 4) POLES.push(pole);
}
const line = (ax, az, bx, bz, r, gap) => {
  const n = Math.ceil(Math.hypot(bx - ax, bz - az) / gap);
  return Array.from({ length: n + 1 }, (_, i) => ({ x: ax + (bx - ax) * i / n, z: az + (bz - az) * i / n, r }));
};
const barriers = RAILS.flatMap(run => run.slice(1).flatMap((p, i) => line(run[i][0], run[i][1], p[0], p[1], .2, 1)));
for (const side of [-1, 1]) {
  const ox = -SHED.dz * SHED.half * side, oz = SHED.dx * SHED.half * side, h = SHED.length / 2;
  barriers.push(...line(SHED.x + ox - SHED.dx * h, SHED.z + oz - SHED.dz * h, SHED.x + ox + SHED.dx * h, SHED.z + oz + SHED.dz * h, .5, 1));
}

export const CIRCLES = [
  ...ROCKS, ...POLES, ...barriers,
  ...TREES, ...BLOSSOMS, ...POSTS,
  ...SIGNS.map(s => ({ x: s.x, z: s.z, r: .15 })),
  { ...VENDING, r: .9 }
];
export const RECTS = BUILDINGS.map(b => ({ minX: b.x - b.w / 2, maxX: b.x + b.w / 2, minZ: b.z - b.d / 2, maxZ: b.z + b.d / 2 }));

// ---------- Collisions ----------
// A car is three overlapping circles along its length, so the hitbox rotates with it.
export const CAR_RADIUS = 1;
export const carCircles = car => [-1.25, 0, 1.25].map(o => ({ x: car.x - Math.sin(car.heading) * o, z: car.z - Math.cos(car.heading) * o }));

const CELL = 8, grid = new Map();
for (const o of CIRCLES) {
  const key = Math.floor(o.x / CELL) + ',' + Math.floor(o.z / CELL);
  (grid.get(key) || grid.set(key, []).get(key)).push(o);
}
function nearby(x, z) {
  const i = Math.floor(x / CELL), j = Math.floor(z / CELL), out = [];
  for (let a = i - 1; a <= i + 1; a++) for (let b = j - 1; b <= j + 1; b++) out.push(...(grid.get(a + ',' + b) || []));
  return out;
}

// Returns the push needed to get one car circle out of everything it overlaps.
function pushOut(c, others) {
  let px = 0, pz = 0;
  const away = (ox, oz, min) => {
    const dx = c.x + px - ox, dz = c.z + pz - oz, d = Math.hypot(dx, dz);
    if (d < min && d > 1e-6) { px += dx / d * (min - d); pz += dz / d * (min - d); }
  };
  for (const o of nearby(c.x, c.z)) away(o.x, o.z, o.r + CAR_RADIUS);
  for (const o of others) away(o.x, o.z, CAR_RADIUS * 2);
  for (const r of RECTS) {
    const x = c.x + px, z = c.z + pz;
    const nx = Math.max(r.minX, Math.min(r.maxX, x)), nz = Math.max(r.minZ, Math.min(r.maxZ, z));
    if (nx === x && nz === z) {          // centre is inside: leave by the nearest wall
      const exits = [[r.minX - CAR_RADIUS - x, 0], [r.maxX + CAR_RADIUS - x, 0], [0, r.minZ - CAR_RADIUS - z], [0, r.maxZ + CAR_RADIUS - z]];
      const [ex, ez] = exits.sort((a, b) => Math.hypot(...a) - Math.hypot(...b))[0];
      px += ex; pz += ez;
    } else away(nx, nz, CAR_RADIUS);
  }
  return [px, pz];
}

// ---------- Driving ----------
export const MAX_SPEED = 35, MAX_REVERSE = 9, WHEELBASE = 2.6;

export function stepCar(car, input, dt, others = []) {
  const { throttle, brake, steer } = input;   // steer: -1 left, +1 right
  let v = car.speed;
  if (throttle && !brake) v += (v < 0 ? 20 : 10 * (1 - Math.max(v, 0) / (MAX_SPEED * 1.15))) * dt;
  else if (brake && !throttle) v -= (v > 0 ? 22 : 7) * dt;
  else v -= Math.sign(v) * Math.min(Math.abs(v), (1.5 + Math.abs(v) * .12) * dt);
  const onRoad = distanceToRoad(car.x, car.z) <= ROAD_HALF + .5;
  if (!onRoad && Math.abs(v) > 11) v -= Math.sign(v) * Math.min(Math.abs(v) - 11, 14 * dt);   // grass is slow
  v = Math.max(-MAX_REVERSE, Math.min(MAX_SPEED, v));

  // Less front-wheel angle at speed keeps the car controllable.
  const limit = Math.min(.55, Math.atan(WHEELBASE * 11 / Math.max(v * v, 1)));
  car.wheelAngle += (steer * limit - car.wheelAngle) * (1 - Math.exp(-12 * dt));
  car.heading -= v * Math.tan(car.wheelAngle) / WHEELBASE * dt;
  car.speed = v;

  // Move in small steps so fast cars cannot jump through posts.
  const steps = Math.max(1, Math.ceil(Math.abs(v) * dt / .4));
  const obstacles = others.flatMap(carCircles);
  for (let s = 0; s < steps; s++) {
    car.x -= Math.sin(car.heading) * car.speed * dt / steps;
    car.z -= Math.cos(car.heading) * car.speed * dt / steps;
    let hit = false;
    for (let pass = 0; pass < 3; pass++) {
      for (const c of carCircles(car)) {
        const [px, pz] = pushOut(c, obstacles);
        if (!px && !pz) continue;
        car.x += px; car.z += pz; hit = true;
        // Lose only the speed that was going into the obstacle, so glancing hits slide.
        const len = Math.hypot(px, pz);
        const into = -(-Math.sin(car.heading) * px - Math.cos(car.heading) * pz) / len * Math.sign(car.speed);
        if (into > 0) car.speed *= 1 - Math.min(1, into * into);
      }
      if (!hit) break;
    }
    car.x = Math.max(BOUNDS.minX, Math.min(BOUNDS.maxX, car.x));
    car.z = Math.max(BOUNDS.minZ, Math.min(BOUNDS.maxZ, car.z));
  }
}

// ---------- Traffic ----------
// A loop around a rectangle of streets, offset into the left lane.
function loop(corners) {
  const n = corners.length;
  const left = (a, b) => { const d = Math.hypot(b[0] - a[0], b[1] - a[1]); return [(b[1] - a[1]) / d * 3, -(b[0] - a[0]) / d * 3]; };
  return corners.map((c, i) => {
    const a = left(corners[(i + n - 1) % n], c), b = left(c, corners[(i + 1) % n]);
    return [c[0] + a[0] + b[0], c[1] + a[1] + b[1]];
  });
}
export const ROUTES = [
  loop([[-80, 80], [-80, -80], [80, -80], [80, 80]]),
  loop([[240, 240], [240, -240], [-240, -240], [-240, 240]]),
  loop([[-240, 80], [-240, -80], [240, -80], [240, 80]])
];

export function createTraffic(route, speed) {
  const [a, b] = ROUTES[route];
  const car = { route, next: 1, x: (a[0] + b[0]) / 2, z: (a[1] + b[1]) / 2, speed: 0, cruise: speed, heading: 0, waited: 0 };
  car.heading = Math.atan2(car.x - b[0], car.z - b[1]);
  return car;
}

export function stepTraffic(car, dt, others) {
  const path = ROUTES[car.route];
  let [tx, tz] = path[car.next];
  let dist = Math.hypot(tx - car.x, tz - car.z);
  // Wait for anything directly ahead. After a long wait, creep on to break gridlock between traffic.
  const fx = -Math.sin(car.heading), fz = -Math.cos(car.heading);
  const blockedBy = o => {
    const dx = o.x - car.x, dz = o.z - car.z, ahead = dx * fx + dz * fz;
    return ahead > 0 && ahead < 9 && Math.abs(dx * fz - dz * fx) < 2.6;
  };
  const player = others.find(o => o.isPlayer);
  const blocked = (player && blockedBy(player)) || (car.waited < 4 && others.some(o => o !== car && !o.isPlayer && blockedBy(o)));
  car.waited = blocked ? car.waited + dt : 0;
  const target = blocked ? 0 : dist < 14 ? Math.min(car.cruise, 6) : car.cruise;
  car.speed += Math.max(-24 * dt, Math.min(5 * dt, target - car.speed));
  if (dist < 4) { car.next = (car.next + 1) % path.length; [tx, tz] = path[car.next]; dist = Math.hypot(tx - car.x, tz - car.z); }
  const want = Math.atan2(car.x - tx, car.z - tz);
  const turn = Math.atan2(Math.sin(want - car.heading), Math.cos(want - car.heading));
  const maxTurn = Math.abs(car.speed) * dt / 4;
  car.heading += Math.max(-maxTurn, Math.min(maxTurn, turn));
  car.x -= Math.sin(car.heading) * car.speed * dt;
  car.z -= Math.cos(car.heading) * car.speed * dt;
}
