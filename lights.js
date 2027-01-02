// Indicator lamps for every car.
import * as THREE from 'three';

const box = new THREE.BoxGeometry(1, 1, 1);
const amber = new THREE.MeshBasicMaterial({ color: 0xffa200, toneMapped: false });
const ray = new THREE.Raycaster(), from = new THREE.Vector3(), to = new THREE.Vector3();

// Where a ray first meets the car body. The car must not be in the scene yet, or be at the origin.
function surface(model, x, y, z, dx, dy, dz) {
  ray.set(from.set(x, y, z), to.set(dx, dy, dz));
  return ray.intersectObject(model, true)[0]?.point;
}
const part = (parent, material, sx, sy, sz, x = 0, y = 0, z = 0) => {
  const mesh = new THREE.Mesh(box, material); mesh.scale.set(sx, sy, sz); mesh.position.set(x, y, z); parent.add(mesh); return mesh;
};

// All cars here face -Z, so left is -X. `model` is the fitted car, before it is moved.
export function createBlinkers(parent) {
  const sides = [new THREE.Group(), new THREE.Group()];
  for (const side of sides) { for (let i = 0; i < 2; i++) part(side, amber, .24, .13, .09); side.visible = false; parent.add(side); }
  function fit(model) {
    model.updateMatrixWorld(true);
    sides.forEach((side, s) => {
      const sign = s ? 1 : -1;
      [[-1, .62], [1, .82]].forEach(([end, y], i) => {      // front, then rear
        const hit = surface(model, sign * .66, y, end * 6, 0, 0, -end);
        side.children[i].position.set(sign * .7, y, (hit ? hit.z : end * 2.1) + end * .02);
      });
    });
  }
  // signal: -1 left, 1 right, 2 hazards, 0 off.
  function set(signal, elapsed) {
    const lit = Math.floor(elapsed * 3) % 2 === 0;
    sides[0].visible = lit && (signal === -1 || signal === 2);
    sides[1].visible = lit && (signal === 1 || signal === 2);
  }
  return { fit, set };
}
