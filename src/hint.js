// Hint: tries a few moves in a hidden copy of the machine and suggests the one that brings the plush nearest the chute.
// The copy knows nothing about the payout, so a hint never gives that away.
import { CABINET, STATES } from './config.js';
import { createPhysicsWorld } from './physics.js';
import { createStateMachine } from './stateMachine.js';

const DT = 1 / 120;
const SLOP = 0.04; // m, how far a good aim by eye may be off
const WIN = 10; // score of a win, far above any gain in metres
const HELPS = 0.05; // m, a move that gains less than this is not worth suggesting
const OPENERS = 5; // first moves followed up when looking two ahead
const SETBACK = 0.2; // m, the most ground a set-up move may give away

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

/** The moves worth trying on one plush, the likeliest first: [{ x, z, kind }] plus whether it stands or is at the wall. */
export function hintMoves(prize) {
  const { lo, hi, mid } = outline(prize);
  const c = CABINET.chute;
  const g = CABINET.gantry;
  const to = { x: Math.min(Math.max(mid.x, c.minX), c.maxX) - mid.x, z: Math.min(Math.max(mid.z, c.minZ), c.maxZ) - mid.z };
  const d = Math.hypot(to.x, to.z) || 1;
  const u = { x: to.x / d, z: to.z / d };
  const width = hi.x - lo.x;
  const depth = hi.z - lo.z;
  const reach = (Math.abs(u.x) * width + Math.abs(u.z) * depth) / 2; // centre to the end facing the chute
  const clamp = (v, a, b) => Math.min(Math.max(v, a), b);
  const at = (kind, along, across = 0) => ({
    kind,
    x: clamp(mid.x + (u.x * along - u.z * across) * reach, g.homeX, g.maxX),
    z: clamp(mid.z + (u.z * along + u.x * across) * reach, g.minZ, g.startZ),
  });
  const standing = hi.y - lo.y > 1.1 * Math.max(width, depth);
  const atWall = chuteDistance(mid) - reach < 0.08;
  const near = at('near', 0.9);
  const middle = at('middle', 0);
  const far = at('far', -0.7);
  const first = standing && !atWall ? [middle, far, near] : [near, middle, far];
  // more spots, for when none of the likely moves gets anywhere
  const spread = [];
  for (const along of [1.2, 0.5, -0.2, -1]) for (const across of [-0.8, 0.8]) spread.push(at('side', along, across));
  return { standing, atWall, shape: { mid, width, depth }, moves: [...first, at('beside', 1.3), at('side', 0.3, 0.7), at('side', 0.3, -0.7)], spread };
}

// Among several prizes a player goes for the one nearest the chute
const nearest = (prizes, n) => [...prizes].sort((a, b) => chuteDistance(a.body.position) - chuteDistance(b.body.position)).slice(0, n);

// Which part of the plush a spot is on, in the words of the front view
function where({ x, z }, { mid, width, depth }) {
  const dx = (x - mid.x) / (width / 2);
  const dz = (z - mid.z) / (depth / 2);
  const side = [dz > 0.3 ? 'front' : dz < -0.3 ? 'back' : '', dx < -0.3 ? 'left' : dx > 0.3 ? 'right' : ''].filter(Boolean).join('-');
  if (!side) return 'Grab it through the middle.';
  return Math.abs(dx) > 1.1 || Math.abs(dz) > 1.1 ? `Aim just past its ${side} edge.` : `Catch its ${side} side.`;
}

// A set-up gets no number: in testing, what it gained over two turns matched the forecast less than half the time
function describe(spot, shape, { wins, score, turns, setup }, name) {
  const move = name ? `${name}: ${where(spot, shape).replace(/^./, (c) => c.toLowerCase())}` : where(spot, shape);
  if (setup) return `${move} A set-up move for the next try.`;
  if (wins === 1) return `${move} Should win it.`;
  if (wins >= 0.5) return `${move} Could win it, but might miss.`;
  const cm = Math.round(score * 100);
  if (cm >= 5) return `${move} Should end about ${cm} cm nearer the chute.`;
  if (turns) return `${move} No closer yet, but it turns it for the next try.`;
  return `${move} I can't find a move that helps from here.`;
}

/**
 * Searches for a hint without blocking the page: call run(ms) until it returns { x, z, kind, text, score, wins },
 * or null when there is nothing to aim at. `poses` is physics.exportPoses() of the real machine.
 */
export function createHintSearch({ machine, poses, tuning }) {
  let deep = false; // true once it has to look two moves ahead

  function* search() {
    if (!poses) return null;
    const sim = createPhysicsWorld({ machine, rng: () => 0.5 });
    sim.setTuning(tuning);
    const sm = createStateMachine({ onStateChange: (s) => sim.setClawState(s) });
    const step = () => {
      sm.step(DT);
      const t = sm.getGantryTarget();
      sim.setGantryTarget(t.x, t.z);
      const r = sim.step(DT);
      if (r.dropComplete) sm.advanceFromDropping();
      if (r.liftComplete) sm.advanceFromLifting();
      return r.wonPrizes;
    };
    const load = () => sim.importPoses(poses);
    if (!load()) return null;

    // One turn in the copy from the poses given: the score is how much nearer the chute the plush ends up
    function* turn(id, aim, from = poses) {
      sim.importPoses(from);
      const prize = sim.getPrizes().find((p) => p.spec.id === id);
      const before = chuteDistance(prize.body.position);
      const was = prize.body.quaternion.clone();
      const start = prize.body.position.clone();
      let won = false;
      let n = 0;
      const tick = () => {
        won = step().some((spec) => spec.id === id) || won;
        return ++n % 12 === 0;
      };
      sm.pressButton1();
      while (sm.getState() === STATES.MOVING_X && sm.getGantryTarget().x < aim.x) if (tick()) yield;
      sm.releaseButton1();
      sm.pressButton2();
      while (sm.getState() === STATES.MOVING_Z && sm.getGantryTarget().z > aim.z) if (tick()) yield;
      sm.releaseButton2();
      while (sm.getState() !== STATES.IDLE && n < 3600) if (tick()) yield;
      for (let i = 0; i < 90; i++) if (tick()) yield;
      const q = prize.body.quaternion;
      const turned = 2 * Math.acos(Math.min(1, Math.abs(q.x * was.x + q.y * was.y + q.z * was.z + q.w * was.w))); // rad
      const p = prize.body.position;
      const change = turned + 3 * Math.hypot(p.x - start.x, p.z - start.z); // how different the next turn will look
      return { won, turned, change, after: won ? null : sim.exportPoses(), score: won ? WIN : before - chuteDistance(p) };
    }

    const targets = nearest(sim.getPrizes(), 2).map((p) => ({ id: p.spec.id, name: machine.featuredPrizeId ? '' : p.spec.name, ...hintMoves(p) }));
    const tries = [];
    function* attempt(target, move) {
      const r = yield* turn(target.id, move);
      tries.push({ ...move, target, turned: r.turned, change: r.change, after: r.after, scores: [r.score], wins: r.won ? 1 : 0 });
    }
    // The best that can be done on the turn after, starting from `from`
    function* followUp(id, from) {
      sim.importPoses(from);
      let score = -Infinity;
      for (const move of hintMoves(sim.getPrizes().find((p) => p.spec.id === id)).moves) {
        const r = yield* turn(id, move, from);
        score = Math.max(score, r.score);
        if (r.won) break;
      }
      return score;
    }
    // Which move leaves the plush so that the next one gets somewhere? Returns it with the gain over both turns
    function* lookAhead(target) {
      deep = true;
      const openers = tries
        .filter((t) => t.target === target && t.after && t.scores[0] > -SETBACK && t.change > 0.2)
        .sort((a, b) => b.change - a.change)
        .slice(0, OPENERS);
      const both = (first, next) => (next >= WIN ? WIN : first + next);
      const lines = [];
      for (const move of openers) {
        const next = yield* followUp(target.id, move.after);
        lines.push({ move, total: both(move.scores[0], next) });
      }
      // the best two must also work a little off the mark
      const top = lines.sort((a, b) => b.total - a.total).slice(0, 2);
      for (const line of top) {
        const r = yield* turn(target.id, { x: line.move.x + SLOP, z: line.move.z + SLOP });
        const off = r.won ? WIN : both(r.score, yield* followUp(target.id, r.after));
        line.total = (line.total + off) / 2;
      }
      return top.sort((a, b) => b.total - a.total)[0];
    }
    const mean = (a) => a.scores.reduce((x, y) => x + y, 0) / a.scores.length;
    const ranked = () => [...tries].sort((a, b) => mean(b) - mean(a));

    for (const [i, t] of targets.entries()) {
      // the second prize of a pile only gets its two likeliest moves
      for (const move of i === 0 ? t.moves : t.moves.slice(0, 2)) yield* attempt(t, move);
    }
    if (mean(ranked()[0]) < HELPS) for (const move of targets[0].spread) yield* attempt(targets[0], move);
    // Nobody aims to the millimetre: the best three must also work a little off the mark
    const best = ranked().slice(0, 3);
    for (const move of best) {
      for (const [dx, dz] of [[SLOP, SLOP], [-SLOP, -SLOP]]) {
        const r = yield* turn(move.target.id, { x: move.x + dx, z: move.z + dz });
        move.scores.push(r.score);
        move.wins += r.won ? 1 : 0;
      }
    }
    let pick = best.sort((a, b) => mean(b) - mean(a))[0];
    // Nothing gets it closer: look two moves ahead. Failing that, turn it over, so the next try is a different one
    let turns = false;
    let ahead = null;
    if (mean(pick) < HELPS) {
      const line = yield* lookAhead(targets[0]);
      if (line && line.total >= HELPS) {
        ahead = line.total;
        pick = line.move;
      }
    }
    if (ahead === null && mean(pick) < HELPS) {
      const flip = tries.filter((t) => mean(t) > -HELPS && t.turned > 0.35).sort((a, b) => b.turned - a.turned)[0];
      if (flip) {
        pick = flip;
        turns = true;
      }
    }
    const wins = pick.wins / pick.scores.length;
    const misses = pick.scores.filter((s) => s < WIN);
    const score = misses.length ? misses.reduce((x, y) => x + y, 0) / misses.length : 0;
    const out = { x: pick.x, z: pick.z, kind: pick.kind, wins, score, turns, setup: false };
    if (ahead !== null) Object.assign(out, { wins: 0, score: ahead, setup: true });
    return { ...out, text: describe(pick, pick.target.shape, out, pick.target.name) };
  }

  const it = search();
  return {
    get deep() {
      return deep;
    },
    /** Works for about `ms`. Returns undefined while still searching. */
    run(ms = Infinity) {
      const end = performance.now() + ms;
      do {
        const r = it.next();
        if (r.done) return r.value ?? null;
      } while (performance.now() < end);
      return undefined;
    },
  };
}
