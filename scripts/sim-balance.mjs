// Headless balance check: a player with good aim plays each featured machine until a win, many times over.
// Prize positions persist between plays as in the game, a stranded prize is put back as the staff would, and an arcade payout ceiling boosts the claw when reached.
//
//   node scripts/sim-balance.mjs [--wins 60] [--presets standard,generous,brutal] [--machines kuma,usagi]
//                                [--mode arcade|skill] [--seed 1] [--jobs 4] [--trace] [--json]
//                                [--hold 0.4] [--time 0.5] [--lip 0.16]  override the machine's hold / holdTime / lipHeight, for tuning
//                                [--spec '{"mass":0.9}'] override values of the prize itself
//                                [--sweep [--grid]] first-play win rate over aim offsets, looking for a one-shot spot
//                                [--player expert] picks its aim by trial in a copy of the machine, random = anywhere on the bed,
//                                tech = like com, but works the prize over the edge once it is near the chute
//                                look = decides from how the plush lies, as a person does (lookMoves). Use this to judge difficulty
//                                [--sigma 0.08] aim error per axis in metres   [--prongs 2] classic claw
//                                [--offset 0.05,-0.05] the player aims this far (x,z) from the centre of mass
//                                [--max 60]    give up after this many plays
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { fileURLToPath } from 'node:url';
import { CABINET, STATES, TUNING_PRESETS } from '../src/config.js';
import { MACHINES, getMachine } from '../src/machines.js';
import { getCeilingRange } from '../src/payout.js';
import { createPhysicsWorld } from '../src/physics.js';
import { createStateMachine } from '../src/stateMachine.js';

const DT = 1 / 120;

const AIM_SIGMA = 0.035; // m, per axis
const MAX_PLAYS = 60;

function makeRng(seed) {
  let a = seed >>> 0;
  const uniform = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const gauss = () => Math.sqrt(-2 * Math.log(1 - uniform())) * Math.cos(2 * Math.PI * uniform());
  return { uniform, gauss };
}

// Where a sensible player drops the claw: on the centre of mass, except that a prize already hanging
// over the chute is pushed down on the chute side to tip it in.
function pickAim(body) {
  const { chute } = CABINET;
  const { x, y, z } = body.position;
  const leaning = x < chute.maxX + 0.1 && z > chute.minZ - 0.1 && y > 0.1;
  if (!leaning) return { x, z };
  return { x: Math.min(x, chute.maxX) - 0.08, z: Math.max(z, chute.minZ) + 0.08, leaning: true };
}

// A player who has learned the machine: carries the prize toward the chute by its middle, and once it lies near the
// opening aims a little to the chute side, so that the arms pull its top over the panel. If the last play did nothing (arms landing on top), tries another spot.
const EDGE = 0.36;
function techAim(body, nothing, rng) {
  const aim = pickAim(body);
  if (nothing) return { ...aim, x: aim.x + 0.24 * (rng.uniform() - 0.5), z: aim.z + 0.24 * (rng.uniform() - 0.5) };
  if (!aim.leaning && aim.x < EDGE) aim.x -= 0.1;
  return aim;
}

// Distance on the floor from a point to the chute opening
export function chuteDistance({ x, z }) {
  const c = CABINET.chute;
  return Math.hypot(Math.max(c.minX - x, 0, x - c.maxX), Math.max(c.minZ - z, 0, z - c.maxZ));
}

// What a person sees: the outline of the plush, all its parts
function outline(prize) {
  const lo = { x: Infinity, y: Infinity, z: Infinity };
  const hi = { x: -Infinity, y: -Infinity, z: -Infinity };
  for (const b of [prize.body, ...prize.parts.map((part) => part.body)]) {
    b.updateAABB();
    for (const k of ['x', 'y', 'z']) {
      lo[k] = Math.min(lo[k], b.aabb.lowerBound[k]);
      hi[k] = Math.max(hi[k], b.aabb.upperBound[k]);
    }
  }
  return { lo, hi, mid: { x: (lo.x + hi.x) / 2, z: (lo.z + hi.z) / 2 } };
}

// The look-and-decide player: the moves learned by playing the penguin and the cat by eye.
// Standing: grab it through the middle to tip or carry it (catching only the near edge knocks it away).
// Lying, or against the chute wall: catch only the end nearest the chute and drag it.
// A play that gained nothing: try the next move.
export function lookMoves(prize) {
  const { lo, hi, mid } = outline(prize);
  const c = CABINET.chute;
  const to = { x: Math.min(Math.max(mid.x, c.minX), c.maxX) - mid.x, z: Math.min(Math.max(mid.z, c.minZ), c.maxZ) - mid.z };
  const d = Math.hypot(to.x, to.z) || 1;
  const u = { x: to.x / d, z: to.z / d };
  const width = hi.x - lo.x;
  const depth = hi.z - lo.z;
  const reach = (Math.abs(u.x) * width + Math.abs(u.z) * depth) / 2; // centre to the end facing the chute
  const at = (k) => ({ x: mid.x + u.x * reach * k, z: mid.z + u.z * reach * k });
  const standing = hi.y - lo.y > 1.1 * Math.max(width, depth);
  const atWall = chuteDistance(mid) - reach < 0.08;
  const nearEnd = at(0.9);
  const middle = at(0);
  const farSide = at(-0.7);
  return standing && !atWall ? [middle, farSide, nearEnd] : [nearEnd, middle, farSide];
}

const randomAim = (rng) => {
  const { homeX, maxX, minZ, homeZ } = CABINET.gantry;
  return { x: homeX + rng.uniform() * (maxX - homeX), z: minZ + rng.uniform() * (homeZ - minZ) };
};

// Among several prizes (the mix) a player goes for the one that is nearest the chute and within reach
function pickPrize(prizes) {
  const { gantry: g, chute } = CABINET;
  const cost = ({ body: { position: p } }) => {
    const out = Math.max(0, p.x - g.maxX, g.homeX - p.x) + Math.max(0, p.z - g.homeZ, g.minZ - p.z);
    return Math.hypot(p.x - chute.centerX, p.z - chute.centerZ) + 5 * out;
  };
  return prizes.reduce((a, b) => (cost(b) < cost(a) ? b : a));
}

// An expert has learned where each pose is best grabbed. Modelled by trying nine aims in a copy of the machine
// and taking the one that wins or, failing that, ends nearest the chute. Better than any real player.
const EXPERT_STEPS = [-0.07, 0, 0.07];
function expertAim(scratch, body) {
  const { physics, sm, settle } = scratch;
  let best = null;
  for (const dx of EXPERT_STEPS) {
    for (const dz of EXPERT_STEPS) {
      physics.resetPrizes();
      const copy = physics.getPrizes()[0].body;
      copy.position.copy(body.position);
      copy.quaternion.copy(body.quaternion);
      settle(20);
      const aim = { x: body.position.x + dx, z: body.position.z + dz };
      const r = playTurn(physics, sm, aim);
      const p = r.won ? null : physics.getPrizes()[0].body.position;
      const score = r.won ? 10 : -Math.hypot(p.x - CABINET.chute.centerX, p.z - CABINET.chute.centerZ);
      if (!best || score > best.score) best = { score, aim };
    }
  }
  return best.aim;
}

/** Plays one turn through the real state machine. Returns what a spectator would see. */
export function playTurn(physics, sm, aim, prize = physics.getPrizes()[0]) {
  const step = () => {
    sm.step(DT);
    const t = sm.getGantryTarget();
    physics.setGantryTarget(t.x, t.z);
    const r = physics.step(DT);
    if (r.dropComplete) sm.advanceFromDropping();
    if (r.liftComplete) sm.advanceFromLifting();
    return r.wonPrizes.length > 0;
  };
  const start = prize.body.position.clone();
  let won = false;
  let maxLift = 0;
  let carried = 0; // seconds in transit with the prize still off the bed
  sm.pressButton1();
  while (sm.getState() === STATES.MOVING_X && sm.getGantryTarget().x < aim.x) won = step() || won;
  sm.releaseButton1();
  sm.pressButton2();
  while (sm.getState() === STATES.MOVING_Z && sm.getGantryTarget().z > aim.z) won = step() || won;
  sm.releaseButton2();
  let guard = 0;
  while (sm.getState() !== STATES.IDLE && guard++ < 3000) {
    // Early stop: the second press during the drop, at this head height
    if (aim.stop && sm.getState() === STATES.DROPPING && physics.getClawBodies().head.position.y <= aim.stop) sm.pressButton2();
    won = step() || won;
    if (won) continue;
    const lift = prize.body.position.y - start.y;
    maxLift = Math.max(maxLift, lift);
    if (sm.getState() === STATES.RETURNING && lift > 0.12) carried += DT;
  }
  for (let i = 0; i < 90; i++) won = step() || won;
  return { won, maxLift, carried, moved: won ? 0 : prize.body.position.distanceTo(start) };
}

export function createSession(machine, presetKey, rng = Math.random) {
  const physics = createPhysicsWorld({ machine, rng });
  physics.setTuning({ ...TUNING_PRESETS[presetKey], prongCount: machine.prongs ?? 3 });
  const sm = createStateMachine({ onStateChange: (s) => physics.setClawState(s) });
  const settle = (n) => {
    const t = sm.getGantryTarget();
    physics.setGantryTarget(t.x, t.z);
    for (let i = 0; i < n; i++) physics.step(DT);
  };
  settle(180);
  return { physics, sm, settle };
}

function runCell({ machineId, preset, mode, seeds, trace, maxPlays, player, override, sigma, offset }) {
  const base = getMachine(machineId);
  const { spec, ...rest } = override;
  const machine = { ...base, ...rest, catalog: base.catalog.map((p) => ({ ...p, ...spec })) };
  let powerRng = makeRng(1);
  const session = createSession(machine, preset, () => powerRng.uniform());
  const { physics, sm, settle } = session;
  const scratch = player === 'expert' ? createSession(machine, preset, () => 0.5) : null;
  const out = [];
  for (const seed of seeds) {
    const rng = makeRng(seed * 7919 + 13);
    powerRng = makeRng(seed * 104729 + 7);
    physics.resetPrizes();
    settle(180);
    const [lo, hi] = getCeilingRange(machineId, preset);
    const ceiling = lo + Math.floor(rng.uniform() * (hi - lo + 1));
    let plays = 0;
    let won = false;
    let boosted = false;
    let lifted = 0;
    let boosts = 0;
    let boostFails = 0;
    let slips = 0;
    let unreachable = 0;
    let target = null;
    let lastMoved = 1; // m, by the last play
    let lastGain = 1; // m nearer the chute
    let move = 0; // which of the look player's moves to try
    let helped = 0; // staff help
    let stuck = 0; // hung up on the claw, or a limb through the glass
    while (!won && plays < maxPlays) {
      plays++;
      boosted = mode === 'arcade' && plays >= ceiling;
      physics.setPayoutBoost(boosted);
      for (const p of physics.getStrandedPrizes()) {
        helped++;
        physics.respawnPrize(p.spec.id);
        settle(120);
      }
      target = pickPrize(physics.getPrizes());
      const { body } = target;
      const g = CABINET.gantry;
      const p = body.position;
      if (p.x > g.maxX + 0.3 || p.x < g.homeX - 0.3 || p.z < g.minZ - 0.3 || p.z > g.homeZ + 0.3) unreachable++;
      if (lastGain < 0.03) move++;
      else move = 0;
      const before = chuteDistance(body.position);
      const aim = player === 'look' ? { ...lookMoves(target)[move % 3], leaning: true } : scratch ? expertAim(scratch, body) : player === 'random' ? randomAim(rng) : player === 'tech' ? techAim(body, lastMoved < 0.04, rng) : pickAim(body);
      if (!aim.leaning) {
        aim.x += offset[0];
        aim.z += offset[1];
      }
      const r = playTurn(physics, sm, { x: aim.x + rng.gauss() * sigma, z: aim.z + rng.gauss() * sigma }, target);
      won = r.won;
      lastMoved = r.moved;
      lastGain = before - chuteDistance(body.position);
      if (!won && !target.won) {
        const { body: b, parts } = target;
        const outside = parts.some(({ body: l }) => Math.abs(l.position.x) > CABINET.halfW || Math.abs(l.position.z) > CABINET.halfD);
        if (b.position.y > 0.7 || outside) stuck++;
      }
      if (r.maxLift > 0.3) lifted++;
      if (r.maxLift > 0.3 && !won) slips++;
      if (boosted) boosts++;
      if (boosted && !won) boostFails++;
      if (trace) {
        const id = target.spec.id;
        const q = target.body.position;
        console.log(
          `${machineId} ${preset} s${seed} play ${plays}${boosted ? ' BOOST' : ''} lift ${r.maxLift.toFixed(2)} carried ${r.carried.toFixed(2)}s`,
          won ? `WON ${id}` : `${id} -> ${q.x.toFixed(2)},${q.y.toFixed(2)},${q.z.toFixed(2)}`
        );
      }
    }
    physics.setPayoutBoost(false);
    out.push({ plays, won, skill: won && !boosted, lifted, slips, boosts, boostFails, unreachable, stuck, helped, prize: target.spec.id });
  }
  return out;
}

// Small random change of the fresh spawn, so that repeated trials are not the same trial
function jitterSpawn(physics, rng) {
  const { body } = physics.getPrizes()[0];
  body.position.x += rng.gauss() * 0.01;
  body.position.z += rng.gauss() * 0.01;
  const turn = rng.gauss() * 0.06;
  const { x, y, z, w } = body.quaternion;
  const s = Math.sin(turn / 2);
  const c = Math.cos(turn / 2);
  body.quaternion.set(c * x + s * z, c * y + s * w, c * z - s * x, c * w - s * y); // extra yaw
}

/** First-play win rate for one aim offset from a fresh spawn, unboosted. */
function runSweepCell({ machineId, preset, dx, dz, tries, seed, override }) {
  const rng = makeRng(seed);
  const base = getMachine(machineId);
  const { spec, ...rest } = override;
  const machine = { ...base, ...rest, catalog: base.catalog.map((p) => ({ ...p, ...spec })) };
  const { physics, sm, settle } = createSession(machine, preset, rng.uniform);
  let wins = 0;
  let lifts = 0;
  for (let i = 0; i < tries; i++) {
    physics.resetPrizes();
    jitterSpawn(physics, rng);
    settle(150);
    const { x, z } = physics.getPrizes()[0].body.position;
    const r = playTurn(physics, sm, { x: x + dx, z: z + dz });
    if (r.won) wins++;
    if (r.maxLift > 0.3) lifts++;
  }
  return { dx, dz, wins, lifts, tries };
}

function summarize(rows) {
  const plays = rows.map((r) => r.plays).sort((a, b) => a - b);
  const sum = (k) => rows.reduce((s, r) => s + Number(r[k]), 0);
  const total = sum('plays');
  return {
    n: rows.length,
    mean: total / rows.length,
    median: plays[Math.floor(plays.length / 2)],
    p90: plays[Math.min(plays.length - 1, Math.floor(plays.length * 0.9))],
    skill: sum('skill') / rows.length,
    firstPlay: rows.filter((r) => r.won && r.plays === 1).length / rows.length,
    lifted: sum('lifted') / total,
    liftThenSlip: sum('slips') / Math.max(1, total - sum('won')),
    boostFails: sum('boostFails'),
    unreachable: sum('unreachable'),
    stuck: sum('stuck'),
    helped: sum('helped'),
    boostWin: sum('boosts') ? 1 - sum('boostFails') / sum('boosts') : 1,
    noWin: rows.length - sum('won'),
  };
}

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i++) {
    if (!argv[i].startsWith('--')) continue;
    const next = argv[i + 1];
    args[argv[i].slice(2)] = next && !next.startsWith('--') ? argv[++i] : true;
  }
  return args;
}

const readOverride = ({ hold, time, grip, lip, spec, prongs }) => ({
  ...(grip && { grip: Number(grip) }),
  ...(prongs && { prongs: Number(prongs) }),
  ...(spec && { spec: JSON.parse(spec) }),
  ...(hold && { hold: Number(hold) }),
  ...(time && { holdTime: Number(time) }),
  ...(lip && { lipHeight: Number(lip) }),
});

const runJob = (job) => (job.sweep ? runSweepCell(job) : runCell(job));

/** Runs { cell, job } entries on worker threads and hands each result to onResult(cell, result). */
async function runQueue(queue, jobs, onResult) {
  if (jobs === 1) {
    for (const { cell, job } of queue) onResult(cell, runJob(job));
    return;
  }
  const worker = () =>
    new Promise((resolve, reject) => {
      const w = new Worker(fileURLToPath(import.meta.url), { workerData: { simWorker: true } });
      let cur = null;
      const next = () => {
        cur = queue.shift();
        if (cur) w.postMessage(cur.job);
        else w.terminate().then(resolve);
      };
      w.on('message', (result) => {
        onResult(cur.cell, result);
        next();
      });
      w.on('error', reject);
      next();
    });
  await Promise.all(Array.from({ length: jobs }, worker));
}

/** Looks for a spot that wins on the first play: a grid of aim offsets, then a closer look at the best few. */
async function sweep({ args, presets, machines, jobs }) {
  const tries = Number(args.tries ?? 6);
  const retries = Number(args.retries ?? 40);
  const override = readOverride(args);
  const steps = [-0.12, -0.08, -0.04, 0, 0.04, 0.08, 0.12];
  const cells = presets.flatMap((preset) => machines.map((machineId) => ({ preset, machineId, grid: [], best: [] })));
  const job = (cell, dx, dz, n, seed) => ({ cell, job: { sweep: true, machineId: cell.machineId, preset: cell.preset, dx, dz, tries: n, seed, override } });
  const first = [];
  for (const cell of cells) for (const dx of steps) for (const dz of steps) first.push(job(cell, dx, dz, tries, first.length + 101));
  await runQueue(first, jobs, (cell, r) => cell.grid.push(r));
  const second = [];
  for (const cell of cells) {
    const top = [...cell.grid].sort((a, b) => b.wins - a.wins).slice(0, 4);
    // A fresh seed, so the figure is not inflated by having picked the luckiest cell
    for (const c of top) second.push(job(cell, c.dx, c.dz, retries, second.length + 9001));
  }
  await runQueue(second, jobs, (cell, r) => cell.best.push(r));
  console.log(`first play from a fresh spawn, unboosted: ${steps.length ** 2} aims x ${tries} tries, best 4 aims x ${retries} new tries`);
  for (const cell of cells) {
    const all = cell.grid.reduce((n, c) => n + c.wins, 0) / (cell.grid.length * tries);
    const lifted = cell.grid.reduce((n, c) => n + c.lifts, 0) / (cell.grid.length * tries);
    const best = cell.best.sort((a, b) => b.wins - a.wins);
    const show = best.map((b) => `(${b.dx},${b.dz}) ${Math.round((100 * b.wins) / b.tries)}%`).join('  ');
    console.log(cell.preset.padEnd(9), cell.machineId.padEnd(8), `grid mean ${Math.round(all * 100)}%`.padEnd(15), `lifted ${Math.round(lifted * 100)}%`.padEnd(12), 'best:', show);
    if (args.grid) {
      for (const dz of steps) console.log('   dz', String(dz).padStart(5), steps.map((dx) => String(cell.grid.find((c) => c.dx === dx && c.dz === dz).wins).padStart(3)).join(''));
    }
  }
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const wins = Number(args.wins ?? 60);
  const seed0 = Number(args.seed ?? 1);
  const mode = args.mode ?? 'arcade';
  const presets = (args.presets ?? 'generous,standard,brutal').split(',');
  const machines = args.machines ? args.machines.split(',') : MACHINES.filter((m) => m.featuredPrizeId).map((m) => m.id);
  const jobs = args.trace ? 1 : Number(args.jobs ?? 4);

  if (args.sweep) {
    await sweep({ args, presets: args.presets ? presets : ['standard', 'brutal'], machines, jobs });
    return;
  }

  const cells = [];
  for (const preset of presets) for (const machineId of machines) cells.push({ preset, machineId, rows: [] });
  const queue = [];
  const chunk = 10;
  for (const cell of cells) {
    for (let s = 0; s < wins; s += chunk) {
      const seeds = Array.from({ length: Math.min(chunk, wins - s) }, (_, i) => seed0 + s + i);
      queue.push({ cell, job: { machineId: cell.machineId, preset: cell.preset, mode, seeds, trace: Boolean(args.trace), override: readOverride(args), sigma: Number(args.sigma ?? AIM_SIGMA), offset: String(args.offset ?? '0,0').split(',').map(Number), player: args.player ?? 'com', maxPlays: Number(args.max ?? MAX_PLAYS) } });
    }
  }
  await runQueue(queue, jobs, (cell, rows) => cell.rows.push(...rows));
  if (args.json) {
    console.log(JSON.stringify(cells.map((c) => ({ preset: c.preset, machine: c.machineId, ...summarize(c.rows) })), null, 1));
    return;
  }
  console.log(`mode ${mode}, player ${args.player ?? 'com'}, ${wins} wins per cell, aim error ${(Number(args.sigma ?? AIM_SIGMA) * 100).toFixed(1)} cm per axis`);
  console.log('preset    machine   mean  med  p90  skill  1st   lifted  lift+slip  boostWin  unreachable  stuck  staffHelp  noWin');
  const pct = (v) => `${Math.round(v * 100)}%`.padStart(4);
  for (const c of cells) {
    const s = summarize(c.rows);
    console.log(
      c.preset.padEnd(9), c.machineId.padEnd(8), s.mean.toFixed(1).padStart(5), String(s.median).padStart(4), String(s.p90).padStart(4),
      ` ${pct(s.skill)}`, pct(s.firstPlay), `  ${pct(s.lifted)}`, `     ${pct(s.liftThenSlip)}`,
      `     ${pct(s.boostWin)}`, String(s.unreachable).padStart(12), String(s.stuck).padStart(6), String(s.helped).padStart(10), String(s.noWin).padStart(6)
    );
  }
}

if (!isMainThread && workerData?.simWorker) {
  parentPort.on('message', (job) => parentPort.postMessage(runJob(job)));
} else if (isMainThread && process.argv[1] === fileURLToPath(import.meta.url)) {
  await main();
}
