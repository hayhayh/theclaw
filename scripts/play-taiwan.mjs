// Plays the Taiwan machines with the brain the hint uses (src/taiwan/brain.js), to judge how hard they are.
// Usage: node scripts/play-taiwan.mjs <machine> [style] [seed] [seconds] [json overrides of the machine]
//   plain     straight down on the easiest plush, no thinking: what a beginner does
//   practised swings on its best beat at the easiest plush, no thinking: what someone who has learned the rhythm does
//   straight  thinks ahead, but never swings the claw
//   swing     thinks ahead over the same straight drops and over swung ones
// Only normal-grip plays: a guaranteed play is never counted. The thinking is done on a hidden copy of the pile, and both the
// thinking and the real play have a person's error in aim, rhythm and timing, so it cannot win by being exact.
import { createTaiwanPhysics } from '../src/taiwan/physics.js';
import { getMachine, MACHINES } from '../src/taiwan/config.js';
import { restockBelow } from '../src/taiwan/game.js';
import { createBrain, finish, seeded } from '../src/taiwan/brain.js';

const PLAYS = 12; // on one machine before moving to a fresh one
const [, , id = 'bao', style = 'swing', seed = '1', seconds = '50', over = '{}'] = process.argv;
if (!MACHINES.some((m) => m.id === id)) throw new Error(`No machine called ${id}`);
const machine = { ...getMachine(id), ...JSON.parse(over) };
const rng = seeded(seed * 7919 + 13), brain = createBrain({ machine, rng: seeded(seed * 104729 + 7) });
const started = Date.now();
let until = started + seconds * 1000;
const out = { id, style, seed: +seed, plays: 0, wins: 0, moves: {} };
if (style === 'swing' || style === 'practised') {
  finish(brain.learn(12)); // a practised player knows each beat from many goes
  until += Date.now() - started;
}
while (Date.now() < until) {
  let won = 0;
  const ph = createTaiwanPhysics({ machine, rng, onWin: () => won++ });
  ph.stock();
  for (let k = 0; k < PLAYS && Date.now() < until; k++) {
    if (ph.getPrizes().filter((p) => !p.won).length < restockBelow(machine)) ph.stock();
    const move = finish(brain.choose(ph.exportPrizes(), style));
    if (!move) break;
    const before = won, kind = (out.moves[move.kind] ??= [0, 0]);
    ph.resetClaw();
    finish(brain.play(ph, move, rng));
    out.plays++; out.wins += won - before; kind[0]++; kind[1] += won - before;
    if (ph.frontLow()) ph.tidy();
  }
}
console.log(JSON.stringify(out));
