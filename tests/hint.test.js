import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHintSearch, hintMoves, chuteDistance } from '../src/hint.js';
import { createPhysicsWorld } from '../src/physics.js';
import { getMachine } from '../src/machines.js';
import { CABINET, TUNING_PRESETS } from '../src/config.js';

const settled = (id) => {
  const machine = getMachine(id);
  const sim = createPhysicsWorld({ machine, rng: () => 0.5 });
  for (let i = 0; i < 180; i++) sim.step(1 / 120);
  return { machine, sim };
};
const inReach = ({ x, z }) => {
  const g = CABINET.gantry;
  return x >= g.homeX && x <= g.maxX && z >= g.minZ && z <= g.startZ;
};

test('every move a hint may try is within reach of the claw', () => {
  for (const id of ['kaeru', 'mix', 'neko']) {
    const { sim } = settled(id);
    for (const prize of sim.getPrizes()) {
      for (const move of hintMoves(prize).moves) assert.ok(inReach(move), `${id} ${move.kind} ${move.x}, ${move.z}`);
    }
  }
});

test('a hint names a spot and says what to do, in slices, and leaves the real machine alone', () => {
  const { machine, sim } = settled('penguin');
  const before = JSON.stringify(sim.exportPoses());
  const search = createHintSearch({ machine, poses: sim.exportPoses(), tuning: TUNING_PRESETS.standard });
  let slices = 0;
  let hint;
  while (hint === undefined) {
    hint = search.run(20);
    slices++;
  }
  assert.ok(slices > 3, 'the search must give the page a turn in between');
  assert.ok(inReach(hint));
  assert.ok(hint.text.length > 10 && hint.text.length < 120, hint.text);
  assert.ok(hint.wins > 0 || hint.score > 0.03, `the best move from the start should get the prize nearer: ${hint.score}`);
  assert.equal(JSON.stringify(sim.exportPoses()), before);
});

test('nothing to aim at gives no hint', () => {
  const machine = getMachine('kaeru');
  assert.equal(createHintSearch({ machine, poses: null, tuning: TUNING_PRESETS.standard }).run(), null);
});

test('chute distance is zero over the opening', () => {
  const { minX, maxX, minZ, maxZ } = CABINET.chute;
  assert.equal(chuteDistance({ x: (minX + maxX) / 2, z: (minZ + maxZ) / 2 }), 0);
  assert.ok(chuteDistance({ x: maxX + 0.3, z: minZ }) > 0.29);
});

test('when no single move helps, it looks two moves ahead and calls the move a set-up', () => {
  const machine = getMachine('neko');
  const poses = JSON.parse(readFileSync(new URL('./fixtures/stuck-cat.json', import.meta.url)));
  const search = createHintSearch({ machine, poses, tuning: TUNING_PRESETS.standard });
  const hint = search.run();
  assert.ok(search.deep, 'this cat was stuck for one move when saved: has the physics or the machine changed?');
  assert.ok(inReach(hint));
  assert.equal(hint.setup, true);
  assert.match(hint.text, /set-up/);
  assert.ok(hint.text.length < 90, hint.text);
});
