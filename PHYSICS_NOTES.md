# UFO Catcher DX — Physics Design, Engineering Findings & Handover Notes

> **Current Build**: `v1.10` (`main` @ `56ca48e`)  
> **Physics Engine**: `cannon-es@0.20.0` (ES module via `esm.sh`, zero build step)  
> **Primary Files**: [`src/physics.js`](src/physics.js), [`src/config.js`](src/config.js), [`src/stateMachine.js`](src/stateMachine.js), [`src/scene.js`](src/scene.js), [`tests/physics.test.js`](tests/physics.test.js)  
> **Verification**: `npm test` (59/59 passing, including 12 physics tests)

This document explains how the claw machine physics currently work, the non-obvious `cannon-es` behaviors and rigid-body traps we hit during iteration, our current benchmark numbers across all prizes, and the best open physics problems to brainstorm next.

---

## 1. Core Design Principle

**Zero fake grabbing / magnetic snapping / welding.**  
The `cannon-es` world contains **only** the `N` prong `HingeConstraint`s (`N = 3` default, `N = 2` configurable live). Every grab, lift, wobble, slip, tip, and nudge emerges strictly from:
1. Rigid-body contact normals & friction (`CANNON.ContactMaterial`)
2. Prong geometry (`CLAW_GEOM.segments`)
3. `HingeConstraint` motor impulse limits (`setMotorMaxForce`)
4. Spring-damped gantry cable suspension on the claw head

Fixed-timestep integration runs at **`FIXED_DT = 1 / 120`** with `world.solver.iterations = 24`, `world.solver.tolerance = 0.0005`, `SAPBroadphase`, and `allowSleep = false` (prevents prizes freezing mid-air when a claw lets go or nudges a neighbor).

---

## 2. Critical `cannon-es` Gotchas (Read Before Editing `src/physics.js`)

1. **`HingeConstraint.setMotorMaxForce(x)` clamps *impulse* (`N·m·s` per step), NOT torque (`N·m`)**  
   In `cannon-es`'s `GSSolver`, `RotationalMotorEquation.maxForce` directly bounds the velocity-level constraint impulse `lambda` applied per step. Passing raw torque in `N·m` makes the claw **120× too strong** at `1/120s` (causing hydraulic extrusion where higher grip strength actually *punts* prizes out while Brutal wins 100%).  
   Always multiply desired torque by `dt`:
   ```js
   const closeMaxImpulse = closeTorqueNm * dt;
   hinge.setMotorMaxForce(closeMaxImpulse);
   ```

2. **`HingeConstraint` motor velocity sign convention**  
   Positive `motorSpeed` drives `bodyB` with **negative** angular velocity around `axisB`. Because every prong is constructed in a unified local frame (`+X` outward, `+Y` up, `axisB = (0, 0, 1)` where `+angle` = opening outward), we always call:
   ```js
   hinge.setMotorSpeed(-speed);
   ```

3. **`Body.addShape(shape, offset)` does NOT shift `body.position` (CoM)**  
   A compound body's center of mass remains at local `(0, 0, 0)` regardless of shape offsets.
   - For **figure boxes** (`type: 'box'`), we exploit this intentionally: we offset the visual/collider `Box` by `(-ox, -oy, -oz)` and add a small ballast sphere at `(0, 0, 0)` so the CoM sits genuinely off-center inside the box.
   - For **claw prongs**, `body.position` sits at `(0, 0, 0)` directly `0.23m` below `pivotB = (0, +0.23, 0)`. That means gravity on an empty closed prong (`openAngle = -0.06`) applies almost zero torque (~`+0.04 N·m` outward), NOT a large inward torque.

4. **Unified Radial `N`-Prong Mount (`N = 2` or `N = 3`)**  
   Every prong body has identical local geometry (`+X` outward) and is mounted at azimuth `yaw` around `+Y`:
   - `pivotA = (cos(yaw) * pivotOffsetX, pivotOffsetY, -sin(yaw) * pivotOffsetX)`
   - `axisA = (sin(yaw), 0, cos(yaw))`
   - Initial quaternion: `qYaw * qOpen`
   - Open-angle readout: `getZRotation(qYawInv * head.quaternion.inverse() * prong.quaternion)`
   - **Wall-clearance yaws for 3-prong**: `[7π/6 (210°), -π/6 (-30°), π/2 (+90°)]` -> two prongs frame the front symmetrically and the 3rd points straight back (`-Z`), keeping clean wall clearance at front-left home (`homeX = -0.74, homeZ = 0.52`) without clipping the left (`x = -1.20`) or front (`z = +0.90`) glass!

---

## 3. Claw Geometry & The "Self-Locking Ice-Tongs" Discovery

This was the single biggest physics breakthrough across `v1.0 -> v1.8`:

### What Went Wrong Earlier
- **Attempt 1 (`v1.3–v1.5`)**: We used an outward `returnSpringTorque` (`0.68–0.88 N·m`) so the claw would loosen when solenoid torque dropped.  
  **Problem**: On real Japanese 3-prong UFO Catcher Triple machines (verified against real arcade video footage), **empty prongs do NOT visibly spring/flare open mid-lift**. Our outward spring made empty prongs visibly pop open in mid-air, which looked fake and gave away the loosening.
- **Attempt 2 (`v1.6–v1.7`)**: We removed `returnSpringTorque` (`0 N·m`) and used a slightly curved tip (`cx = 0.126`, `rotZ = -0.30`).  
  **Problem**: Empty prongs stayed realistically motionless, **but prizes stopped slipping out even on Brutal (`0.05 N·m`)!**  
  **Why**: When a thick BIG plushie (`r = 0.175m`) held the prongs open at `+0.48 rad` (`+27.5°`), the tip's world angle rotated from `-0.30` to **`+0.18 rad` (+10° upward flat shelf!)** sitting `dx = +0.275m` *outside* the hinge pivot! A plushie pulling straight down (`-F_y`) at `dx = +0.275m` outside a hinge creates `-dx * F_y` = **inward closing torque**. The heavier the plushie, the *tighter* gravity clamped the claw—classic self-locking ice tongs!

### Current Solution (`v1.8+`)
In `CLAW_GEOM` ([`src/physics.js`](src/physics.js#L15-L36)):
- Shifted shoulder pivot outward (`pivotOffsetX: 0.092`)
- Replaced the flat L-hook tip with a **steep downward-tapered silicone tip** (`cx: 0.104, cy: -0.246, hx: 0.022, hy: 0.036, rotZ: -0.92 rad / -53°`)
- Even when spread `+26°` around a BIG plushie, the tip maintains a **real `-27°` downward slope** so the outward wedging force `+dy * F_x` cleanly overcomes `-dx * F_y` whenever holding torque is weak.
- Reduced prong hinge damping from `0.35` -> **`0.06`** (loose steel arcade pins instead of viscous molasses).
- **Zero outward return spring**: empty prongs stay 100% motionless during `LOOSENED` (enforced by unit test `mid-lift voltage loosening is subtle`, `maxOutwardFlare < 0.08 rad`).

---

## 4. 4-Stage Voltage Drop & Lift-Vibration Kinetic Friction Model

Real SEGA UFO Catcher Triple / Namco Clena cabinets modulate coil voltage across 4 phases (C1–C4):

| Phase | State | Torque Multiplier | Purpose |
|---|---|---|---|
| **C1 (`GRAB`)** | `GRABBING` | `1.00 × grabTorqueNm` | Full initial bite wraps prongs cleanly around the plushie |
| **C2 (`LIFT`)** | `LIFTING` (`t < 0.38s`) | `0.88 × grabTorqueNm` | Strong initial hoist lifts the plushie dramatically off the bed |
| **C3 (`LOOSENED`)** | `LIFTING` (`t >= 0.38s`, ramp `0.24s`) | ramps to `looseRatio × grabTorqueNm` | Weak passive holding current; heavy/unbalanced prizes begin slipping |
| **C4 (`TRANSIT`)** | `RETURNING` | `0.72 × looseRatio × grabTorqueNm` | Weakest carry phase + horizontal acceleration sway |

Exact formulas in [`src/physics.js`](src/physics.js#L605-L660):
```js
grabTorqueNm = 0.28 + Math.pow(gripStrength, 1.45) * 4.4;
looseRatio   = clamp(0.02 + 0.90 * Math.pow(gripStrength, 1.75), 0.03, 0.94);
```
Presets in [`src/config.js`](src/config.js#L71-L97):
- **Generous**: `gripStrength: 0.88`, `clawFriction: 1.10`, `dropDepth: 0.92` (`grab ≈ 3.93 N·m`, `hold ≈ 2.91 N·m`)
- **Standard Arcade (default)**: `gripStrength: 0.23`, `clawFriction: 0.44`, `dropDepth: 0.84` (`grab ≈ 0.80 N·m`, `hold ≈ 0.07 N·m`)
- **Brutal JP Arcade**: `gripStrength: 0.16`, `clawFriction: 0.28`, `dropDepth: 0.64` (`grab ≈ 0.59 N·m`, `hold ≈ 0.03 N·m`)

### Kinetic-Vibration Friction Transition
During `LOOSENED` and `TRANSIT`, gantry motor vibration breaks static friction on smooth minky/polyester plushie fabric:
```js
desiredFrictionScale = (phase === 'LOOSENED' || phase === 'TRANSIT')
  ? clamp(0.18 + 0.80 * Math.pow(gripStrength, 1.35), 0.20, 0.96)
  : 1.0;
clawContactMaterials.plushie.friction = clawFriction * 0.96 * desiredFrictionScale;
```
- On **Generous**, friction stays high (`~0.90×`).
- On **Standard / Brutal**, plushie contact friction drops to kinetic slip (`~0.29×` / `~0.25×`) during lift/transit without visually moving empty prongs.

### Cable Suspension & Sway
In `updateClawHeadSuspension`:
- Normal aiming/drop: `kpXZ = 240, kdXZ = 28` (crisp tracking)
- Carrying (`LIFTING` / `RETURNING`): `kpXZ = 125, kdXZ = 14` (subtle horizontal cable sway during lift & transit)
- Vertical gravity compensation dynamically tracks `clawHead.mass + prongs.length * PRONG_MASS` (`2.6 + 3 * 0.32 = 3.56 kg`).
- During `DROPPING`, downward vertical force is capped (`fy ∈ [4, 140]`) and stall detection (`headHitPrize` or `lag > 0.085 && |vy| < 0.14` for `0.20s`) stops descent cleanly on top of prizes instead of crushing them into the floor.

---

## 5. Soft Cotton-Stuffed Plushie Contact & 5 Distinct Shapes

### Fixing "Rubber-Ball" Bounce (`v1.5`)
Originally, plushies had `restitution: 0.28–0.30` and default stiff contacts (`1e7`), making dropped plushies bounce like tennis balls. Now:
- **Floor/wall/prize contacts for `plushMat`**: `restitution: 0.03–0.04`, softer contact compliance (`contactEquationStiffness: 1.8e6`, `contactEquationRelaxation: 5.0`)
- **Claw-to-plushie contact**: `restitution: 0.01`, `stiffness: 2.2e6`, `relaxation: 4.5` (simulates silicone tip gently squishing into fleece)
- **Stuffing damping**: `linearDamping: 0.36`, `angularDamping: 0.46` (enforced by unit test: 0.95m drop rebound `vy < 0.45 m/s`)

### The 5 Distinct Plushie Compound Colliders
All 5 plushies have 1:1 matching Three.js geometry and `cannon-es` multi-sphere colliders:
1. **`plush-shiba` (`pillow`, `0.68 kg`)**: 3 horizontal bolster spheres along X + raised front head + 2 ear nubs. Long horizontal shape resists centered 3-prong cradling; rewards end-hooking / flipping.
2. **`plush-frog` (`mochi`, `0.74 kg`)**: Wide low equilateral triangle of 3 cushion spheres + 2 protruding top eye spheres. Very low CoM, hard to tip.
3. **`plush-bunny` (`tall-ears`, `0.64 kg`)**: Slender upright torso + head + 4 tall ear spheres extending to `y = 2.52r`. Top-heavy (tips easily) and ear-hookable.
4. **`plush-penguin` (`pear-wings`, `0.66 kg`)**: Round egg body + head + 2 wide protruding side flipper spheres (`±1.24r`). Smooth body slips unless a flipper is hooked.
5. **`plush-bear` (`seated-arms`, `0.70 kg`)**: Seated torso + head + 2 ears + 2 outstretched arm spheres (`±1.15r`) + 2 forward seated feet. Armpit-hookable.

*(Plus 2 off-center CoM figure boxes, 2 low-friction gachapon capsules `friction: 0.16, restitution: 0.42`, and 1 heavy `0.82 kg` Golden Maneki-Neko in the back-right corner.)*

---

## 6. Latest 3-Prong Physics Benchmark (Dead-Center Grabs)

Measured in Node (`1/120s`, 3-prong default, straight dead-center drop onto each prize, lifting to top then returning):

| Prize | Shape | 3P Generous (`afterReturn`) | 3P Standard (`maxLift -> afterReturn`) | 3P Brutal (`afterReturn`) | Notes |
|---|---|---|---|---|---|
| `plush-shiba` | `pillow` | `+0.73m` (Held) | `0.10 -> 0.05m` (Slips) | `0.04m` (Slips) | Clean differentiation |
| `plush-bunny` | `tall-ears` | Tips on dead-center | `0.04 -> 0.00m` (Slips) | `0.02m` (Slips) | Tall/top-heavy; rewards ear/neck aim |
| `plush-penguin` | `pear-wings` | `+0.61m` (Held) | `0.01 -> 0.00m` (Slips) | `0.00m` (Slips) | Clean differentiation |
| `golden-neko` | `golden` | `+0.87m` (Held) | `0.61 -> 0.40 -> 0.03m` (Mid-lift/transit slip!) | `-0.01m` (Slips) | Ideal dramatic arcade slip |
| `plush-frog` | `mochi` | `+1.04m` (Held) | `0.95 -> 0.93m` (Still holds!) | `0.70m` (Still holds!) | **Open issue #1** (see below) |
| `plush-bear` | `seated-arms` | `+0.75m` (Held) | `0.72 -> 0.72m` (Still holds!) | `0.68m` (Still holds!) | **Open issue #1** (see below) |

---

## 7. Open Physics Problems & Brainstorming Topics for Claude

These are the highest-leverage physics questions to explore next:

### 1. Why `plush-frog` & `plush-bear` Still Hold on 3-Prong Standard / Brutal
- **`plush-frog` (`mochi`)**: Its 3 base spheres form an equilateral triangle matching the 3-prong claw's 120° symmetry, so the 3 curved steel arms wedge cleanly into the 3 valleys between the spheres *underneath* the protruding eye spheres—creating a geometric mechanical lock that doesn't depend on friction or clamping force.
- **`plush-bear` (`seated-arms`)**: Its two outstretched rigid arm spheres (`±1.15r`) rest across the curved elbows of the prongs like armrests, suspending the bear mechanically even at `0.03 N·m`.
- **Brainstorm ideas**:
  - Real plushie limbs, ears, and mochi bodies **deform/bend** under load! If limbs/arms/ears were connected via soft rotational/spring constraints (multi-body articulated plushies) or if plushie sphere radii compressed slightly under high contact force, arms wouldn't act like rigid steel rebar hooks.
  - Alternatively, what if **only 1 or 2 prongs** are slightly weaker/asymmetrical (just like real Japanese arcade operators deliberately loosen 1 of the 3 screws on a SEGA Triple claw to induce a slight **tilt/twist** on lift)?! In real Japanese arcades, asymmetric 3-prong tension (`[1.0, 0.85, 0.55]` or random tiny per-prong torque offset) causes even symmetrically cradled plushies to **tilt toward the weak prong and roll out**!

### 2. True Pendulum Claw-Head Swing (`angularFactor`)
- Currently `clawHead.angularFactor = new CANNON.Vec3(0, 0, 0)` keeps the head strictly level vertically.
- In real 3-prong UFO Catcher Triple machines (suspended by a flexible belt/cable), the **entire claw head tilts and swings like a pendulum** when stopping, when hitting an off-center plushie on drop, or when lifting an unbalanced heavy plushie!
- Unlocking slight X/Z pitch & roll on `clawHead` (with a stabilizing torsional spring back to upright so it never flips upside down) would make off-center grabs naturally **tilt and dump** the plushie sideways—AND enable authentic Japanese "swing-scoop" and "tilt-slide" techniques!

### 3. Making "Push / Drag / Flip" (*Yoseru*) Feel Consistently Rewarding
- Real big-plushie machines are won over **2–4 plays** by dragging a limb/head closer to the acrylic lip, then flipping the rear end over the lip into the chute.
- Right now, because `plush-shiba` & `plush-penguin` lift only `0.01–0.10m` on dead-center Standard grabs, it would be awesome to tune **C1/C2 (`GRAB` + early `LIFT`)** slightly stronger so almost every decent grab **visibly lifts the plushie `0.25–0.55m` off the bed** (giving exciting movement/displacement toward the chute!) before **C3/C4 (`LOOSENED` / `TRANSIT`)** lets it dramatically tilt and tumble out!
- That "lift high -> wobble -> slip near the lip -> next turn nudges it in" loop is the heart of real Japanese crane fun.

### 4. Soft-Body Deformability vs. Rigid Spheres
- `cannon-es` is a rigid-body engine; our plushie softness currently comes from low contact stiffness (`1.8e6–2.2e6`) and high damping.
- Worth exploring:
  - **2-body spring-hinged plushies** (head + body connected by a damped `ConeTwistConstraint` or `LockConstraint` with compliance, or floppy bunny ears / shiba head that genuinely flop when lifted!) — dramatically more alive visually in 3D AND physically realistic when hooked!
  - **Per-species soft vs. firm stuffing** (beanbag-weighted bottom vs. light polyfill head, creating true off-center CoM tipping just like real Sanrio/Pokémon arcade plushies).

### 5. Optional *Kakuritsu-ki* (Soft-Pity Payout Cycle) Toggle?
- Real Japanese 3-prong machines (*UFO Catcher Triple*) run an operator-configured payout counter where grip strength stays weak until play `N` (e.g., 5–10 plays), then grants a full-strength payout grab.
- Should we keep **Pure Physics Skill Mode** as default and optionally add a toggleable **"Arcade Payout Mode (確率機)"** in the Operator Drawer, or keep 100% deterministic skill-based physics?

### 6. Tactile Pearl-Ball Cushion Bed Interaction
- Right now the ~240 pearl-white cushion balls are a visual `InstancedMesh` resting over a flat physics plane (`floorMat`).
- Could subtle localized height bumps / rolling resistance (or 15–20 lightweight dynamic top-layer balls near the chute lip) make plushies nestle and roll across the pearl-ball bed even more convincingly without hurting 60fps on iPhone SE?

---

## 8. Useful Commands for Fast Iteration

```bash
# Run full TDD suite (59 tests: audio, economy, physics, replay, stateMachine, ui)
npm test

# Run physics tests only (~7s)
node --test tests/physics.test.js

# Run full Playwright headless WebGL playtest (desktop)
node scripts/playtest.mjs
```

> **Reminder on Testing**: Always verify UI/layout changes on **iPhone SE 2022 portrait (`375 × 667`, DPR 2, `isMobile: true`, `hasTouch: true`)** in addition to desktop, and keep `tests/physics.test.js` green (including no magnetic welding, subtle empty-prong loosening, low cotton bounce, and monotonic Generous > Standard > Brutal torque).
