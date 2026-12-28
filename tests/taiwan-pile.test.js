// Whole machines, filled and shaken: slow, so they have a file of their own and run beside the rest.
import test from 'node:test';
import assert from 'node:assert/strict';
import { MACHINES, ROOM } from '../src/taiwan/config.js';
import { createTaiwanPhysics, PHASE, STEP } from '../src/taiwan/physics.js';

const seeded = (s) => () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
const run = (ph, seconds, each) => { for (let i = 0; i < seconds / STEP; i++) { if (each?.() === false) return; ph.tick(STEP); } };

for (const machine of MACHINES) {
  test(`${machine.id}: the pile stays inside, a play finishes, and nothing explodes`, () => {
    const ph = createTaiwanPhysics({ machine, rng: seeded(11) });
    ph.stock();
    const many = Object.values(machine.stock).reduce((a, b) => a + b);
    assert.ok(ph.getPrizes().length >= many * 0.8, 'most of the stock is on the bed');
    for (const drop of [{}, { full: true }]) {
      ph.setStick(1, -0.3); run(ph, 0.9); ph.setStick(0, 0);
      assert.equal(ph.drop(drop), true);
      assert.equal(ph.drop(), false, 'one press a play');
      run(ph, 12, () => ph.isBusy());
      assert.equal(ph.getPhase(), PHASE.AIM);
    }
    const { head, arms } = ph.getClaw();
    for (const b of [head, ...arms, ...ph.getPrizes().map((p) => p.body)]) {
      assert.ok(Math.abs(b.position.x) < ROOM.halfW + 0.03 && Math.abs(b.position.z) < ROOM.halfD + 0.03 && b.position.y < machine.railY, `${b.position}`);
    }
  });
}

test('nothing falls into the chute of a machine nobody has played', () => {
  for (const machine of MACHINES) for (let seed = 1; seed <= (machine === MACHINES[0] ? 16 : 5); seed++) { // the lowest wall gets the closest look
    let wins = 0, r = seed * 7919 + 13;
    const physics = createTaiwanPhysics({ machine, onWin: () => wins++, rng: () => ((r = (r * 16807) % 2147483647) - 1) / 2147483646 });
    physics.stock();
    for (const p of physics.getPrizes()) p.body.wakeUp();
    for (let i = 0; i < 3 / STEP; i++) physics.tick(STEP);
    assert.equal(wins, 0, `${machine.id} seed ${seed}`);
  }
});
