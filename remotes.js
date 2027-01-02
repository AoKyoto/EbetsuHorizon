// The other players' cars: the same garage cars, moved smoothly between network updates.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as W from './world.js';
import { createGarage } from './cars.js';

const TAGS = ['#ff5a4a', '#4ab8ff', '#5fe08a', '#ffd23f', '#d58bff'];
function nameTag(id) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 64;
  const g = c.getContext('2d');
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map, depthTest: false }));
  sprite.scale.set(2.6, .65, 1); sprite.position.y = 2.5;
  sprite.userData.write = name => {
    g.clearRect(0, 0, 256, 64);
    g.font = '900 34px Merriweather,"Noto Serif JP",serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    const width = Math.min(256, Math.max(96, g.measureText(name).width + 28)), left = 128 - width / 2;
    g.fillStyle = '#14232ccc'; g.fillRect(left, 0, width, 64); g.fillStyle = TAGS[id]; g.fillRect(left, 56, width, 8);
    g.fillText(name, 128, 30, width - 16);
    map.needsUpdate = true;
  };
  return sprite;
}

export function createRemotes(scene, helpers, turnWheels) {
  const cars = new Map(), loader = new GLTFLoader();

  function add(id) {
    const view = new THREE.Group(), body = new THREE.Group(); view.rotation.order = 'YXZ'; view.add(body, nameTag(id)); view.visible = false; scene.add(view);
    const car = { id, view, tag: view.children[1], name: null, garage: createGarage(body, loader, helpers), look: '', state: null, seen: null, vx: 0, vz: 0, age: 0 };
    cars.set(id, car);
    return car;
  }

  return {
    cars,
    // players comes from net.js. Returns nothing; read `states` for collisions and the minimap.
    update(players, dt, elapsed, night, camera) {
      for (const [id, car] of cars) if (!players.has(id)) { scene.remove(car.view); cars.delete(id); }
      for (const [id, { state }] of players) {
        if (!state) continue;
        const car = cars.get(id) || add(id);
        const look = [state.car, state.paint, state.rims, state.wing, state.glow].join();
        if (look !== car.look) { car.look = look; car.garage.style(state); car.garage.select(state.car); }
        const name = state.name || 'P' + (id + 1);
        if (name !== car.name) { car.name = name; car.tag.userData.write(name); }
        if (state !== car.seen) {
          // Work out how fast it is moving, to carry it on until the next update.
          const gap = car.seen ? car.age : 0, jumped = !car.seen || Math.hypot(state.x - car.seen.x, state.z - car.seen.z) > 15;
          car.vx = !jumped && gap > .02 && gap < .5 ? (state.x - car.seen.x) / gap : 0;
          car.vz = !jumped && gap > .02 && gap < .5 ? (state.z - car.seen.z) / gap : 0;
          if (jumped) car.state = { x: state.x, z: state.z, heading: state.heading, speed: state.speed, isPlayer: true };
          car.seen = state; car.age = 0;
        }
        car.age += dt;
        const s = car.state, lead = Math.min(car.age, .15), ease = 1 - Math.exp(-12 * dt);
        s.x += (state.x + car.vx * lead - s.x) * ease;
        s.z += (state.z + car.vz * lead - s.z) * ease;
        s.heading += Math.atan2(Math.sin(state.heading - s.heading), Math.cos(state.heading - s.heading)) * ease;
        s.speed = state.speed;
        const dx = -Math.sin(s.heading) * 1.4, dz = -Math.cos(s.heading) * 1.4, nose = W.heightAt(s.x + dx, s.z + dz), tail = W.heightAt(s.x - dx, s.z - dz);
        car.view.visible = car.garage.ready;
        car.view.position.set(s.x, (nose + tail) / 2 + .04, s.z);
        car.view.rotation.set(Math.atan2(nose - tail, 2.8), s.heading, 0);
        car.tag.visible = car.view.position.distanceTo(camera.position) > 14;   // up close it would block the view
        const g = car.garage;
        g.lights(state.signal, night, elapsed, dt);
        turnWheels(g.wheels.filter(w => !w.driven), g.scale, g.frontSign, s.speed, state.steer * .62, dt);
        turnWheels(g.wheels.filter(w => w.driven), g.scale, g.frontSign, s.speed, 0, dt);
      }
    },
    get states() { return [...cars.values()].map(c => c.state).filter(Boolean); },
    color: id => TAGS[id]
  };
}
