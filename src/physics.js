import * as CANNON from 'cannon-es';
import { CABINET, PRIZE_CATALOG, STATES, TUNING_DEFAULTS } from './config.js';

export const COLLISION_GROUPS = Object.freeze({
  STATIC: 1,
  PRIZE: 2,
  CLAW_HEAD: 4,
  CLAW_PRONG: 8,
});

// Prong geometry constants (shared with 3D renderer so visuals match physics 1:1)
// Authentic Japanese Namco Clena / SEGA UFO Catcher slender curved C-blade arms with silicone tip sleeves:
// long reach (~0.50m) & wide open span (~0.74m) for BIG stacked plushies; gentle -0.22 tip angle so high torque
// grips cleanly while Namco Clena mid-lift voltage drop causes dramatic, realistic wobbles and slips!
export const CLAW_GEOM = {
  headRadius: 0.14,
  headHeight: 0.125,
  pivotOffsetX: 0.092,
  pivotOffsetY: -0.04,
  prongPivotLocalY: 0.23,
  prongDepthZ: 0.095,
  openAngle: 0.56,
  closedAngle: -0.06,
  // Segments defined in prong-local coords (+X outward, +Y up):
  // Real SEGA UFO Catcher Triple curved C-arms with downward-tapered silicone tips (NOT flat L-hooks!)
  // Even when spread ~25° around a BIG plushie, the tip maintains a real downward slope so weak
  // passive holding current lets the plushie's own weight smoothly slip out without empty-claw flaring!
  segments: [
    // Slender curved upper stainless-steel blade: (0, 0.23) -> (0.195, 0.02)
    { cx: 0.098, cy: 0.125, hx: 0.014, hy: 0.148, hz: 0.032, rotZ: 0.76 },
    // Slender curved lower stainless-steel blade: (0.195, 0.02) -> (0.125, -0.21)
    { cx: 0.160, cy: -0.095, hx: 0.014, hy: 0.130, hz: 0.034, rotZ: -0.32 },
    // Downward-tapered silicone-rubber grip tip sleeve (steep -0.92 rad slope prevents self-locking ice-tongs!)
    { cx: 0.104, cy: -0.246, hx: 0.022, hy: 0.036, hz: 0.044, rotZ: -0.92 },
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
    onPrizeBounce = () => {},
    onGripLoosen = () => {},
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

  // Floor & wall contacts (soft cotton-stuffed compliance for plushMat, zero rubber-ball bounce!)
  const addCM = (m1, m2, friction, restitution, opts = {}) => {
    const cm = new CANNON.ContactMaterial(m1, m2, {
      friction,
      restitution,
      contactEquationStiffness: opts.stiffness ?? 1e7,
      contactEquationRelaxation: opts.relaxation ?? 3,
      frictionEquationStiffness: 1e7,
      frictionEquationRelaxation: 3,
    });
    world.addContactMaterial(cm);
    return cm;
  };

  const softPlushContact = { stiffness: 1.8e6, relaxation: 5.0 };

  addCM(floorMat, boxMat, 0.48, 0.10);
  addCM(floorMat, plushMat, 0.78, 0.03, softPlushContact);
  addCM(floorMat, capsuleMat, 0.22, 0.35);
  addCM(floorMat, goldenMat, 0.45, 0.14);

  addCM(wallMat, boxMat, 0.20, 0.15);
  addCM(wallMat, plushMat, 0.34, 0.04, softPlushContact);
  addCM(wallMat, capsuleMat, 0.10, 0.35);
  addCM(wallMat, goldenMat, 0.20, 0.18);

  // Prize-to-prize contacts
  addCM(boxMat, boxMat, 0.42, 0.12);
  addCM(plushMat, plushMat, 0.70, 0.04, softPlushContact);
  addCM(capsuleMat, capsuleMat, 0.14, 0.40);
  addCM(boxMat, plushMat, 0.52, 0.05, softPlushContact);
  addCM(boxMat, capsuleMat, 0.20, 0.25);
  addCM(plushMat, capsuleMat, 0.28, 0.08, softPlushContact);
  addCM(goldenMat, boxMat, 0.35, 0.15);
  addCM(goldenMat, plushMat, 0.48, 0.06, softPlushContact);
  addCM(goldenMat, capsuleMat, 0.18, 0.28);

  // Claw-to-prize ContactMaterials (dynamically scaled by Claw Friction slider!)
  // Prong tips have soft silicone rubber sleeves -> cushioned, high-grip compliant contact on fleece plushies!
  const clawContactMaterials = {
    box: addCM(clawMat, boxMat, 0.65, 0.04),
    plushie: addCM(clawMat, plushMat, 0.95, 0.01, { stiffness: 2.2e6, relaxation: 4.5 }),
    capsule: addCM(clawMat, capsuleMat, 0.24, 0.08),
    golden: addCM(clawMat, goldenMat, 0.62, 0.04),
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

  // Namco Clena style gently sloped raised plushie mound on the back-right playfield!
  // Elevates the stacked BIG plushie pile and rewards nudges/flips down toward the front-left drop chute.
  if (CABINET.mound) {
    const m = CABINET.mound;
    const moundBody = new CANNON.Body({
      mass: 0,
      material: floorMat,
      collisionFilterGroup: COLLISION_GROUPS.STATIC,
      collisionFilterMask: COLLISION_GROUPS.PRIZE | COLLISION_GROUPS.CLAW_HEAD | COLLISION_GROUPS.CLAW_PRONG,
    });
    moundBody.addShape(new CANNON.Box(new CANNON.Vec3(m.width / 2, m.height / 2, m.depth / 2)));
    moundBody.position.set(m.centerX, m.centerY, m.centerZ);
    const qx = new CANNON.Quaternion().setFromAxisAngle(new CANNON.Vec3(1, 0, 0), m.tiltX);
    const qz = new CANNON.Quaternion().setFromAxisAngle(new CANNON.Vec3(0, 0, 1), m.tiltZ);
    moundBody.quaternion = qx.mult(qz);
    world.addBody(moundBody);
    staticBodies.push(moundBody);
  }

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

  const PRONG_MASS = 0.32;
  let prongs = [];

  function getYawsForProngCount(count) {
    if (count === 3) {
      // Authentic SEGA UFO Catcher Triple 3-prong radial symmetry:
      // front-left (210°), front-right (-30°), and straight back (+90° -> -Z)
      // Keeps clean wall clearance at home (front-left) and symmetric front view!
      return [(7 * Math.PI) / 6, -Math.PI / 6, Math.PI / 2];
    }
    // Classic 2-prong: index 0 = left (-X, yaw = π), index 1 = right (+X, yaw = 0)
    return [Math.PI, 0];
  }

  function createRadialProng(yaw, initialOpenAngle) {
    const body = new CANNON.Body({
      mass: PRONG_MASS,
      material: clawMat,
      // Loose arcade steel hinge pins (not thick viscous molasses!) so heavy plushies
      // can genuinely pry & slip past weakly held prongs during LOOSENED / TRANSIT!
      linearDamping: 0.06,
      angularDamping: 0.06,
      collisionFilterGroup: COLLISION_GROUPS.CLAW_PRONG,
      // Prongs collide with prizes and cabinet static walls/floor, NOT with head or each other
      collisionFilterMask: COLLISION_GROUPS.PRIZE | COLLISION_GROUPS.STATIC,
    });

    // Every prong is built identically in its local (+X outward, +Y up, +Z hinge) frame,
    // then mounted radially around the head at azimuth `yaw` around +Y!
    for (const seg of CLAW_GEOM.segments) {
      const box = new CANNON.Box(new CANNON.Vec3(seg.hx, seg.hy, seg.hz));
      const offset = new CANNON.Vec3(seg.cx, seg.cy, 0);
      const q = new CANNON.Quaternion();
      q.setFromAxisAngle(new CANNON.Vec3(0, 0, 1), seg.rotZ);
      body.addShape(box, offset, q);
    }

    const cosY = Math.cos(yaw);
    const sinY = Math.sin(yaw);
    const pivotA = new CANNON.Vec3(
      cosY * CLAW_GEOM.pivotOffsetX,
      CLAW_GEOM.pivotOffsetY,
      -sinY * CLAW_GEOM.pivotOffsetX
    );
    const axisA = new CANNON.Vec3(sinY, 0, cosY);

    const qYaw = new CANNON.Quaternion().setFromAxisAngle(new CANNON.Vec3(0, 1, 0), yaw);
    const qYawInv = qYaw.inverse();
    const qOpen = new CANNON.Quaternion().setFromAxisAngle(new CANNON.Vec3(0, 0, 1), initialOpenAngle);
    const qInit = qYaw.mult(qOpen);

    // Place body origin exactly so its pivotB matches head.position + pivotA in world space
    const localToOrigin = qInit.vmult(new CANNON.Vec3(0, -CLAW_GEOM.prongPivotLocalY, 0));
    body.position.set(
      clawHead.position.x + pivotA.x + localToOrigin.x,
      clawHead.position.y + pivotA.y + localToOrigin.y,
      clawHead.position.z + pivotA.z + localToOrigin.z
    );
    body.quaternion.copy(qInit);
    world.addBody(body);

    const hinge = new CANNON.HingeConstraint(clawHead, body, {
      pivotA,
      axisA,
      pivotB: new CANNON.Vec3(0, CLAW_GEOM.prongPivotLocalY, 0),
      axisB: new CANNON.Vec3(0, 0, 1),
      collideConnected: false,
    });
    hinge.enableMotor();
    world.addConstraint(hinge);

    return { body, hinge, yaw, axisA, qYawInv };
  }

  function rebuildProngs(count) {
    const resolved = Number(count) === 3 ? 3 : 2;
    for (const p of prongs) {
      world.removeConstraint(p.hinge);
      world.removeBody(p.body);
    }
    prongs = [];
    const initAngle = desiredOpen ? CLAW_GEOM.openAngle : CLAW_GEOM.closedAngle;
    const yaws = getYawsForProngCount(resolved);
    for (const yaw of yaws) {
      prongs.push(createRadialProng(yaw, initAngle));
    }
    return resolved;
  }

  // Tuning parameters
  const tuning = { ...TUNING_DEFAULTS };
  tuning.prongCount = rebuildProngs(tuning.prongCount ?? 3);

  function setProngCount(count) {
    const resolved = Number(count) === 3 ? 3 : 2;
    if (resolved !== prongs.length || tuning.prongCount !== resolved) {
      tuning.prongCount = rebuildProngs(resolved);
    }
    return tuning.prongCount;
  }

  function getProngCount() {
    return prongs.length;
  }

  let activeFrictionScale = 1.0;

  function applyFrictionTuning(phaseScale = 1.0) {
    // Scale claw contact friction by clawFriction slider (default ~0.52)
    // During weak-hold LOOSENED/TRANSIT, gantry motor vibration breaks static friction on smooth
    // minky plushie fabric -> kinetic slip (zero visual prong popping!)
    activeFrictionScale = phaseScale;
    const f = clamp(tuning.clawFriction, 0.05, 1.5);
    clawContactMaterials.plushie.friction = f * 0.96 * phaseScale;
    clawContactMaterials.box.friction = f * 0.85 * (0.45 + 0.55 * phaseScale);
    clawContactMaterials.golden.friction = f * 0.82 * (0.45 + 0.55 * phaseScale);
    clawContactMaterials.capsule.friction = f * 0.32 * phaseScale; // capsules stay noticeably slipperier!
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
    if (partial.prongCount !== undefined) {
      setProngCount(partial.prongCount);
    }
  }

  function getTuning() {
    return { ...tuning };
  }

  applyFrictionTuning();

  function getMinDropHeadY() {
    // Wide ~0.54m BIG-plushie tubular arms: dropDepth = 1.0 -> 0.56 (tips skim cleanly above floor without jamming)
    // dropDepth = 0.0 -> 0.85 (shallow brutal drop)
    return 0.85 - tuning.dropDepth * 0.29;
  }

  // --- Prize Spawning ---
  let prizes = [];
  const wonIdsThisRun = new Set();

  function buildPrizeBody(spec) {
    const mat = prizeMaterials[spec.type] || boxMat;
    // Stuffed cotton plushies have higher linear & angular damping so they settle softly without rubber bounce!
    const linearDamping = spec.type === 'plushie' ? 0.36 : spec.type === 'capsule' ? 0.08 : 0.18;
    const angularDamping = spec.type === 'plushie' ? 0.46 : spec.type === 'capsule' ? 0.12 : 0.25;
    const body = new CANNON.Body({
      mass: spec.mass,
      material: mat,
      linearDamping,
      angularDamping,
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
      const r = spec.radius || 0.155;
      const variant = spec.shapeVariant || 'seated-arms';

      if (variant === 'pillow') {
        // Long horizontal lounging Shiba bolster pillow (hook an end or drag lengthwise!)
        body.addShape(new CANNON.Sphere(r * 0.96), new CANNON.Vec3(-r * 1.15, -0.01, 0));
        body.addShape(new CANNON.Sphere(r * 1.04), new CANNON.Vec3(0, 0, 0));
        body.addShape(new CANNON.Sphere(r * 0.98), new CANNON.Vec3(r * 1.15, -0.01, 0));
        // Slightly raised snout/head at front (+X) end + perky ears
        body.addShape(new CANNON.Sphere(r * 0.86), new CANNON.Vec3(r * 1.65, r * 0.55, 0));
        body.addShape(new CANNON.Sphere(r * 0.28), new CANNON.Vec3(r * 1.52, r * 1.32, -r * 0.44));
        body.addShape(new CANNON.Sphere(r * 0.28), new CANNON.Vec3(r * 1.52, r * 1.32, r * 0.44));
      } else if (variant === 'mochi') {
        // Wide, flat, low-CoM frog mochi cushion with two big protruding top eye bulges!
        body.addShape(new CANNON.Sphere(r * 0.98), new CANNON.Vec3(0, -0.02, r * 0.62));
        body.addShape(new CANNON.Sphere(r * 0.98), new CANNON.Vec3(-r * 0.92, -0.02, -r * 0.48));
        body.addShape(new CANNON.Sphere(r * 0.98), new CANNON.Vec3(r * 0.92, -0.02, -r * 0.48));
        // Prominent bulging top frog eyes (great snag targets!)
        body.addShape(new CANNON.Sphere(r * 0.48), new CANNON.Vec3(-r * 0.68, r * 0.98, r * 0.42));
        body.addShape(new CANNON.Sphere(r * 0.48), new CANNON.Vec3(r * 0.68, r * 0.98, r * 0.42));
      } else if (variant === 'tall-ears') {
        // Tall upright slender bunny with extra-long hookable protruding ears!
        body.addShape(new CANNON.Sphere(r * 0.92), new CANNON.Vec3(0, -0.04, 0));
        body.addShape(new CANNON.Sphere(r * 0.78), new CANNON.Vec3(0, r * 1.15, 0.01));
        // Lower & upper long ear segments (players can literally hook between/under the ears!)
        body.addShape(new CANNON.Sphere(r * 0.28), new CANNON.Vec3(-r * 0.52, r * 1.98, 0));
        body.addShape(new CANNON.Sphere(r * 0.28), new CANNON.Vec3(r * 0.52, r * 1.98, 0));
        body.addShape(new CANNON.Sphere(r * 0.26), new CANNON.Vec3(-r * 0.78, r * 2.52, 0.02));
        body.addShape(new CANNON.Sphere(r * 0.26), new CANNON.Vec3(r * 0.78, r * 2.52, 0.02));
      } else if (variant === 'pear-wings') {
        // Plump egg/pear penguin with wide protruding flipper wings (snag a wing or cradle with 3 prongs!)
        body.addShape(new CANNON.Sphere(r * 1.02), new CANNON.Vec3(0, -0.04, 0));
        body.addShape(new CANNON.Sphere(r * 0.78), new CANNON.Vec3(0, r * 0.96, 0.01));
        body.addShape(new CANNON.Sphere(r * 0.44), new CANNON.Vec3(-r * 1.24, r * 0.14, 0.02));
        body.addShape(new CANNON.Sphere(r * 0.44), new CANNON.Vec3(r * 1.24, r * 0.14, 0.02));
      } else {
        // 'seated-arms': Classic seated teddy bear with distinct outstretched arms & forward feet!
        body.addShape(new CANNON.Sphere(r * 0.95), new CANNON.Vec3(0, -0.02, 0));
        body.addShape(new CANNON.Sphere(r * 0.78), new CANNON.Vec3(0, r * 1.12, 0.01));
        body.addShape(new CANNON.Sphere(r * 0.28), new CANNON.Vec3(-r * 0.52, r * 1.72, 0));
        body.addShape(new CANNON.Sphere(r * 0.28), new CANNON.Vec3(r * 0.52, r * 1.72, 0));
        // Outstretched arms (armpit hook targets!)
        body.addShape(new CANNON.Sphere(r * 0.38), new CANNON.Vec3(-r * 1.15, r * 0.25, r * 0.30));
        body.addShape(new CANNON.Sphere(r * 0.38), new CANNON.Vec3(r * 1.15, r * 0.25, r * 0.30));
        // Forward seated feet
        body.addShape(new CANNON.Sphere(r * 0.38), new CANNON.Vec3(-r * 0.58, -r * 0.62, r * 0.85));
        body.addShape(new CANNON.Sphere(r * 0.38), new CANNON.Vec3(r * 0.58, -r * 0.62, r * 0.85));
      }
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
    if (spec.spawnYaw || spec.spawnTiltZ) {
      const qy = new CANNON.Quaternion().setFromAxisAngle(new CANNON.Vec3(0, 1, 0), spec.spawnYaw || 0);
      const qz = new CANNON.Quaternion().setFromAxisAngle(new CANNON.Vec3(0, 0, 1), spec.spawnTiltZ || 0);
      body.quaternion = qy.mult(qz);
    }

    // Track chute floor thud + soft pearl-ball bed prize landings!
    body.addEventListener('collide', (ev) => {
      const impact = Math.abs(ev.contact.getImpactVelocityAlongNormal());
      if (ev.body === chuteFloorBody) {
        if (impact > 0.6) {
          onChuteThud(impact, spec);
        }
      } else if (ev.body && ev.body.collisionFilterGroup === COLLISION_GROUPS.STATIC) {
        if (impact > 0.95) {
          onPrizeBounce(impact, spec);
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

  function measureProngOpenAngle(prong) {
    // Undo head orientation & prong radial azimuth yaw to read signed open angle around local +Z
    const qHeadInv = clawHead.quaternion.inverse();
    const qRel = qHeadInv.mult(prong.body.quaternion);
    const qLocal = prong.qYawInv.mult(qRel);
    return getZRotation(qLocal);
  }

  function getProngAngles() {
    // Positive = open outward, negative = closed inward
    const angles = prongs.map((p) => measureProngOpenAngle(p));
    return {
      left: angles[0] ?? 0,
      right: angles[1] ?? 0,
      angles,
    };
  }

  let activeGripPhase = 'OPEN';
  let activeTorqueNm = 0;
  let loosenSoundFired = false;

  function getCloseTorqueNm() {
    // Base initial bite torque (C1 GRAB voltage) in N*m per prong:
    // Closes snugly around BIG plushies on C1, while scaling authentically from Brutal -> Standard -> Generous!
    return 0.28 + Math.pow(tuning.gripStrength, 1.45) * 4.4;
  }

  function getActiveTorqueAndPhase() {
    if (desiredOpen) {
      return { torqueNm: 0, phase: 'OPEN' };
    }
    const grabTorqueNm = getCloseTorqueNm();
    // Authentic SEGA UFO Catcher Triple / Namco Clena Passive Holding Current:
    // NO artificial outward spring! Empty prongs stay quietly closed, while genuinely low passive
    // holding torque during C3/C4 lets heavy BIG plushies pry & slip right out mid-lift or transit!
    const looseRatio = clamp(0.02 + 0.90 * Math.pow(tuning.gripStrength, 1.75), 0.03, 0.94);

    if (clawState === STATES.GRABBING) {
      return { torqueNm: grabTorqueNm, phase: 'GRAB' };
    }
    if (clawState === STATES.LIFTING) {
      if (liftElapsed < 0.38) {
        return { torqueNm: grabTorqueNm * 0.88, phase: 'LIFT' };
      }
      // Smoothly drop holding current over 0.24s — imperceptible on empty prongs, natural slip on heavy plushies!
      const dropProgress = clamp((liftElapsed - 0.38) / 0.24, 0, 1);
      const factor = 0.88 - (0.88 - looseRatio) * dropProgress;
      return { torqueNm: grabTorqueNm * factor, phase: dropProgress > 0.35 ? 'LOOSENED' : 'LIFT' };
    }
    if (clawState === STATES.RETURNING) {
      return { torqueNm: grabTorqueNm * looseRatio * 0.72, phase: 'TRANSIT' };
    }
    return { torqueNm: grabTorqueNm, phase: 'GRAB' };
  }

  function updateProngMotors(dt) {
    const targetOpenAngle = desiredOpen ? CLAW_GEOM.openAngle : CLAW_GEOM.closedAngle;

    // CRITICAL cannon-es physics detail: HingeConstraint.setMotorMaxForce() clamps the
    // velocity-level impulse (N*m*s per step), NOT torque (N*m)! Multiply torque by dt!
    const { torqueNm: closeTorqueNm, phase } = getActiveTorqueAndPhase();
    if (phase === 'LOOSENED' && !loosenSoundFired) {
      loosenSoundFired = true;
      onGripLoosen();
    }
    activeGripPhase = phase;
    activeTorqueNm = closeTorqueNm;

    // Realistic static -> kinetic friction transition under lift/transit gantry vibration:
    // On Generous (high clamp), stays grippy (~0.92x); on Standard/Brutal weak hold, smooth plush fabric
    // breaks static friction (~0.32x–0.40x) so heavy plushies genuinely slide out without prongs visibly popping!
    const desiredFrictionScale =
      phase === 'LOOSENED' || phase === 'TRANSIT'
        ? clamp(0.18 + 0.80 * Math.pow(tuning.gripStrength, 1.35), 0.20, 0.96)
        : 1.0;
    if (Math.abs(desiredFrictionScale - activeFrictionScale) > 0.01) {
      applyFrictionTuning(desiredFrictionScale);
    }

    const closeMaxImpulse = closeTorqueNm * dt;
    const openMaxImpulse = 14.0 * dt;
    const stopMaxImpulse = 16.0 * dt;

    // Authentic passive hold: NO artificial outward spring! Because the SEGA C-bow tip sits
    // cleanly below the outer shoulder pivot (no self-locking ice-tongs), empty prongs stay
    // 100% motionless and closed while a heavy plushie's own weight smoothly pries & slips out
    // whenever holding current drops on Standard / Brutal!
    for (const prong of prongs) {
      const { hinge } = prong;

      const currentOpenAngle = measureProngOpenAngle(prong);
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
      // around axisB=(0,0,1), so pass -speed to drive openAngle toward targetOpenAngle!
      hinge.setMotorSpeed(-speed);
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
        dropElapsed > 4.2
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
      if ((targetHeadY >= topY - 0.004 && clawHead.position.y >= topY - 0.045) || liftElapsed > 5.0) {
        liftComplete = true;
      }
    } else if (clawState === STATES.RETURNING || clawState === STATES.RELEASING || clawState === STATES.IDLE || clawState === STATES.MOVING_X || clawState === STATES.WAIT_Z || clawState === STATES.MOVING_Z) {
      targetHeadY = topY;
    }

    headHitPrize = false;

    // Spring-damped suspension with subtle realistic cable sway during LIFTING & RETURNING
    const errX = gantryTarget.x - clawHead.position.x;
    const errY = targetHeadY - clawHead.position.y;
    const errZ = gantryTarget.z - clawHead.position.z;

    const isCarrying = clawState === STATES.LIFTING || clawState === STATES.RETURNING;
    const kpXZ = isCarrying ? 125 : 240;
    const kdXZ = isCarrying ? 14 : 28;
    const kpY = 280;
    const kdY = 34;

    const fx = clamp(kpXZ * errX - kdXZ * clawHead.velocity.x, -120, 120);
    const fz = clamp(kpXZ * errZ - kdXZ * clawHead.velocity.z, -120, 120);

    // Dynamic gravity compensation scales cleanly between 2-prong and 3-prong assemblies!
    // Cap downward force during DROPPING so the claw rests gently rather than crushing prizes!
    const totalClawWeightN = (clawHead.mass + prongs.length * PRONG_MASS) * 9.82;
    let fy = totalClawWeightN + kpY * errY + kdY * (targetVy - clawHead.velocity.y);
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
      loosenSoundFired = false;
      if (nextState === STATES.DROPPING) {
        targetHeadY = clawHead.position.y;
        desiredOpen = true;
      } else if (nextState === STATES.GRABBING) {
        // Lock current claw head height immediately (supports crisp early-grab stop mid-drop!)
        targetHeadY = clamp(clawHead.position.y, getMinDropHeadY(), CABINET.gantry.topHeadY);
        clawHead.velocity.y = Math.max(0, clawHead.velocity.y * 0.15);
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
    getActiveTorqueNm: () => (activeGripPhase === 'OPEN' ? getCloseTorqueNm() : activeTorqueNm),
    getGripPhase: () => activeGripPhase,
    getMinDropHeadY,
    setTuning,
    getTuning,
    setProngCount,
    getProngCount,
    resetPrizes,
    getPrizes: () => prizes,
    getClawBodies: () => ({
      head: clawHead,
      prongs: prongs.map((p) => p.body),
      prongYaws: prongs.map((p) => p.yaw),
      leftProng: prongs[0]?.body ?? null,
      rightProng: prongs[1]?.body ?? null,
      hinges: prongs.map((p) => p.hinge),
    }),
  };
}
