import { hintMoves } from '../src/hint.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as CANNON from 'cannon-es';
import { CABINET, CLAW_GEOM, PRIZE_CATALOG, STATES, TUNING_DEFAULTS, TUNING_PRESETS } from '../src/config.js';
import { installCoulombFriction, installSphereBoxContact } from '../src/coulombSolver.js';
import { MACHINES, getMachine } from '../src/machines.js';
import { getPlushShape } from '../src/plushShapes.js';
import { createStateMachine } from '../src/stateMachine.js';
import { COLLISION_GROUPS, GRIP, createPhysicsWorld, machineHoldTime, machineHoldTorque } from '../src/physics.js';

function stepMany(sim, steps, dt = 1 / 120) {
  for (let i = 0; i < steps; i++) {
    sim.step(dt);
  }
}

// Every play gets the same nominal holding power
const steadyPower = () => 0.5;

const isClaw = (b) => [COLLISION_GROUPS.CLAW_HEAD, COLLISION_GROUPS.CLAW_PRONG].includes(b.collisionFilterGroup);

/** Nothing but the prong hinges may touch the claw: no constraint may join it to a prize. */
function assertNoWelding(sim, context = '') {
  const hinges = new Set(sim.getClawBodies().hinges);
  const clawConstraints = sim.world.constraints.filter((c) => isClaw(c.bodyA) || isClaw(c.bodyB));
  assert.equal(clawConstraints.length, hinges.size, `Only the prong hinges may act on the claw ${context}`);
  for (const c of clawConstraints) assert.ok(hinges.has(c) && isClaw(c.bodyA) && isClaw(c.bodyB), `Claw is welded to something ${context}`);
}

/** Drops on the prize's centre of mass (plus an offset), grabs, lifts, and carries it to the chute. */
function playOnce(sim, prize, { dx = 0, dz = 0, onStep = () => {} } = {}) {
  const { body } = prize;
  const run = (n, until = () => false) => {
    for (let i = 0; i < n; i++) {
      const res = sim.step(1 / 120);
      onStep(res);
      if (until(res)) return true;
    }
    return false;
  };
  const target = { x: body.position.x + dx, z: body.position.z + dz };
  sim.setGantryTarget(target.x, target.z);
  run(180);
  const startY = body.position.y;
  sim.setClawState(STATES.DROPPING);
  assert.ok(run(600, (r) => r.dropComplete), 'Claw should complete its drop');
  sim.setClawState(STATES.GRABBING);
  run(96);
  sim.setClawState(STATES.LIFTING);
  assert.ok(run(700, (r) => r.liftComplete), 'Claw should complete its lift');
  const topLift = body.position.y - startY;
  sim.setClawState(STATES.RETURNING);
  const home = CABINET.gantry;
  const dist = Math.hypot(home.homeX - target.x, home.homeZ - target.z);
  const steps = Math.ceil((dist / home.returnSpeed) * 120);
  let carried = 0;
  for (let i = 1; i <= steps; i++) {
    const k = i / steps;
    sim.setGantryTarget(target.x + (home.homeX - target.x) * k, target.z + (home.homeZ - target.z) * k);
    run(1);
    if (!prize.won && body.position.y - startY > topLift - 0.25) carried += 1 / 120;
  }
  const heldToEnd = body.position.y - startY > topLift - 0.25;
  sim.setClawState(STATES.RELEASING);
  run(240);
  sim.setClawState(STATES.IDLE);
  return { topLift, carried, heldToEnd, won: prize.won };
}

// --- Friction ---

function frictionWorld(mu) {
  const world = new CANNON.World({ gravity: new CANNON.Vec3(0, -9.82, 0) });
  world.solver.iterations = 24;
  installCoulombFriction(world);
  const a = new CANNON.Material('a');
  const b = new CANNON.Material('b');
  world.addContactMaterial(new CANNON.ContactMaterial(a, b, { friction: mu, restitution: 0 }));
  return { world, a, b };
}

// The big prizes hang about 0.45 m above where they lay when the claw is at the top: well over the 0.18 m lip
const MIN_TOP_LIFT = 0.4;

test('friction holds a pinched box only when the squeeze is hard enough (2 * mu * N >= m * g)', () => {
  const m = 0.68;
  const mu = 0.42;
  const threshold = (m * 9.82) / (2 * mu);
  const fallIn1s = (N) => {
    const { world, a, b } = frictionWorld(mu);
    const box = new CANNON.Body({ mass: m, material: b, shape: new CANNON.Box(new CANNON.Vec3(0.1, 0.1, 0.1)) });
    world.addBody(box);
    const plates = [-1, 1].map((side) => {
      const p = new CANNON.Body({
        mass: 0.32,
        material: a,
        shape: new CANNON.Box(new CANNON.Vec3(0.02, 0.15, 0.15)),
        linearFactor: new CANNON.Vec3(1, 0, 0),
        fixedRotation: true,
      });
      p.position.x = side * 0.12;
      world.addBody(p);
      return { p, side };
    });
    for (let i = 0; i < 120; i++) {
      // The plates run on rails: cancel their weight, since cannon-es counts it even on a locked axis
      for (const { p, side } of plates) p.force.vadd(new CANNON.Vec3(-side * N, p.mass * 9.82, 0), p.force);
      world.step(1 / 120);
    }
    return -box.position.y;
  };
  assert.ok(fallIn1s(threshold * 1.25) < 0.03, 'A firm squeeze must hold (solver creep of 1-2 cm at most)');
  for (const share of [0.25, 0.5]) {
    const expected = 0.5 * 9.82 * (1 - share); // net acceleration g - 2 mu N / m for one second
    const got = fallIn1s(threshold * share);
    // The box leaves the 0.15 m plates part-way, so it can only fall further than the pure sliding distance
    assert.ok(got > expected * 0.9, `Squeeze of ${share} x threshold must slip about ${expected.toFixed(2)} m, got ${got.toFixed(2)}`);
  }
});

test('a sliding box stops after v^2 / (2 mu g) in any direction', () => {
  for (const mu of [0.2, 0.5]) {
    for (const angle of [0, Math.PI / 4]) {
      const { world, a, b } = frictionWorld(mu);
      const floor = new CANNON.Body({ mass: 0, material: a, shape: new CANNON.Box(new CANNON.Vec3(5, 0.5, 5)) });
      floor.position.y = -0.5;
      world.addBody(floor);
      const box = new CANNON.Body({ mass: 0.7, material: b, shape: new CANNON.Box(new CANNON.Vec3(0.15, 0.05, 0.15)) });
      box.position.y = 0.05;
      box.linearDamping = 0;
      world.addBody(box);
      for (let i = 0; i < 30; i++) world.step(1 / 120);
      const from = box.position.clone();
      box.velocity.set(1.5 * Math.cos(angle), 0, 1.5 * Math.sin(angle));
      for (let i = 0; i < 240; i++) world.step(1 / 120);
      const expected = 1.5 ** 2 / (2 * mu * 9.82);
      const got = Math.hypot(box.position.x - from.x, box.position.z - from.z);
      assert.ok(Math.abs(got - expected) < expected * 0.15, `mu ${mu}: expected ${expected.toFixed(3)} m, slid ${got.toFixed(3)} m`);
    }
  }
});

test('without friction the solver gives exactly the same motion as the stock cannon-es solver', () => {
  const run = (coulomb) => {
    const world = new CANNON.World({ gravity: new CANNON.Vec3(0, -9.82, 0) });
    world.defaultContactMaterial.friction = 0;
    world.solver.iterations = 24;
    world.solver.tolerance = 0.0005;
    if (coulomb) installCoulombFriction(world);
    const floor = new CANNON.Body({ mass: 0, shape: new CANNON.Box(new CANNON.Vec3(5, 0.5, 5)) });
    floor.position.y = -0.5;
    world.addBody(floor);
    const bodies = [];
    for (let i = 0; i < 4; i++) {
      const b = new CANNON.Body({ mass: 1 + i, shape: i % 2 ? new CANNON.Box(new CANNON.Vec3(0.2, 0.1, 0.3)) : new CANNON.Sphere(0.2) });
      b.position.set(i * 0.11, 0.4 + i * 0.35, i * 0.07);
      world.addBody(b);
      bodies.push(b);
    }
    const hinge = new CANNON.HingeConstraint(bodies[0], bodies[1], {
      pivotA: new CANNON.Vec3(0, 0.2, 0),
      pivotB: new CANNON.Vec3(0, -0.2, 0),
      axisA: new CANNON.Vec3(0, 0, 1),
      axisB: new CANNON.Vec3(0, 0, 1),
    });
    hinge.enableMotor();
    hinge.setMotorSpeed(1);
    hinge.setMotorMaxForce(0.01);
    world.addConstraint(hinge);
    for (let i = 0; i < 180; i++) world.step(1 / 120);
    return bodies.flatMap((b) => [...b.position.toArray(), ...b.quaternion.toArray()]);
  };
  const stock = run(false);
  const ours = run(true);
  stock.forEach((v, i) => assert.ok(Math.abs(v - ours[i]) < 1e-6, `Component ${i} differs: ${v} vs ${ours[i]}`));
});

test('friction rows whose contact was disabled after the narrowphase produce no force', () => {
  const { world, a, b } = frictionWorld(0.9);
  const floor = new CANNON.Body({ mass: 0, material: a, shape: new CANNON.Box(new CANNON.Vec3(5, 0.5, 5)) });
  floor.position.y = -0.5;
  world.addBody(floor);
  const box = new CANNON.Body({ mass: 1, material: b, shape: new CANNON.Sphere(0.1), linearDamping: 0 });
  box.position.y = 0.099;
  box.velocity.set(1, 0, 0);
  world.addBody(box);
  const addEquation = world.solver.addEquation.bind(world.solver);
  world.solver.addEquation = (eq) => {
    if (eq instanceof CANNON.ContactEquation) return;
    addEquation(eq);
  };
  world.step(1 / 120);
  assert.ok(world.frictionEquations.length > 0, 'Setup must produce friction rows');
  assert.ok(Math.abs(box.velocity.x - 1) < 1e-9, `No normal force must mean no friction, vx=${box.velocity.x}`);
});

// --- Cabinet and claw ---

test('the mixed machine spawns distinct prize types with valid physics properties', () => {
  const sim = createPhysicsWorld();
  const prizes = sim.getPrizes();
  assert.ok(prizes.length >= 5, `Expected a varied pile, got ${prizes.length}`);
  assert.equal(new Set(prizes.map((p) => p.spec.id)).size, prizes.length);

  const types = new Set(prizes.map((p) => p.spec.type));
  assert.ok(types.has('box'), 'Must include figure box prizes');
  assert.ok(types.has('plushie'), 'Must include multi-sphere plushie prizes');
  assert.ok(types.has('capsule'), 'Must include capsule sphere prizes');

  // Verify plushies are multi-sphere compound bodies
  const plushie = prizes.find((p) => p.spec.type === 'plushie');
  assert.ok(plushie.body.shapes.length >= 3, 'Plushie must be a multi-sphere compound body (body + head + ears)');

  // Verify boxes have off-center mass (non-zero shape offset or ballast sub-shape)
  const box = prizes.find((p) => p.spec.type === 'box');
  assert.ok(box.body.shapes.length >= 2, 'Figure box must have off-center mass ballast shape');

  // Verify capsule has lower friction than plushie
  const capsule = prizes.find((p) => p.spec.type === 'capsule');
  assert.ok(capsule.spec.friction < plushie.spec.friction, 'Capsule must have lower friction than plushie');

});

test('every prize in the catalog can be won on some machine', () => {
  const offered = new Set(MACHINES.flatMap((m) => m.catalog.map((p) => p.id)));
  for (const p of PRIZE_CATALOG) assert.ok(offered.has(p.id), `${p.id} is on no machine`);
});

test('prizes settle stably on playfield floor without falling into chute or exploding', () => {
  let wonCount = 0;
  const sim = createPhysicsWorld({ onPrizeWon: () => { wonCount++; } });

  // Simulate 3 seconds of settling
  stepMany(sim, 360, 1 / 120);

  assert.equal(wonCount, 0, 'No prizes should fall into the chute just from initial spawn');
  for (const p of sim.getPrizes()) {
    const { x, y, z } = p.body.position;
    assert.ok(Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(z), `${p.spec.id} has non-finite position`);
    assert.ok(y >= -0.05 && y <= 1.2, `${p.spec.id} settled at unexpected Y=${y}`);
    assert.ok(Math.abs(x) <= CABINET.halfW, `${p.spec.id} escaped X bounds: ${x}`);
    assert.ok(Math.abs(z) <= CABINET.halfD, `${p.spec.id} escaped Z bounds: ${z}`);
  }
});

test('hinged default 3-prong claw uses HingeConstraints (no magnetic snapping/welding) and opens/closes smoothly', () => {
  const sim = createPhysicsWorld();
  const claw = sim.getClawBodies();

  assert.ok(claw.head, 'Claw head body exists');
  assert.equal(sim.getProngCount(), 3, 'Default claw should be 3-prong');
  assert.equal(claw.prongs.length, 3, '3 dynamic prong bodies by default');
  assert.equal(claw.hinges.length, 3, 'Exactly 3 HingeConstraints for default 3-prong claw');
  for (const p of claw.prongs) {
    assert.ok(p.mass > 0, 'Every prong must be a dynamic body');
  }

  // Open prongs wide
  sim.setClawDesiredOpen(true);
  stepMany(sim, 120, 1 / 120);
  const openAngles = sim.getProngAngles();
  for (let i = 0; i < 3; i++) {
    assert.ok(openAngles.angles[i] > 0.25, `Prong[${i}] should open outward, got ${openAngles.angles[i]}`);
  }

  // Close prongs
  sim.setClawDesiredOpen(false);
  stepMany(sim, 140, 1 / 120);
  const closedAngles = sim.getProngAngles();
  for (let i = 0; i < 3; i++) {
    assert.ok(
      closedAngles.angles[i] < openAngles.angles[i] - 0.2,
      `Prong[${i}] should close inward: open=${openAngles.angles[i]} closed=${closedAngles.angles[i]}`
    );
  }
});

test('grip strength slider sets how long the prize is held after the top of the lift', () => {
  const trial = (gripStrength) => {
    const sim = createPhysicsWorld({ machine: getMachine('kuma'), rng: steadyPower });
    sim.setTuning({ ...TUNING_PRESETS.standard, gripStrength });
    stepMany(sim, 180);
    const result = playOnce(sim, sim.getPrizes()[0]);
    assertNoWelding(sim, `at grip ${gripStrength}`);
    return result;
  };
  const weak = trial(0.05);
  const strong = trial(1.0);
  assert.ok(weak.topLift > MIN_TOP_LIFT && strong.topLift > MIN_TOP_LIFT, `Both must lift: ${weak.topLift.toFixed(2)} / ${strong.topLift.toFixed(2)}`);
  assert.ok(strong.heldToEnd || strong.won, 'Full holding power must carry the prize all the way');
  assert.ok(!weak.heldToEnd && weak.carried < strong.carried - 0.4, `Weak hold must slip in transit: ${weak.carried.toFixed(2)}s vs ${strong.carried.toFixed(2)}s`);
});

test('the Lift grip setting changes only the squeeze on the way up, and only once it is moved', () => {
  const sim = createPhysicsWorld({ machine: getMachine('shiba') });
  assert.equal(sim.getTuning().liftGrip, TUNING_DEFAULTS.liftGrip);
  for (const preset of Object.values(TUNING_PRESETS)) assert.equal(preset.liftGrip, TUNING_DEFAULTS.liftGrip);
  const squeeze = (liftGrip) => {
    const s = createPhysicsWorld({ machine: getMachine('shiba') });
    if (liftGrip) s.setTuning({ liftGrip });
    s.setClawState(STATES.DROPPING);
    for (let i = 0; i < 600 && !s.step(1 / 120).dropComplete; i++);
    s.setClawState(STATES.GRABBING);
    s.step(1 / 120);
    const grab = s.getActiveTorqueNm();
    s.setClawState(STATES.LIFTING);
    let lift = null;
    for (let i = 0; i < 600; i++) {
      s.step(1 / 120);
      if (s.getGripPhase() !== 'LIFT') break;
      lift = s.getActiveTorqueNm();
    }
    return [grab, lift];
  };
  const [grab, lift] = squeeze();
  const [looseGrab, loose] = squeeze(3.4);
  assert.equal(looseGrab, grab);
  assert.ok(Math.abs(lift - TUNING_DEFAULTS.liftGrip) < 0.01 && Math.abs(loose - 3.4) < 0.01, `${lift} / ${loose}`);
});

test('claw friction is the same on every difficulty and every plush', () => {
  const values = new Set(Object.values(TUNING_PRESETS).map((p) => p.clawFriction));
  assert.equal(values.size, 1, 'Difficulty must not change friction');
  const sim = createPhysicsWorld({ machine: getMachine('neko') });
  const tips = (name) =>
    sim.world.contactmaterials.find((c) => c.materials.some((m) => m.name === 'claw') && c.materials.some((m) => m.name === name)).friction;
  assert.equal(tips('golden'), tips('plush'));
});

test('claw friction slider changes the contact friction of the tips', () => {
  const sim = createPhysicsWorld({ catalog: [] });
  const tipFriction = () =>
    sim.world.contactmaterials.find((c) => c.materials.some((m) => m.name === 'claw') && c.materials.some((m) => m.name === 'plush')).friction;
  sim.setTuning({ clawFriction: 0.2 });
  const slick = tipFriction();
  sim.setTuning({ clawFriction: 1.0 });
  assert.ok(tipFriction() > slick * 4);
  // Friction is a property of the surfaces: it must not change with the phase of the play
  const before = tipFriction();
  sim.setClawState(STATES.LIFTING);
  stepMany(sim, 400);
  sim.setClawState(STATES.RETURNING);
  stepMany(sim, 60);
  assert.equal(tipFriction(), before);
});

test('dropDepth slider controls how low the claw descends', () => {
  const measureDropY = (dropDepth) => {
    const sim = createPhysicsWorld({ catalog: [] });
    sim.setTuning({ ...TUNING_DEFAULTS, dropDepth });
    // An empty playfield, well clear of the walls
    sim.setGantryTarget(0.3, 0);
    sim.setClawState(STATES.IDLE);
    stepMany(sim, 120, 1 / 120);

    sim.setClawState(STATES.DROPPING);
    for (let i = 0; i < 400; i++) {
      const res = sim.step(1 / 120);
      if (res.dropComplete) break;
    }
    return sim.getClawBodies().head.position.y;
  };

  const shallowY = measureDropY(0.1);
  const deepY = measureDropY(0.95);
  assert.ok(shallowY > deepY + 0.15, `Shallow drop (${shallowY.toFixed(3)}) should stop higher than deep drop (${deepY.toFixed(3)})`);
});

test('dropping a prize into the front-left recessed chute triggers onPrizeWon and removes prize from playfield', () => {
  const won = [];
  const sim = createPhysicsWorld({ onPrizeWon: (spec) => won.push(spec) });
  stepMany(sim, 60, 1 / 120);

  // Place a prize directly above the drop chute and let gravity drop it in
  const target = sim.getPrizes()[0];
  target.body.position.set(CABINET.chute.centerX, 0.65, CABINET.chute.centerZ);
  target.body.velocity.set(0, 0, 0);
  target.body.angularVelocity.set(0, 0, 0);
  target.body.wakeUp();

  stepMany(sim, 240, 1 / 120);

  assert.equal(won.length, 1, 'Prize falling into chute must trigger onPrizeWon exactly once');
  assert.equal(won[0].id, target.spec.id);
  assert.equal(sim.getPrizes().some((p) => p.spec.id === target.spec.id), false, 'Won prize should be removed after win');
});

test('prize positions persist between turns until resetPrizes (Staff Reset) is called', () => {
  const sim = createPhysicsWorld();
  stepMany(sim, 180, 1 / 120);

  const box = sim.getPrizes().find((p) => p.spec.id === 'box-mecha');
  // Simulate micro-progress: nudge the box closer to the chute
  box.body.position.x -= 0.25;
  box.body.wakeUp();
  stepMany(sim, 120, 1 / 120);
  const nudgedX = box.body.position.x;

  // Complete a dummy cycle back to IDLE
  sim.setClawState(STATES.RELEASING);
  stepMany(sim, 60, 1 / 120);
  sim.setClawState(STATES.IDLE);
  stepMany(sim, 60, 1 / 120);

  assert.ok(Math.abs(box.body.position.x - nudgedX) < 0.05, 'Prize micro-progress must persist across turns');

  // Now call Staff Reset
  sim.resetPrizes();
  const resetBox = sim.getPrizes().find((p) => p.spec.id === 'box-mecha');
  const mechaSpec = getMachine('mix').catalog.find((p) => p.id === 'box-mecha');
  assert.ok(Math.abs(resetBox.body.position.x - mechaSpec.spawn[0]) < 0.05, 'Staff Reset must restore prize spawn positions');
});

test('every preset grabs and lifts with the same strong power, then holding power drops at the top (Generous > Standard > Brutal)', () => {
  // Fixed hold values, so that tuning a machine does not change this test. The real ones are checked for order below.
  const machine = { ...getMachine('kuma'), grip: GRIP.carryTorque, hold: 0.8, holdTime: 0.5 };
  const run = (preset) => {
    const sim = createPhysicsWorld({ machine, rng: steadyPower });
    sim.setTuning(TUNING_PRESETS[preset]);
    stepMany(sim, 180);
    const torque = { GRAB: [], LIFT: [], TOP: [], TRANSIT: [] };
    const order = [];
    const result = playOnce(sim, sim.getPrizes()[0], {
      onStep: () => {
        const phase = sim.getGripPhase();
        if (order.at(-1) !== phase) order.push(phase);
        torque[phase]?.push(sim.getActiveTorqueNm());
      },
    });
    return { ...result, torque, order };
  };
  const r = { generous: run('generous'), standard: run('standard'), brutal: run('brutal') };
  for (const [name, x] of Object.entries(r)) {
    assert.deepEqual(x.order, ['OPEN', 'GRAB', 'LIFT', 'TOP', 'TRANSIT', 'OPEN'], `${name} phase order`);
    assert.ok(x.topLift > MIN_TOP_LIFT, `${name} must lift the prize visibly, got ${x.topLift.toFixed(2)}`);
    assert.ok(x.torque.GRAB.every((t) => t === GRIP.grabTorque), `${name} must grab at full power`);
    // The lift eases to the carrying power, the same for every preset, so that a heavy end can sag
    assert.ok(x.torque.LIFT.every((t, i, a) => t >= GRIP.carryTorque && (i === 0 || t <= a[i - 1])), `${name} must lift at carrying power or more`);
    assert.equal(x.torque.LIFT.at(-1), GRIP.carryTorque);
    assert.equal(x.torque.TOP[0], GRIP.carryTorque, `${name} keeps its carrying power on arrival at the top`);
    const hold = machineHoldTorque(TUNING_PRESETS[name].gripStrength, machine.hold);
    const time = machineHoldTime(TUNING_PRESETS[name].gripStrength, machine.holdTime);
    assert.ok(x.torque.TOP.at(-1) < GRIP.carryTorque - 0.3, `${name} must be losing power when leaving the top`);
    // The power has run down in time, then medium / weak flutter around the holding power, never back to full
    const rest = x.torque.TRANSIT.slice(Math.ceil(time * 120));
    const hi = Math.max(...rest);
    const lo = Math.min(...rest);
    assert.ok(hi > lo * 1.5 && hi < GRIP.carryTorque && lo < hold && hi > hold, `${name} transit power must flutter: ${lo.toFixed(2)}..${hi.toFixed(2)}`);
  }
  const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
  assert.ok(mean(r.generous.torque.TRANSIT) > mean(r.standard.torque.TRANSIT) * 1.2);
  assert.ok(mean(r.standard.torque.TRANSIT) > mean(r.brutal.torque.TRANSIT) * 1.3);
  assert.ok(r.generous.carried > r.standard.carried && r.standard.carried >= r.brutal.carried - 0.05,
    `Carry time must follow the presets: ${r.generous.carried.toFixed(2)} / ${r.standard.carried.toFixed(2)} / ${r.brutal.carried.toFixed(2)}`);
});

test('the grip never rises from an easier machine to a harder one, on any difficulty', () => {
  const ladder = ['kaeru', 'shiba', 'donut', 'kinoko', 'mix', 'tsuki', 'onigiri', 'kotatsu', 'usagi', 'ei', 'maimai', 'kuma', 'kirin', 'tako', 'ebi', 'penguin', 'daruma', 'unagi', 'neko'].map(getMachine);
  assert.equal(ladder.length, MACHINES.length);
  // The two machines trying out the new claw are compared with each other
  const groups = [ladder.filter((m) => !m.softClaw), ladder.filter((m) => m.softClaw)];
  for (const { gripStrength } of Object.values(TUNING_PRESETS)) {
    for (const value of [(m) => m.grip, (m) => machineHoldTorque(gripStrength, m.hold), (m) => machineHoldTime(gripStrength, m.holdTime)]) {
      for (const group of groups) {
        for (let i = 1; i < group.length; i++) {
          const [easier, harder] = [group[i - 1], group[i]];
          assert.ok(value(harder) <= value(easier), `${harder.id} grips better than ${easier.id}`);
        }
      }
    }
  }
  // The difficulty changes every machine by the same proportion
  for (const { gripStrength } of Object.values(TUNING_PRESETS)) {
    const ratios = ladder.map((m) => machineHoldTorque(gripStrength, m.hold) / m.hold);
    for (const r of ratios) assert.ok(Math.abs(r - ratios[0]) < 1e-9);
  }
});

test('prize poses survive a trip through JSON; broken data and other machines are refused', () => {
  const sim = createPhysicsWorld({ machine: getMachine('usagi') });
  stepMany(sim, 120);
  sim.getPrizes()[0].body.position.set(0.2, 0.4, 0.1);
  const saved = JSON.parse(JSON.stringify(sim.exportPoses()));
  const other = createPhysicsWorld({ machine: getMachine('usagi') });
  assert.equal(other.importPoses(saved), true);
  const [a, b] = [sim, other].map((w) => w.getPrizes()[0]);
  assert.ok(a.body.position.distanceTo(b.body.position) < 1e-9);
  assert.deepEqual(a.parts.map((l) => l.body.quaternion.toArray()), b.parts.map((l) => l.body.quaternion.toArray()));
  const pose = saved.prizes['plush-bunny'];
  const bad = [
    null, 'x', {}, [], { ...saved, machine: 'kuma' }, { ...saved, prizes: {} }, { ...saved, prizes: { nobody: pose } },
    { ...saved, prizes: { 'plush-bunny': { ...pose, p: [0, null, 0] } } },
    { ...saved, prizes: { 'plush-bunny': { ...pose, p: [9, 0, 0] } } },
    { ...saved, prizes: { 'plush-bunny': { ...pose, q: [0, 0, 0, 0] } } },
    { ...saved, prizes: { 'plush-bunny': { ...pose, parts: { earL: [1, 2] } } } },
  ];
  const before = other.getPrizes()[0];
  for (const data of bad) assert.equal(other.importPoses(data), false, JSON.stringify(data));
  assert.equal(other.getPrizes()[0], before, 'a refused import must not touch the prizes');
  assert.equal(createPhysicsWorld({ machine: getMachine('kuma') }).importPoses(saved), false);
});

test('every big prize starts fully inside its own area: clear of the chute panel, walls and glass', () => {
  let seed = 9;
  const rng = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (const machine of MACHINES.filter((m) => m.featuredPrizeId)) {
    const sim = createPhysicsWorld({ machine, rng });
    for (let n = 0; n < 60; n++) {
      sim.resetPrizes();
      const [prize] = sim.getPrizes();
      for (const b of [prize.body, ...prize.parts.map((part) => part.body)]) {
        b.updateAABB();
        const { lowerBound: lo, upperBound: hi } = b.aabb;
        const inside = lo.x > CABINET.chute.maxX && hi.x < CABINET.halfW && lo.z > -CABINET.halfD && hi.z < CABINET.halfD;
        assert.ok(inside, `${machine.id} starts at x ${lo.x.toFixed(2)}..${hi.x.toFixed(2)}, z ${lo.z.toFixed(2)}..${hi.z.toFixed(2)}`);
      }
    }
  }
});

test('a payout boost carries the prize home on a decent aim, on every featured machine and with no welding', () => {
  // The slim eel, the moon, the snail, the giraffe, the fried prawn and the daruma may need several strong plays: the boost stays on until the win
  const tries = { unagi: 8, tsuki: 5, maimai: 2, kirin: 3, ebi: 3, daruma: 3 };
  // These are too wide to be held by the middle, or carry their weight at the far end, so a decent aim there is the far side
  const decent = (id, prize) => {
    // the moon's weight lies in its thick side, so its middle is not where the body's origin is
    const kind = { ei: 'far', kinoko: 'far', tako: 'far', kirin: 'far', ebi: 'middle', tsuki: 'middle' }[id];
    if (!kind) return { x: 0, z: 0 };
    const spot = hintMoves(prize).moves.find((m) => m.kind === kind);
    return { x: spot.x - prize.body.position.x, z: spot.z - prize.body.position.z };
  };
  for (const machine of MACHINES.filter((m) => m.featuredPrizeId)) {
    let wins = 0;
    const aims = [[0, 0], [0.03, 0], [-0.03, 0], [0, 0.03], [0, -0.03]];
    for (const [dx, dz] of aims) {
      const sim = createPhysicsWorld({ machine, rng: () => 0 });
      sim.setTuning(TUNING_PRESETS.brutal);
      sim.setPayoutBoost(true);
      stepMany(sim, 180);
      const phases = [];
      let res = { won: false };
      for (let play = 0; play < (tries[machine.id] ?? 1) && !res.won; play++) {
        const aim = decent(machine.id, sim.getPrizes()[0]);
        res = playOnce(sim, sim.getPrizes()[0], {
        dx: aim.x + dx,
        dz: aim.z + dz,
        onStep: () => {
          assertNoWelding(sim, `on a boosted play (${machine.id})`);
          if (sim.getGripPhase() === 'TRANSIT') phases.push(sim.getActiveTorqueNm());
        },
      });
      }
      assert.ok(phases.every((t) => t >= GRIP.boostTorque), 'Boost must keep its power through transit');
      if (res.won) wins++;
    }
    assert.ok(wins >= 4, `${machine.id}: boosted play won only ${wins}/${aims.length}`);
  }
});

test('the sphere-box contact is the closest point of the box, also for a big sphere on a thin blade', () => {
  const world = new CANNON.World();
  installCoulombFriction(world);
  installSphereBoxContact(world);
  const sphere = new CANNON.Body({ mass: 1, shape: new CANNON.Sphere(0.34) });
  const box = new CANNON.Body({ mass: 1, shape: new CANNON.Box(new CANNON.Vec3(0.022, 0.036, 0.044)) });
  world.addBody(sphere);
  world.addBody(box);
  let seed = 3;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5;
  for (let n = 0; n < 200; n++) {
    box.quaternion.set(rand(), rand(), rand(), rand());
    box.quaternion.normalize();
    sphere.position.set(rand(), rand(), rand());
    const { halfExtents: h } = box.shapes[0];
    const c = box.quaternion.inverse().vmult(sphere.position);
    const near = new CANNON.Vec3(...['x', 'y', 'z'].map((k) => Math.max(-h[k], Math.min(h[k], c[k]))));
    const gap = near.distanceTo(c) - 0.34;
    const result = [];
    world.narrowphase.getContacts([sphere], [box], world, result, [], [], []);
    assert.equal(result.length, gap < 0 ? 1 : 0);
    if (gap >= 0) continue;
    const q = result[0];
    assert.ok(box.quaternion.vmult(near).distanceTo(q.bi === box ? q.ri : q.rj) < 1e-9);
    const depth = q.bi.position.vadd(q.ri).vsub(q.bj.position.vadd(q.rj)).dot(q.ni);
    assert.ok(Math.abs(depth + gap) < 1e-9, `depth ${depth} instead of ${-gap}`);
  }
});

// Deepest any prize sphere (body or limb) reaches into an arm blade
function armOverlap(sim) {
  let worst = 0;
  const { prongs } = sim.getClawBodies();
  for (const { body, parts } of sim.getPrizes()) {
    for (const b of [body, ...parts.map((l) => l.body)]) {
      b.shapes.forEach((shape, i) => {
        if (!(shape instanceof CANNON.Sphere)) return;
        const centre = b.pointToWorldFrame(b.shapeOffsets[i]);
        for (const arm of prongs) {
          arm.shapes.forEach(({ halfExtents: h }, k) => {
            const q = arm.quaternion.mult(arm.shapeOrientations[k]).inverse();
            const c = q.vmult(centre.vsub(arm.pointToWorldFrame(arm.shapeOffsets[k])));
            const gap = Math.hypot(...['x', 'y', 'z'].map((a) => Math.max(0, Math.abs(c[a]) - h[a])));
            worst = Math.max(worst, shape.radius - gap);
          });
        }
      });
    }
  }
  return worst;
}

test('the arms never sink visibly into a prize or its limbs, whatever the aim', () => {
  for (const machine of MACHINES) {
    const sim = createPhysicsWorld({ machine, rng: steadyPower });
    for (const [dx, dz] of [[0, 0], [0.2, 0.05], [-0.15, 0.1], [0.05, -0.2], [-0.2, -0.1], [0.1, 0.2]]) {
      sim.resetPrizes();
      sim.setClawState(STATES.IDLE);
      stepMany(sim, 120);
      let worst = 0;
      playOnce(sim, sim.getPrizes()[0], { dx, dz, onStep: () => (worst = Math.max(worst, armOverlap(sim))) });
      // the bear's belly gives way by up to 3 cm more; the skin is dented by 3 cm round the tips
      const limit = machine.softClaw ? 0.06 : machine.id === 'mix' ? 0.045 : 0.025;
      assert.ok(worst < limit, `${machine.id} at ${dx}, ${dz}: an arm sank ${(worst * 100).toFixed(1)} cm in`);
    }
  }
});

test('a plush grabbed by one end sags at the heavy end, and a stiff one hangs roughly level when held at its middle', () => {
  // Offsets along the long axis from the centre of mass, toward the head. The poses are fixed here, so that
  // moving a spawn point does not change the test. How the three arms fall around the prize matters too.
  const lying = { spawnTiltX: -0.3, spawnTiltZ: 1.5, spawnYaw: 0.3, spawn: [0.5, 0.38, 0] };
  const cases = {
    usagi: { axis: [0, 1, 0], head: [0.3, 0.35, 0.4], middle: null, pose: { spawn: [0.5, 0.3, 0], spawnTiltX: -0.6, spawnTiltZ: 1.55, spawnYaw: 0.5, spawnTurn: 0.2 } },
    shiba: { axis: [1, 0, 0], head: [-0.3, -0.2], middle: null /* bends, and slips round in the loose claw */, pose: { spawn: [0.55, 0.28, -0.05] }, yaws: Array.from({ length: 12 }, (_, i) => (i * Math.PI) / 6) },
    kuma: { axis: [0, 1, 0], head: [0.2, 0.25], middle: [-0.1, 0.1], pose: lying, headPose: { ...lying, spawnYaw: 0.75 } },
    penguin: { axis: [0, 1, 0], head: [], middle: [0.05, 0.1], pose: lying },
  };
  // How far one pose tips is partly chance, so the shiba is judged by the mean over twelve turns of those that were lifted
  const tilt = (id, { yaws, ...c }, d) => {
    if (!yaws) return tiltOnce(id, c, d);
    const tilts = yaws.map((spawnYaw) => tiltOnce(id, { ...c, pose: { ...c.pose, spawnYaw } }, d, false)).filter((t) => t !== null);
    assert.ok(tilts.length >= 8, `${id} at ${d}: hardly ever lifted`);
    return tilts.reduce((a, b) => a + b, 0) / tilts.length;
  };
  const tiltOnce = (id, { axis, pose }, d, mustLift = true) => {
    const base = getMachine(id);
    const sim = createPhysicsWorld({ machine: { ...base, catalog: [{ ...base.catalog[0], ...pose }] }, rng: steadyPower });
    stepMany(sim, 240);
    const prize = sim.getPrizes()[0];
    const along = () => prize.body.quaternion.vmult(new CANNON.Vec3(...axis));
    const a = along();
    const flat = Math.hypot(a.x, a.z);
    const y0 = prize.body.position.y;
    let top = null;
    playOnce(sim, prize, {
      dx: (a.x / flat) * d,
      dz: (a.z / flat) * d,
      onStep: () => {
        if (sim.getGripPhase() === 'LIFT') top = { lift: prize.body.position.y - y0, deg: (Math.asin(along().y) * 180) / Math.PI };
      },
    });
    if (!mustLift && !(top.lift > 0.15)) return null;
    assert.ok(top.lift > 0.15, `${id} at ${d}: not lifted`);
    return top.deg;
  };
  for (const [id, c] of Object.entries(cases)) {
    for (const d of c.head) {
      const deg = tilt(id, { ...c, pose: c.headPose ?? c.pose }, d) * Math.sign(d);
      // The bear sags less than the others since its claw grips harder (about 20 degrees)
      assert.ok(deg > (id === 'kuma' ? 18 : 25), `${id} grabbed ${d} m from its centre of mass tilts only ${deg.toFixed(0)} degrees`);
    }
    for (const d of c.middle ?? []) {
      const deg = tilt(id, c, d);
      assert.ok(Math.abs(deg) < 32, `${id} grabbed ${d} m from its centre of mass tilts ${deg.toFixed(0)} degrees`);
    }
  }
});

test('a round plush gripped by its side slides out, also with the payout boost; with the arms under it, it stays', () => {
  // Holds a ball in the closing arms at a set depth below the head, lets go of it during the lift and returns how far it slides
  const slide = (depth, boost) => {
    const ball = { id: 'ball', type: 'capsule', radius: 0.27, mass: 0.85, spawn: [0.4, 1, 0] };
    const sim = createPhysicsWorld({ catalog: [ball], rng: steadyPower });
    const { body } = sim.getPrizes()[0];
    body.material = sim.world.contactmaterials.flatMap((c) => c.materials).find((m) => m.name === 'plush');
    const { head } = sim.getClawBodies();
    const hold = (n, place) => {
      for (let i = 0; i < n; i++) {
        body.position.set(...place());
        body.velocity.setZero();
        body.angularVelocity.setZero();
        if (sim.step().dropComplete) return;
      }
    };
    const aside = () => [1, 0.3, 0.7];
    const inClaw = () => [head.position.x, head.position.y - depth, head.position.z];
    sim.setGantryTarget(0.4, 0);
    hold(240, aside);
    sim.setPayoutBoost(boost);
    sim.setClawState(STATES.DROPPING);
    hold(600, aside);
    sim.setClawState(STATES.GRABBING);
    hold(120, inClaw);
    sim.setClawState(STATES.LIFTING);
    hold(100, inClaw);
    stepMany(sim, 130);
    return head.position.y - body.position.y - depth;
  };
  for (const boost of [false, true]) {
    for (const depth of [0.64, 0.68]) assert.ok(slide(depth, boost) > 0.2, `side grip at ${depth} m (boost ${boost}) held on: slid ${slide(depth, boost).toFixed(2)} m`);
    assert.ok(slide(0.55, boost) < 0.05, `with the arms under it (boost ${boost}) it slid ${slide(0.55, boost).toFixed(2)} m`);
  }
});

test('the claw head tracks the gantry stiffly and never tilts or swings', () => {
  const sim = createPhysicsWorld({ catalog: [] });
  const { head } = sim.getClawBodies();
  let x = -0.6;
  let maxLag = 0;
  sim.setGantryTarget(x, 0);
  stepMany(sim, 240);
  for (let i = 0; i < 180; i++) {
    x += CABINET.gantry.returnSpeed / 120;
    sim.setGantryTarget(x, 0);
    sim.step(1 / 120);
    maxLag = Math.max(maxLag, Math.abs(x - head.position.x));
  }
  let overshoot = 0;
  for (let i = 0; i < 120; i++) {
    sim.step(1 / 120);
    overshoot = Math.max(overshoot, head.position.x - x);
  }
  assert.ok(maxLag < 0.03, `Lag while moving: ${maxLag.toFixed(3)} m`);
  assert.ok(overshoot < 0.005, `Overshoot after stopping: ${overshoot.toFixed(4)} m`);
  assert.ok(Math.abs(head.quaternion.w) > 0.999999, 'Head must stay level');
});

test('claw defaults to 3-prong and supports live switching between 2-prong and 3-prong HingeConstraint configurations', () => {
  const sim = createPhysicsWorld();
  assert.equal(sim.getProngCount(), 3, 'Default prong count should be 3');
  assert.equal(sim.getClawBodies().prongs.length, 3);
  assert.equal(sim.getClawBodies().hinges.length, 3);

  // Switch live to 2-prong claw
  sim.setProngCount(2);
  assert.equal(sim.getProngCount(), 2);
  assert.equal(sim.getTuning().prongCount, 2);
  const claw2 = sim.getClawBodies();
  assert.equal(claw2.prongs.length, 2, 'Must create 2 dynamic prong bodies');
  assert.equal(claw2.hinges.length, 2, 'Must create 2 HingeConstraints');
  assertNoWelding(sim, 'with 2 prongs');

  // Switch back to 3-prong claw
  sim.setProngCount(3);
  assert.equal(sim.getProngCount(), 3);
  const claw3 = sim.getClawBodies();
  assert.equal(claw3.prongs.length, 3, 'Must create 3 dynamic prong bodies');
  assert.equal(claw3.hinges.length, 3, 'Must create 3 HingeConstraints');
  assertNoWelding(sim, 'with 3 prongs');

  // Open all 3 prongs cleanly and verify symmetry
  sim.setClawDesiredOpen(true);
  stepMany(sim, 120, 1 / 120);
  const open3 = sim.getProngAngles();
  assert.equal(open3.angles.length, 3);
  for (let i = 0; i < 3; i++) {
    assert.ok(open3.angles[i] > 0.28, `3-prong[${i}] should open outward, got ${open3.angles[i]}`);
    assert.ok(Number.isFinite(claw3.prongs[i].position.y), `3-prong[${i}] position must be finite`);
  }

  // Close all 3 prongs cleanly
  sim.setClawDesiredOpen(false);
  stepMany(sim, 140, 1 / 120);
  const closed3 = sim.getProngAngles();
  for (let i = 0; i < 3; i++) {
    assert.ok(
      closed3.angles[i] < open3.angles[i] - 0.2,
      `3-prong[${i}] should close inward: open=${open3.angles[i].toFixed(3)} closed=${closed3.angles[i].toFixed(3)}`
    );
  }
});

test('the power drop is subtle (empty prongs do NOT visibly spring open mid-air)', () => {
  const sim = createPhysicsWorld({ catalog: [] });
  sim.setTuning(TUNING_PRESETS.standard);
  sim.setGantryTarget(0, 0);
  stepMany(sim, 100, 1 / 120);

  // Close empty claw in GRABBING
  sim.setClawState(STATES.GRABBING);
  stepMany(sim, 100, 1 / 120);
  const closedBeforeLift = sim.getProngAngles().angles.slice();

  // Lift to the top and through the power drop, then on into transit, with an empty claw
  let maxOutwardFlare = 0;
  const seen = new Set();
  const track = () => {
    const phase = sim.getGripPhase();
    seen.add(phase);
    if (phase !== 'TOP' && phase !== 'TRANSIT') return;
    sim.getProngAngles().angles.forEach((a, j) => {
      maxOutwardFlare = Math.max(maxOutwardFlare, a - closedBeforeLift[j]);
    });
  };
  sim.setClawState(STATES.LIFTING);
  for (let i = 0; i < 700; i++) {
    const r = sim.step(1 / 120);
    track();
    if (r.liftComplete) break;
  }
  const weakest = sim.getActiveTorqueNm();
  sim.setClawState(STATES.RETURNING);
  for (let i = 0; i < 120; i++) {
    sim.step(1 / 120);
    track();
  }

  assert.ok(seen.has('TOP') && seen.has('TRANSIT'), 'Empty lift must still pass through the power drop');
  assert.ok(weakest < GRIP.grabTorque * 0.5, `Power must have dropped by the end of TOP, got ${weakest.toFixed(2)}`);
  assert.ok(
    maxOutwardFlare < 0.08,
    `Empty prongs must NOT visibly pop/spring open after the power drop, got flare=${maxOutwardFlare.toFixed(3)} rad`
  );
});

test('plushies land with soft cotton-stuffed damping instead of rubber-ball bounce', () => {
  const shibaSpec = PRIZE_CATALOG.find((p) => p.id === 'plush-shiba');
  const sim = createPhysicsWorld({ catalog: [shibaSpec] });
  const shiba = sim.getPrizes()[0];
  // Drop shiba cleanly from height 1.0m onto flat playfield floor
  shiba.body.position.set(0.45, 1.0, 0);
  shiba.body.velocity.set(0, 0, 0);
  shiba.body.angularVelocity.set(0, 0, 0);
  shiba.body.quaternion.set(0, 0, 0, 1);

  let hitFloor = false;
  let maxReboundVy = 0;
  for (let i = 0; i < 240; i++) {
    sim.step(1 / 120);
    const y = shiba.body.position.y;
    const vy = shiba.body.velocity.y;
    if (!hitFloor && y < 0.36) {
      hitFloor = true;
    }
    if (hitFloor && vy > maxReboundVy) {
      maxReboundVy = vy;
    }
  }

  assert.ok(hitFloor, 'Plushie should reach the floor');
  assert.ok(
    maxReboundVy < 0.45,
    `Cotton-stuffed plushie should absorb impact softly without rubbery rebound, got maxReboundVy=${maxReboundVy.toFixed(3)}`
  );
});

test('each plushie has a distinct physical shapeVariant and collider footprint', () => {
  const sim = createPhysicsWorld({ catalog: PRIZE_CATALOG });
  const plushies = sim.getPrizes().filter((p) => p.spec.type === 'plushie');
  assert.equal(plushies.length, 17, 'Should have 17 distinct plushies');

  const variants = new Set(plushies.map((p) => p.spec.shapeVariant));
  assert.equal(variants.size, 17, `All 17 plushies should have distinct shapeVariants, got ${[...variants].join(', ')}`);

  // Verify compound collider footprints actually differ meaningfully across species
  const signatures = new Set(
    plushies.map((p) => {
      const xs = p.body.shapeOffsets.map((o) => o.x);
      const ys = p.body.shapeOffsets.map((o) => o.y);
      const spanX = (Math.max(...xs) - Math.min(...xs)).toFixed(2);
      const spanY = (Math.max(...ys) - Math.min(...ys)).toFixed(2);
      return `${p.body.shapes.length}:${spanX}:${spanY}`;
    })
  );
  assert.ok(
    signatures.size >= 4,
    `Plushie collider geometries should differ materially across species, got signatures: ${[...signatures].join(' | ')}`
  );
});

// --- Plushies ---

test('plush bodies sit on their centre of mass with inertia taken from their real shape', () => {
  const sim = createPhysicsWorld({ catalog: PRIZE_CATALOG });
  for (const p of sim.getPrizes().filter((x) => x.spec.type === 'plushie')) {
    const shape = getPlushShape(p.spec);
    // under a neck each sphere has a firm core of its own
    const each = p.body.shapes.length / (shape.core.length + shape.support.length);
    assert.equal(each, p.spec.shapeVariant === 'seated-arms' ? 2 : 1, p.spec.id);
    p.body.shapes.forEach((s, i) => {
      const o = p.body.shapeOffsets[i];
      [...shape.core, ...shape.support][Math.floor(i / each)].p.forEach((v, k) => assert.ok(Math.abs(v - shape.com[k] - o.toArray()[k]) < 1e-9, `${p.spec.id} collider ${i} is offset from the model`));
    });
    assert.deepEqual(p.parts.map((x) => x.key), shape.parts.map((x) => x.key));
    const total = p.body.mass + p.parts.reduce((m, x) => m + x.body.mass, 0);
    assert.ok(Math.abs(total - p.spec.mass) < 1e-9, `${p.spec.id} limbs must not add mass`);
    // Radius of gyration must be plausible for a body this size
    for (const axis of ['x', 'y', 'z']) {
      const k = Math.sqrt(p.body.inertia[axis] / p.body.mass);
      // the eel and the fried prawn are long and thin, so they turn easily about their length
      assert.ok(k > p.spec.radius * (['eel', 'prawn'].includes(p.spec.shapeVariant) ? 0.35 : 0.5) && k < p.spec.radius * 2, `${p.spec.id} gyration radius ${axis}=${k.toFixed(3)}`);
    }
  }
  const eel = sim.getPrizes().find((p) => p.spec.id === 'plush-eel').body.inertia;
  assert.ok(Math.min(eel.x, eel.z) < eel.y * 0.7, 'A long plush must roll about its length more easily than it turns end over end');
});

test('held by the head end, the back of the shiba hangs down', () => {
  let hung = 0;
  const seen = [];
  for (const along of [0.32, 0.35, 0.38]) {
    const sim = createPhysicsWorld({ machine: getMachine('shiba'), rng: steadyPower });
    stepMany(sim, 240);
    const prize = sim.getPrizes()[0];
    const rear = prize.parts.find((x) => x.key === 'rear').body;
    const toHead = (b) => b.quaternion.vmult(new CANNON.Vec3(1, 0, 0));
    const a = toHead(prize.body);
    const y0 = prize.body.position.y;
    let slope = null;
    playOnce(sim, prize, {
      dx: a.x * along,
      dz: a.z * along,
      onStep: () => {
        if (sim.getGripPhase() === 'LIFT') slope = prize.body.position.y - y0 > 0.3 ? (Math.asin(toHead(rear).y) * 180) / Math.PI : null;
      },
    });
    seen.push(slope?.toFixed(0) ?? 'dropped');
    if (slope > 25) hung++;
  }
  assert.ok(hung >= 2, `The back end hangs by ${seen.join(', ')} degrees`);
});

test('a bear that sits holds its head up, is lifted from 12 cm off in every direction, and moves at the neck', () => {
  const kuma = getMachine('kuma');
  const sitting = { ...kuma, catalog: [{ ...kuma.catalog[0], spawn: [0.5, 0.25, 0.057], spawnYaw: 0, spawnTiltX: 0, spawnTiltZ: 0 }] };
  let most = 0;
  for (let i = 0; i < 8; i++) {
    const sim = createPhysicsWorld({ machine: sitting, rng: steadyPower });
    stepMany(sim, 240);
    const prize = sim.getPrizes()[0];
    const neck = prize.parts.find((x) => x.key === 'head').joint.limit;
    const bend = () => (neck.angle * 180) / Math.PI;
    assert.ok(bend() < 5, `The head hangs by ${bend().toFixed(0)} degrees on the bed`);
    const y0 = prize.body.position.y;
    let top = 0;
    playOnce(sim, prize, {
      dx: 0.12 * Math.cos((i * Math.PI) / 4),
      dz: 0.12 * Math.sin((i * Math.PI) / 4),
      onStep: () => {
        top = Math.max(top, prize.body.position.y - y0);
        if (sim.getGripPhase() === 'LIFT') most = Math.max(most, bend());
      },
    });
    assert.ok(top > 0.3, `Grabbed at ${i * 45} degrees it rises only ${top.toFixed(2)} m`);
  }
  assert.ok(most > 5 && most < 40, `The neck bends by at most ${most.toFixed(0)} degrees`);
});

test('the jointed shiba lies straight, sags in the claw without coming apart, and is saved bent', () => {
  const sim = createPhysicsWorld({ machine: getMachine('shiba'), rng: steadyPower });
  const prize = sim.getPrizes()[0];
  assert.deepEqual(prize.parts.map((x) => x.key), ['front', 'rear']);
  const angle = (a, b) => (2 * Math.acos(Math.min(1, Math.abs(a.inverse().mult(b).w))) * 180) / Math.PI;
  const bend = () => angle(prize.parts[0].body.quaternion, prize.parts[1].body.quaternion);
  const gap = () => Math.max(...prize.parts.map((x) => prize.body.pointToWorldFrame(x.pivot).distanceTo(x.body.pointToWorldFrame(x.limbPivot))));
  stepMany(sim, 480);
  assert.ok(bend() < 4, `It must hold its shape on the bed, bent ${bend().toFixed(1)} degrees`);
  let most = 0;
  let worst = 0;
  let spin = 0;
  let bent = null;
  playOnce(sim, prize, {
    dx: 0,
    dz: 0,
    onStep: () => {
      worst = Math.max(worst, gap());
      if (sim.getGripPhase() !== 'LIFT') return;
      if (bend() > most) bent = sim.exportPoses();
      most = Math.max(most, bend());
      spin = Math.max(spin, prize.body.angularVelocity.length());
    },
  });
  assert.ok(most > 8 && most < 75, `It must sag when lifted, bent ${most.toFixed(0)} degrees`);
  assert.ok(worst < 0.03, `The pieces came ${(worst * 100).toFixed(1)} cm apart`);
  assert.ok(spin < 12, `The joints must not add energy, spun at ${spin.toFixed(1)} rad/s`);

  const back = createPhysicsWorld({ machine: getMachine('shiba') });
  const old = JSON.parse(JSON.stringify(bent));
  old.prizes['plush-shiba'].parts = {};
  assert.equal(back.importPoses(old), false, 'A pose saved by a version with a one-piece shiba is dropped');
  assert.equal(back.importPoses(JSON.parse(JSON.stringify(bent))), true);
  const copy = back.getPrizes()[0];
  assert.ok(Math.abs(angle(copy.parts[0].body.quaternion, copy.parts[1].body.quaternion) - most) < 0.5, 'The bend must be restored');
  const apart = copy.parts.map((x) => copy.body.pointToWorldFrame(x.pivot).distanceTo(x.body.pointToWorldFrame(x.limbPivot)));
  assert.ok(Math.max(...apart) < 1e-6, 'Restored pieces must meet at their joints');
});

test('floppy limbs stay attached and in range, ignore their own torso, and settle without jitter', () => {
  for (const id of ['kuma', 'usagi', 'penguin']) {
    const sim = createPhysicsWorld({ machine: getMachine(id), rng: steadyPower });
    const prize = sim.getPrizes()[0];
    assert.equal(prize.parts.filter((x) => !x.solid).length, 2, `${id} should have two limbs`);
    const own = new Set(prize.parts.map((x) => x.body));
    const joints = prize.parts.map((x) => ({ limb: x.body, pivot: sim.world.constraints.find((c) => c.bodyB === x.body) }));
    let maxGap = 0;
    let maxBend = 0;
    const inspect = () => {
      for (const { limb, pivot } of joints) {
        maxGap = Math.max(maxGap, prize.body.pointToWorldFrame(pivot.pivotA).distanceTo(limb.pointToWorldFrame(pivot.pivotB)));
        const rel = prize.body.quaternion.inverse().mult(limb.quaternion);
        maxBend = Math.max(maxBend, 2 * Math.acos(Math.min(1, Math.abs(rel.w))));
        assert.ok(Number.isFinite(limb.position.y));
      }
      for (const c of sim.world.contacts) {
        assert.ok(!((own.has(c.bi) && c.bj === prize.body) || (own.has(c.bj) && c.bi === prize.body)), `${id} limb collides with its own torso`);
      }
    };
    // Rough treatment: a spinning fall, then a full grab and carry
    prize.body.position.y = 1.0;
    prize.body.angularVelocity.set(6, 3, -5);
    for (let i = 0; i < 360; i++) {
      sim.step(1 / 120);
      if (i > 0) inspect();
    }
    let maxSpeed = 0;
    for (let i = 0; i < 120; i++) {
      sim.step(1 / 120);
      for (const { limb } of joints) maxSpeed = Math.max(maxSpeed, limb.angularVelocity.length());
    }
    assert.ok(maxSpeed < 0.15, `${id} limbs must come to rest, got ${maxSpeed.toFixed(3)} rad/s`);
    sim.setPayoutBoost(true);
    playOnce(sim, prize, { onStep: () => !prize.won && inspect() });
    assert.ok(maxGap < 0.04, `${id} limb came off its joint by ${maxGap.toFixed(3)} m`);
    const limit = Math.max(...getPlushShape(prize.spec).parts.map((x) => x.maxAngle));
    assert.ok(maxBend < limit + 0.35, `${id} limb bent ${maxBend.toFixed(2)} rad, limit ${limit}`);
  }
});

test('a prize dropped at the chute in any orientation is not left hanging on the open claw', () => {
  let seed = 7;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (const machine of MACHINES.filter((m) => m.featuredPrizeId)) {
    const sim = createPhysicsWorld({ machine });
    const home = CABINET.gantry;
    for (let n = 0; n < 6; n++) {
      sim.resetPrizes();
      sim.setGantryTarget(home.homeX, home.homeZ);
      sim.setClawState(STATES.RETURNING);
      stepMany(sim, 60);
      const { body } = sim.getPrizes()[0];
      // Falls from just under the claw, as it does when the arms let go
      body.position.set(home.homeX, 0.78, home.homeZ);
      body.quaternion.set(rand() - 0.5, rand() - 0.5, rand() - 0.5, rand() - 0.5);
      body.quaternion.normalize();
      sim.setClawState(STATES.RELEASING);
      stepMany(sim, 110);
      sim.setClawState(STATES.IDLE);
      stepMany(sim, 400);
      const left = sim.getPrizes()[0];
      assert.ok(!left || left.body.position.y < 0.7, `${machine.id} #${n} hangs at y=${left?.body.position.y.toFixed(2)}`);
      for (const limb of left?.parts ?? []) {
        const { x, z } = limb.body.position;
        assert.ok(Math.abs(x) < CABINET.halfW && Math.abs(z) < CABINET.halfD, `${machine.id} limb went through the glass`);
      }
    }
  }
});

test('a win counts at the opening, but the prize falls out of sight before it is removed', () => {
  for (const machine of MACHINES.filter((m) => m.featuredPrizeId)) {
    let thuds = 0;
    const sim = createPhysicsWorld({ machine, onChuteThud: () => thuds++ });
    const { body } = sim.getPrizes()[0];
    const { centerX, centerZ, sensorY } = CABINET.chute;
    body.position.set(centerX, 0.7, centerZ);
    sim.setClawState(STATES.IDLE);
    let wins = 0;
    let wonY = null;
    let lastY = null;
    for (let i = 0; i < 360 && sim.getPrizes().length; i++) {
      lastY = body.position.y;
      const n = sim.step(1 / 120).wonPrizes.length;
      wins += n;
      if (n) wonY = body.position.y;
    }
    assert.equal(sim.getPrizes().length, 0, machine.id);
    assert.equal(wins, 1, `${machine.id} must be counted once`);
    assert.equal(thuds, 1);
    assert.ok(wonY < sensorY && wonY > sensorY - 0.1, `${machine.id} counted at ${wonY}`);
    assert.ok(lastY < -body.boundingRadius + 0.1, `${machine.id} vanished in sight, at ${lastY.toFixed(2)}`);
  }
});

test('the chute panels follow the lipHeight of the machine', () => {
  const sim = createPhysicsWorld({ machine: MACHINES[0] });
  const panels = () => sim.world.bodies.filter((b) => b.surface === 'panel');
  const count = sim.world.bodies.length;
  for (const machine of MACHINES) {
    sim.loadMachine(machine);
    assert.equal(sim.getLipHeight(), machine.lipHeight);
    assert.equal(panels().length, 2);
    for (const p of panels()) {
      assert.ok(Math.abs(p.position.y + p.shapes[0].halfExtents.y - machine.lipHeight) < 1e-9);
      assert.ok(Math.abs(p.position.y - p.shapes[0].halfExtents.y) < 1e-9);
    }
  }
  sim.loadMachine(MACHINES[0]);
  assert.equal(sim.world.bodies.length, count, 'old panels must go');
  // The wall shows how hard a machine is: every step up the ladder stands higher
  const walls = ['kaeru', 'shiba', 'donut', 'kinoko', 'mix', 'tsuki', 'onigiri', 'kotatsu', 'usagi', 'ei', 'maimai', 'kuma', 'kirin', 'tako', 'ebi', 'penguin', 'daruma', 'unagi', 'neko'].map((id) => getMachine(id).lipHeight);
  assert.ok(walls.every((h, i) => i === 0 || h > walls[i - 1]), `walls must rise: ${walls}`);
});

test('winning a prize removes its limb bodies and joints as well', () => {
  const sim = createPhysicsWorld({ machine: getMachine('kuma') });
  const cleanBodies = createPhysicsWorld({ catalog: [] }).world.bodies.length;
  const prize = sim.getPrizes()[0];
  prize.body.position.set(CABINET.chute.centerX, 0.65, CABINET.chute.centerZ);
  let won = 0;
  for (let i = 0; i < 240; i++) won += sim.step(1 / 120).wonPrizes.length;
  assert.equal(won, 1);
  assert.equal(sim.getPrizes().length, 0);
  assert.equal(sim.world.bodies.length, cleanBodies, 'No prize body may be left behind');
  assert.equal(sim.world.constraints.length, 3, 'Only the prong hinges remain');
});

// --- Machines ---

test('every machine settles calmly, within reach of the claw and out of the chute', () => {
  for (const machine of MACHINES) {
    let won = 0;
    // the set spawn pose, without the small random shift and turn of a restock
    const sim = createPhysicsWorld({ machine, rng: () => 0.5, onPrizeWon: () => won++ });
    const start = sim.getPrizes().map((p) => p.body.position.clone());
    stepMany(sim, 240);
    const rest = sim.getPrizes().map((p) => p.body.position.clone());
    stepMany(sim, 600);
    assert.equal(won, 0, `${machine.id} must not give a prize away`);
    assert.equal(sim.getPrizes().length, machine.catalog.length);
    if (!machine.featuredPrizeId) continue;
    const p = sim.getPrizes()[0].body;
    assert.equal(sim.getPrizes()[0].spec.id, machine.featuredPrizeId);
    assert.ok(p.position.distanceTo(rest[0]) < 0.005, `${machine.id} prize keeps creeping`);
    assert.ok(p.velocity.length() < 0.01 && p.angularVelocity.length() < 0.02, `${machine.id} prize is not at rest`);
    assert.ok(rest[0].distanceTo(start[0]) < 0.08, `${machine.id} prize must spawn close to its resting pose`);
    const g = CABINET.gantry;
    assert.ok(p.position.x > g.homeX && p.position.x < g.maxX && p.position.z > g.minZ && p.position.z < g.homeZ, `${machine.id} prize is out of reach`);
  }
});

test('a randomly restocked prize still comes to rest within reach', () => {
  const g = CABINET.gantry;
  for (const machine of MACHINES.filter((m) => m.featuredPrizeId)) {
    for (const roll of [0.02, 0.25, 0.75, 0.98]) {
      let won = 0;
      const sim = createPhysicsWorld({ machine, rng: () => roll, onPrizeWon: () => won++ });
      const { body } = sim.getPrizes()[0];
      stepMany(sim, 720);
      assert.equal(won, 0, `${machine.id} must not give a prize away`);
      assert.ok(body.velocity.length() < 0.01, `${machine.id} prize is not at rest (${roll})`);
      // the centre of mass, which in a jointed plush is not the middle piece's
      const bodies = [body, ...sim.getPrizes()[0].parts.map((l) => l.body)];
      const mass = bodies.reduce((sum, b) => sum + b.mass, 0);
      const [x, z] = ['x', 'z'].map((k) => bodies.reduce((sum, b) => sum + b.position[k] * b.mass, 0) / mass);
      assert.ok(x > g.homeX && x < g.maxX && z > g.minZ && z < g.homeZ, `${machine.id} prize is out of reach (${roll})`);
    }
  }
});

test('machine switching restores each machine as it was left, limbs included', () => {
  const sim = createPhysicsWorld({ machine: getMachine('usagi') });
  stepMany(sim, 120);
  const moved = sim.getPrizes()[0];
  moved.body.position.x += 0.12;
  stepMany(sim, 240);
  const pose = (p) => [p.body, ...p.parts.map((x) => x.body)].flatMap((b) => [...b.position.toArray(), ...b.quaternion.toArray()]);
  const left = pose(moved);

  sim.loadMachine(getMachine('kaeru'));
  assert.deepEqual(sim.getPrizes().map((p) => p.spec.id), ['plush-frog']);
  assert.equal(sim.world.constraints.length, 3, 'The bunny joints must be gone');
  stepMany(sim, 120);

  sim.loadMachine(getMachine('usagi'));
  assert.equal(sim.getPrizes().length, 1);
  pose(sim.getPrizes()[0]).forEach((v, i) => assert.ok(Math.abs(v - left[i]) < 0.005, `Pose component ${i}: ${v} vs ${left[i]}`));

  sim.resetPrizes();
  const { spawn, spawnShift } = getMachine('usagi').catalog[0];
  assert.ok(Math.abs(sim.getPrizes()[0].body.position.x - spawn[0]) <= spawnShift, 'Reset puts the current machine back to its spawn');

  // An emptied machine is restocked when the player returns
  sim.getPrizes()[0].body.position.set(CABINET.chute.centerX, 0.65, CABINET.chute.centerZ);
  stepMany(sim, 240);
  assert.equal(sim.getPrizes().length, 0);
  sim.loadMachine(getMachine('kaeru'));
  sim.loadMachine(getMachine('usagi'));
  assert.equal(sim.getPrizes().length, 1);
});

test('stranded prizes are found by position, and only when the claw has no real chance', () => {
  const place = (machineId, pos, axis, angle) => {
    const sim = createPhysicsWorld({ machine: getMachine(machineId) });
    const { body, parts } = sim.getPrizes()[0];
    body.position.set(...pos);
    body.quaternion.setFromAxisAngle(new CANNON.Vec3(...axis), angle);
    for (const p of parts) p.body.position.set(...pos);
    return sim;
  };
  // The long shiba standing on its head in the front right corner
  const corner = place('shiba', [0.9, 0.6, 0.7], [0, 0, 1], -Math.PI / 2);
  assert.deepEqual(corner.getStrandedPrizes().map((p) => p.spec.id), ['plush-shiba']);
  // Lying in the same corner, or standing in the open, it can still be hooked
  assert.equal(place('shiba', [0.8, 0.3, 0.55], [0, 1, 0], 0.4).getStrandedPrizes().length, 0);
  assert.equal(place('shiba', [0.4, 0.6, 0], [0, 0, 1], -Math.PI / 2).getStrandedPrizes().length, 0);
  // Hanging over the chute lip
  assert.equal(place('shiba', [-0.5, 0.4, 0.75], [0, 1, 0], 0).getStrandedPrizes().length, 0);
  // Far out of reach
  assert.equal(place('kaeru', [1.05, 0.3, 0], [0, 1, 0], 0).getStrandedPrizes().length, 1);
  for (const machine of MACHINES) {
    const sim = createPhysicsWorld({ machine });
    stepMany(sim, 300);
    assert.equal(sim.getStrandedPrizes().length, 0, `${machine.id} must not start with a stranded prize`);
  }
});

test('one prize can be put back to its spawn pose without touching the others', () => {
  const sim = createPhysicsWorld({ machine: getMachine('mix') });
  stepMany(sim, 600);
  const id = 'box-mecha';
  const spawn = getMachine('mix').catalog.find((p) => p.id === id).spawn;
  const moved = sim.getPrizes().find((p) => p.spec.id === id);
  moved.body.position.set(1.05, 0.3, 0.7);
  const before = sim.getPrizes().map((p) => p.spec.id);
  const others = sim.getPrizes().filter((p) => p !== moved).map((p) => [p, p.body.position.clone()]);
  const bodies = sim.world.bodies.length;

  const fresh = sim.respawnPrize(id);
  assert.deepEqual(sim.getPrizes().map((p) => p.spec.id), before);
  assert.equal(sim.world.bodies.length, bodies);
  assert.ok(Math.hypot(fresh.body.position.x - spawn[0], fresh.body.position.z - spawn[2]) < 1e-9);
  for (const [p, pos] of others) {
    assert.ok(sim.getPrizes().includes(p));
    assert.ok(p.body.position.distanceTo(pos) < 1e-9, `${p.spec.id} must stay where it was`);
  }
  stepMany(sim, 600);
  assert.equal(sim.getPrizes().length, before.length);
  assert.ok(fresh.body.velocity.length() < 0.02, 'It comes to rest');
  assert.equal(sim.respawnPrize('no-such-prize'), null);

  // A plush keeps its limbs attached and stays playable
  const single = createPhysicsWorld({ machine: getMachine('usagi') });
  const n = single.world.bodies.length;
  single.respawnPrize('plush-bunny');
  assert.equal(single.world.bodies.length, n);
  stepMany(single, 300);
  assert.equal(single.getPrizes()[0].parts.length, 2);
  assert.equal(single.getStrandedPrizes().length, 0);
});

// Plays one empty turn through the real state machine and records what the arms run into
function dropOnEmptyBed(x, z) {
  const hits = [];
  const sim = createPhysicsWorld({ machine: { id: 'empty', catalog: [] }, onClawContact: (kind, impact) => hits.push({ kind, impact, state: sm.getState() }) });
  const sm = createStateMachine({ onStateChange: (s) => sim.setClawState(s) });
  const { head, prongs } = sim.getClawBodies();
  const out = { hits, touched: new Set(), flex: 0, spin: 0, speed: 0, past: -Infinity, seconds: 0, dropEndY: 0 };
  const step = () => {
    const t = sm.getGantryTarget();
    sim.setGantryTarget(t.x, t.z);
    sm.step(1 / 120);
    const r = sim.step(1 / 120);
    if (r.dropComplete) {
      out.dropEndY = head.position.y;
      sm.advanceFromDropping();
    }
    if (r.liftComplete) sm.advanceFromLifting();
    if (sm.getState() === STATES.DROPPING) {
      for (const a of sim.getProngAngles().angles) out.flex = Math.max(out.flex, Math.abs(a - CLAW_GEOM.openAngle));
    }
    for (const c of sim.world.contacts) {
      const other = prongs.includes(c.bi) ? c.bj : prongs.includes(c.bj) ? c.bi : null;
      if (other?.surface) out.touched.add(other.surface);
    }
    for (const b of prongs) {
      out.spin = Math.max(out.spin, b.angularVelocity.length());
      out.speed = Math.max(out.speed, b.velocity.length());
      b.shapeOffsets.forEach((o) => {
        const w = b.pointToWorldFrame(o);
        out.past = Math.max(out.past, Math.abs(w.x) - CABINET.halfW, Math.abs(w.z) - CABINET.halfD);
      });
    }
  };
  sm.pressButton1();
  while (sm.getState() === STATES.MOVING_X && sm.getGantryTarget().x < x) step();
  sm.releaseButton1();
  sm.pressButton2();
  while (sm.getState() === STATES.MOVING_Z && sm.getGantryTarget().z > z) step();
  sm.releaseButton2();
  while (sm.getState() !== STATES.IDLE && out.seconds < 20) {
    step();
    out.seconds += 1 / 120;
  }
  stepMany(sim, 60);
  out.endAngles = sim.getProngAngles().angles;
  out.endHeadY = head.position.y;
  return out;
}

test('the arms catch on the chute panels, ramps, walls and bed, and always come free', () => {
  const clear = dropOnEmptyBed(0.59, 0.02);
  const spots = {
    'side panel': [[0.5, 0.02], 'panel'],
    'back panel': [[-0.4, 0.26], 'panel'],
    'back ramp': [[0.3, -0.28], 'wall'],
    'right wall': [[0.62, 0.1], 'wall'],
    bed: [[0.59, 0.02], 'bed'],
  };
  for (const [name, [[x, z], kind]] of Object.entries(spots)) {
    const r = dropOnEmptyBed(x, z);
    assert.ok(r.touched.has(kind), `${name}: touched only ${[...r.touched]}`);
    const hit = r.hits.find((h) => h.kind === kind);
    assert.ok(hit && hit.impact > 0.1, `${name}: a hard hit must be reported with its kind`);
    // The bed is only reached when the arms close; the others are met on the way down and push an arm aside
    if (name !== 'bed') assert.ok(r.flex > 0.03, `${name}: no arm was pushed aside (${r.flex.toFixed(3)} rad)`);
    if (name === 'side panel' || name === 'back ramp') {
      assert.ok(r.dropEndY > clear.dropEndY + 0.03, `${name}: the claw must stop high, ${r.dropEndY.toFixed(2)} vs ${clear.dropEndY.toFixed(2)}`);
    }
  }
});

test('no drop position jams the claw, throws it about or pushes an arm through the glass', () => {
  const g = CABINET.gantry;
  for (const fx of [0, 0.25, 0.5, 0.75, 0.86, 1]) {
    for (const fz of [0, 0.35, 0.7, 1]) {
      const x = g.homeX + fx * (g.maxX - g.homeX);
      const z = g.homeZ + fz * (g.minZ - g.homeZ);
      const r = dropOnEmptyBed(x, z);
      const at = `at ${x.toFixed(2)}, ${z.toFixed(2)}`;
      assert.ok(r.seconds < 10, `${at}: the turn took ${r.seconds.toFixed(1)} s`);
      assert.ok(r.spin < 10 && r.speed < 3, `${at}: spin ${r.spin.toFixed(1)}, speed ${r.speed.toFixed(1)}`);
      assert.ok(r.past < 0, `${at}: an arm went ${r.past.toFixed(2)} m through the glass`);
      assert.ok(Math.abs(r.endHeadY - g.topHeadY) < 0.02, `${at}: the head must return to the top`);
      for (const a of r.endAngles) assert.ok(Math.abs(a - CLAW_GEOM.openAngle) < 0.08, `${at}: an arm stayed at ${a.toFixed(2)}`);
      // Releasing over the chute touches neither the panels nor the bed
      assert.ok(!r.hits.some((h) => h.state === STATES.RETURNING && h.kind !== 'wall'), `${at}: caught on the way home`);
    }
  }
});

test('nothing jams for good in the chute: random drops fall through, and what is left on the panels gets staff help', () => {
  // Stiff golden contacts once held the cat across the opening with over 1000 N
  let seed = 11;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const gauss = () => Math.sqrt(-2 * Math.log(rand())) * Math.cos(2 * Math.PI * rand());
  const { homeX, homeZ } = CABINET.gantry;
  for (const machine of MACHINES.filter((m) => m.featuredPrizeId)) {
    const sim = createPhysicsWorld({ machine });
    let left = 0;
    for (let n = 0; n < (machine.id === 'tsuki' ? 120 : 40); n++) { // the moon once stood on its horns in there
      sim.resetPrizes();
      sim.setGantryTarget(homeX, homeZ);
      sim.setClawState(STATES.RETURNING);
      stepMany(sim, 60);
      const { body } = sim.getPrizes()[0];
      body.position.set(homeX, 0.8, homeZ);
      body.quaternion.set(gauss(), gauss(), gauss(), gauss());
      body.quaternion.normalize();
      sim.setClawState(STATES.RELEASING);
      stepMany(sim, 110);
      sim.setClawState(STATES.IDLE);
      for (let i = 0; i < 600 && sim.getPrizes().length; i++) sim.step(1 / 120);
      if (!sim.getPrizes().length) continue;
      left++;
      assert.ok(body.position.y > 0.06, `${machine.id} came to rest inside the chute without counting as a win`);
      const force = Math.max(0, ...sim.world.contacts.filter((c) => c.bi === body || c.bj === body).map((c) => c.multiplier));
      assert.ok(force < 100, `${machine.id} is wedged with ${force.toFixed(0)} N`);
    }
    assert.ok(left <= 3, `${machine.id}: ${left} of 40 drops stayed out of the chute`);
  }
});

test('a prize that two drops could not shift from the chute is reported as stranded', () => {
  const sim = createPhysicsWorld({ machine: getMachine('shiba') });
  const { body } = sim.getPrizes()[0];
  const hold = () => {
    body.position.set(-0.5, 0.45, 0.3);
    body.velocity.setZero();
  };
  for (const expected of [0, 1]) {
    hold();
    sim.setClawState(STATES.DROPPING);
    sim.setClawState(STATES.IDLE);
    assert.equal(sim.getStrandedPrizes().length, expected);
  }
  body.position.x -= 0.2;
  assert.equal(sim.getStrandedPrizes().length, 0, 'A prize that moved gets another chance');
});

test('a prize at the edge of the reach is stranded after two drops aimed at it that did not shift it', () => {
  const run = (aimX) => {
    const sim = createPhysicsWorld({ machine: getMachine('neko') });
    const { body } = sim.getPrizes()[0];
    const flags = [];
    for (let n = 0; n < 3; n++) {
      body.position.set(-0.23, 0.49, -0.52); // resting on the back ramp and the chute panel
      body.velocity.setZero();
      flags.push(sim.getStrandedPrizes().length);
      sim.setGantryTarget(aimX, CABINET.gantry.minZ);
      sim.setClawState(STATES.DROPPING);
      sim.setClawState(STATES.IDLE);
    }
    return flags;
  };
  assert.deepEqual(run(-0.23), [0, 0, 1]);
  assert.deepEqual(run(0.5), [0, 0, 0], 'Drops aimed elsewhere do not count');
});

test('featured prizes are put down a little differently each time, within their spawn range', () => {
  const { spawnShift, spawnTurn, spawn } = getMachine('kuma').catalog[0];
  let next = 0;
  const sim = createPhysicsWorld({ machine: getMachine('kuma'), rng: () => next });
  const place = (v) => {
    next = v;
    sim.resetPrizes();
    const { position, quaternion } = sim.getPrizes()[0].body;
    return { x: position.x, z: position.z, yaw: 2 * Math.atan2(quaternion.y, quaternion.w) };
  };
  const [a, mid, b] = [0, 0.5, 1].map(place);
  assert.ok(Math.abs(mid.x - spawn[0]) < 1e-9 && Math.abs(mid.z - spawn[2]) < 1e-9);
  assert.ok(Math.abs(b.x - a.x - 2 * spawnShift) < 1e-9);
  assert.ok(Math.abs(b.yaw - a.yaw - 2 * spawnTurn) < 1e-6);
});

test('a prize on its way down the chute counts as falling, a resting one does not', () => {
  const physics = createPhysicsWorld({ machine: getMachine('kuma') });
  for (let i = 0; i < 240; i++) physics.step(1 / 120);
  assert.equal(physics.isPrizeFalling(), false);
  const { chute } = CABINET;
  const { body } = physics.getPrizes()[0];
  body.wakeUp();
  body.position.set((chute.minX + chute.maxX) / 2, 0.6, (chute.minZ + chute.maxZ) / 2);
  body.velocity.set(0, -1, 0);
  assert.equal(physics.isPrizeFalling(), true);
});
