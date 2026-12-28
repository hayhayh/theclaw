// How a practised player thinks: look at the pile, try a few moves in the head, pick the best. The hint shows its pick to the
// player, and scripts/play-taiwan.mjs uses it to judge how hard the machines are, so what is tested is what is shown.
//
// The moves, from Taiwanese players' guides:
//   full    straight down over the middle
//   thin    straight down on the edge, so the plush slips out on the way up, before the knock at the top (捏薄)
//   tip     straight down on the chute side, so one finger lands on the plush and the claw tips over it (倒爪)
//   push    straight down on the outer side of a plush lying level with the wall, to shove it over (逆推)
//   circle  the stick goes round in time with the claw, which swings out over the plush from the chute side and pulls back (甩爪)
//   rock    the same with the stick going from side to side
//
// Everything here is a generator that yields once per physics step, so a page can think in slices and show a move at full speed.
import { createTaiwanPhysics, STEP, PHASE } from './physics.js';
import { roomOf } from './config.js';

export const ERROR = { aim: 0.015, beat: 0.04, rhythm: 0.05 }; // a person's: metres, seconds, and part of a turn, all either way
const TURNS = 3; // of the stick before pressing
const BEATS = 8; // moments in a turn at which to press
export const steady = () => 0.5; // no error at all
export const seeded = (s) => () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
const mix = (r, size) => (r() - 0.5) * 2 * size;

export function finish(steps) { for (;;) { const { done, value } = steps.next(); if (done) return value; } }

export function createBrain({ machine, rng = Math.random }) {
  const { chute, reach } = roomOf(machine), big = !!machine.seats, size = big ? 1.7 : 1;
  const turn = big ? 0.7 : 0.55; // seconds: the claw's own rhythm on this machine
  const mouth = { x: (chute.minX + chute.maxX) / 2, z: (chute.minZ + chute.maxZ) / 2 };
  const gap = ({ x, z }) => Math.hypot(Math.max(0, x - chute.maxX), Math.max(0, chute.minZ - z));

  function* run(ph, seconds, each) {
    for (let i = 0; i * STEP < seconds; i++) { if (each?.(i * STEP) === false) return; ph.tick(STEP); yield; }
  }

  function* swing(ph, { kind, beat, way = 1 }, r, stick) {
    const w = (2 * Math.PI) / (turn * (1 + mix(r, ERROR.rhythm)));
    yield* run(ph, (TURNS + beat / BEATS) * ((2 * Math.PI) / w) + mix(r, ERROR.beat), (t) => {
      if (kind === 'circle') stick(Math.cos(w * t), way * Math.sin(w * t)); else stick(Math.sign(Math.cos(w * t)), 0);
    });
  }

  // One play, from moving the stick to the claw being ready again. `quick` starts with the claw already in place.
  function* play(ph, move, r, { quick = false, tell = () => {} } = {}) {
    const stick = (x, z) => { ph.setStick(x, z); tell('stick', x, z); };
    const x = move.x + mix(r, ERROR.aim), z = move.z + mix(r, ERROR.aim), { cart, head, arms } = ph.getClaw();
    tell('aim');
    if (quick) {
      const dx = x - cart.x, dz = z - cart.z;
      for (const part of [head, ...arms]) { part.position.x += dx; part.position.z += dz; }
      cart.x = x; cart.z = z;
    } else {
      yield* run(ph, 6, () => {
        if (Math.hypot(x - cart.x, z - cart.z) < 0.006) return false;
        stick(...[(x - cart.x) * 12, (z - cart.z) * 12].map((v) => Math.max(-1, Math.min(1, v))));
        return true;
      });
      stick(0, 0);
      yield* run(ph, 0.8);
    }
    if (move.beat !== undefined) { tell('swing'); yield* swing(ph, move, r, stick); }
    stick(0, 0);
    tell('press');
    ph.drop();
    yield* run(ph, 10, () => ph.isBusy() && !(quick && ph.getPhase() === PHASE.HOME));
    yield* run(ph, 1);
  }

  // Spending a few coins to learn the machine: for each way of swinging and each beat, where does the claw come down
  // compared with where the stick was first moved, at every height?
  let learned = null;
  function* learn() {
    const list = [];
    for (const [kind, way] of [['circle', 1], ['circle', -1], ['rock', 1]]) for (let beat = 0; beat < BEATS; beat++) {
      const ph = createTaiwanPhysics({ machine, rng: steady, onWin: () => {} }), { head, cart } = ph.getClaw(), path = [];
      yield* run(ph, 0.4);
      const from = { x: cart.x, z: cart.z };
      yield* swing(ph, { kind, beat, way }, steady, ph.setStick);
      ph.setStick(0, 0);
      ph.drop();
      yield* run(ph, 4, () => { path.push({ y: head.position.y, x: head.position.x - from.x, z: head.position.z - from.z }); return ph.getPhase() === PHASE.DROP; });
      list.push({ kind, beat, way, path });
    }
    learned = list;
  }

  // Plush worth going for: near the opening, nothing lying on top, within reach
  function targets(poses, most) {
    return poses.map(([, x, y, z]) => ({ x, y, z }))
      .filter((a) => a.x < reach.maxX + 0.06 && a.z > reach.minZ - 0.06
        && !poses.some(([, x, y, z]) => y > a.y + 0.04 && Math.hypot(x - a.x, z - a.z) < 0.07 * size))
      .sort((a, b) => gap(a) - 0.5 * a.y - (gap(b) - 0.5 * b.y)).slice(0, most);
  }

  function moves(poses, style) {
    const list = [];
    for (const t of targets(poses, 3)) {
      const d = Math.hypot(t.x - mouth.x, t.z - mouth.z) || 1, away = { x: (t.x - mouth.x) / d, z: (t.z - mouth.z) / d };
      const add = (kind, off) => list.push({ kind, t, x: t.x + away.x * off * size, z: t.z + away.z * off * size });
      add('full', 0);
      if (style === 'plain') return list;
      add('thin', 0.025); add('thin', -0.025); add('tip', -0.05);
      if (t.y > machine.wall - 0.02 * size && gap(t) < 0.08 * size) add('push', 0.05);
      if (style === 'straight') continue;
      const swung = [];
      for (const { kind, beat, way, path } of learned) {
        const at = path.find((p) => p.y < t.y + 0.13 * size) ?? path.at(-1); // the head is this far above a plush its fingers are round
        const out = at.x * away.x + at.z * away.z, x = t.x - at.x, z = t.z - at.z;
        if (out > 0.02 * size && x > reach.minX + 0.02 && x < reach.maxX - 0.02 && z > reach.minZ + 0.02 && z < reach.maxZ - 0.02) swung.push({ kind, t, beat, way, x, z, out });
      }
      list.push(...swung.sort((a, b) => b.out - a.out).slice(0, 5)); // the ones that come most from the chute side
    }
    return list;
  }

  // How good a pile looks: the plush closest to dropping in, better still if it is up at the top of the wall
  const promise = (poses) => Math.max(0, ...poses.map(([, x, y, z]) => 0.25 * Math.exp(-gap({ x, z }) / 0.1) * (y > machine.wall ? 2 : 1)));

  function* attempt(poses, move, { r = rng, quick = true, seed = rng } = {}) {
    let won = 0;
    const copy = createTaiwanPhysics({ machine, rng: seed, onWin: () => won++ });
    copy.stock(poses);
    yield* play(copy, move, r, { quick });
    return { won, worth: won || promise(copy.exportPrizes()) - promise(poses) };
  }

  // The best move for a pile, with how often it won when tried with a person's error
  function* choose(poses, style = 'swing', onProgress = () => {}) {
    if (style === 'swing' && !learned) yield* learn();
    const list = moves(poses, style);
    if (style === 'plain' || !list.length) return list[0] ?? null;
    const mean = (m) => m.tries.reduce((n, t) => n + t.worth, 0) / m.tries.length;
    let done = 0;
    const step = () => onProgress(++done / (list.length + 12));
    for (const m of list) { m.tries = [yield* attempt(poses, m)]; step(); }
    const best = list.sort((a, b) => mean(b) - mean(a)).slice(0, 4);
    for (const m of best) { // the first try is what picked it out, so it flatters: judge on later ones
      m.tries = [];
      for (let i = 0; i < 3; i++) { m.tries.push(yield* attempt(poses, m)); step(); }
      if (m.tries.every((t) => t.won)) break;
    }
    const top = best.filter((m) => m.tries.length === 3).sort((a, b) => mean(b) - mean(a))[0];
    top.chance = top.tries.filter((t) => t.won).length / 3;
    return top;
  }

  // A run of this move to show the player: a clean one if it wins, else one with a person's error that does.
  // The same take gives the same play again, step for step.
  const takeOf = (n) => ({ r: n ? seeded(n * 977) : steady, seed: seeded(n * 31 + 5), quick: false });
  function* rehearse(poses, move, tries = 5) {
    for (let n = 0; n < tries; n++) if ((yield* attempt(poses, move, takeOf(n))).won) return { take: n, won: true };
    return { take: 0, won: false };
  }

  return { turn, rehearse, takeOf, learn, moves, targets, play, attempt, choose, get learned() { return learned; } };
}
