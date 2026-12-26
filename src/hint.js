// Hint: tries a few moves in a hidden copy of the machine and suggests the one that brings the plush nearest the chute.
// The copy knows nothing about the payout, so a hint never gives that away.
import { CABINET, STATES } from './config.js';
import { createPhysicsWorld } from './physics.js';
import { createStateMachine } from './stateMachine.js';

const DT = 1 / 120;
const SLOP = 0.04; // m, how far a good aim by eye may be off
const WIN = 10; // score of a win, far above any gain in metres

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
    z: clamp(mid.z + (u.z * along + u.x * across) * reach, g.minZ, g.homeZ),
  });
  const standing = hi.y - lo.y > 1.1 * Math.max(width, depth);
  const atWall = chuteDistance(mid) - reach < 0.08;
  const near = at('near', 0.9);
  const middle = at('middle', 0);
  const far = at('far', -0.7);
  const first = standing && !atWall ? [middle, far, near] : [near, middle, far];
  return { standing, atWall, moves: [...first, at('beside', 1.3), at('side', 0.3, 0.7), at('side', 0.3, -0.7)] };
}

// Among several prizes a player goes for the one nearest the chute
const nearest = (prizes, n) => [...prizes].sort((a, b) => chuteDistance(a.body.position) - chuteDistance(b.body.position)).slice(0, n);

const TEXT = {
  near: 'Catch only the end nearest the chute.',
  middle: 'Grab it through the middle.',
  far: 'Catch its far side to tip it toward the chute.',
  beside: 'Aim just beside it, on the chute side, so the arms catch its edge.',
  side: 'Catch it a little off to one side.',
};

function describe({ kind, score, wins }, standing, atWall) {
  const state = atWall ? 'At the wall. ' : standing ? 'Standing. ' : '';
  if (wins >= 0.5) return `${state}${TEXT[kind]} This can win it.`;
  const cm = Math.round(score * 100);
  if (cm >= 5) return `${state}${TEXT[kind]} About ${cm} cm closer.`;
  return `${state}Nothing I tried gets it closer. ${TEXT[kind]}`;
}

/**
 * Searches for a hint without blocking the page: call run(ms) until it returns { x, z, kind, text, score, wins },
 * or null when there is nothing to aim at. `poses` is physics.exportPoses() of the real machine.
 */
export function createHintSearch({ machine, poses, tuning }) {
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

    // One turn in the copy: the score is how much nearer the chute the plush ends up
    function* turn(id, aim) {
      load();
      const prize = sim.getPrizes().find((p) => p.spec.id === id);
      const before = chuteDistance(prize.body.position);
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
      return { won, score: won ? WIN : before - chuteDistance(prize.body.position) };
    }

    const targets = nearest(sim.getPrizes(), 2).map((p) => ({ id: p.spec.id, ...hintMoves(p) }));
    const tries = [];
    for (const [i, t] of targets.entries()) {
      // the second prize of a pile only gets its two likeliest moves
      for (const move of i === 0 ? t.moves : t.moves.slice(0, 2)) {
        const r = yield* turn(t.id, move);
        tries.push({ ...move, id: t.id, standing: t.standing, atWall: t.atWall, scores: [r.score], wins: r.won ? 1 : 0 });
      }
    }
    // Nobody aims to the millimetre: the best three must also work a little off the mark
    const mean = (a) => a.scores.reduce((x, y) => x + y, 0) / a.scores.length;
    const best = [...tries].sort((a, b) => mean(b) - mean(a)).slice(0, 3);
    for (const move of best) {
      for (const [dx, dz] of [[SLOP, SLOP], [-SLOP, -SLOP]]) {
        const r = yield* turn(move.id, { x: move.x + dx, z: move.z + dz });
        move.scores.push(r.score);
        move.wins += r.won ? 1 : 0;
      }
    }
    const pick = best.sort((a, b) => mean(b) - mean(a))[0];
    const wins = pick.wins / pick.scores.length;
    const misses = pick.scores.filter((s) => s < WIN);
    const score = misses.length ? misses.reduce((x, y) => x + y, 0) / misses.length : 0;
    const out = { x: pick.x, z: pick.z, kind: pick.kind, wins, score };
    return { ...out, text: describe(out, pick.standing, pick.atWall) };
  }

  const it = search();
  return {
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
