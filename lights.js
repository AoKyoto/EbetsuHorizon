// Indicator lamps for every car, and the AE86's pop-up headlights.
import * as THREE from 'three';

const box = new THREE.BoxGeometry(1, 1, 1);
const amber = new THREE.MeshBasicMaterial({ color: 0xffa200, toneMapped: false });
const shell = new THREE.MeshStandardMaterial({ color: 0x101215, roughness: .35, metalness: .4 });
const beam = new THREE.MeshBasicMaterial({ color: 0xfff1c4, toneMapped: false });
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

export function createPopups(parent) {
  const pods = [-1, 1].map(sign => {
    const pod = new THREE.Group(); pod.visible = false; pod.userData.sign = sign;
    part(pod, shell, .36, .14, .26);
    part(pod, beam, .29, .09, .02, 0, 0, -.14);
    parent.add(pod); return pod;
  });
  let raised = 0;
  function fit(model) {
    model.updateMatrixWorld(true);
    for (const pod of pods) {
      const x = pod.userData.sign * .52, nose = surface(model, x, .6, -6, 0, 0, 1)?.z ?? -2.05, z = nose + .34;
      pod.userData.base = surface(model, x, 5, z, 0, -1, 0)?.y ?? .75;
      pod.position.set(x, pod.userData.base, z);
    }
  }
  // Rise out of the bonnet when wanted, and fold away again.
  function set(on, dt) {
    raised += ((on ? 1 : 0) - raised) * (1 - Math.exp(-6 * dt));
    for (const pod of pods) { pod.visible = raised > .05; pod.position.y = (pod.userData.base ?? .75) - .08 + raised * .15; }
  }
  return { fit, set };
}
