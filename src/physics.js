import * as CANNON from 'cannon-es';
import { CABINET, CLAW_GEOM, STATES, TUNING_DEFAULTS } from './config.js';
import { getMachine } from './machines.js';
import { installCoulombFriction, installSphereBoxContact } from './coulombSolver.js';
import { getPlushShape } from './plushShapes.js';

export const COLLISION_GROUPS = Object.freeze({
  STATIC: 1,
  PRIZE: 2,
  CLAW_HEAD: 4,
  CLAW_PRONG: 8,
  CHUTE_FLOOR: 16, // the hatch at the bottom of the chute: a counted win falls through it
});

export { CLAW_GEOM };

// Grip power schedule, torque per prong in N*m.
// Every preset grabs and lifts at the same power. After a short hold at the top the power runs down to the holding
// power within the machine's holdTime: a prize that is held well travels part of the way to the chute before it
// slips out, one that is held badly drops at once. The holding power itself flutters like the voltage on a real machine.
// On trial on the softClaw machines, so that a plush slips and turns in the claw instead of sticking to it
const SLIP = Object.freeze({
  friction: 0.36,        // times the Claw Friction slider: 0.05 on Standard
  angularDamping: 0.05,  // a turning plush is hardly slowed by the air
});

export const GRIP = Object.freeze({
  carryTorque: 3.5,   // once the prize is off the bed: enough to lift it, loose enough for the heavy end to sag
  boostTorque: 5.5,   // the same with the payout boost, kept all the way home
  boostMass: 0.85,    // kg, the boost grows with the weight of prizes heavier than this
  linkSpring: 10,     // N*m per rad, see armTorque()
  carryEase: 0.8,     // s, from grabbing to carrying power at the start of the lift
  grabTorque: 10.0,
  topHold: 0.35,     // s at full power once the claw reaches the top
  topPause: 0.5,     // s spent at the top in total before the return trip
  holdSpread: 0.3,    // holding power and time differ from play to play by up to this fraction
  flutterHz: 2.4,
  flutterDepth: 0.35, // transit power swings between (1 - depth) and (1 + depth) times the holding power
});

/** Holding torque per prong after the top of the lift, for a gripStrength in 0..1. */
export function holdTorqueFor(gripStrength) {
  return 0.2 + 9.8 * Math.pow(gripStrength, 1.5);
}

// The Standard setting. Other grip settings change every machine by the same proportion.
export const REFERENCE_GRIP = TUNING_DEFAULTS.gripStrength;
const gripRatio = (gripStrength) => holdTorqueFor(gripStrength) / holdTorqueFor(REFERENCE_GRIP);

/** Holding power per arm in Nm. `hold` is the machine's value on Standard. */
export function machineHoldTorque(gripStrength, hold = holdTorqueFor(REFERENCE_GRIP)) {
  return hold * gripRatio(gripStrength);
}

/** Seconds from the end of the hold at the top until only the holding power is left. `holdTime` is the value on Standard. */
export function machineHoldTime(gripStrength, holdTime = 0.4) {
  return holdTime * Math.sqrt(gripRatio(gripStrength));
}

// Stuffing gives way under a claw tip. On a rock hard plush the tips are three legs of a stool: it is carried
// with its weight well off centre and never tips, slides or turns.
const SOFT_LAYER = 0.03; // m, as deep as the skin dents round a tip (see plushMaterial.js)
const CORE_ONLY = 2; // shape collision group of the arms, the only thing the firm core under that layer meets on a softClaw machine

const LIMB = Object.freeze({
  springRate: 10,    // rad/s, how fast a limb swings back to rest
  damping: 0.45,     // fraction of critical
  waistRate: 7,      // rad/s, the same for a heavy piece of a jointed body: holds its pose lying down, sags in the claw
  waistDamping: 0.6,
  neckRate: 14,      // a neck has to hold the head up when the arms close on it, and still let the body rock
  neckDamping: 0.25,
  resetDistance: 0.35, // m of joint separation that only a teleport can cause
});

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

// Diagonal inertia of overlapping solid spheres of equal density about the body origin.
function sphereInertia(spheres, mass) {
  let vol = 0;
  for (const s of spheres) vol += s.r ** 3;
  const I = new CANNON.Vec3();
  for (const { r, p } of spheres) {
    const m = (mass * r ** 3) / vol;
    const own = 0.4 * r * r;
    I.x += m * (own + p[1] * p[1] + p[2] * p[2]);
    I.y += m * (own + p[0] * p[0] + p[2] * p[2]);
    I.z += m * (own + p[0] * p[0] + p[1] * p[1]);
  }
  return I;
}

// cannon-es takes inertia from the axis-aligned bounding box, which is well off for a compound of spheres.
function setInertia(body, I) {
  body.inertia.copy(I);
  body.invInertia.set(1 / I.x, 1 / I.y, 1 / I.z);
  body.updateInertiaWorld(true);
}

// One-sided stop on the total bend angle of a limb joint, solved together with the contacts.
class BendLimitEquation extends CANNON.Equation {
  constructor(torso, limb, maxAngle) {
    super(torso, limb, 0, 1e6);
    this.maxAngle = maxAngle;
    this.angle = 0;
    this.axis = new CANNON.Vec3(1, 0, 0);
    this.setSpookParams(1e5, 4, 1 / 120);
  }

  computeB(h) {
    this.jacobianElementA.rotational.copy(this.axis);
    this.axis.negate(this.jacobianElementB.rotational);
    return -(this.maxAngle - this.angle) * this.a - this.computeGW() * this.b - h * this.computeGiMf();
  }
}

// One axis of the spring in a jointed body. The pieces are heavy next to each other, so a plain torque would shake
// them; as a soft row it is solved together with the contacts and cannot add energy.
class WaistSpringEquation extends CANNON.Equation {
  constructor(torso, piece, axis, limit, stiffness, damping) {
    super(torso, piece);
    this.limit = limit;
    this.jacobianElementB.rotational.copy(axis);
    axis.negate(this.jacobianElementA.rotational);
    // SPOOK's relaxation is the damping over the stiffness, counted in steps
    this.setSpookParams(stiffness, (damping / stiffness) * 120, 1 / 120);
  }

  computeB(h) {
    const g = this.limit.angle * this.limit.axis.dot(this.jacobianElementB.rotational);
    return -g * this.a - this.computeGW() * this.b - h * this.computeGiMf();
  }
}

// Ball joint for a floppy limb: pivot rows plus the bend limit. A light limb's soft spring is applied as a plain torque.
class LimbJoint extends CANNON.PointToPointConstraint {
  constructor(torso, pivot, limb, limbPivot, maxAngle) {
    super(torso, pivot, limb, limbPivot);
    this.collideConnected = false;
    this.limit = new BendLimitEquation(torso, limb, maxAngle);
    this.equations.push(this.limit);
  }

  addSpring(stiffness, damping) {
    for (const axis of [CANNON.Vec3.UNIT_X, CANNON.Vec3.UNIT_Y, CANNON.Vec3.UNIT_Z]) {
      this.equations.push(new WaistSpringEquation(this.bodyA, this.bodyB, axis, this.limit, stiffness, damping));
    }
  }

  update() {
    super.update();
    // Bend = limb rotation relative to the torso, as a world-space axis and angle.
    const qa = this.bodyA.quaternion;
    const qb = this.bodyB.quaternion;
    let w = qb.w * qa.w + qb.x * qa.x + qb.y * qa.y + qb.z * qa.z;
    let x = -qb.w * qa.x + qb.x * qa.w - qb.y * qa.z + qb.z * qa.y;
    let y = -qb.w * qa.y + qb.x * qa.z + qb.y * qa.w - qb.z * qa.x;
    let z = -qb.w * qa.z - qb.x * qa.y + qb.y * qa.x + qb.z * qa.w;
    if (w < 0) {
      w = -w;
      x = -x;
      y = -y;
      z = -z;
    }
    const s = Math.hypot(x, y, z);
    this.limit.angle = 2 * Math.atan2(s, w);
    if (s > 1e-6) this.limit.axis.set(x / s, y / s, z / s);
    // Only a joint close to its stop needs the row.
    this.limit.enabled = this.limit.angle > this.limit.maxAngle * 0.8;
  }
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
    machine = null,
    rng = Math.random,
  } = options;
  let currentMachineId = machine?.id ?? null;
  let holdPower = machine?.hold;    // undefined = the plain curve of the grip slider
  let holdTime = machine?.holdTime;
  let softClaw = Boolean(machine?.softClaw);
  let gripPower = machine?.grip;    // undefined = GRIP.carryTorque
  let catalog = machine?.catalog ?? options.catalog ?? getMachine('mix').catalog;

  const world = new CANNON.World({
    gravity: new CANNON.Vec3(0, -9.82, 0),
  });
  world.broadphase = new CANNON.SAPBroadphase(world);
  world.allowSleep = false;
  world.solver.iterations = 24;
  world.solver.tolerance = 0.0005;
  installCoulombFriction(world);
  installSphereBoxContact(world);

  // Materials
  const floorMat = new CANNON.Material('floor');
  const wallMat = new CANNON.Material('wall');
  const clawMat = new CANNON.Material('claw');
  const boxMat = new CANNON.Material('box');
  const plushMat = new CANNON.Material('plush');
  const bellyMat = new CANNON.Material('belly'); // the body under a neck
  const stuffingMat = new CANNON.Material('stuffing'); // soft outside of a plush, counts only against the arms
  const capsuleMat = new CANNON.Material('capsule');
  const goldenMat = new CANNON.Material('golden');

  const prizeMaterials = {
    box: boxMat,
    plushie: plushMat,
    capsule: capsuleMat,
    golden: goldenMat,
  };

  // Friction values are real Coulomb coefficients
  const addCM = (m1, m2, friction, restitution, opts = {}) => {
    const cm = new CANNON.ContactMaterial(m1, m2, {
      friction,
      restitution,
      contactEquationStiffness: opts.stiffness ?? 1e7,
      contactEquationRelaxation: opts.relaxation ?? 3,
      frictionEquationStiffness: 1e7,
      // high = a sticking contact does not creep
      frictionEquationRelaxation: opts.frictionRelaxation ?? 30,
    });
    world.addContactMaterial(cm);
    return cm;
  };

  // Stuffing on a bed of cushion balls gives way a little: about 1500 N/m per contact, well damped.
  const softPlushContact = { stiffness: 1500, relaxation: 9 };
  const softBed = { stiffness: 4000, relaxation: 8 };

  addCM(floorMat, boxMat, 0.48, 0.06, softBed);
  addCM(floorMat, plushMat, 0.78, 0.03, softPlushContact);
  addCM(floorMat, capsuleMat, 0.22, 0.25, softBed);
  addCM(floorMat, goldenMat, 0.78, 0.06, softBed);

  addCM(wallMat, boxMat, 0.20, 0.15);
  addCM(wallMat, plushMat, 0.14, 0.04, softPlushContact);
  addCM(wallMat, capsuleMat, 0.10, 0.35);
  // Soft like the plush: a hard contact let the cat jam across the chute with over 1000 N
  addCM(wallMat, goldenMat, 0.14, 0.06, softPlushContact);

  // Prize-to-prize contacts
  addCM(boxMat, boxMat, 0.42, 0.12);
  addCM(plushMat, plushMat, 0.70, 0.04, softPlushContact);
  addCM(capsuleMat, capsuleMat, 0.14, 0.40);
  addCM(boxMat, plushMat, 0.52, 0.05, softPlushContact);
  addCM(boxMat, capsuleMat, 0.20, 0.25);
  addCM(plushMat, capsuleMat, 0.28, 0.08, softPlushContact);
  // The golden cat is a plush too: same friction as the others
  addCM(goldenMat, boxMat, 0.52, 0.15);
  addCM(goldenMat, plushMat, 0.70, 0.06, softPlushContact);
  addCM(goldenMat, capsuleMat, 0.28, 0.28);

  // Claw to prize. Friction is set from the Claw Friction slider in applyFrictionTuning().
  const clawContactMaterials = {
    box: addCM(clawMat, boxMat, 0.65, 0.04),
    plushie: addCM(clawMat, plushMat, 0.42, 0.01, { stiffness: 28000, relaxation: 3, frictionRelaxation: 0.4 }),
    // Tips closed on the neck also press on the shoulders. Those give way, or the claw would hold the body stiff
    belly: addCM(clawMat, bellyMat, 0.42, 0.01, { stiffness: 100, relaxation: 6, frictionRelaxation: 0.4 }),
    stuffing: addCM(clawMat, stuffingMat, 0.42, 0.01, { stiffness: 200, relaxation: 6, frictionRelaxation: 0.4 }),
    capsule: addCM(clawMat, capsuleMat, 0.24, 0.08),
    golden: addCM(clawMat, goldenMat, 0.62, 0.04),
  };
  addCM(clawMat, floorMat, 0.18, 0.04);
  addCM(clawMat, wallMat, 0.0, 0.02);

  // Build static cabinet colliders (L-floor, walls, recessed chute pit, acrylic barrier lip)
  const staticBodies = [];
  function addStaticBox(hx, hy, hz, x, y, z, material = wallMat, surface = material === floorMat ? 'bed' : 'wall') {
    const body = new CANNON.Body({
      mass: 0,
      material,
      collisionFilterGroup: COLLISION_GROUPS.STATIC,
      collisionFilterMask: COLLISION_GROUPS.PRIZE | COLLISION_GROUPS.CLAW_HEAD | COLLISION_GROUPS.CLAW_PRONG,
    });
    body.surface = surface; // what the claw reports when it hits it
    body.addShape(new CANNON.Box(new CANNON.Vec3(hx, hy, hz)));
    body.position.set(x, y, z);
    world.addBody(body);
    staticBodies.push(body);
    return body;
  }

  const { halfW, halfD, height, chute } = CABINET;
  // Much thicker than the visible panels (outward only), so a light limb pressed on the glass cannot pop through
  const wallThickness = 0.6;
  const floorThick = 0.5;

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
  const chuteFloor = addStaticBox(
    chuteW / 2 + 0.05,
    0.06,
    chuteD / 2 + 0.05,
    chute.centerX,
    -chute.depth - 0.06,
    chute.centerZ,
    floorMat
  );
  chuteFloor.collisionFilterGroup = COLLISION_GROUPS.CHUTE_FLOOR;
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

  // Clear panels around the chute opening. Their height is set per machine (lipHeight).
  const bT = chute.barrierThickness;
  let panels = [];
  let lipHeight = null;
  function buildChutePanels(height) {
    if (height === lipHeight) return;
    lipHeight = height;
    for (const p of panels) {
      world.removeBody(p);
      staticBodies.splice(staticBodies.indexOf(p), 1);
    }
    panels = [
      // Right side along X = chute.maxX, back along Z = chute.minZ
      addStaticBox(bT / 2, height / 2, chuteD / 2 + bT / 2, chute.maxX, height / 2, chute.centerZ, wallMat, 'panel'),
      addStaticBox(chuteW / 2 + bT / 2, height / 2, bT / 2, chute.centerX, height / 2, chute.minZ, wallMat, 'panel'),
    ];
  }
  buildChutePanels(machine?.lipHeight ?? chute.barrierHeight);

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

  // Roof, just above the gantry rail
  addStaticBox(halfW + wallThickness, 0.1, halfD + wallThickness, 0, height + 0.1, 0, wallMat);

  // Subtle angled perimeter bumper rails along unreachable outer edges (right, front-right, back)
  // so spherical capsules and plushies roll back into playable gantry reach instead of getting trapped!
  function addSlopedBumper(hx, hy, hz, x, y, z, axis, angle) {
    const body = new CANNON.Body({
      mass: 0,
      material: wallMat,
      collisionFilterGroup: COLLISION_GROUPS.STATIC,
      collisionFilterMask: COLLISION_GROUPS.PRIZE | COLLISION_GROUPS.CLAW_HEAD | COLLISION_GROUPS.CLAW_PRONG,
    });
    body.surface = 'wall';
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
  // Ramp along the back wall: the gantry stops short of it, so prizes must roll forward
  {
    const { width, angle } = CABINET.backRamp;
    const thick = 0.03;
    addSlopedBumper(
      halfW, thick, width / 2 / Math.cos(angle),
      0, (width / 2) * Math.tan(angle) - thick * Math.cos(angle), -halfD + width / 2 - thick * Math.sin(angle),
      new CANNON.Vec3(1, 0, 0), angle
    );
  }

  // Left wall behind the chute: the gantry cannot go further left than the chute, so this ramp has to be wider
  {
    const { width, angle } = CABINET.leftRamp;
    const depthZ = chute.minZ - bT / 2 + halfD;
    const thick = 0.03;
    addSlopedBumper(
      width / 2 / Math.cos(angle), thick, depthZ / 2,
      -halfW + width / 2 - thick * Math.sin(angle), (width / 2) * Math.tan(angle) - thick * Math.cos(angle), -halfD + depthZ / 2,
      new CANNON.Vec3(0, 0, 1), -angle
    );
  }

  // Optional sloped stage (not used at the moment)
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

  // --- Hinged claw ---
  const gantryTarget = {
    x: CABINET.gantry.homeX,
    z: CABINET.gantry.startZ,
  };
  let targetHeadY = CABINET.gantry.topHeadY;
  let clawState = STATES.IDLE;
  let desiredOpen = true;
  let dropStallTimer = 0;
  let dropElapsed = 0;
  let liftElapsed = 0;
  let topElapsed = 0;     // time since the claw reached the top of the lift
  let transitElapsed = 0;
  let payoutBoost = false;
  const boostTorque = () => Math.min(GRIP.grabTorque, GRIP.boostTorque * Math.max(1, ...catalog.map((p) => p.mass / GRIP.boostMass)));
  let fadeElapsed = 0;    // time since the power began to run down at the top
  let playPower = 1;      // this play's holding power and time relative to nominal

  // Claw head on a rigid telescoping cylinder: it never tilts and tracks the gantry stiffly
  const clawHead = new CANNON.Body({
    mass: 3.4,
    material: clawMat,
    linearDamping: 0.45,
    angularDamping: 0.95,
    fixedRotation: true,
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
      onClawContact('prize', Math.abs(ev.contact.getImpactVelocityAlongNormal()));
    } else {
      reportHardHit(ev);
    }
  });
  // Arm or head against the cabinet: 'panel' (chute panels), 'wall' (glass, back, ramps, bumpers) or 'bed'
  const HARD_HIT = 0.2; // m/s, softer touches are silent
  function reportHardHit(ev) {
    if (ev.body?.collisionFilterGroup !== COLLISION_GROUPS.STATIC) return;
    const impact = Math.abs(ev.contact.getImpactVelocityAlongNormal());
    if (impact > HARD_HIT && clawState !== STATES.RELEASING) onClawContact(ev.body.surface, impact);
  }

  const PRONG_MASS = 0.5;
  let prongs = [];

  function getYawsForProngCount(count) {
    if (count === 3) {
      // front-left (210 deg), front-right (-30 deg) and straight back (+90 deg, toward -Z):
      // clears the walls at home and looks symmetric from the front
      return [(7 * Math.PI) / 6, -Math.PI / 6, Math.PI / 2];
    }
    // Classic 2-prong: index 0 = left (-X, yaw = π), index 1 = right (+X, yaw = 0)
    return [Math.PI, 0];
  }

  function createRadialProng(yaw, initialOpenAngle, isPair) {
    const body = new CANNON.Body({
      mass: PRONG_MASS,
      material: clawMat,
      // Loose steel hinge pins: a weakly held prong is easy to push open
      linearDamping: 0.06,
      angularDamping: 0.06,
      collisionFilterGroup: COLLISION_GROUPS.CLAW_PRONG,
      // Prongs collide with prizes and cabinet static walls/floor, NOT with head or each other
      collisionFilterMask: COLLISION_GROUPS.PRIZE | COLLISION_GROUPS.STATIC,
    });

    // Every prong is built identically in its local (+X outward, +Y up, +Z hinge) frame,
    // then mounted radially around the head at azimuth `yaw` around +Y!
    const width = isPair ? CLAW_GEOM.twoArmWidth : 1;
    for (const seg of CLAW_GEOM.segments) {
      const box = new CANNON.Box(new CANNON.Vec3(seg.hx, seg.hy, seg.hz * width));
      box.material = clawMat;
      box.collisionFilterGroup = CORE_ONLY;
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
    body.addEventListener('collide', reportHardHit);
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
      prongs.push(createRadialProng(yaw, initAngle, resolved === 2));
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

  // Slider value is the friction coefficient of the rubber tips on plush, scaled per prize surface.
  function applyFrictionTuning() {
    const f = clamp(tuning.clawFriction, 0.05, 1.5) * (softClaw ? SLIP.friction : 1);
    clawContactMaterials.plushie.friction = clawContactMaterials.belly.friction = clawContactMaterials.stuffing.friction = f * 0.96;
    clawContactMaterials.box.friction = f * 2.4;
    clawContactMaterials.golden.friction = f * 0.96;
    clawContactMaterials.capsule.friction = f * 0.55;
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
    // dropDepth 1 puts the open tips 8 cm above the bed, well below the top of the chute panels
    return CABINET.gantry.minHeadY + (1 - tuning.dropDepth) * 0.35;
  }

  // --- Prize Spawning ---
  let prizes = [];
  const wonIdsThisRun = new Set();

  function buildPrizeBody(spec, pose = null) {
    const shape = getPlushShape(spec);
    const torsoMass = shape ? spec.mass * (1 - shape.parts.reduce((sum, p) => sum + p.massFrac, 0)) : spec.mass;
    const mat = prizeMaterials[spec.type] || boxMat;
    const linearDamping = spec.type === 'plushie' ? 0.12 : spec.type === 'capsule' ? 0.08 : 0.18;
    const angularDamping = spec.type === 'plushie' ? (softClaw ? SLIP.angularDamping : 0.46) : spec.type === 'capsule' ? 0.12 : 0.25;
    const body = new CANNON.Body({
      mass: torsoMass,
      material: mat,
      linearDamping,
      angularDamping,
      collisionFilterGroup: COLLISION_GROUPS.PRIZE,
      collisionFilterMask:
        COLLISION_GROUPS.CHUTE_FLOOR |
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
      // Body origin is the centre of mass
      const spheres = [...shape.core, ...shape.support].map((c) => ({ r: c.r, p: c.p.map((v, k) => v - shape.com[k]) }));
      addStuffed(body, spheres, shape.parts.some((p) => p.solid && p.axis === 1));
      setInertia(body, sphereInertia(spheres, torsoMass));
    } else if (spec.type === 'capsule') {
      const r = spec.radius || 0.145;
      body.addShape(new CANNON.Sphere(r));
    } else if (spec.type === 'golden') {
      const r = spec.radius || 0.15;
      // Weighted lucky cat / golden idol compound shape (wider base, round head, ears)
      const spheres = [
        { r: r * 0.95, p: [0, -0.04, 0] },
        { r: r * 0.76, p: [0, r * 1.05, 0] },
        { r: r * 0.26, p: [-r * 0.52, r * 1.65, 0] },
        { r: r * 0.26, p: [r * 0.52, r * 1.65, 0] },
        { r: r * 0.24, p: [r * 0.55, r * 0.85, r * 0.3] }, // raised paw
        { r: r * 0.25, p: [-r * 0.5, -r * 0.72, r * 0.65] }, // feet
        { r: r * 0.25, p: [r * 0.5, -r * 0.72, r * 0.65] },
      ];
      addStuffed(body, spheres);
      setInertia(body, sphereInertia(spheres, spec.mass));
    }

    if (pose) {
      body.position.set(...pose.p);
      body.quaternion.set(...pose.q);
    } else {
      // Staff never put a prize down in exactly the same way, so no single aim is learnt by heart
      const vary = (range = 0) => range * (2 * rng() - 1);
      body.position.set(spec.spawn[0] + vary(spec.spawnShift), spec.spawn[1], spec.spawn[2] + vary(spec.spawnShift));
      const qy = new CANNON.Quaternion().setFromAxisAngle(new CANNON.Vec3(0, 1, 0), (spec.spawnYaw || 0) + vary(spec.spawnTurn));
      const qx = new CANNON.Quaternion().setFromAxisAngle(new CANNON.Vec3(1, 0, 0), spec.spawnTiltX || 0);
      const qz = new CANNON.Quaternion().setFromAxisAngle(new CANNON.Vec3(0, 0, 1), spec.spawnTiltZ || 0);
      body.quaternion.copy(qy.mult(qx).mult(qz));
    }
    body.updateInertiaWorld(true);

    // Track chute floor thud + soft pearl-ball bed prize landings!
    body.addEventListener('collide', (ev) => {
      const impact = Math.abs(ev.contact.getImpactVelocityAlongNormal());
      if (ev.body && ev.body.collisionFilterGroup === COLLISION_GROUPS.STATIC) {
        if (impact > 0.95) {
          onPrizeBounce(impact, spec);
        }
      }
    });

    world.addBody(body);
    const prize = { spec, body, won: false, parts: [] };
    if (shape) {
      for (const part of shape.parts) prize.parts.push(buildLimb(prize, shape, part, pose?.parts?.[part.key]));
    }
    return prize;
  }

  // Each ball is soft on the outside, with a firm core that keeps the arms from sinking right in
  // (on the other machines only the body under a neck).
  function addStuffed(body, spheres, necked = false) {
    for (const c of spheres) {
      const at = new CANNON.Vec3(...c.p);
      const ball = new CANNON.Sphere(c.r);
      body.addShape(ball, at);
      if (!softClaw && !necked) continue;
      ball.material = softClaw ? stuffingMat : bellyMat;
      const core = new CANNON.Sphere(c.r - Math.min(c.r / 3, SOFT_LAYER));
      if (softClaw) core.collisionFilterMask = CORE_ONLY;
      body.addShape(core, at);
    }
  }

  // A limb is a light body whose origin is the shoulder, so gravity on its stuffing is added as a torque.
  // A solid piece of a jointed body has its origin at its centre of mass, so for that the torque is zero.
  function buildLimb(prize, shape, part, pose) {
    const mass = prize.spec.mass * part.massFrac;
    const body = new CANNON.Body({
      mass,
      material: plushMat,
      linearDamping: 0.12,
      angularDamping: part.solid ? prize.body.angularDamping : 0.3,
      collisionFilterGroup: COLLISION_GROUPS.PRIZE,
      collisionFilterMask: prize.body.collisionFilterMask,
    });
    const com = new CANNON.Vec3();
    let vol = 0;
    addStuffed(body, part.spheres);
    for (const c of part.spheres) {
      com.addScaledVector(c.r ** 3, new CANNON.Vec3(...c.p), com);
      vol += c.r ** 3;
    }
    com.scale(1 / vol, com);
    setInertia(body, sphereInertia(part.spheres, mass));
    const pivot = new CANNON.Vec3(...part.pivot.map((v, k) => v - shape.com[k]));
    const limbPivot = new CANNON.Vec3(...part.pivot.map((v, k) => v - part.origin[k]));
    // about the joint
    const I = Math.max(body.inertia.x, body.inertia.y, body.inertia.z) + mass * limbPivot.lengthSquared();
    const neck = part.solid && part.axis === 1;
    const rate = neck ? LIMB.neckRate : part.solid ? LIMB.waistRate : LIMB.springRate;
    const damping = neck ? LIMB.neckDamping : part.solid ? LIMB.waistDamping : LIMB.damping;
    const limb = {
      key: part.key,
      body,
      pivot,
      limbPivot,
      com,
      stiffness: I * rate ** 2,
      damping: 2 * damping * I * rate,
      joint: new LimbJoint(prize.body, pivot, body, limbPivot, part.maxAngle),
    };
    if (part.solid) limb.joint.addSpring(limb.stiffness, limb.damping);
    limb.solid = Boolean(part.solid);
    placeLimbAtRest(prize, limb, pose);
    body.updateInertiaWorld(true);
    world.addBody(body);
    world.addConstraint(limb.joint);
    return limb;
  }

  // At rest against the torso, or turned as in `q`
  function placeLimbAtRest(prize, limb, q = null) {
    const torso = prize.body;
    if (q) limb.body.quaternion.set(...q);
    else limb.body.quaternion.copy(torso.quaternion);
    torso.pointToWorldFrame(limb.pivot, limb.body.position);
    limb.body.position.vsub(limb.body.quaternion.vmult(limb.limbPivot), limb.body.position);
    limb.body.velocity.copy(torso.velocity);
    limb.body.angularVelocity.copy(torso.angularVelocity);
  }

  const vTorque = new CANNON.Vec3();
  const vArm = new CANNON.Vec3();
  const vPivot = new CANNON.Vec3();
  function applyLimbForces() {
    if (resting) return;
    for (const prize of prizes) {
      const torso = prize.body;
      for (const limb of prize.parts) {
        const { body, joint } = limb;
        torso.pointToWorldFrame(limb.pivot, vPivot);
        body.pointToWorldFrame(limb.limbPivot, vArm);
        if (vPivot.distanceTo(vArm) > LIMB.resetDistance) placeLimbAtRest(prize, limb);
        if (limb.solid) continue;
        // Soft spring back to the rest pose, equal and opposite on the torso
        joint.update();
        joint.limit.axis.scale(-limb.stiffness * joint.limit.angle, vTorque);
        vTorque.addScaledVector(-limb.damping, body.angularVelocity, vTorque);
        vTorque.addScaledVector(limb.damping, torso.angularVelocity, vTorque);
        body.torque.vadd(vTorque, body.torque);
        torso.torque.vsub(vTorque, torso.torque);
        // Weight of the stuffing about the shoulder: r x (0, -mg, 0)
        body.quaternion.vmult(limb.com, vArm);
        const mg = body.mass * 9.82;
        body.torque.x += vArm.z * mg;
        body.torque.z -= vArm.x * mg;
      }
    }
  }

  function removePrizeBodies(prize) {
    for (const limb of prize.parts) {
      world.removeConstraint(limb.joint);
      world.removeBody(limb.body);
    }
    world.removeBody(prize.body);
  }

  // saved: Map of prize id -> pose; only those prizes come back
  function spawnAllPrizes(saved = null) {
    for (const p of prizes) removePrizeBodies(p);
    prizes = [];
    wonIdsThisRun.clear();
    for (const spec of catalog) {
      if (!saved) prizes.push(buildPrizeBody(spec));
      else if (saved.has(spec.id)) prizes.push(buildPrizeBody(spec, saved.get(spec.id)));
    }
  }

  spawnAllPrizes();

  // Where each machine's prizes were left, for this session only
  const machineMemory = new Map();

  function rememberPoses() {
    const saved = new Map();
    for (const p of prizes) {
      if (p.won) continue;
      const parts = {};
      for (const limb of p.parts) parts[limb.key] = limb.body.quaternion.toArray();
      saved.set(p.spec.id, { p: p.body.position.toArray(), q: p.body.quaternion.toArray(), parts });
    }
    return saved;
  }

  /** Where the prizes lie, as plain JSON for storage. null if none is left. */
  function exportPoses() {
    const saved = rememberPoses();
    return saved.size > 0 ? { machine: currentMachineId, ...(softClaw && { softClaw }), prizes: Object.fromEntries(saved) } : null;
  }

  /** Puts the prizes back as exportPoses() found them. Returns false and changes nothing if the data is broken or from another machine. */
  function importPoses(data) {
    const numbers = (a, n) => Array.isArray(a) && a.length === n && a.every(Number.isFinite);
    const unit = (q) => numbers(q, 4) && Math.abs(Math.hypot(...q) - 1) < 0.01;
    const inside = ([x, y, z]) => Math.abs(x) < halfW && Math.abs(z) < halfD && y > -0.1 && y < height;
    const isObject = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
    if (!isObject(data) || !currentMachineId || data.machine !== currentMachineId || !isObject(data.prizes)) return false;
    // saved before the machine got the new claw and a new starting position
    if (Boolean(data.softClaw) !== softClaw) return false;
    const saved = Object.entries(data.prizes);
    const valid = saved.length > 0 && saved.every(([id, pose]) => {
      if (!isObject(pose) || !numbers(pose.p, 3) || !inside(pose.p) || !unit(pose.q) || !isObject(pose.parts)) return false;
      const spec = catalog.find((x) => x.id === id);
      // saved before its body was cut into pieces: that pose would topple it
      const pieces = getPlushShape(spec)?.parts.filter((part) => part.solid) ?? [];
      return Boolean(spec) && pieces.every((part) => pose.parts[part.key]) && Object.values(pose.parts).every(unit);
    });
    if (!valid) return false;
    spawnAllPrizes(new Map(saved));
    wakePrizes();
    return true;
  }

  function loadMachine(next) {
    if (!next || next.id === currentMachineId) return;
    if (currentMachineId !== null) machineMemory.set(currentMachineId, rememberPoses());
    currentMachineId = next.id;
    catalog = next.catalog;
    holdPower = next.hold;
    holdTime = next.holdTime;
    gripPower = next.grip;
    softClaw = Boolean(next.softClaw);
    applyFrictionTuning();
    buildChutePanels(next.lipHeight ?? CABINET.chute.barrierHeight);
    const saved = machineMemory.get(next.id);
    // An empty machine has been restocked by the time the player comes back
    spawnAllPrizes(saved && saved.size > 0 ? saved : null);
  }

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
    return GRIP.grabTorque;
  }

  function getHoldTorqueNm() {
    return payoutBoost ? boostTorque() : Math.min(GRIP.grabTorque, machineHoldTorque(tuning.gripStrength, holdPower) * playPower);
  }

  function fadedTorque(from, to) {
    return to + (from - to) * clamp(1 - fadeElapsed / (machineHoldTime(tuning.gripStrength, holdTime) * playPower), 0, 1);
  }

  function getActiveTorqueAndPhase() {
    if (desiredOpen) return { torqueNm: 0, phase: 'OPEN' };
    const strong = GRIP.grabTorque;
    const hold = getHoldTorqueNm();
    const carry = payoutBoost ? boostTorque() : Math.max(gripPower ?? GRIP.carryTorque, hold);
    if (clawState === STATES.LIFTING) {
      // Clamping at full power all the way up would hold a plush level by its head. At carrying power it can sag.
      const ease = clamp(liftElapsed / GRIP.carryEase, 0, 1);
      if (topElapsed <= 0) return { torqueNm: strong + (carry - strong) * ease, phase: 'LIFT' };
      return { torqueNm: payoutBoost ? carry : fadedTorque(carry, hold), phase: 'TOP' };
    }
    if (clawState === STATES.RETURNING) {
      const swing = Math.sin(2 * Math.PI * GRIP.flutterHz * transitElapsed) >= 0 ? 1 : -1;
      const weak = hold * (1 + GRIP.flutterDepth * swing);
      return { torqueNm: payoutBoost ? carry : Math.min(strong, fadedTorque(carry, weak)), phase: 'TRANSIT' };
    }
    return { torqueNm: strong, phase: 'GRAB' };
  }

  // A big prize can stay hung up between the open arms and the glass. The release coils then pulse:
  // the arms go limp and spring open in turn, and the gantry jogs away from the glass, until it falls through.
  const JOG = 0.16;
  const RELEASE_TORQUE = 4;
  // On the way down an arm that lands on a prize is pushed further open and slides past it, up to this angle
  const DROP_TORQUE = 5;
  const DROP_GIVE = 0.3;
  const PULSE_DELAY = 0.25;
  let hangTime = 0;
  function getOpenTorqueNm(dt) {
    if (clawState !== STATES.RELEASING && clawState !== STATES.IDLE) {
      hangTime = 0;
      return 26;
    }
    const hanging = world.contacts.some((c) => {
      const other = c.bi.collisionFilterGroup === COLLISION_GROUPS.CLAW_PRONG ? c.bj
        : c.bj.collisionFilterGroup === COLLISION_GROUPS.CLAW_PRONG ? c.bi : null;
      return other !== null && other.collisionFilterGroup === COLLISION_GROUPS.PRIZE;
    });
    hangTime = hanging ? hangTime + dt : Math.max(0, hangTime - dt * 0.25);
    const limp = hangTime > PULSE_DELAY && Math.sin(2 * Math.PI * 2 * (hangTime - PULSE_DELAY)) >= 0;
    return limp ? 0.05 : RELEASE_TORQUE;
  }

  // Arms standing on top of something hard. They do not give: the arm is at its stop, the cable goes slack and
  // the whole unit rests there. Only a tip that catches the rim is pushed aside and slides past.
  function armsLandedOnEdge() {
    const landed = new Set();
    for (const c of world.contacts) {
      const arm = c.bi.surface ? c.bj : c.bj.surface ? c.bi : null;
      if (arm?.collisionFilterGroup === COLLISION_GROUPS.CLAW_PRONG && Math.abs(c.ni.y) > 0.85) landed.add(arm);
    }
    return landed;
  }

  // One plunger drives all the arms, through links with some play. An arm that is held further open than the others
  // presses harder and the others less, so a plush caught off centre is squeezed unevenly: it slides and turns.
  // Arms that each closed on their own would find the neck from every side and hold any grab like a well aimed one.
  function armTorque(torqueNm, openAngle, meanOpenAngle) {
    if (!softClaw) return torqueNm;
    const spring = GRIP.linkSpring * Math.min(1, torqueNm / GRIP.carryTorque);
    // on a lucky play no arm goes weak
    return Math.max(payoutBoost ? torqueNm : 0.1 * torqueNm, torqueNm + spring * (openAngle - meanOpenAngle));
  }

  function updateProngMotors(dt) {
    const targetOpenAngle = desiredOpen ? CLAW_GEOM.openAngle : CLAW_GEOM.closedAngle;

    // CRITICAL cannon-es physics detail: HingeConstraint.setMotorMaxForce() clamps the
    // velocity-level impulse (N*m*s per step), NOT torque (N*m)! Multiply torque by dt!
    const { torqueNm: closeTorqueNm, phase } = getActiveTorqueAndPhase();
    if (clawState === STATES.RETURNING) transitElapsed += dt;
    if (clawState === STATES.RETURNING || topElapsed >= GRIP.topHold) fadeElapsed += dt;
    if (phase === 'TOP' && topElapsed >= GRIP.topHold && !payoutBoost && !loosenSoundFired) {
      loosenSoundFired = true;
      onGripLoosen();
    }
    activeGripPhase = phase;
    activeTorqueNm = closeTorqueNm;

    const meanOpenAngle = prongs.reduce((sum, p) => sum + measureProngOpenAngle(p), 0) / prongs.length;
    const openMaxImpulse = (desiredOpen ? getOpenTorqueNm(dt) : 26) * dt;
    const stopMaxImpulse = 28.0 * dt;

    const landed = clawState === STATES.DROPPING ? armsLandedOnEdge() : null;

    for (const prong of prongs) {
      const { hinge } = prong;
      const gives = landed !== null && !landed.has(prong.body);

      const currentOpenAngle = measureProngOpenAngle(prong);
      const err = targetOpenAngle - currentOpenAngle;

      const maxOpen = CLAW_GEOM.openAngle + (gives ? DROP_GIVE : 0.06);
      const minClosed = CLAW_GEOM.closedAngle - 0.04;

      // Gentle arcade closing speed so prongs cradle prizes instead of punting them,
      // but let them spring open so that a prize falls between them instead of riding down on them.
      let speed = desiredOpen ? clamp(err * 14, -7, 7) : clamp(err * 5.5, -2.5, 2.5);
      let maxImpulse = gives ? DROP_TORQUE * dt : desiredOpen ? openMaxImpulse : armTorque(closeTorqueNm, currentOpenAngle, meanOpenAngle) * dt;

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
        (lag > 0.045 && Math.abs(clawHead.velocity.y) < 0.14 && clawHead.position.y < topY - 0.25);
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
      if (topElapsed > 0 || (targetHeadY >= topY - 0.004 && clawHead.position.y >= topY - 0.045) || liftElapsed > 5.0) {
        // Short pause at the top: full power first, then the holding power
        topElapsed += dt;
        liftComplete = topElapsed >= GRIP.topPause;
      }
    } else if (clawState === STATES.RETURNING || clawState === STATES.RELEASING || clawState === STATES.IDLE || clawState === STATES.MOVING_X || clawState === STATES.WAIT_Z || clawState === STATES.MOVING_Z) {
      targetHeadY = topY;
    } else if (clawState === STATES.GRABBING) {
      // The unit hangs on a cable: arms that close against the bed or a prize push it up, and the winch keeps up
      targetHeadY = Math.max(targetHeadY, clawHead.position.y);
    }

    headHitPrize = false;

    const errY = targetHeadY - clawHead.position.y;
    const kpY = 700;
    const kdY = 80;

    // Stiff horizontal servo: about 1 cm of lag at full gantry speed and no swing
    const clawMass = clawHead.mass + prongs.length * PRONG_MASS;
    const servo = (err, v) => clamp((clawMass * 0.6 * (clamp(err * 45, -2, 2) - v)) / dt, -300, 300);
    const jog = hangTime > PULSE_DELAY ? (JOG / 2) * (1 - Math.cos(2 * Math.PI * 1.2 * (hangTime - PULSE_DELAY))) : 0;
    const fx = servo(gantryTarget.x + jog - clawHead.position.x, clawHead.velocity.x);
    const fz = servo(gantryTarget.z - jog - clawHead.position.z, clawHead.velocity.z);

    // Dynamic gravity compensation scales cleanly between 2-prong and 3-prong assemblies!
    // Cap downward force during DROPPING so the claw rests gently rather than crushing prizes!
    const totalClawWeightN = clawMass * 9.82;
    let fy = totalClawWeightN + kpY * errY + kdY * (targetVy - clawHead.velocity.y);
    if (clawState === STATES.DROPPING) {
      fy = clamp(fy, 4, 140);
    } else if (clawState === STATES.GRABBING) {
      fy = clamp(fy, 0, 200);
    } else {
      fy = clamp(fy, -60, 200);
    }

    clawHead.force.x += fx;
    clawHead.force.y += fy;
    clawHead.force.z += fz;

    return { dropComplete, liftComplete };
  }

  function checkChuteSensor(dt) {
    const wonThisStep = [];
    for (let i = prizes.length - 1; i >= 0; i--) {
      const p = prizes[i];
      const { x, y, z } = p.body.position;
      const waiting = clawState === STATES.LIFTING && failedDrops.get(p);
      if (waiting && y - waiting.spot.y > 0.12) waiting.drops = 0; // the claw does get hold of it
      if (p.won) {
        // Already counted: it keeps falling and goes once it is out of sight below the bed
        p.wonAge += dt;
        if ([p.body, ...p.parts.map((l) => l.body)].every((b) => b.position.y < -b.boundingRadius) || p.wonAge > 1.5) {
          onChuteThud(p.body.velocity.length(), p.spec);
          removePrizeBodies(p);
          prizes.splice(i, 1);
        }
        continue;
      }
      const inChuteXZ =
        x >= chute.minX - 0.05 &&
        x <= chute.maxX + 0.02 &&
        z >= chute.minZ - 0.02 &&
        z <= chute.maxZ + 0.05;
      if (inChuteXZ && y < chute.sensorY) {
        p.won = true;
        p.wonAge = 0;
        wonIdsThisRun.add(p.spec.id);
        for (const b of [p.body, ...p.parts.map((l) => l.body)]) b.collisionFilterMask &= ~COLLISION_GROUPS.CHUTE_FLOOR;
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
      topElapsed = 0;
      transitElapsed = 0;
      if (nextState !== STATES.RETURNING) {
        fadeElapsed = 0;
        loosenSoundFired = false;
      }
      if (nextState === STATES.DROPPING) {
        countFailedDrops();
        targetHeadY = clawHead.position.y;
        desiredOpen = true;
      } else if (nextState === STATES.GRABBING) {
        // Lock current claw head height immediately (supports crisp early-grab stop mid-drop!)
        targetHeadY = clamp(clawHead.position.y, getMinDropHeadY(), CABINET.gantry.topHeadY);
        clawHead.velocity.y = Math.max(0, clawHead.velocity.y * 0.15);
        desiredOpen = false;
        playPower = 1 + GRIP.holdSpread * (2 * rng() - 1);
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

  // Staff help for one prize: back to its spawn pose, the others stay as they are. Like resetPrizes it makes a new
  // prize object, in the same place in the list. Returns it, or null if that prize is not in the machine.
  function respawnPrize(id) {
    const i = prizes.findIndex((p) => p.spec.id === id && !p.won);
    if (i < 0) return null;
    removePrizeBodies(prizes[i]);
    const prize = buildPrizeBody(prizes[i].spec);
    prizes[i] = prize;
    // Something may lie on the spot by now: then set it down on top
    const pieces = (p) => [p.body, ...p.parts.filter((x) => x.solid).map((x) => x.body)];
    const near = (a, b) => a.position.distanceTo(b.position) < a.boundingRadius * 0.7 + b.boundingRadius * 0.7;
    const blocked = () => prizes.some((p) => p !== prize && pieces(p).some((a) => pieces(prize).some((b) => near(a, b))));
    for (let n = 0; n < 8 && blocked(); n++) {
      prize.body.position.y += 0.1;
      for (const limb of prize.parts) limb.body.position.y += 0.1;
    }
    return prize;
  }

  // How far a point is outside the gantry's travel, and the spot in it that is closest
  function beyondReach(p) {
    const g = CABINET.gantry;
    const x = clamp(p.x, g.homeX, g.maxX);
    const z = clamp(p.z, g.minZ, g.startZ);
    const outZ = Math.abs(p.z - z);
    return { x, z, outZ, out: Math.hypot(p.x - x, outZ) };
  }

  // Drops a prize has sat through without being moved away, at the chute or at the edge of the claw's reach.
  // A drop that lifts the prize does not count, even if it falls back to the same place
  const failedDrops = new Map(); // prize -> { drops, spot }
  function countFailedDrops() {
    const { chute } = CABINET;
    for (const p of [...failedDrops.keys()]) if (!prizes.includes(p)) failedDrops.delete(p);
    for (const p of prizes) {
      const { position } = p.body;
      const atChute = position.x < chute.maxX + 0.05 && position.z > chute.minZ - 0.05;
      const { out, x, z } = beyondReach(position);
      const aimedAt = out > HARD_REACH && Math.hypot(gantryTarget.x - x, gantryTarget.z - z) < 0.15;
      if (!atChute && !aimedAt && out > HARD_REACH) continue; // a drop elsewhere says nothing
      const last = failedDrops.get(p);
      if (!atChute && !aimedAt) failedDrops.delete(p);
      else if (last && last.spot.distanceTo(position) < 0.1) last.drops++;
      else failedDrops.set(p, { drops: 1, spot: position.clone() });
    }
  }

  // Prizes the claw cannot realistically grab where they rest, judged by position: far outside the gantry's
  // reach, or standing upright in a right-hand corner, where the arms only land on top. At the chute a prize
  // can still be tipped in, so there it counts as jammed only once two drops have not shifted it. Borderline cases are
  // left out. Reads the world without changing it; meant for the idle state.
  const FAR_OUT = 0.36;
  // Closer in than that, but beyond where the arms close around it: jammed once two drops aimed at it did not shift it
  const HARD_REACH = 0.08;
  const CORNER = { x: 0.13, z: 0.17, y: 0.55 };
  function getStrandedPrizes() {
    const g = CABINET.gantry;
    const { chute } = CABINET;
    return prizes.filter((prize) => {
      const { body } = prize;
      const { x, y, z } = body.position;
      if (prize.won || body.velocity.length() > 0.05) return false;
      const wait = failedDrops.get(prize);
      if (wait && wait.drops >= 2 && wait.spot.distanceTo(body.position) < 0.1) return true;
      if (x < chute.maxX && z > chute.minZ) return false;
      const { outZ, out } = beyondReach(body.position);
      const cornered = x - g.maxX > CORNER.x && outZ > CORNER.z && y > CORNER.y;
      return cornered || out > FAR_OUT;
    });
  }

  // The cushion bed gives under a prize, so rolling costs energy: a torque of arm * normal force against the spin
  const BED_ROLL_ARM = 0.025;
  const rollArm = new CANNON.Vec3();
  const rollV = new CANNON.Vec3();
  function applyBedRollingResistance(dt) {
    for (const c of world.contacts) {
      const body = c.bi.material === floorMat ? c.bj : c.bj.material === floorMat ? c.bi : null;
      if (!body || body.collisionFilterGroup !== COLLISION_GROUPS.PRIZE) continue;
      const w = body.angularVelocity.length();
      if (w < 1e-5) continue;
      const brake = Math.min(1, (BED_ROLL_ARM * Math.max(0, c.multiplier) * body.invInertia.x * dt) / w);
      // A body rolling or tipping about its contact point moves as v = w x r. Slowing the spin alone would leave
      // it creeping sideways, so while it is not slipping the matching part of v goes too.
      (c.bi === body ? c.ri : c.rj).negate(rollArm);
      body.angularVelocity.cross(rollArm, rollV);
      if (rollV.distanceTo(body.velocity) < 0.5 * body.velocity.length()) body.velocity.addScaledVector(-brake, rollV, body.velocity);
      body.angularVelocity.scale(1 - brake, body.angularVelocity);
    }
  }

  // Soft contacts creep about a millimetre a second for ever. Once every prize is calm, static friction holds
  // them all where they are until something touches or moves one of them.
  const CALM_TIME = 0.5;
  let calmTime = 0;
  let resting = false;
  const restSpots = new Map();
  const prizeBodies = () => prizes.flatMap((p) => [p.body, ...p.parts.map((l) => l.body)]);

  function wakePrizes() {
    calmTime = 0;
    if (!resting) return;
    resting = false;
    for (const b of prizeBodies()) b.wakeUp();
  }

  function updateRest(dt) {
    const bodies = prizeBodies();
    const isClaw = (b) => b.collisionFilterGroup === COLLISION_GROUPS.CLAW_PRONG || b.collisionFilterGroup === COLLISION_GROUPS.CLAW_HEAD;
    const isPrize = (b) => b.collisionFilterGroup === COLLISION_GROUPS.PRIZE;
    const touched = world.contacts.some((c) => (isClaw(c.bi) && isPrize(c.bj)) || (isClaw(c.bj) && isPrize(c.bi)));
    const calm = bodies.every((b) => b.velocity.lengthSquared() < 0.008 ** 2 && b.angularVelocity.lengthSquared() < 0.05 ** 2);
    if (resting) {
      // Moved from outside, or replaced by a respawn
      const moved = bodies.some((b) => !restSpots.has(b) || restSpots.get(b).distanceTo(b.position) > 1e-6);
      if (touched || moved || !calm) wakePrizes();
      return;
    }
    calmTime = calm && !touched && bodies.length > 0 ? calmTime + dt : 0;
    if (calmTime < CALM_TIME) return;
    resting = true;
    restSpots.clear();
    for (const b of bodies) {
      b.sleep();
      restSpots.set(b, b.position.clone());
    }
  }

  function step(dt = 1 / 120) {
    const clampedDt = Math.min(dt, 1 / 60);
    updateRest(clampedDt);
    const { dropComplete, liftComplete } = updateClawHeadSuspension(clampedDt);
    updateProngMotors(clampedDt);
    applyLimbForces();
    world.step(clampedDt);
    applyBedRollingResistance(clampedDt);
    const wonPrizes = checkChuteSensor(clampedDt);
    return { dropComplete, liftComplete, wonPrizes };
  }

  // A prize still on its way down the chute: not counted yet, but moving inside the opening
  function isPrizeFalling() {
    const { chute } = CABINET;
    return prizes.some((p) => {
      const { x, z } = p.body.position;
      return !p.won && x >= chute.minX && x <= chute.maxX && z >= chute.minZ && z <= chute.maxZ
        && p.body.velocity.length() > 0.08;
    });
  }

  return {
    world,
    step,
    isPrizeFalling,
    setGantryTarget,
    getGantryTarget: () => ({ ...gantryTarget }),
    setClawState,
    setClawDesiredOpen,
    getProngAngles,
    getCloseTorqueNm,
    getHoldTorqueNm,
    getActiveTorqueNm: () => (activeGripPhase === 'OPEN' ? getCloseTorqueNm() : activeTorqueNm),
    getGripPhase: () => activeGripPhase,
    getMinDropHeadY,
    setTuning,
    getTuning,
    setProngCount,
    getProngCount,
    loadMachine,
    getLipHeight: () => lipHeight,
    getMachineId: () => currentMachineId,
    setPayoutBoost: (on) => {
      payoutBoost = Boolean(on);
    },
    exportPoses,
    importPoses,
    resetPrizes,
    respawnPrize,
    getStrandedPrizes,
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
