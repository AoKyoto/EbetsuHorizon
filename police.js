// Police chases. Pure logic (no three.js) so it can be tested in node.
// Patrol cars are ordinary traffic until one sees the player speeding.
import * as W from './world.js';

const TOP = 31, SIGHT = 55, LOSE = 110;

export function createPolice(units, notify) {
  // A breadcrumb trail of where the player has driven, so pursuers stay on the road.
  let trail = [], chasing = [], since = 0, lost = 0, stopped = 0, cooldown = 0;
  const gap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

  function release(unit, player) {
    unit.chasing = false;
    // Put the car back on its patrol loop, well away from the player.
    const path = W.ROUTES[unit.route];
    let best = 0, score = Infinity;
    path.forEach(([x, z], i) => {
      const away = Math.hypot(x - player.x, z - player.z), d = Math.hypot(x - unit.x, z - unit.z) + (away < 130 ? 10000 - away : 0);
      if (d < score) score = d, best = i;
    });
    const [x, z] = path[best], [nx, nz] = path[(best + 1) % path.length];
    Object.assign(unit, { x, z, next: (best + 1) % path.length, heading: Math.atan2(x - nx, z - nz), speed: 0, waited: 0 });
  }
  function end(player, message) {
    chasing.forEach(unit => release(unit, player));
    chasing = []; cooldown = 20; lost = stopped = since = 0;
    if (message) notify(message);
  }
  function join(unit) {
    let at = 0;
    trail.forEach((p, i) => { if (gap(p, unit) < gap(trail[at], unit)) at = i; });
    Object.assign(unit, { chasing: true, at });
    chasing.push(unit);
  }

  function drive(unit, player, dt) {
    const distance = gap(unit, player);
    while (unit.at < trail.length - 1 && gap(unit, trail[unit.at]) < 7) unit.at++;
    const target = distance < 16 ? player : trail[unit.at] || player;
    const want = Math.atan2(unit.x - target.x, unit.z - target.z);
    const turn = Math.atan2(Math.sin(want - unit.heading), Math.cos(want - unit.heading));
    // Match the player's speed when close, and never drive into the back of them or each other.
    let speed = distance > 14 ? TOP : Math.max(0, Math.abs(player.speed) + (distance - 6) * 1.5);
    if (Math.abs(turn) > .9) speed = Math.min(speed, 8);
    if (distance < 5) speed = 0;
    const fx = -Math.sin(unit.heading), fz = -Math.cos(unit.heading);
    for (const other of chasing) {
      const dx = other.x - unit.x, dz = other.z - unit.z, ahead = dx * fx + dz * fz;
      if (other !== unit && ahead > 0 && ahead < 8 && Math.abs(dx * fz - dz * fx) < 2.4) speed = Math.min(speed, Math.max(0, ahead - 5) * 2);
    }
    unit.speed += Math.max(-30 * dt, Math.min(11 * dt, Math.min(speed, TOP) - unit.speed));
    const rate = Math.min(3.2, unit.speed / 3.5) * dt;
    unit.heading += Math.max(-rate, Math.min(rate, turn));
    unit.x -= Math.sin(unit.heading) * unit.speed * dt;
    unit.z -= Math.cos(unit.heading) * unit.speed * dt;
  }

  function update(player, dt, { enabled, limit }) {
    const last = trail[trail.length - 1];
    if (last && gap(last, player) > 25) { if (chasing.length) end(player); trail = []; }          // the car was reset
    if (!trail.length || gap(trail[trail.length - 1], player) > 3) {
      trail.push({ x: player.x, z: player.z });
      if (trail.length > 300) { trail.shift(); for (const unit of chasing) unit.at = Math.max(0, unit.at - 1); }
    }
    cooldown = Math.max(0, cooldown - dt);
    if (!enabled) { if (chasing.length) end(player); return; }
    const speed = Math.abs(player.speed);
    if (!chasing.length) {
      if (cooldown || speed <= limit) return;
      const witness = units.find(unit => {
        const d = gap(unit, player);
        const ahead = (player.x - unit.x) * -Math.sin(unit.heading) + (player.z - unit.z) * -Math.cos(unit.heading);
        return d < 25 || (d < SIGHT && ahead > 0);
      });
      if (witness) { join(witness); since = 0; notify('chase'); }
      return;
    }
    since += dt;
    // Back-up arrives from behind after a few seconds.
    if (since > 6 && chasing.length < 2) {
      const backup = units.find(unit => !unit.chasing);
      const spot = [30, 45, 60, 80].map(n => trail[trail.length - n]).find(p => p && gap(p, player) > 60 && chasing.every(c => gap(p, c) > 12));
      if (backup && spot) {
        Object.assign(backup, { x: spot.x, z: spot.z, speed: 20, heading: Math.atan2(spot.x - player.x, spot.z - player.z) });
        join(backup);
      }
    }
    for (const unit of chasing) drive(unit, player, dt);
    const nearest = Math.min(...chasing.map(unit => gap(unit, player)));
    lost = nearest > LOSE ? lost + dt : 0;
    stopped = nearest < 9 && speed < 2 ? stopped + dt : 0;
    if (lost > 5) end(player, 'escaped');
    else if (stopped > 2.5) { player.speed = 0; end(player, 'busted'); }
  }
  return { update, stop: player => end(player), get active() { return chasing.length; } };
}
