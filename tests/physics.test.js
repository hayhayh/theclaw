import test from 'node:test';
import assert from 'node:assert/strict';
import { CABINET, PRIZE_CATALOG, STATES, TUNING_DEFAULTS, TUNING_PRESETS } from '../src/config.js';
import { createPhysicsWorld } from '../src/physics.js';

function stepMany(sim, steps, dt = 1 / 120) {
  for (let i = 0; i < steps; i++) {
    sim.step(dt);
  }
}

test('physics world spawns 8-10 distinct prizes with valid physics properties', () => {
  const sim = createPhysicsWorld();
  const prizes = sim.getPrizes();
  assert.ok(prizes.length >= 8 && prizes.length <= 10, `Expected 8-10 prizes, got ${prizes.length}`);

  const types = new Set(prizes.map((p) => p.spec.type));
  assert.ok(types.has('box'), 'Must include figure box prizes');
  assert.ok(types.has('plushie'), 'Must include multi-sphere plushie prizes');
  assert.ok(types.has('capsule'), 'Must include capsule sphere prizes');
  assert.ok(types.has('golden'), 'Must include rare golden prize');

  // Verify plushies are multi-sphere compound bodies
  const plushie = prizes.find((p) => p.spec.type === 'plushie');
  assert.ok(plushie.body.shapes.length >= 3, 'Plushie must be a multi-sphere compound body (body + head + ears)');

  // Verify boxes have off-center mass (non-zero shape offset or ballast sub-shape)
  const box = prizes.find((p) => p.spec.type === 'box');
  assert.ok(box.body.shapes.length >= 2, 'Figure box must have off-center mass ballast shape');

  // Verify capsule has lower friction than plushie
  const capsule = prizes.find((p) => p.spec.type === 'capsule');
  assert.ok(capsule.spec.friction < plushie.spec.friction, 'Capsule must have lower friction than plushie');

  // Verify golden prize starts near the back-right corner
  const golden = prizes.find((p) => p.spec.type === 'golden');
  assert.ok(golden.body.position.x > 0.5 && golden.body.position.z < -0.35, 'Golden prize should be tucked near back-right corner');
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

test('claw grip strength and friction sliders dynamically update physics and affect holding capability', () => {
  // Test generous vs brutal grip on a centered plushie
  const runGrabTrial = (gripStrength, clawFriction, offsetX = 0) => {
    const sim = createPhysicsWorld();
    sim.setTuning({ gripStrength, clawFriction, dropDepth: 0.90 });
    stepMany(sim, 180, 1 / 120); // let prizes settle

    const plushie = sim.getPrizes().find((p) => p.spec.id === 'plush-shiba');
    const targetX = plushie.body.position.x + offsetX;
    const targetZ = plushie.body.position.z;

    // Position gantry directly over plushie (or offset)
    sim.setGantryTarget(targetX, targetZ);
    sim.setClawState(STATES.IDLE);
    stepMany(sim, 120, 1 / 120);

    // Drop
    sim.setClawState(STATES.DROPPING);
    let reachedBottom = false;
    for (let i = 0; i < 520; i++) {
      const res = sim.step(1 / 120);
      if (res.dropComplete) {
        reachedBottom = true;
        break;
      }
    }
    assert.ok(reachedBottom, 'Claw should complete drop cleanly');

    // Grab
    sim.setClawState(STATES.GRABBING);
    stepMany(sim, 100, 1 / 120);

    // Lift
    sim.setClawState(STATES.LIFTING);
    let maxPrizeY = plushie.body.position.y;
    for (let i = 0; i < 520; i++) {
      const res = sim.step(1 / 120);
      if (plushie.body.position.y > maxPrizeY) {
        maxPrizeY = plushie.body.position.y;
      }
      if (res.liftComplete) break;
    }
    return {
      maxPrizeY,
      endPrizeY: plushie.body.position.y,
      constraintsCount: sim.world.constraints.length,
    };
  };

  const generous = runGrabTrial(0.95, 1.15, 0);
  const brutal = runGrabTrial(0.08, 0.12, 0);

  // Ensure NO extra constraints (no welding / locking prizes to claw!)
  assert.equal(generous.constraintsCount, 3, 'World must ONLY have the 3 prong HingeConstraints (never weld prizes)');

  // Generous grip on centered plushie lifts significantly higher than brutal weak slippery grip
  assert.ok(
    generous.maxPrizeY > 0.55,
    `Generous centered grab should lift plushie meaningfully, got maxY=${generous.maxPrizeY.toFixed(3)}`
  );
  assert.ok(
    generous.endPrizeY > brutal.endPrizeY + 0.15 || generous.maxPrizeY > brutal.maxPrizeY + 0.25,
    `Generous grip (max=${generous.maxPrizeY.toFixed(3)}, end=${generous.endPrizeY.toFixed(3)}) must outperform brutal grip (max=${brutal.maxPrizeY.toFixed(3)}, end=${brutal.endPrizeY.toFixed(3)})`
  );
});

test('dropDepth slider controls how low the claw descends', () => {
  const measureDropY = (dropDepth) => {
    const sim = createPhysicsWorld();
    sim.setTuning({ ...TUNING_DEFAULTS, dropDepth });
    // Move over an empty area of playfield well clear of walls and prizes
    sim.setGantryTarget(0.72, 0.68);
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
  target.body.position.set(CABINET.chute.centerX, 0.45, CABINET.chute.centerZ);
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
  const mechaSpec = PRIZE_CATALOG.find((p) => p.id === 'box-mecha');
  assert.ok(Math.abs(resetBox.body.position.x - mechaSpec.spawn[0]) < 0.05, 'Staff Reset must restore prize spawn positions');
});

test('Namco Clena 4-stage voltage drop loosens grip mid-lift and presets stay monotonic (Generous > Standard > Brutal)', () => {
  const runPresetLift = (preset, prizeId) => {
    const sim = createPhysicsWorld();
    sim.setTuning(preset);
    stepMany(sim, 260, 1 / 120);
    const p = sim.getPrizes().find((x) => x.spec.id === prizeId);
    const startY = p.body.position.y;
    sim.setGantryTarget(p.body.position.x, p.body.position.z);
    stepMany(sim, 120, 1 / 120);
    sim.setClawState(STATES.DROPPING);
    for (let i = 0; i < 520; i++) if (sim.step(1 / 120).dropComplete) break;
    sim.setClawState(STATES.GRABBING);
    stepMany(sim, 90, 1 / 120);
    const grabTorque = sim.getActiveTorqueNm();
    const grabPhase = sim.getGripPhase();
    sim.setClawState(STATES.LIFTING);
    let maxY = startY;
    let loosenedTorque = grabTorque;
    let sawLoosenedPhase = false;
    for (let i = 0; i < 520; i++) {
      const r = sim.step(1 / 120);
      if (p.body.position.y > maxY) maxY = p.body.position.y;
      if (sim.getGripPhase() === 'LOOSENED') {
        sawLoosenedPhase = true;
        loosenedTorque = sim.getActiveTorqueNm();
      }
      if (r.liftComplete) break;
    }
    return {
      maxLift: maxY - startY,
      endLift: p.body.position.y - startY,
      grabTorque,
      loosenedTorque,
      grabPhase,
      sawLoosenedPhase,
    };
  };

  const genShiba = runPresetLift(TUNING_PRESETS.generous, 'plush-shiba');
  const stdShiba = runPresetLift(TUNING_PRESETS.standard, 'plush-shiba');
  const bruShiba = runPresetLift(TUNING_PRESETS.brutal, 'plush-shiba');

  // Verify authentic Namco Clena voltage drop (grip loosens mid-lift!)
  assert.equal(stdShiba.grabPhase, 'GRAB');
  assert.ok(stdShiba.sawLoosenedPhase, 'Standard lift must enter LOOSENED voltage-drop phase');
  assert.ok(
    stdShiba.loosenedTorque < stdShiba.grabTorque * 0.65,
    `Standard grip must genuinely loosen mid-lift: grab=${stdShiba.grabTorque.toFixed(2)} loosened=${stdShiba.loosenedTorque.toFixed(2)}`
  );

  // Verify strict monotonic difficulty: Generous holds high, Standard is challenging (loosens!), Brutal is weakest
  assert.ok(genShiba.endLift > 0.55, `Generous centered plushie should hold high, got ${genShiba.endLift.toFixed(2)}`);
  assert.ok(
    genShiba.grabTorque > stdShiba.grabTorque && stdShiba.grabTorque > bruShiba.grabTorque,
    `Torque ordering must be Generous (${genShiba.grabTorque.toFixed(2)}) > Standard (${stdShiba.grabTorque.toFixed(2)}) > Brutal (${bruShiba.grabTorque.toFixed(2)})`
  );
  assert.ok(
    stdShiba.endLift < genShiba.endLift - 0.15,
    `Standard arcade grip (${stdShiba.endLift.toFixed(2)}) must be genuinely weaker than Generous (${genShiba.endLift.toFixed(2)})`
  );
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
  assert.equal(sim.world.constraints.length, 2, 'World must have exactly 2 HingeConstraints');

  // Switch back to 3-prong claw
  sim.setProngCount(3);
  assert.equal(sim.getProngCount(), 3);
  const claw3 = sim.getClawBodies();
  assert.equal(claw3.prongs.length, 3, 'Must create 3 dynamic prong bodies');
  assert.equal(claw3.hinges.length, 3, 'Must create 3 HingeConstraints');
  assert.equal(sim.world.constraints.length, 3, 'World must have exactly 3 HingeConstraints');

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

test('mid-lift voltage loosening is subtle (empty prongs do NOT visibly spring open mid-air)', () => {
  const sim = createPhysicsWorld({ catalog: [] });
  sim.setTuning(TUNING_PRESETS.standard);
  sim.setGantryTarget(0, 0);
  stepMany(sim, 100, 1 / 120);

  // Close empty claw in GRABBING
  sim.setClawState(STATES.GRABBING);
  stepMany(sim, 100, 1 / 120);
  const closedBeforeLift = sim.getProngAngles().angles.slice();

  // Enter LIFTING through LOOSENED voltage-drop phase with empty claw
  sim.setClawState(STATES.LIFTING);
  let maxOutwardFlare = 0;
  let sawLoosened = false;
  for (let i = 0; i < 240; i++) {
    sim.step(1 / 120);
    if (sim.getGripPhase() === 'LOOSENED') {
      sawLoosened = true;
      const cur = sim.getProngAngles().angles;
      for (let j = 0; j < cur.length; j++) {
        maxOutwardFlare = Math.max(maxOutwardFlare, cur[j] - closedBeforeLift[j]);
      }
    }
  }

  assert.ok(sawLoosened, 'Empty lift must still pass through LOOSENED phase');
  assert.ok(
    maxOutwardFlare < 0.08,
    `Empty prongs must NOT visibly pop/spring open during LOOSENED phase, got flare=${maxOutwardFlare.toFixed(3)} rad`
  );
});

test('plushies land with soft cotton-stuffed damping instead of rubber-ball bounce', () => {
  const shibaSpec = PRIZE_CATALOG.find((p) => p.id === 'plush-shiba');
  const sim = createPhysicsWorld({ catalog: [shibaSpec] });
  const shiba = sim.getPrizes()[0];
  // Drop shiba cleanly from height 0.95m onto flat playfield floor
  shiba.body.position.set(0.2, 0.95, 0.1);
  shiba.body.velocity.set(0, 0, 0);
  shiba.body.angularVelocity.set(0, 0, 0);
  shiba.body.quaternion.set(0, 0, 0, 1);

  let hitFloor = false;
  let maxReboundVy = 0;
  for (let i = 0; i < 240; i++) {
    sim.step(1 / 120);
    const y = shiba.body.position.y;
    const vy = shiba.body.velocity.y;
    if (!hitFloor && y < 0.24) {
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
  const sim = createPhysicsWorld();
  const plushies = sim.getPrizes().filter((p) => p.spec.type === 'plushie');
  assert.equal(plushies.length, 5, 'Should have 5 distinct plushies');

  const variants = new Set(plushies.map((p) => p.spec.shapeVariant));
  assert.equal(variants.size, 5, `All 5 plushies should have distinct shapeVariants, got ${[...variants].join(', ')}`);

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
