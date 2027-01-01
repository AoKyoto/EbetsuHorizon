// Tyre marks laid down by the rear wheels. A fixed ring of segments, so the oldest disappear first.
import * as THREE from 'three';
import { heightAt } from './world.js';

const SEGMENTS = 1600, WIDTH = .24, REAR = 1.35, HALF_TRACK = .76;

export function createSkidMarks(scene) {
  const positions = new Float32Array(SEGMENTS * 4 * 3), index = [];
  for (let i = 0; i < SEGMENTS; i++) { const a = i * 4; index.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); }
  const geometry = new THREE.BufferGeometry(), attribute = new THREE.BufferAttribute(positions, 3);
  attribute.setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('position', attribute); geometry.setIndex(index);
  const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({
    color: 0x050505, transparent: true, opacity: .62, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4
  }));
  mesh.frustumCulled = false; mesh.userData.noAO = true; scene.add(mesh);
  let next = 0, last = null;

  // Call every step; `sliding` says whether the rear tyres are losing grip.
  function update(car, sliding) {
    if (!sliding) { last = null; return; }
    const sin = Math.sin(car.heading), cos = Math.cos(car.heading);
    const now = [-1, 1].map(side => ({ x: car.x + sin * REAR + cos * HALF_TRACK * side, z: car.z + cos * REAR - sin * HALF_TRACK * side }));
    if (!last) { last = now; return; }
    const moved = Math.hypot(now[0].x - last[0].x, now[0].z - last[0].z);
    if (moved < .25) return;
    if (moved < 4) now.forEach((b, i) => {            // a bigger jump means the car was reset
      const a = last[i], dx = b.x - a.x, dz = b.z - a.z, length = Math.hypot(dx, dz) || 1;
      const px = -dz / length * WIDTH / 2, pz = dx / length * WIDTH / 2;
      [[a.x + px, a.z + pz], [a.x - px, a.z - pz], [b.x + px, b.z + pz], [b.x - px, b.z - pz]]
        .forEach(([x, z], k) => positions.set([x, heightAt(x, z) + .085, z], next * 12 + k * 3));
      next = (next + 1) % SEGMENTS;
      attribute.needsUpdate = true;
    });
    last = now;
  }
  return { update };
}
