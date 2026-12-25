import * as CANNON from 'cannon-es';
import { CABINET, PRIZE_CATALOG, STATES, TUNING_DEFAULTS } from './config.js';

export const COLLISION_GROUPS = Object.freeze({
  STATIC: 1,
  PRIZE: 2,
  CLAW_HEAD: 4,
  CLAW_PRONG: 8,
});

// Prong geometry constants (shared with 3D renderer so visuals match physics 1:1)
// Authentic Japanese UFO Catcher curved arms + angled silicone-rubber grip pads:
// prizes are held by genuine capped hinge torque + ContactMaterial friction (never self-locking shelves!).
export const CLAW_GEOM = {
  headRadius: 0.13,
  headHeight: 0.12,
  pivotOffsetX: 0.055,
  pivotOffsetY: -0.04,
  prongPivotLocalY: 0.18,
  prongDepthZ: 0.11,
  openAngle: 0.56,
  closedAngle: -0.16,
  // Segments defined in prong-local coords for side = +1 (right prong); mirror X for left (-1)
  // Shoulder pivot is at (0, +0.18, 0)
  segments: [
    // Upper arm: (0, 0.18) -> (0.175, 0.01)
    { cx: 0.088, cy: 0.095, hx: 0.021, hy: 0.122, hz: 0.044, rotZ: 0.78 },
    // Lower arm: (0.175, 0.01) -> (0.120, -0.175)
    { cx: 0.148, cy: -0.082, hx: 0.020, hy: 0.105, hz: 0.048, rotZ: -0.28 },
    // Authentic gently curved silicone friction tip (slightly downward-inward, NOT a flat self-locking shelf!)
    { cx: 0.090, cy: -0.205, hx: 0.036, hy: 0.020, hz: 0.056, rotZ: -0.58 },
  ],
};

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function getZRotation(q) {
  // Extract signed Z angle for a body rotating primarily around Z
  return 2 * Math.atan2(q.z, q.w);
}

export function createPhysicsWorld(options = {}) {
  const {
    onPrizeWon = () => {},
    onChuteThud = () => {},
    onClawContact = () => {},
    catalog = PRIZE_CATALOG,
  } = options;

  const world = new CANNON.World({
    gravity: new CANNON.Vec3(0, -9.82, 0),
  });
  world.broadphase = new CANNON.SAPBroadphase(world);
  world.allowSleep = false;
  world.solver.iterations = 24;
  world.solver.tolerance = 0.0005;

  // Materials
  const floorMat = new CANNON.Material('floor');
  const wallMat = new CANNON.Material('wall');
  const clawMat = new CANNON.Material('claw');
  const boxMat = new CANNON.Material('box');
  const plushMat = new CANNON.Material('plush');
  const capsuleMat = new CANNON.Material('capsule');
  const goldenMat = new CANNON.Material('golden');

  const prizeMaterials = {
    box: boxMat,
    plushie: plushMat,
    capsule: capsuleMat,
    golden: goldenMat,
  };

  // Floor & wall contacts
  const addCM = (m1, m2, friction, restitution) => {
    const cm = new CANNON.ContactMaterial(m1, m2, {
      friction,
      restitution,
      contactEquationStiffness: 1e7,
      contactEquationRelaxation: 3,
      frictionEquationStiffness: 1e7,
      frictionEquationRelaxation: 3,
    });
    world.addContactMaterial(cm);
    return cm;
  };

  addCM(floorMat, boxMat, 0.48, 0.10);
  addCM(floorMat, plushMat, 0.72, 0.28);
  addCM(floorMat, capsuleMat, 0.22, 0.35);
  addCM(floorMat, goldenMat, 0.45, 0.14);

  addCM(wallMat, boxMat, 0.20, 0.15);
  addCM(wallMat, plushMat, 0.30, 0.30);
  addCM(wallMat, capsuleMat, 0.10, 0.35);
  addCM(wallMat, goldenMat, 0.20, 0.18);

  // Prize-to-prize contacts
  addCM(boxMat, boxMat, 0.42, 0.12);
  addCM(plushMat, plushMat, 0.65, 0.30);
  addCM(capsuleMat, capsuleMat, 0.14, 0.40);
  addCM(boxMat, plushMat, 0.50, 0.20);
  addCM(boxMat, capsuleMat, 0.20, 0.25);
  addCM(plushMat, capsuleMat, 0.25, 0.30);
  addCM(goldenMat, boxMat, 0.35, 0.15);
  addCM(goldenMat, plushMat, 0.45, 0.22);
  addCM(goldenMat, capsuleMat, 0.18, 0.28);

  // Claw-to-prize ContactMaterials (dynamically scaled by Claw Friction slider!)
  const clawContactMaterials = {
    box: addCM(clawMat, boxMat, 0.65, 0.05),
    plushie: addCM(clawMat, plushMat, 0.95, 0.08),
    capsule: addCM(clawMat, capsuleMat, 0.24, 0.08),
    golden: addCM(clawMat, goldenMat, 0.62, 0.05),
  };
  addCM(clawMat, floorMat, 0.18, 0.04);
  addCM(clawMat, wallMat, 0.0, 0.02);

  // Build static cabinet colliders (L-floor, walls, recessed chute pit, acrylic barrier lip)
  const staticBodies = [];
  function addStaticBox(hx, hy, hz, x, y, z, material = wallMat) {
    const body = new CANNON.Body({
      mass: 0,
      material,
      collisionFilterGroup: COLLISION_GROUPS.STATIC,
      collisionFilterMask: COLLISION_GROUPS.PRIZE | COLLISION_GROUPS.CLAW_HEAD | COLLISION_GROUPS.CLAW_PRONG,
    });
    body.addShape(new CANNON.Box(new CANNON.Vec3(hx, hy, hz)));
    body.position.set(x, y, z);
    world.addBody(body);
    staticBodies.push(body);
    return body;
  }

  const { halfW, halfD, height, wallThickness, chute } = CABINET;
  const floorThick = 0.12;

  // L-shaped playfield floor (top surface at Y = 0)
  // 1) Right slab: X in [chute.maxX, +halfW], Z in [-halfD, +halfD]
  const rightSlabW = halfW - chute.maxX;
  addStaticBox(
    rightSlabW / 2,
    floorThick / 2,
    halfD,
    chute.maxX + rightSlabW / 2,
    -floorThick / 2,
    0,
    floorMat
  );

  // 2) Back-left slab: X in [-halfW, chute.maxX], Z in [-halfD, chute.minZ]
  const backLeftW = chute.maxX - (-halfW);
  const backLeftD = chute.minZ - (-halfD);
  addStaticBox(
    backLeftW / 2,
    floorThick / 2,
    backLeftD / 2,
    -halfW + backLeftW / 2,
    -floorThick / 2,
    -halfD + backLeftD / 2,
    floorMat
  );

  // Recessed chute pit floor & interior walls
  const chuteW = chute.maxX - chute.minX;
  const chuteD = chute.maxZ - chute.minZ;
  const chuteFloorBody = addStaticBox(
    chuteW / 2 + 0.05,
    0.06,
    chuteD / 2 + 0.05,
    chute.centerX,
    -chute.depth - 0.06,
    chute.centerZ,
    floorMat
  );
  // Chute inner right wall (below floor)
  addStaticBox(
    0.04,
    chute.depth / 2,
    chuteD / 2,
    chute.maxX + 0.04,
    -chute.depth / 2,
    chute.centerZ,
    wallMat
  );
  // Chute inner back wall (below floor)
  addStaticBox(
    chuteW / 2,
    chute.depth / 2,
    0.04,
    chute.centerX,
    -chute.depth / 2,
    chute.minZ - 0.04,
    wallMat
  );

  // Clear acrylic barrier lip around chute opening (above floor)
  const bH = chute.barrierHeight;
  const bT = chute.barrierThickness;
  // Right acrylic barrier along X = chute.maxX
  addStaticBox(bT / 2, bH / 2, chuteD / 2 + bT / 2, chute.maxX, bH / 2, chute.centerZ, wallMat);
  // Back acrylic barrier along Z = chute.minZ
  addStaticBox(chuteW / 2 + bT / 2, bH / 2, bT / 2, chute.centerX, bH / 2, chute.minZ, wallMat);

  // 4 outer cabinet walls spanning full vertical height (pit bottom to roof)
  const totalWallH = height + chute.depth + 0.3;
  const wallCenterY = (height - chute.depth) / 2;
  // Left wall (-X)
  addStaticBox(wallThickness / 2, totalWallH / 2, halfD + wallThickness, -halfW - wallThickness / 2, wallCenterY, 0, wallMat);
  // Right wall (+X)
  addStaticBox(wallThickness / 2, totalWallH / 2, halfD + wallThickness, halfW + wallThickness / 2, wallCenterY, 0, wallMat);
  // Back wall (-Z)
  addStaticBox(halfW + wallThickness, totalWallH / 2, wallThickness / 2, 0, wallCenterY, -halfD - wallThickness / 2, wallMat);
  // Front glass wall (+Z)
  addStaticBox(halfW + wallThickness, totalWallH / 2, wallThickness / 2, 0, wallCenterY, halfD + wallThickness / 2, wallMat);

  // Subtle angled perimeter bumper rails along unreachable outer edges (right, front-right, back)
  // so spherical capsules and plushies roll back into playable gantry reach instead of getting trapped!
  function addSlopedBumper(hx, hy, hz, x, y, z, axis, angle) {
    const body = new CANNON.Body({
      mass: 0,
      material: wallMat,
      collisionFilterGroup: COLLISION_GROUPS.STATIC,
      collisionFilterMask: COLLISION_GROUPS.PRIZE,
    });
    body.addShape(new CANNON.Box(new CANNON.Vec3(hx, hy, hz)));
    body.position.set(x, y, z);
    body.quaternion.setFromAxisAngle(axis, angle);
    world.addBody(body);
    staticBodies.push(body);
  }
  // Right edge bumper (slopes inward toward -X)
  addSlopedBumper(0.11, 0.03, halfD, halfW - 0.05, 0.05, 0, new CANNON.Vec3(0, 0, 1), 0.68);
  // Front-right edge bumper (right of drop chute, slopes inward toward -Z)
  const frontRightW = halfW - chute.maxX;
  addSlopedBumper(frontRightW / 2, 0.03, 0.12, chute.maxX + frontRightW / 2, 0.055, halfD - 0.06, new CANNON.Vec3(1, 0, 0), -0.68);
  // Back edge bumper (slopes inward toward +Z)
  addSlopedBumper(halfW, 0.03, 0.10, 0, 0.05, -halfD + 0.05, new CANNON.Vec3(1, 0, 0), 0.68);

  // --- Build Hinged 2-Prong UFO Claw ---
  const gantryTarget = {
    x: CABINET.gantry.homeX,
    z: CABINET.gantry.homeZ,
  };
  let targetHeadY = CABINET.gantry.topHeadY;
  let clawState = STATES.IDLE;
  let desiredOpen = true;
  let dropStallTimer = 0;
  let dropElapsed = 0;
  let liftElapsed = 0;

  // Dynamic claw head suspended by spring-damped cable from gantry
  const clawHead = new CANNON.Body({
    mass: 2.6,
    material: clawMat,
    linearDamping: 0.45,
    angularDamping: 0.95,
    angularFactor: new CANNON.Vec3(0, 0, 0), // head stays level vertically on gantry rod
    collisionFilterGroup: COLLISION_GROUPS.CLAW_HEAD,
    collisionFilterMask: COLLISION_GROUPS.PRIZE | COLLISION_GROUPS.STATIC,
  });
  clawHead.addShape(new CANNON.Cylinder(CLAW_GEOM.headRadius, CLAW_GEOM.headRadius * 0.9, CLAW_GEOM.headHeight, 12));
  clawHead.position.set(gantryTarget.x, targetHeadY, gantryTarget.z);
  world.addBody(clawHead);

  let headHitPrize = false;
  clawHead.addEventListener('collide', (ev) => {
    if (ev.body && ev.body.collisionFilterGroup === COLLISION_GROUPS.PRIZE) {
      headHitPrize = true;
      onClawContact();
    }
  });

  function createProng(side) {
    const body = new CANNON.Body({
      mass: 0.32,
      material: clawMat,
      linearDamping: 0.22,
      angularDamping: 0.35,
      collisionFilterGroup: COLLISION_GROUPS.CLAW_PRONG,
      // Prongs collide with prizes and cabinet static walls/floor, NOT with head or each other
      collisionFilterMask: COLLISION_GROUPS.PRIZE | COLLISION_GROUPS.STATIC,
    });

    for (const seg of CLAW_GEOM.segments) {
      const box = new CANNON.Box(new CANNON.Vec3(seg.hx, seg.hy, seg.hz));
      const offset = new CANNON.Vec3(side * seg.cx, seg.cy, 0);
      const q = new CANNON.Quaternion();
      q.setFromAxisAngle(new CANNON.Vec3(0, 0, 1), side * seg.rotZ);
      body.addShape(box, offset, q);
    }

    // Position prong so its pivot aligns with head shoulder
    const pivotWorldX = clawHead.position.x + side * CLAW_GEOM.pivotOffsetX;
    const pivotWorldY = clawHead.position.y + CLAW_GEOM.pivotOffsetY;
    body.position.set(pivotWorldX, pivotWorldY - CLAW_GEOM.prongPivotLocalY, clawHead.position.z);

    // Start in open angle
    body.quaternion.setFromAxisAngle(new CANNON.Vec3(0, 0, 1), side * CLAW_GEOM.openAngle);
    world.addBody(body);

    const hinge = new CANNON.HingeConstraint(clawHead, body, {
      pivotA: new CANNON.Vec3(side * CLAW_GEOM.pivotOffsetX, CLAW_GEOM.pivotOffsetY, 0),
      axisA: new CANNON.Vec3(0, 0, 1),
      pivotB: new CANNON.Vec3(0, CLAW_GEOM.prongPivotLocalY, 0),
      axisB: new CANNON.Vec3(0, 0, 1),
      collideConnected: false,
    });
    hinge.enableMotor();
    world.addConstraint(hinge);

    return { body, hinge, side };
  }

  const leftProngObj = createProng(-1);
  const rightProngObj = createProng(+1);
  const prongs = [leftProngObj, rightProngObj];

  // Tuning parameters
  const tuning = { ...TUNING_DEFAULTS };

  function applyFrictionTuning() {
    // Scale claw contact friction by clawFriction slider (default ~0.68)
    const f = clamp(tuning.clawFriction, 0.05, 1.5);
    clawContactMaterials.plushie.friction = f * 1.38;
    clawContactMaterials.box.friction = f * 0.95;
    clawContactMaterials.golden.friction = f * 0.92;
    clawContactMaterials.capsule.friction = f * 0.34; // capsules stay noticeably slipperier!
  }

  function setTuning(partial) {
    if (partial.gripStrength !== undefined) {
      tuning.gripStrength = clamp(Number(partial.gripStrength), 0.02, 1.0);
    }
    if (partial.clawFriction !== undefined) {
      tuning.clawFriction = clamp(Number(partial.clawFriction), 0.05, 1.5);
      applyFrictionTuning();
    }
    if (partial.dropDepth !== undefined) {
      tuning.dropDepth = clamp(Number(partial.dropDepth), 0.0, 1.0);
    }
  }

  function getTuning() {
    return { ...tuning };
  }

  applyFrictionTuning();

  function getMinDropHeadY() {
    // dropDepth = 1.0 -> 0.495 (closed tips skim ~2.5cm above floor cleanly without jamming)
    // dropDepth = 0.0 -> 0.78 (shallow brutal drop)
    return 0.78 - tuning.dropDepth * 0.285;
  }

  // --- Prize Spawning ---
  let prizes = [];
  const wonIdsThisRun = new Set();

  function buildPrizeBody(spec) {
    const mat = prizeMaterials[spec.type] || boxMat;
    const body = new CANNON.Body({
      mass: spec.mass,
      material: mat,
      linearDamping: spec.type === 'capsule' ? 0.08 : 0.18,
      angularDamping: spec.type === 'capsule' ? 0.12 : 0.25,
      collisionFilterGroup: COLLISION_GROUPS.PRIZE,
      collisionFilterMask:
        COLLISION_GROUPS.STATIC |
        COLLISION_GROUPS.PRIZE |
        COLLISION_GROUPS.CLAW_HEAD |
        COLLISION_GROUPS.CLAW_PRONG,
    });

    if (spec.type === 'box') {
      const [w, h, d] = spec.dims;
      const [ox, oy, oz] = spec.comOffset || [0.05, -0.02, 0];
      // Main visual box shifted opposite to comOffset so center-of-mass sits off-center inside the box!
      body.addShape(
        new CANNON.Box(new CANNON.Vec3(w / 2, h / 2, d / 2)),
        new CANNON.Vec3(-ox, -oy, -oz)
      );
      // Small internal ballast core at origin (adds off-center rotational inertia & tipping behavior)
      body.addShape(
        new CANNON.Sphere(Math.min(w, h, d) * 0.22),
        new CANNON.Vec3(0, 0, 0)
      );
    } else if (spec.type === 'plushie') {
      const r = spec.radius || 0.135;
      // Round belly body
      body.addShape(new CANNON.Sphere(r), new CANNON.Vec3(0, -0.02, 0));
      // Head slightly above
      body.addShape(new CANNON.Sphere(r * 0.78), new CANNON.Vec3(0, r * 1.12, 0.02));
      // Left & right ears (gives distinct grip geometry and cute silhouette)
      const earY = spec.species === 'bunny' ? r * 1.92 : r * 1.72;
      const earR = spec.species === 'bunny' ? r * 0.32 : r * 0.30;
      body.addShape(new CANNON.Sphere(earR), new CANNON.Vec3(-r * 0.52, earY, 0.01));
      body.addShape(new CANNON.Sphere(earR), new CANNON.Vec3(r * 0.52, earY, 0.01));
    } else if (spec.type === 'capsule') {
      const r = spec.radius || 0.145;
      body.addShape(new CANNON.Sphere(r));
    } else if (spec.type === 'golden') {
      const r = spec.radius || 0.15;
      // Weighted lucky cat / golden idol compound shape (wider base, round head, ears)
      body.addShape(new CANNON.Sphere(r * 0.95), new CANNON.Vec3(0, -0.04, 0));
      body.addShape(new CANNON.Sphere(r * 0.76), new CANNON.Vec3(0, r * 1.05, 0));
      body.addShape(new CANNON.Sphere(r * 0.26), new CANNON.Vec3(-r * 0.52, r * 1.65, 0));
      body.addShape(new CANNON.Sphere(r * 0.26), new CANNON.Vec3(r * 0.52, r * 1.65, 0));
    }

    body.position.set(spec.spawn[0], spec.spawn[1], spec.spawn[2]);
    if (spec.spawnYaw) {
      body.quaternion.setFromAxisAngle(new CANNON.Vec3(0, 1, 0), spec.spawnYaw);
    }

    // Track chute floor thud
    body.addEventListener('collide', (ev) => {
      if (ev.body === chuteFloorBody) {
        const impact = Math.abs(ev.contact.getImpactVelocityAlongNormal());
        if (impact > 0.6) {
          onChuteThud(impact, spec);
        }
      }
    });

    world.addBody(body);
    return { spec, body, won: false };
  }

  function spawnAllPrizes() {
    for (const p of prizes) {
      world.removeBody(p.body);
    }
    prizes = [];
    wonIdsThisRun.clear();
    for (const spec of catalog) {
      prizes.push(buildPrizeBody(spec));
    }
  }

  spawnAllPrizes();

  function getProngAngles() {
    // Positive = open outward, negative = closed inward
    const leftZ = getZRotation(leftProngObj.body.quaternion);
    const rightZ = getZRotation(rightProngObj.body.quaternion);
    return {
      left: -leftZ,
      right: rightZ,
    };
  }

  function getCloseTorqueNm() {
    // True torque in N*m per prong (converted to cannon-es impulse via * dt in updateProngMotors):
    // Balanced against an authentic outward return spring (0.56 N*m):
    // - slider floor (0.02): ~0.25 N*m -> limp, yields immediately
    // - brutal (0.22): ~0.68 N*m closing, drops to ~0.44 N*m holding -> lifts partway then slips/nudges!
    // - standard (0.58): ~1.75 N*m closing, ~1.40 N*m holding -> wins centered plushies/boxes, slips off-center/heavy!
    // - generous (0.90): ~4.10 N*m closing, ~3.90 N*m holding -> firm forgiving arcade grip
    return 0.24 + Math.pow(tuning.gripStrength, 1.85) * 4.7;
  }

  function updateProngMotors(dt) {
    const targetOpenAngle = desiredOpen ? CLAW_GEOM.openAngle : CLAW_GEOM.closedAngle;

    // CRITICAL cannon-es physics detail: HingeConstraint.setMotorMaxForce() clamps the
    // velocity-level impulse (N*m*s per step), NOT torque (N*m)! Multiply torque by dt!
    const baseCloseTorqueNm = getCloseTorqueNm();
    // Authentic Japanese UFO Catcher two-stage solenoid: holding torque during LIFTING/RETURNING
    // relaxes slightly on lower gripStrength settings so prizes lift partway, wobble, and slip naturally!
    const isHoldingPhase = clawState === STATES.LIFTING || clawState === STATES.RETURNING;
    const holdFactor = isHoldingPhase ? clamp(0.46 + 0.56 * tuning.gripStrength, 0.48, 1.0) : 1.0;
    const closeTorqueNm = baseCloseTorqueNm * holdFactor;

    const closeMaxImpulse = closeTorqueNm * dt;
    const openMaxImpulse = 14.0 * dt;
    const stopMaxImpulse = 16.0 * dt;

    // Authentic UFO Catcher outward return spring offsetting the prong arm's self-closing gravity torque
    const returnSpringTorque = 0.56;

    for (const { body, hinge, side } of prongs) {
      // Apply outward return spring torque around Z (+side*Z opens prong)
      body.torque.z += side * returnSpringTorque;

      const currentOpenAngle = side * getZRotation(body.quaternion);
      const err = targetOpenAngle - currentOpenAngle;

      const maxOpen = CLAW_GEOM.openAngle + 0.06;
      const minClosed = CLAW_GEOM.closedAngle - 0.04;

      // Gentle arcade closing speed so prongs cradle prizes instead of punting/extruding them!
      let speed = clamp(err * 4.4, -2.5, 2.5);
      let maxImpulse = desiredOpen ? openMaxImpulse : closeMaxImpulse;

      if (currentOpenAngle > maxOpen && speed > 0) {
        speed = -1.8;
        maxImpulse = openMaxImpulse;
      } else if (currentOpenAngle < minClosed) {
        // Hard inner mechanical stop prevents prongs crossing past each other
        if (speed <= 0) {
          speed = (minClosed - currentOpenAngle) * 4.0;
          maxImpulse = stopMaxImpulse;
        }
      }

      // In cannon-es HingeConstraint, positive motorSpeed drives bodyB with negative angular velocity
      // around axisB, so negate side * speed to move openAngle toward targetOpenAngle.
      hinge.setMotorSpeed(-side * speed);
      hinge.setMotorMaxForce(maxImpulse);
    }
  }

  function updateClawHeadSuspension(dt) {
    let dropComplete = false;
    let liftComplete = false;

    const minDropY = getMinDropHeadY();
    const topY = CABINET.gantry.topHeadY;
    let targetVy = 0;

    if (clawState === STATES.DROPPING) {
      dropElapsed += dt;
      targetVy = -CABINET.gantry.dropSpeed;
      targetHeadY = Math.max(minDropY, targetHeadY + targetVy * dt);
      if (targetHeadY <= minDropY + 0.001) {
        targetVy = 0;
      }

      // Detect real physical obstruction (landed on prize or floor): claw slowed down while target kept descending
      const lag = clawHead.position.y - targetHeadY;
      const stalled =
        (headHitPrize && clawHead.position.y < topY - 0.35 && Math.abs(clawHead.velocity.y) < 0.25) ||
        (lag > 0.085 && Math.abs(clawHead.velocity.y) < 0.14 && clawHead.position.y < topY - 0.25);
      if (stalled) {
        dropStallTimer += dt;
      } else {
        dropStallTimer = 0;
      }

      if (
        (targetHeadY <= minDropY + 0.004 && clawHead.position.y <= minDropY + 0.045) ||
        dropStallTimer > 0.20 ||
        dropElapsed > 2.6
      ) {
        targetHeadY = Math.max(minDropY, clawHead.position.y);
        dropComplete = true;
      }
    } else if (clawState === STATES.LIFTING) {
      liftElapsed += dt;
      targetVy = CABINET.gantry.liftSpeed;
      targetHeadY = Math.min(topY, targetHeadY + targetVy * dt);
      if (targetHeadY >= topY - 0.001) {
        targetVy = 0;
      }
      if ((targetHeadY >= topY - 0.004 && clawHead.position.y >= topY - 0.045) || liftElapsed > 3.2) {
        liftComplete = true;
      }
    } else if (clawState === STATES.RETURNING || clawState === STATES.RELEASING || clawState === STATES.IDLE || clawState === STATES.MOVING_X || clawState === STATES.WAIT_Z || clawState === STATES.MOVING_Z) {
      targetHeadY = topY;
    }

    headHitPrize = false;

    // Spring-damped suspension with velocity feedforward from gantry target (x, targetHeadY, z)
    const errX = gantryTarget.x - clawHead.position.x;
    const errY = targetHeadY - clawHead.position.y;
    const errZ = gantryTarget.z - clawHead.position.z;

    const kpXZ = 240;
    const kdXZ = 28;
    const kpY = 280;
    const kdY = 34;

    const fx = clamp(kpXZ * errX - kdXZ * clawHead.velocity.x, -120, 120);
    const fz = clamp(kpXZ * errZ - kdXZ * clawHead.velocity.z, -120, 120);

    // Gravity compensation (~3.24 kg * 9.82 ≈ 31.8 N) + PD vertical tracking with feedforward
    // Cap downward force during DROPPING so the claw rests gently rather than crushing prizes!
    let fy = 31.8 + kpY * errY + kdY * (targetVy - clawHead.velocity.y);
    if (clawState === STATES.DROPPING) {
      fy = clamp(fy, 4, 140);
    } else {
      fy = clamp(fy, -60, 200);
    }

    clawHead.force.x += fx;
    clawHead.force.y += fy;
    clawHead.force.z += fz;

    return { dropComplete, liftComplete };
  }

  function checkChuteSensor() {
    const wonThisStep = [];
    for (let i = prizes.length - 1; i >= 0; i--) {
      const p = prizes[i];
      if (p.won) continue;
      const { x, y, z } = p.body.position;
      const inChuteXZ =
        x >= chute.minX - 0.05 &&
        x <= chute.maxX + 0.02 &&
        z >= chute.minZ - 0.02 &&
        z <= chute.maxZ + 0.05;
      if (inChuteXZ && y < chute.sensorY) {
        p.won = true;
        wonIdsThisRun.add(p.spec.id);
        world.removeBody(p.body);
        prizes.splice(i, 1);
        wonThisStep.push(p.spec);
        onPrizeWon(p.spec);
      }
    }
    return wonThisStep;
  }

  function setGantryTarget(x, z) {
    gantryTarget.x = clamp(x, -halfW + 0.2, halfW - 0.2);
    gantryTarget.z = clamp(z, -halfD + 0.2, halfD - 0.2);
  }

  function setClawState(nextState) {
    if (nextState !== clawState) {
      clawState = nextState;
      dropStallTimer = 0;
      dropElapsed = 0;
      liftElapsed = 0;
      if (nextState === STATES.DROPPING) {
        targetHeadY = clawHead.position.y;
        desiredOpen = true;
      } else if (nextState === STATES.GRABBING) {
        desiredOpen = false;
      } else if (nextState === STATES.RELEASING || nextState === STATES.IDLE) {
        desiredOpen = true;
      }
    }
  }

  function setClawDesiredOpen(open) {
    desiredOpen = Boolean(open);
  }

  function resetPrizes() {
    spawnAllPrizes();
  }

  function step(dt = 1 / 120) {
    const clampedDt = Math.min(dt, 1 / 60);
    const { dropComplete, liftComplete } = updateClawHeadSuspension(clampedDt);
    updateProngMotors(clampedDt);
    world.step(clampedDt);
    const wonPrizes = checkChuteSensor();
    return { dropComplete, liftComplete, wonPrizes };
  }

  return {
    world,
    step,
    setGantryTarget,
    getGantryTarget: () => ({ ...gantryTarget }),
    setClawState,
    setClawDesiredOpen,
    getProngAngles,
    getCloseTorqueNm,
    getMinDropHeadY,
    setTuning,
    getTuning,
    resetPrizes,
    getPrizes: () => prizes,
    getClawBodies: () => ({
      head: clawHead,
      leftProng: leftProngObj.body,
      rightProng: rightProngObj.body,
      hinges: [leftProngObj.hinge, rightProngObj.hinge],
    }),
  };
}
