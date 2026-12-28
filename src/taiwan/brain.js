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
import { roomOf, THROW_WAY } from './config.js';

export const ERROR = { aim: 0.015, beat: 0.04, rhythm: 0.05 }; // a person's: metres, seconds, and part of a turn, all either way
const TURNS = 3; // of the stick before pressing
const BEATS = 8; // moments in a turn at which to press
export const steady = () => 0.5; // no error at all
export const seeded = (s) => () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
const mix = (r, size) => (r() - 0.5) * 2 * size;

// Where the claw has to stop, told from the front: over the middle of its plush or over one side of it
export function whereTo({ x, z, t }, near = 0.015) {
  const where = [z > t.z + near ? 'front' : z < t.z - near ? 'back' : '', x < t.x - near ? 'left' : x > t.x + near ? 'right' : ''].filter(Boolean).join(' ');
  return where ? `Stop over the ${where} side of the marked plush.` : 'Stop right above the marked plush.';
}

// When to press: which way the claw is moving at that moment, seen from the front. vx, vz in m/s
export function whenTo(vx, vz) {
  const speed = Math.hypot(vx, vz), away = (vx * THROW_WAY.x + vz * THROW_WAY.z) / (speed || 1);
  if (speed < 0.15) return 'Press Drop at the end of a swing, when the claw stops for a moment.';
  if (Math.abs(away) > 0.75) return `Press Drop as the claw swings ${away > 0 ? 'away from' : 'toward'} the hole.`;
  return `Press Drop as the claw swings to the ${Math.abs(vx) > Math.abs(vz) ? (vx < 0 ? 'left' : 'right') : vz < 0 ? 'back' : 'front'}.`;
}

export function finish(steps) { for (;;) { const { done, value } = steps.next(); if (done) return value; } }

export function createBrain({ machine, rng = Math.random }) {
  const { chute, reach } = roomOf(machine), big = !!machine.seats, size = big ? 1.7 : 1;
  const bite = big ? 0.33 : 0.132; // the head is this far above a plush its fingers are round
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
  // compared with where the stick was first moved, at every height? One exact try, or the average of a few human ones.
  let learned = null;
  function* learn(tries = 1) {
    const list = [];
    for (const [kind, way] of [['circle', 1], ['circle', -1], ['rock', 1]]) for (let beat = 0; beat < BEATS; beat++) {
      const path = [];
      for (let n = 0; n < tries; n++) {
        const r = tries > 1 ? rng : steady, ph = createTaiwanPhysics({ machine, rng: steady, onWin: () => {} }), { head, cart } = ph.getClaw();
        yield* run(ph, 0.4);
        const from = { x: cart.x, z: cart.z };
        yield* swing(ph, { kind, beat, way }, r, ph.setStick);
        ph.setStick(0, 0);
        ph.drop();
        let i = 0;
        yield* run(ph, 4, () => {
          const at = (path[i++] ??= { y: 0, x: 0, z: 0, lean: 0, spread: 0, n: 0 }), k = 1 / ++at.n;
          at.y += (head.position.y - at.y) * k; at.x += (head.position.x - from.x - at.x) * k; at.z += (head.position.z - from.z - at.z) * k;
          const off = (head.position.x - cart.x) * THROW_WAY.x + (head.position.z - cart.z) * THROW_WAY.z - at.lean; // how far out beyond the carriage
          at.lean += off * k;
          at.spread += (off * off * (1 - k) - at.spread) * k; // and how much that varies
          return ph.getPhase() === PHASE.DROP;
        });
      }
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

  let habit = null; // how often each beat won in practice
  const nameOf = ({ kind, way, beat }) => `${kind}${way}${beat}`;
  function moves(poses, style, beats = 5) {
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
        const at = path.find((p) => p.y < t.y + bite) ?? path.at(-1);
        const out = at.lean, x = t.x - at.x, z = t.z - at.z;
        if (out > (habit || beats > BEATS ? 0.3 : 0.7) * machine.catch && x > reach.minX + 0.02 && x < reach.maxX - 0.02 && z > reach.minZ + 0.02 && z < reach.maxZ - 0.02) swung.push({ kind, t, beat, way, x, z, sure: (out - machine.catch) / (Math.sqrt(at.spread) + 0.01) });
      }
      list.push(...swung.sort((a, b) => (habit ? (habit.get(nameOf(b)) ?? 0) - (habit.get(nameOf(a)) ?? 0) : 0) || b.sure - a.sure).slice(0, beats)); // the ones that most surely come in at a wide enough angle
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
    return { won, toward: copy.getClaw().entry > machine.catch, worth: won || promise(copy.exportPrizes()) - promise(poses) };
  }

  // Learning by playing: every beat is tried on fresh piles, and the ones that win are used from then on
  function* practise(rounds = 8) {
    yield* learn(12);
    const tally = new Map();
    for (let n = 0; n < rounds; n++) {
      const pile = createTaiwanPhysics({ machine, rng });
      pile.stock();
      const poses = pile.exportPrizes(), swung = moves(poses, 'swing', 3 * BEATS).filter((m) => m.beat !== undefined);
      for (const move of swung.filter((m) => m.t === swung[0].t)) {
        // which way it was thrown shows on every try, a win only now and then, so both count
        const t = tally.get(nameOf(move)) ?? [0, 0], { won, toward } = yield* attempt(poses, move);
        tally.set(nameOf(move), [t[0] + (won ? 1 : 0) + (toward ? 0.5 : 0), t[1] + 1]);
      }
    }
    habit = new Map([...tally].map(([name, [won, tries]]) => [name, won / (tries + 2)]));
  }

  // The best move for a pile, with how often it won when tried with a person's error
  function* choose(poses, style = 'swing') {
    if ((style === 'swing' || style === 'practised') && !learned) yield* learn();
    const list = moves(poses, style);
    if (style === 'practised') return list.find((m) => m.beat !== undefined) ?? list[0] ?? null;
    if (style === 'plain' || !list.length) return list[0] ?? null;
    const mean = (m) => m.tries.reduce((n, t) => n + t.worth, 0) / m.tries.length;
    for (const m of list) m.tries = [yield* attempt(poses, m)];
    const best = list.sort((a, b) => mean(b) - mean(a)).slice(0, 4);
    for (const m of best) { // the first try is what picked it out, so it flatters: judge on later ones
      m.tries = [];
      for (let i = 0; i < 3; i++) m.tries.push(yield* attempt(poses, m));
      if (m.tries.every((t) => t.won)) break;
    }
    const top = best.filter((m) => m.tries.length === 3).sort((a, b) => mean(b) - mean(a))[0];
    top.chance = top.tries.filter((t) => t.won).length / 3;
    return top;
  }

  // A move worth showing the player: swung ones first, because the swing is what there is to learn. First each is done cleanly,
  // and one that also wins with a person's error is taken at once. If none wins cleanly, the likeliest are done again a little
  // differently each time, as a person would, until one does. A take plays out the same, step for step, when it is shown.
  const take = (n) => ({ r: n ? seeded(n * 977) : steady, seed: seeded(5), quick: false });
  function* lesson(poses, onProgress = () => {}) {
    if (!learned) yield* learn();
    const all = moves(poses, 'swing', 3 * BEATS), swung = all.filter((m) => m.beat !== undefined).sort((a, b) => b.sure - a.sure);
    const list = [...swung.slice(0, 10), ...all.filter((m) => m.beat === undefined)], most = big ? 90 : 36;
    let spare = null, tried = 0; // the best of the rest
    for (let n = 0; tried < most && list.length; n++) {
      for (const move of n && swung.length ? swung.slice(0, 5) : list) {
        onProgress(tried++ / most);
        const { won, worth } = yield* attempt(poses, move, take(n));
        const found = { move, n, won: won > 0, worth };
        if (won && n) return found;
        if (won) for (let k = 0; k < 2; k++) if ((yield* attempt(poses, move)).won) return found;
        if (!spare || worth > spare.worth) spare = found;
      }
      if (spare.won) break;
    }
    return spare;
  }

  return { turn, lesson, take, learn, practise, moves, targets, play, attempt, choose, get learned() { return learned; } };
}
