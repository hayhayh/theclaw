# Physics notes

How the claw and the prizes work today. Engine: `cannon-es` 0.20 with our own solver and sphere-box contact, 120 steps per second.

## Files

| File | Holds |
|---|---|
| `src/physics.js` | world, claw, grip phases, prizes, chute, staff help |
| `src/coulombSolver.js` | friction solver and sphere-box contact |
| `src/plushShapes.js` | colliders, limbs and centre of mass per plush shape |
| `src/machines.js` | the machines: prize, `lipHeight`, payout range, holding power and time, weight, spawn |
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
2. LIFT: eases to the carrying power (3.5 Nm) within 0.8 s. At full power all the way up, a plush held by its head stayed level.
3. TOP: a short hold, then the power runs down to the machine's holding power (`hold`) within `holdTime`.
4. TRANSIT: the rest of the run-down, then holding power with flutter. Both differ by plus or minus 30% per play.

So a prize that is held well travels part of the way to the chute before it slips out, and a bad grip drops it at once. That is what makes progress over several plays predictable. When the power dropped in one step at the top, prizes fell where they stood and a good aim was no better than a random one.

`machineHoldTorque` and `machineHoldTime` apply the grip slider. `hold` and `holdTime` are the Standard values. Other settings scale every machine by the same proportion. A test checks that neither value rises from an easier machine to a harder one.

A payout play carries at 5.5 Nm (more for prizes above 0.85 kg) and does not fade. It usually wins, but not always: the arms can land on top of a prize, or grip a round side and slip.

If a prize hangs on the open claw over the chute, the arms go limp in pulses and the gantry jogs a little. This is rare: 1 of 240 boosted plays on four machines.

## Prizes

- Plushies are spheres on one rigid body, plus soft limbs (ears, wings, arms) on limited joints. The neck does not bend.
- Centres of mass sit near the middle of the stuffing, not at the neck.
- Featured prizes are put down with a small random shift (3 cm) and turn (`spawnTurn`), so one memorised aim is not a sure win.
- A win is counted only at the chute. Poses persist between plays. `exportPoses()` and `importPoses(data)` carry them through a page reload; bad data and other machines are refused.
- Meshes should stay inside the colliders. `support` spheres cover paws and feet.

## Chute

- The panels are low (5 to 12 cm). At 14 to 28 cm an upright prize came to rest against the panel and centred grabs could not get it over.
- `lipHeight` per machine sets the panels. `getLipHeight()` returns it and the scene should draw it.
- A win counts just below the bed. The prize then falls through the floor of the pit and is removed when it is out of sight. Until then `getPrizes()` still lists it with `won: true`.
- `getStrandedPrizes()` lists prizes that need staff help: far out of reach, propped up in a right-hand corner, or not shifted by two drops. Drops that lift the prize do not count. `respawnPrize(id)` puts one back.

## Balance

Standard is the default. Every machine can be won without the payout: a good play moves the prize closer, and poses persist. Mean plays to a win without the payout (`--mode skill`, 20 wins, aim error 3.5 cm), and with it on the other presets:

| Tier | Machine | hold (Nm) | holdTime (s) | Good player | Random aim | Generous | Brutal |
|---|---|---|---|---|---|---|---|
| 1 | kaeru | 0.50 | 0.56 | 3.3 | 7.3 | 2.1 | 4.8 |
| 1 | shiba | 0.45 | 0.54 | 2.9 | 6.3 | 1.6 | 3.5 |
| 1 | mix | 0.40 | 0.52 | 5.6 | 4.4 | 1.9 | 12.3 |
| 2 | kuma | 0.35 | 0.50 | 6.8 | 11.6 | 2.4 | 12.8 |
| 2 | penguin | 0.32 | 0.47 | 6.0 | 13.4 | 2.5 | 17.4 |
| 3 | usagi | 0.25 | 0.42 | 7.3 | 11.6 | 4.6 | 17.6 |
| 3 | neko | 0.22 | 0.38 | 7.2 | 12.9 | 2.5 | 17.8 |

The good player (`--player tech`) carries the prize by its middle, aims 10 cm to the chute side once it lies near the opening, and tries another spot after a play that did nothing.

Known gaps (review of this version): within about 24 cm of the opening, centred aim often gains nothing, and aiming 10 cm to the chute side does not reliably fix it (worst on neko, kuma, usagi). The frog can sometimes be trapped upright at the front right glass for many plays. A shiba lying flat is the weakest case for payout plays.

The payout ceiling scales by 0.5, 1 and 2 on each machine's `payoutRange`.

Known limits:

- On the mixed pile random aim does as well as good aim: with five prizes on the bed it nearly always hits one.
- Some shiba and frog poses let the arms land on top. Aiming a little to the side helps.
- A rabbit held about 0.25 m from its centre toward the head can still ride level.

## Tuning

Change weight and spawn first, then `holdTime` within the ladder. Wall heights are fixed by the owner: they show the difficulty, so do not tune them. Change one machine at a time.

```bash
node --test tests/physics.test.js
node scripts/sim-balance.mjs --machines kuma --presets standard --wins 20 --jobs 2
node scripts/sim-balance.mjs --machines kuma --presets generous --sweep   # look for a one-shot aim
node scripts/sim-balance.mjs --machines kuma --mode skill --player tech   # without the payout; compare --player random
node scripts/sim-balance.mjs --machines kuma --time 0.5 --spec '{"mass":0.9}' --trace
```

With 20 wins per cell the mean is good to about one play. No aim should win more than about 35% of first plays in the sweep.
