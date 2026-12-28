// A claw hanging on a real cable. The carriage moves, the claw lags behind and swings, on the way down and on the way up.
// At the top a tilted plate knocks it away from the chute just as it lets go, which is how these machines throw prizes back.
import * as CANNON from 'cannon-es';
import { installCoulombFriction, installSphereBoxContact } from '../coulombSolver.js';
import { PRIZES, clawOf, roomOf, THROW_WAY } from './config.js';

export const STEP = 1 / 240;
export const PHASE = Object.freeze({ AIM: 'AIM', DROP: 'DROP', CLOSE: 'CLOSE', RISE: 'RISE', THROW: 'THROW', HOME: 'HOME', OPEN: 'OPEN' });

const G = 9.82;
const GROUP = { STATIC: 1, PRIZE: 2, CLAW: 4 };
// Wound right up, the cap of the claw hangs just under the carriage, so at the top it rocks fast about its own cap.
// The same swing opens out wide as the cable runs out. Timings are read off a filmed Taiwanese machine.
const CABLE = { k: 3200, c: 45, top: 0.018 };
const CARRIAGE_ACCEL = 8;
const WINCH_ACCEL = 5;
export const SWING = { drag: 0.6, rub: 4, reach: 0.08, stop: 1.6 }; // 1/s, how fast the swing dies down; Ns/m of the cap rubbing on the carriage while the cable is shorter than reach (m); Nm of the plate when the claw leans too far
export const FEED = { slack: 0.05, dig: 0.05 }; // seconds of slack cable that stop the drop, and the extra cable let out so the claw digs in
export const GRIP = { close: 1.2, rise: 0.3, full: 1.6, spread: 1.6, stop: 12, steady: 0.35, arm: 3.5, snap: 12, ease: 2.5 }; // Nm per arm, arm speed in rad/s
export const PLATE = { rate: 24, max: 8, torque: 1.5, release: 1, grip: 1.2, beyond: 0.6, longest: 0.45 }; // 1/s, rad/s and Nm of the knock, the part of the tilt at which the arms let go, Nm per arm until then
export const CORD = { turn: 0.03, drag: 0.015 }; // Nm per rad and per rad/s: the coiled cord holds the claw back from spinning on its cable
const UP = new CANNON.Vec3(0, 1, 0);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const toward = (v, target, step) => (v < target ? Math.min(target, v + step) : Math.max(target, v - step));

export function createTaiwanPhysics({ machine, rng = Math.random, onWin = () => {}, onEvent = () => {} }) {
  const CLAW = clawOf(machine), ROOM = roomOf(machine);
  const coil = CLAW.force;                          // Nm scale with the claw
  const heft = (CLAW.mass + 3 * CLAW.armMass) / 1.15; // newtons scale with its weight
  const world = new CANNON.World({ gravity: new CANNON.Vec3(0, -G, 0) });
  world.broadphase = new CANNON.SAPBroadphase(world);
  world.allowSleep = true;
  world.solver.iterations = 14;
  world.solver.tolerance = 0.0002;
  installCoulombFriction(world);
  installSphereBoxContact(world);

  const mats = Object.fromEntries(['felt', 'acrylic', 'plush', 'limp', 'claw'].map((n) => [n, new CANNON.Material(n)]));
  const pair = (a, b, friction, restitution, k = 2600) => world.addContactMaterial(new CANNON.ContactMaterial(mats[a], mats[b], {
    friction, restitution, contactEquationStiffness: k, contactEquationRelaxation: 6, frictionEquationStiffness: 1e6, frictionEquationRelaxation: 12,
  }));
  pair('felt', 'plush', 0.6, 0.12);
  pair('acrylic', 'plush', 0.22, 0.2);
  pair('plush', 'plush', 0.42, 0.12);
  pair('claw', 'plush', 0.5, 0, 4000);
  for (const [other, friction] of [['felt', 0.1], ['acrylic', 0.02], ['plush', 0.1], ['limp', 0.1], ['claw', 0.2]]) pair(other, 'limp', friction, 0); // a big plush sagging into the chute
  pair('claw', 'felt', 0.3, 0, 1e5);
  pair('claw', 'acrylic', 0.15, 0.05, 1e5);

  // --- cabinet -----------------------------------------------------------
  const { halfW, halfD, chute } = ROOM;
  function wall(mat, cx, cy, cz, hx, hy, hz) {
    const b = new CANNON.Body({ mass: 0, material: mats[mat], collisionFilterGroup: GROUP.STATIC, collisionFilterMask: GROUP.PRIZE | GROUP.CLAW });
    b.addShape(new CANNON.Box(new CANNON.Vec3(hx, hy, hz)));
    b.position.set(cx, cy, cz);
    world.addBody(b);
    return b;
  }
  const span = (a, b) => [(a + b) / 2, (b - a) / 2];
  const T = 0.2; // thick, so nothing tunnels
  {
    const [cx, hx] = span(chute.maxX, halfW);
    wall('felt', cx, -T, 0, hx, T, halfD);
    const [bx, bhx] = span(-halfW, chute.maxX);
    const [bz, bhz] = span(-halfD, chute.minZ);
    wall('felt', bx, -T, bz, bhx, T, bhz);
    if (machine.step) { const [sz, shz] = span(-halfD, machine.step.z); wall('felt', 0, machine.step.h - T, sz - T / 2, halfW + T, T, shz + T / 2); }
    wall('acrylic', halfW + T, 0.4, 0, T, 1, halfD + 2 * T);
    wall('acrylic', -halfW - T, 0.4, 0, T, 1, halfD + 2 * T);
    wall('acrylic', 0, 0.4, halfD + T, halfW + 2 * T, 1, T);
    wall('acrylic', 0, 0.4, -halfD - T, halfW + 2 * T, 1, T);
    const h = machine.wall / 2, t = chute.wall / 2;
    const [cz, hz] = span(chute.minZ, chute.maxZ);
    wall('acrylic', chute.maxX, h, cz, t, h, hz);
    wall('acrylic', bx, h, chute.minZ, bhx, h, t);
  }

  // --- prizes --------------------------------------------------------------
  let prizes = [];
  function addPrize(key, x, y, z, q) {
    const spec = PRIZES[key];
    const body = new CANNON.Body({
      mass: spec.mass, material: mats.plush, linearDamping: 0.08, angularDamping: 0.35,
      allowSleep: true, sleepSpeedLimit: 0.05, sleepTimeLimit: 0.35,
      collisionFilterGroup: GROUP.PRIZE, collisionFilterMask: GROUP.PRIZE | GROUP.STATIC | GROUP.CLAW,
    });
    for (const { r, p } of spec.spheres) {
      body.addShape(new CANNON.Sphere(r * spec.size), new CANNON.Vec3(...p.map((v, i) => (v - spec.com[i]) * spec.size)));
    }
    body.position.set(x, y, z);
    if (q) body.quaternion.set(...q);
    world.addBody(body);
    const prize = { spec, body, won: false, id: `${key}-${prizes.length}` };
    prizes.push(prize);
    return prize;
  }
  const randomQuat = () => {
    const q = new CANNON.Quaternion();
    q.setFromEuler((rng() - 0.5) * 1.4, rng() * Math.PI * 2, (rng() - 0.5) * 1.4);
    return [q.x, q.y, q.z, q.w];
  };

  function clearPrizes() {
    for (const p of prizes) world.removeBody(p.body);
    prizes = [];
  }

  // How deep a plush is inside another one, in metres. Two that start inside each other burst apart when something wakes them
  const DEEP = 0.01 * (machine.seats ? 1.7 : 1);
  const ballsOf = ({ body }) => body.shapes.map((shape, i) => {
    const v = body.quaternion.vmult(body.shapeOffsets[i]).vadd(body.position);
    return [v.x, v.y, v.z, shape.radius];
  });
  function clash(p, others = prizes) {
    let deepest = 0, mine = null;
    for (const o of others) {
      if (o === p || o.won || o.body.position.distanceTo(p.body.position) > o.body.boundingRadius + p.body.boundingRadius) continue;
      mine ??= ballsOf(p);
      for (const [x, y, z, a] of ballsOf(o)) for (const [u, v, w, b] of mine) deepest = Math.max(deepest, a + b - Math.hypot(x - u, y - v, z - w));
    }
    return deepest;
  }
  // The upper one of every pair that is stuck together
  const tangled = () => prizes.filter((p) => !p.won && clash(p, prizes.filter((o) => o.body.position.y < p.body.position.y || (o.body.position.y === p.body.position.y && o.id < p.id))) > DEEP);

  // Pour the stock in from above, heaped against the wall of the chute, then let it settle
  function stock(poses = null) {
    clearPrizes();
    clawAway(() => pour(poses));
  }
  // Nothing holds the claw up while the pile alone is being worked on, so it is kept out of the way and hung up again after
  function clawAway(work) {
    const claw = [head, ...arms.map((a) => a.body)];
    for (const b of claw) b.collisionFilterMask = 0;
    work();
    for (const b of claw) b.collisionFilterMask = GROUP.PRIZE | GROUP.STATIC;
    resetClaw();
  }
  function pour(poses) {
    if (poses?.length) {
      for (const [key, x, y, z, ...q] of poses) if (PRIZES[key]) addPrize(key, x, y, z, q);
      const stuck = tangled(); // a pile saved by an older version
      if (stuck.length) settle(stuck);
      return;
    }
    const keys = Object.entries(machine.stock).flatMap(([k, n]) => Array(n).fill(k));
    for (let i = keys.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [keys[i], keys[j]] = [keys[j], keys[i]]; }
    if (machine.seats) {
      const q = new CANNON.Quaternion(), lean = new CANNON.Quaternion(), wide = new CANNON.Quaternion();
      machine.seats.forEach(([x, z, turn, on = 0, toFront = 0, toLeft = 0], i) => {
        q.setFromAxisAngle(UP, turn + (rng() - 0.5) * (on ? 0.3 : 0.04));
        lean.setFromAxisAngle(new CANNON.Vec3(1, 0, 0), toFront).mult(wide.setFromAxisAngle(new CANNON.Vec3(0, 0, 1), toLeft), lean);
        lean.mult(q, q);
        const spec = PRIZES[keys[i]], foot = Math.min(...spec.spheres.map(({ r, p }) => p[1] - r)) - spec.com[1];
        const p = addPrize(keys[i], x, 0.004 - foot * spec.size, z, [q.x, q.y, q.z, q.w]);
        if (on) put(p, x, on, z); // one of the upper layer, let down onto the others
      });
      for (let i = 0; i < 4 / STEP && (i < 0.5 / STEP || prizes.some((p) => p.body.sleepState !== CANNON.Body.SLEEPING)); i++) world.step(STEP);
      settle(prizes);
      return;
    }
    const edge = chute.maxX + 0.06, h = machine.step?.h ?? 0;
    keys.forEach((key, i) => {
      const back = i % 4 === 3;
      const x = back ? -0.3 + rng() * 0.3 : edge + rng() * (0.3 - edge);
      const z = back ? -0.28 + rng() * (chute.minZ + 0.16) : -0.27 + rng() * 0.54;
      const p = addPrize(key, x, 0, z, randomQuat());
      put(p, x, h + (h ? 0.2 : 0.12) + Math.floor(i / 4) * 0.16, z);
    });
    for (let i = 0; i < 4 / STEP && (i < 1 / STEP || prizes.some((p) => p.body.sleepState !== CANNON.Body.SLEEPING)); i++) world.step(STEP);
    settle(prizes);
    if (frontLow()) tidy();
  }

  // Runs until the toys just put in lie still. The pile counts as settled once nothing falls or creeps for two rounds
  // running, with those toys awake: one still creeping, or only just balanced, could roll in later and count as won.
  function settle(fresh) {
    const lost = ({ x, y, z }) => y < 0.02 || y > machine.railY - 0.1 || Math.abs(x) > halfW || Math.abs(z) > halfD;
    const restless = ({ velocity: v, angularVelocity: w }) => v.length() > 0.04 || w.length() > 0.5;
    // Whatever tumbled into the chute, or was squeezed out past the glass, goes back on the pile. One the player has
    // worked up onto the wall stays where it is.
    const astray = (p, guard) => lost(p.body.position) || (fresh.includes(p) ? overEdge(p.body.position) || (guard > 2 && restless(p.body)) : inChute(p.body.position) && p.body.position.y < machine.wall);
    for (let guard = 0, calm = 0; guard < 12; guard++) {
      const stuck = tangled();
      const fallen = prizes.filter((p) => !p.won && (astray(p, guard) || stuck.includes(p)));
      calm = fallen.length || prizes.some((p) => restless(p.body)) ? 0 : calm + 1;
      if (calm > (machine.seats ? 2 : 1)) break; // the big ones balance on each other, so they are watched longer
      for (const p of fresh) p.body.wakeUp();
      for (const p of fallen) put(p, chute.maxX + 0.18 + rng() * 0.14, 0.42, -0.2 + rng() * 0.4);
      for (let i = 0; i < 1.5 / STEP; i++) world.step(STEP);
    }
    // One that will not stay put, or balances up where the claw hangs, is left out
    prizes = prizes.filter((p) => {
      const at = p.body.position, keep = !fresh.includes(p) || (!lost(at) && !overEdge(at) && at.y < machine.railY - 0.4);
      if (!keep) world.removeBody(p.body);
      return keep;
    });
    for (const p of prizes) p.body.sleep(); // at rest until the claw or a neighbour touches it
  }
  // Never into another plush: higher up instead, until it is clear
  function put(p, x, y, z) {
    p.body.position.set(x, y, z);
    for (let i = 0; i < 60 && clash(p) > 0; i++) p.body.position.y += 0.03;
    p.body.velocity.setZero(); p.body.angularVelocity.setZero(); p.body.wakeUp();
  }

  // Every throw goes to the back, so the front runs low. Staff then bring plush forward from the top of the heap,
  // but never one from behind the chute, where the player may have worked it up against the wall.
  const inFront = (p) => p.body.position.x > chute.maxX && p.body.position.z > 0.06;
  const spare = (p) => p.body.position.x > chute.maxX && p.body.position.z < -0.05;
  function frontLow() {
    const left = prizes.filter((p) => !p.won), front = left.filter(inFront).length;
    if (!left.some(spare) || left.some((p) => overEdge(p.body.position))) return false; // none to bring, or one is about to drop
    return machine.seats ? front === 0 : front < 0.6 * left.filter((p) => p.body.position.x > chute.maxX && !inFront(p)).length;
  }
  const atRest = () => prizes.every((p) => p.won || (p.body.velocity.length() < 0.04 && p.body.angularVelocity.length() < 0.5));
  function tidy() {
    clawAway(() => { for (let i = 0; i < 3 && frontLow(); i++) bringForward(i); });
  }
  function bringForward(round) {
    const left = prizes.filter((p) => !p.won), front = left.filter(inFront).length;
    const back = left.filter((p) => p.body.position.x > chute.maxX).length - front;
    const n = machine.seats ? 1 : Math.ceil((0.9 * back - front) / 1.9);
    const moved = left.filter(spare).sort((a, b) => b.body.position.y - a.body.position.y).slice(0, n);
    const seats = machine.seats?.filter(([x, z]) => x > chute.maxX && z > 0.06);
    moved.forEach((p, i) => {
      if (seats) { const [x, z] = seats[(round + 1) % seats.length]; put(p, x, 0.2, z); p.body.quaternion.set(0, 0, 0, 1); } else put(p, chute.maxX + 0.16 + rng() * 0.16, 0.32 + i * 0.13, 0.1 + rng() * 0.17);
    });
    for (let i = 0; i < 1 / STEP; i++) world.step(STEP);
    settle(moved);
  }
  const inChute = ({ x, z }) => x < chute.maxX && z > chute.minZ;
  // A big plush is longer than the opening is wide. A real one is soft: once it comes to rest across the top it sags,
  // squeezes to about three quarters of its size and slides in.
  function sag(dt) {
    for (const p of prizes) {
      if (!p.spec.scale || p.won) continue;
      const { position: at, velocity, force } = p.body;
      const over = inChute(at) && at.y < machine.wall + 0.22;
      p.across = !over ? 0 : p.across >= 0.3 || velocity.length() < 0.25 ? (p.across ?? 0) + dt : 0;
      const squeeze = clamp(1 - (p.across - 0.3), 0.74, 1);
      p.body.material = p.across >= 0.3 ? mats.limp : mats.plush;
      if (squeeze !== (p.squeeze ?? 1)) resize(p, squeeze);
      if (p.across < 0.3) continue;
      p.body.wakeUp();
      const pull = 0.4 * p.spec.mass * G / 0.1; // toward the middle of the opening
      force.x += pull * clamp((chute.minX + chute.maxX) / 2 - at.x, -0.1, 0.1);
      force.z += pull * clamp((chute.minZ + chute.maxZ) / 2 - at.z, -0.1, 0.1);
    }
  }
  function resize(p, squeeze) {
    p.squeeze = squeeze;
    p.spec.spheres.forEach(({ r, p: c }, i) => {
      const k = p.spec.size * squeeze;
      p.body.shapes[i].radius = r * k;
      p.body.shapes[i].updateBoundingSphereRadius();
      p.body.shapeOffsets[i].set(...c.map((v, n) => (v - p.spec.com[n]) * k));
    });
    p.body.updateBoundingRadius();
    p.body.aabbNeedsUpdate = true;
  }
  // Lying on top of the wall, ready to roll in
  const overEdge = ({ x, y, z }) => inChute({ x: x - (y > machine.wall ? 0.03 : 0), z: z + (y > machine.wall ? 0.03 : 0) });
  const exportPrizes = () => prizes.filter((p) => !p.won && p.body.position.y > 0).map((p) => {
    const { position: a, quaternion: q } = p.body;
    return [p.spec.key, a.x, a.y, a.z, q.x, q.y, q.z, q.w].map((v) => (typeof v === 'number' ? Math.round(v * 1e4) / 1e4 : v));
  });

  // --- claw ----------------------------------------------------------------
  const head = new CANNON.Body({ mass: CLAW.mass, material: mats.claw, allowSleep: false, linearDamping: 0, angularDamping: 0.3,
    collisionFilterGroup: GROUP.CLAW, collisionFilterMask: GROUP.PRIZE | GROUP.STATIC });
  head.addShape(new CANNON.Cylinder(CLAW.headRadius, CLAW.headRadius, CLAW.headHalf * 2, 10));
  world.addBody(head);
  let touched = false;
  const arms = CLAW.yaws.map((yaw) => {
    const body = new CANNON.Body({ mass: CLAW.armMass, material: mats.claw, allowSleep: false, linearDamping: 0.05, angularDamping: 0.05,
      collisionFilterGroup: GROUP.CLAW, collisionFilterMask: GROUP.PRIZE | GROUP.STATIC });
    for (const { a, b, half, wide } of CLAW.arm) {
      const dx = b[0] - a[0], dy = b[1] - a[1];
      const q = new CANNON.Quaternion().setFromAxisAngle(new CANNON.Vec3(0, 0, 1), Math.atan2(dx, -dy));
      body.addShape(new CANNON.Box(new CANNON.Vec3(half, Math.hypot(dx, dy) / 2, wide)), new CANNON.Vec3((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 0), q);
    }
    body.addEventListener('collide', (ev) => {
      if (!touched && phase === PHASE.DROP && ev.body.collisionFilterGroup === GROUP.PRIZE) { touched = true; onEvent('touch'); }
    });
    world.addBody(body);
    const hinge = new CANNON.HingeConstraint(head, body, {
      pivotA: new CANNON.Vec3(Math.cos(yaw) * CLAW.pinRadius, CLAW.pinY, -Math.sin(yaw) * CLAW.pinRadius),
      axisA: new CANNON.Vec3(Math.sin(yaw), 0, Math.cos(yaw)),
      pivotB: new CANNON.Vec3(0, 0, 0), axisB: new CANNON.Vec3(0, 0, 1), collideConnected: false,
    });
    hinge.enableMotor();
    world.addConstraint(hinge);
    return { body, hinge, yaw, inv: new CANNON.Quaternion().setFromAxisAngle(UP, yaw).inverse() };
  });
  // The plate acts on the claw through the solver, like the arm motors, so a hard knock stays stable
  const plate = new CANNON.Body({ mass: 0 });
  world.addBody(plate);
  const tilt = new CANNON.Constraint(plate, head, { collideConnected: true });
  for (const [x, z] of [[1, 0], [0, 1]]) {
    const motor = new CANNON.RotationalMotorEquation(plate, head, 0);
    motor.axisA.set(x, 0, z); motor.axisB.set(x, 0, z);
    tilt.equations.push(motor);
  }
  tilt.update = () => {};
  world.addConstraint(tilt);
  function drivePlate(wx, wz, nm) {
    tilt.equations.forEach((eq, i) => { eq.targetVelocity = -(i ? wz : wx); eq.maxForce = nm * STEP; eq.minForce = -nm * STEP; });
  }
  const pin = new CANNON.Vec3();
  // Rotation of an arm about its pin, away from straight: positive is open
  function armAngle(arm) {
    const rel = arm.inv.mult(head.quaternion.inverse()).mult(arm.body.quaternion);
    return 2 * Math.atan2(rel.z, rel.w);
  }

  let twist = 0;
  let phase = PHASE.AIM;
  let phaseTime = 0;
  let thrownAt = 0; // when the arms let go in this throw
  let entry = 0; // m, how far out beyond its carriage, seen from the chute, the claw came down on the pile
  let throwWay = THROW_WAY; // which way the plate knocks the claw this time
  let stick = { x: 0, z: 0 };
  const cart = { x: ROOM.home.x, z: ROOM.home.z, vx: 0, vz: 0 };
  let cable = CABLE.top;
  let winch = 0;       // m/s, positive lets cable out
  let tension = 0;
  let slack = 0;
  let fullGrip = false;
  let closing = false;
  let power = GRIP.close;
  let accumulator = 0;
  let time = 0;
  let topAt = 0;
  let shakes = 0;
  const maxCable = () => machine.railY - CLAW.attachY - CLAW.tipDrop - 0.012;

  function resetClaw() {
    cart.x = ROOM.home.x; cart.z = ROOM.home.z; cart.vx = cart.vz = 0;
    cable = CABLE.top; winch = 0; twist = 0;
    head.position.set(cart.x, machine.railY - cable - CLAW.attachY, cart.z);
    head.quaternion.set(0, 0, 0, 1);
    head.velocity.setZero(); head.angularVelocity.setZero();
    for (const arm of arms) {
      const q = new CANNON.Quaternion().setFromAxisAngle(UP, arm.yaw).mult(new CANNON.Quaternion().setFromAxisAngle(new CANNON.Vec3(0, 0, 1), CLAW.open));
      arm.body.quaternion.copy(q);
      arm.body.position.copy(head.position).vadd(arm.hinge.pivotA, arm.body.position);
      arm.body.velocity.setZero(); arm.body.angularVelocity.setZero();
    }
    closing = false;
    setPhase(PHASE.AIM);
  }
  const hung = (p) => !p.won && p.body.position.y > machine.wall + 0.1 && p.body.position.y < head.position.y && Math.abs(p.body.velocity.y) < 0.3
    && Math.hypot(p.body.position.x - head.position.x, p.body.position.z - head.position.z) < 0.16 && inChute(p.body.position);
  const caught = ({ won, body: { position: p } }) => !won && p.y > head.position.y - 0.42 && Math.hypot(p.x - head.position.x, p.z - head.position.z) < 0.24;
  function setPhase(p) { shakes = 0; phase = p; phaseTime = 0; onEvent('phase', p); }

  const attach = new CANNON.Vec3();
  const pull = new CANNON.Vec3();
  const rel = new CANNON.Vec3();
  const vel = new CANNON.Vec3();
  const axis = new CANNON.Vec3();
  const torque = new CANNON.Vec3();
  const wantUp = new CANNON.Vec3();

  function driveCarriage(dt) {
    let tx = 0, tz = 0;
    if (phase === PHASE.AIM) {
      tx = stick.x * machine.carriage;
      tz = stick.z * machine.carriage;
    } else if (phase === PHASE.HOME) {
      const dx = ROOM.home.x - cart.x, dz = ROOM.home.z - cart.z;
      const v = (d) => Math.sign(d) * Math.min(fullGrip ? 0.22 : 0.34, Math.sqrt(2 * 1.2 * Math.abs(d)));
      tx = v(dx); tz = v(dz);
    }
    const a = (phase === PHASE.HOME ? 1.6 : CARRIAGE_ACCEL) * dt;
    cart.vx = toward(cart.vx, tx, a);
    cart.vz = toward(cart.vz, tz, a);
    for (const [k, v, lo, hi] of [['x', 'vx', 'minX', 'maxX'], ['z', 'vz', 'minZ', 'maxZ']]) {
      cart[k] += cart[v] * dt;
      if (cart[k] < ROOM.reach[lo] || cart[k] > ROOM.reach[hi]) { cart[k] = clamp(cart[k], ROOM.reach[lo], ROOM.reach[hi]); cart[v] = 0; }
    }
  }

  function applyCable() {
    head.quaternion.vmult(rel.set(0, CLAW.attachY, 0), rel);
    head.position.vadd(rel, attach);
    pull.set(cart.x - attach.x, machine.railY - attach.y, cart.z - attach.z);
    const len = pull.length() || 1e-6;
    pull.scale(1 / len, pull);
    head.angularVelocity.cross(rel, vel);
    vel.vadd(head.velocity, vel);
    vel.x -= cart.vx; vel.z -= cart.vz;
    const rate = -vel.dot(pull) - winch; // how fast the cable is being stretched
    tension = Math.max(0, (CABLE.k * (len - cable) + CABLE.c * rate) * heft);
    if (len < cable) tension = 0;
    pull.scale(tension, pull);
    head.applyForce(pull, rel);
    const rub = SWING.rub * heft * Math.max(0, 1 - cable / SWING.reach);
    if (rub) head.applyForce(pull.set(-rub * vel.x, 0, -rub * vel.z), rel);
    head.force.x -= SWING.drag * CLAW.mass * (head.velocity.x - cart.vx);
    head.force.z -= SWING.drag * CLAW.mass * (head.velocity.z - cart.vz);
  }

  // The coiled wire keeps the claw from spinning round; the plate limits how far it can lean and knocks it over at the top
  function applyPlate() {
    const q = head.quaternion;
    const yaw = Math.atan2(2 * (q.w * q.y + q.x * q.z), 1 - 2 * (q.y * q.y + q.x * q.x));
    twist += yaw - twist - Math.round((yaw - twist) / (2 * Math.PI)) * 2 * Math.PI; // counts whole turns, so the cord always unwinds the short way back
    head.torque.y -= (CORD.turn * twist + CORD.drag * head.angularVelocity.y) * CLAW.cord;
    q.vmult(UP, axis);
    const lean = Math.acos(clamp(axis.y, -1, 1));
    if (phase === PHASE.THROW && !fullGrip && !(thrownAt && machine.seats && time - thrownAt > 0.2)) { // the long claw then hangs free, so it does not pin a big plush to the glass
      // pushing on past the point of release, so the claw is still speeding along when it lets go
      const lean = closing ? Math.min(1.35, machine.throwTilt + PLATE.beyond) : machine.throwTilt, tilt = Math.sin(lean);
      wantUp.set(-tilt * throwWay.x, Math.cos(lean), -tilt * throwWay.z);
      axis.cross(wantUp, torque);
      const f = Math.min(PLATE.rate, PLATE.max / (torque.length() || 1));
      drivePlate(torque.x * f, torque.z * f, PLATE.torque * coil * CLAW.knock);
    } else if (lean > machine.maxSwing && cable < 0.12) {
      axis.cross(UP, torque);
      torque.scale((12 * (lean - machine.maxSwing)) / (torque.length() || 1), torque);
      drivePlate(torque.x, torque.z, SWING.stop * coil);
    } else if (fullGrip && (phase === PHASE.HOME || phase === PHASE.OPEN)) {
      axis.cross(UP, torque); // carried up against the plate, so it does not sway over the chute
      torque.scale(8, torque);
      drivePlate(torque.x, torque.z, SWING.stop * coil);
    } else drivePlate(0, 0, tension < 3 * heft && (phase === PHASE.DROP || phase === PHASE.CLOSE) ? GRIP.steady * coil * CLAW.steady : 0); // standing on the pile it does not simply topple
  }

  function driveArms() {
    const snap = fullGrip && phase === PHASE.OPEN && !shakes ? GRIP.ease : GRIP.snap; // a guaranteed prize is let down, not flung over the wall
    for (const arm of arms) {
      const angle = armAngle(arm);
      const target = closing ? CLAW.closed : CLAW.open;
      const gap = target - angle;
      // Metal stops: an arm cannot be bent past fully open or fully closed
      const past = angle > CLAW.open + 0.03 ? angle - CLAW.open : angle < CLAW.closed - 0.03 ? angle - CLAW.closed : 0;
      arm.hinge.setMotorSpeed(past ? clamp(past * 60, -12, 12) : clamp(-gap * 40, closing ? -GRIP.arm : -snap, closing ? GRIP.arm : snap));
      arm.hinge.setMotorMaxForce((past ? GRIP.stop : closing ? power : GRIP.spread) * coil * STEP); // the solver takes an impulse per step
    }
  }

  // The plate hangs tilted, so a claw that went straight down is knocked away from the chute. One that swung out and went in at
  // an angle is pulled back toward the chute by its cable, meets the plate on the other side and is knocked that way instead.
  // It goes by the angle in, which the player controls, not by how the claw is swinging when it comes up: snagging on the
  // neighbours sets a straight one swinging just as hard.
  function plateSide() {
    return entry > machine.catch ? { x: -THROW_WAY.x, z: -THROW_WAY.z } : THROW_WAY;
  }

  function advance(dt) {
    phaseTime += dt;
    let want = 0;
    if (phase === PHASE.DROP) {
      want = machine.drop;
      slack = tension < 1.6 * heft && phaseTime > 0.15 ? slack + dt : 0;
      if (!slack) entry = (head.position.x - cart.x) * THROW_WAY.x + (head.position.z - cart.z) * THROW_WAY.z;
      if (cable >= maxCable() || slack > FEED.slack) { cable = Math.min(maxCable(), cable + FEED.dig); winch = 0; want = 0; setPhase(PHASE.CLOSE); onEvent('landed'); }
    } else if (phase === PHASE.CLOSE) {
      if (phaseTime > 0.12 && !closing) { closing = true; power = fullGrip ? GRIP.full : GRIP.close; onEvent('close'); }
      if (phaseTime > 0.8) setPhase(PHASE.RISE);
    } else if (phase === PHASE.RISE) {
      want = -machine.rise * (fullGrip ? 0.55 : 1); // a guaranteed prize is carried gently
      if (!fullGrip && phaseTime > 0.25) power = GRIP.rise;
      if (cable <= CABLE.top + 0.002) { cable = CABLE.top; winch = 0; want = 0; topAt = time; throwWay = plateSide(); thrownAt = 0; setPhase(PHASE.THROW); onEvent('top'); }
    } else if (phase === PHASE.THROW) {
      // The arms let go once the knock is well under way, so the prize leaves with its speed
      if (!fullGrip && closing) {
        power = PLATE.grip;
        head.quaternion.vmult(UP, axis);
        if (-(axis.x * throwWay.x + axis.z * throwWay.z) > Math.sin(machine.throwTilt) * PLATE.release * CLAW.letgo || phaseTime > PLATE.longest) { closing = false; thrownAt = time; onEvent('letgo'); }
      }
      // nor does it set off home with one still caught in its arms, to be given away over the chute
      if (phaseTime > (fullGrip ? 0.35 : 0.8) && (fullGrip || !machine.seats || phaseTime > 2.2 || !prizes.some(caught))) setPhase(PHASE.HOME);
    } else if (phase === PHASE.HOME) {
      if (Math.hypot(cart.x - ROOM.home.x, cart.z - ROOM.home.z) < 0.004 && phaseTime > 0.2) setPhase(PHASE.OPEN);
    } else if (phase === PHASE.OPEN) {
      if (!shakes && phaseTime > (fullGrip ? 0.9 : 0.05)) closing = false;
      // A toy can stay draped over the open arms: the claw snaps shut and open again to shake it off
      if (shakes && phaseTime > 0.3) closing = false;
      if (phaseTime > (shakes ? 0.9 : fullGrip ? 1.7 : 0.4)) {
        if (shakes < 5 && prizes.some(hung)) { shakes++; closing = true; power = GRIP.close; phaseTime = 0; }
        else setPhase(PHASE.AIM);
      }
    }
    if (phase === PHASE.RISE && cable - CABLE.top < (winch * winch) / (2 * WINCH_ACCEL * 3)) want = -0.12;
    winch = phase === PHASE.DROP || phase === PHASE.RISE ? toward(winch, want, WINCH_ACCEL * (phase === PHASE.RISE && want > winch ? 3 : 1) * dt) : 0;
    cable = clamp(cable + winch * dt, CABLE.top, maxCable());
  }

  function tick(dt) {
    time += dt;
    driveCarriage(dt);
    advance(dt);
    applyCable();
    applyPlate();
    driveArms();
    sag(dt);
    world.step(dt);
    for (const p of prizes) {
      const { position } = p.body;
      if (!p.won && position.y < -0.03 && inChute(position)) { p.won = true; onWin(p); }
      if (position.y < -chute.pit || Math.abs(position.x) > 1 || Math.abs(position.z) > 1) p.gone = true;
    }
    if (prizes.some((p) => p.gone)) {
      for (const p of prizes) if (p.gone) world.removeBody(p.body);
      prizes = prizes.filter((p) => !p.gone);
    }
  }

  function step(dt) {
    accumulator = Math.min(accumulator + dt, 0.1);
    while (accumulator >= STEP) { tick(STEP); accumulator -= STEP; }
  }

  // Everything resting near the claw must be awake to feel it
  function wake() { for (const p of prizes) if (Math.hypot(p.body.position.x - cart.x, p.body.position.z - cart.z) < 0.3) p.body.wakeUp(); }

  resetClaw();
  return {
    step, tick, stock, exportPrizes, resetClaw, frontLow, atRest, tidy,
    setStick(x, z) { const n = Math.hypot(x, z); const f = n > 1 ? 1 / n : 1; stick = { x: x * f, z: z * f }; },
    drop({ full = false } = {}) {
      if (phase !== PHASE.AIM) return false;
      fullGrip = full; touched = false; slack = 0; winch = 0; wake();
      setPhase(PHASE.DROP);
      return true;
    },
    getPhase: () => phase,
    getPrizes: () => prizes,
    getClaw: () => ({ head, arms: arms.map((a) => a.body), cart, cable, tension, railY: machine.railY, angles: arms.map(armAngle), entry }),
    swing: () => ({ x: head.position.x - cart.x, z: head.position.z - cart.z }),
    isBusy: () => phase !== PHASE.AIM,
    pin,
  };
}
