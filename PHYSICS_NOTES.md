# Physics notes

How the claw and the prizes work today. Engine: `cannon-es` 0.20 with our own solver and sphere-box contact, 120 steps per second.

## Files

| File | Holds |
|---|---|
| `src/physics.js` | world, claw, grip phases, prizes, chute, staff help |
| `src/coulombSolver.js` | friction solver and sphere-box contact |
| `src/plushShapes.js` | colliders, limbs and centre of mass per plush shape |
| `src/machines.js` | the machines: prize, `lipHeight`, payout range, holding power, spawn |
| `src/config.js` | cabinet and claw sizes, presets, prize catalog |
| `src/payout.js` | payout ceiling |
| `scripts/sim-balance.mjs` | headless player for tuning |

## Principles

- No magnetic snapping and no welding. The claw holds a prize only by contact and friction. Tests check that no constraint joins them.
- Difficulty comes from weight, shape, pose, distance to the chute, panel height and holding power.

## Contacts

- Friction is Coulomb: at most mu times the current normal impulse. The stock solver's limit ignores how hard surfaces are pressed together.
- Friction rows on most contacts use relaxation 30, so resting prizes do not creep. Claw on plush uses 0.4.
- Claw friction is one value everywhere (slider 0.22, so 0.21 on plush). That holds a surface up to 12 degrees off vertical. Steeper than about 23 degrees the arms are really under the prize. In between, a round side slips out. Before this (0.29 and a boost of 5 Nm), a payout play held a ball whose contacts were only 18 degrees under its widest line.
- The stock sphere-box test takes the first box corner inside the sphere, not the closest point. On a thin arm blade this gave wrong normals, and arms sank 6 to 10 cm into plushies. `installSphereBoxContact` uses the closest point. The test limit is 2.5 cm.
- Plush on bed and walls is soft. Hard contacts could wedge a big prize across the chute.
- The bed has rolling resistance. Prizes sleep together after 0.5 s of calm, and wake when the claw touches or moves them.

## Claw

- The head follows the gantry stiffly and never tilts. Each arm is a hinge with a limited motor.
- Motor limits in `cannon-es` are impulses per step, so torque is multiplied by the step time.
- Gravity can close an arm tip that points outward under a heavy prize. The tips therefore slope steeply down.
- While dropping, an arm that lands on a prize gives way a little. Arms and head collide with panels, ramps, walls and bed.
- Two-arm mode still exists in the physics, with arms 1.7 times wider (`twoArmWidth`). It is hidden in the UI, not tuned, and the wider arms are not drawn.

## Grip phases

1. GRAB: 10 Nm.
2. LIFT: eases to the carrying power (2.2 Nm) within 0.8 s. At full power all the way up, a plush held by its head stayed level.
3. TOP: a short hold, then a fade to the holding power.
4. TRANSIT: holding power with flutter, plus or minus 30% per play.

`machineHoldTorque(grip, holdScale, gripResponse)` gives the holding power. `holdScale` sets it at the Generous grip. `gripResponse` below 1 brings the weaker presets closer to it. Settings above the Generous grip follow the plain curve.

A payout play carries at 5.5 Nm and does not fade. It usually wins, but not always: a prize lying at the edge of the reach can need another play.

If a prize hangs on the open claw over the chute, the arms go limp in pulses and the gantry jogs a little. This is rare: 1 of 240 boosted plays on four machines.

## Prizes

- Plushies are spheres on one rigid body, plus soft limbs (ears, wings, arms) on limited joints. The neck does not bend.
- Centres of mass sit near the middle of the stuffing, not at the neck.
- Featured prizes are put down with a small random shift (3 cm) and turn (`spawnTurn`), so one memorised aim is not a sure win.
- Meshes should stay inside the colliders. `support` spheres cover paws and feet.

## Chute

- `lipHeight` per machine sets the panels. `getLipHeight()` returns it and the scene should draw it.
- A win counts just below the bed. The prize then falls through the floor of the pit and is removed when it is out of sight. Until then `getPrizes()` still lists it with `won: true`.
- `getStrandedPrizes()` lists prizes that need staff help: far out of reach, propped up in a right-hand corner, or not shifted by two drops. Drops that lift the prize do not count. `respawnPrize(id)` puts one back.

## Balance

Standard is the default. Mean plays to a win for a player who aims at the centre of mass with 3.5 cm error:

| Tier | Machines | Standard target |
|---|---|---|
| 1 Common | kaeru, shiba, mix | 6 to 8 |
| 2 Rare | kuma, penguin | 9 to 11 |
| 3 Super Rare | usagi | 13 to 15 |
| 3 Ultra Rare | neko | 16 to 20 |

Generous aims at about half, Brutal at about double. The payout ceiling scales by 0.5, 1 and 2 on each machine's `payoutRange`.

Known limits:

- Good aim does not clearly beat sloppy aim (8 cm error) on Standard.
- Some machines are won mostly through the payout, above all neko, and penguin on Brutal.
- A rabbit held about 0.25 m from its centre toward the head can still ride level.

## Tuning

Change `lipHeight` first, then holding power, then weight and spawn. Change one machine at a time.

```bash
node --test tests/physics.test.js
node scripts/sim-balance.mjs --machines kuma --presets standard --wins 20 --jobs 2
node scripts/sim-balance.mjs --machines kuma --presets generous --sweep   # look for a one-shot aim
node scripts/sim-balance.mjs --machines kuma --sigma 0.08                 # sloppy aim
node scripts/sim-balance.mjs --machines kuma --hold 1.1 --spec '{"mass":0.9}' --trace
```

With 20 wins per cell the mean is good to about one play. No aim should win more than about 35% of first plays in the sweep.
