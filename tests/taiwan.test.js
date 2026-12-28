import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, describe, COIN_PLAYS, loadSave, SAVE_KEY } from '../src/taiwan/game.js';
import { MACHINES, PRIZES, PLAY_COST, PLAY_SECONDS, ROOM, getMachine } from '../src/taiwan/config.js';
import { createTaiwanPhysics, PHASE, STEP } from '../src/taiwan/physics.js';

const memory = (value) => { const m = new Map(value ? [[SAVE_KEY, value]] : []); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }; };
const seeded = (s) => () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
const run = (ph, seconds, each) => { for (let i = 0; i < seconds / STEP; i++) { if (each?.() === false) return; ph.tick(STEP); } };
const pay = (game) => { if (!game.save.credit) game.insertCoin(); return game.start(); };
const prize = (id, x, y, spec = PRIZES.bao) => ({ id, spec, won: false, body: { position: { x, y, z: 0 } } });

test('paying counts toward the guarantee, and a win clears it', () => {
  const game = createGame({ storage: memory() });
  const { ceiling } = game.machine();
  for (let paid = 0; paid < ceiling; paid += PLAY_COST) {
    assert.equal(game.guaranteed(), false);
    assert.equal(pay(game), true);
    assert.equal(pay(game), false, 'one coin per play');
    if (paid + PLAY_COST < ceiling) game.finish([]);
  }
  assert.equal(game.guaranteed(), true);
  game.finish([]);
  pay(game);
  assert.equal(game.guaranteed(), true, 'stays on until something is won');
  game.win(prize(1, 0, 0));
  assert.equal(game.spentHere(), 0);
  assert.equal(game.save.shelf.bao, 1);
});

test('a coin buys plays, and only starting one uses them up', () => {
  const game = createGame({ storage: memory() });
  assert.equal(game.start(), false, 'no credit, no play');
  assert.equal(game.save.spent, 0);
  game.insertCoin();
  assert.equal(game.save.credit, COIN_PLAYS);
  assert.equal(game.playing, false, 'a coin alone moves nothing');
  game.start();
  assert.equal(game.save.credit, COIN_PLAYS - 1);
  assert.equal(game.save.spent, PLAY_COST);
});

test('each machine keeps its own guarantee, and it survives a reload', () => {
  const storage = memory();
  const game = createGame({ storage });
  pay(game); game.finish([]);
  game.setMachine('king');
  assert.equal(game.spentHere(), 0);
  assert.equal(createGame({ storage }).save.sinceWin.nightmarket, PLAY_COST);
  assert.equal(createGame({ storage }).save.machine, 'king');
});

test('a damaged save starts again instead of breaking the page', () => {
  for (const bad of ['{', 'null', '[]', '{"machine":"x","spent":"a","piles":{"king":[["nope",0,0,0,0,0,0,1]]},"sinceWin":{"king":1e9}}']) {
    const save = loadSave(memory(bad));
    assert.equal(save.machine, 'nightmarket');
    assert.equal(save.spent, 0);
    assert.deepEqual(save.piles, {});
    assert.ok(save.sinceWin.king <= getMachine('king').ceiling);
  }
});

test('the claw drops by itself when the time is up, but not while it is already down', () => {
  const game = createGame();
  assert.equal(game.countDown(100), false);
  pay(game);
  assert.equal(game.countDown(PLAY_SECONDS - 0.1), false);
  assert.equal(game.countDown(0.2), true);
  game.dropped([]);
  assert.equal(game.countDown(1), false);
});

test('a play is described by what happened to the prize it lifted', () => {
  const play = (dx, lift = 0.4) => {
    const game = createGame();
    const p = prize(1, 0, 0.1);
    pay(game); game.dropped([p]);
    p.body.position.y = 0.1 + lift; game.watch([p]);
    p.body.position.y = 0.1; p.body.position.x = dx;
    return describe(game.finish([p]));
  };
  assert.match(play(0.2), /Thrown 20 cm away/);
  assert.match(play(-0.07), /7 cm closer/);
  assert.match(play(0), /same place/);
  assert.match(play(0.2, 0.01), /Nothing/);
});

test('machines get harder in ways the player can see, never by a different grip', () => {
  for (const [a, b] of [[0, 1], [1, 2]]) for (const k of ['throwTilt', 'wall', 'ceiling']) assert.ok(MACHINES[b][k] > MACHINES[a][k], k);
  for (const m of MACHINES) { assert.ok(!('grip' in m) && !('friction' in m)); assert.ok(m.tip); for (const k of Object.keys(m.stock)) assert.ok(PRIZES[k]); }
});

test('rocking the stick builds a swing that dies down again', () => {
  const ph = createTaiwanPhysics({ machine: { ...MACHINES[0], stock: {} } });
  ph.stock([]);
  let widest = 0;
  const look = () => { widest = Math.max(widest, Math.abs(ph.swing().x)); };
  for (const x of [1, -1, 1, -1]) { ph.setStick(x, 0); run(ph, 0.43, look); }
  ph.setStick(0, 0);
  run(ph, 0.8, look);
  assert.ok(widest > 0.08 && widest < 0.4, `swing ${widest}`);
  run(ph, 6);
  assert.ok(Math.hypot(ph.swing().x, ph.swing().z) < 0.02);
});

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

test('a plush held to the top is thrown away from the chute', () => {
  let thrown = 0, held = 0;
  for (const key of ['bao', 'magpie', 'boba']) for (const off of [0.02, 0.03]) {
    const ph = createTaiwanPhysics({ machine: { ...getMachine('king'), stock: {} } });
    ph.stock([[key, 0, 0.08, 0.18, 0, 0, 0, 1]]);
    run(ph, 1);
    const [p] = ph.getPrizes();
    run(ph, 3, () => ph.setStick((p.body.position.x + off - ph.getClaw().cart.x) * 9, (p.body.position.z - ph.getClaw().cart.z) * 9));
    ph.setStick(0, 0); run(ph, 2.5);
    const from = p.body.position.x;
    ph.drop();
    let top = 0;
    run(ph, 9, () => { if (ph.getPhase() === PHASE.THROW) top = Math.max(top, p.body.position.y); return ph.isBusy(); });
    run(ph, 1);
    if (top > 0.4) { held++; if (p.body.position.x - from > 0.08) thrown++; }
  }
  assert.ok(held >= 2, `held ${held}`);
  assert.ok(thrown >= held * 0.6, `thrown ${thrown} of ${held}`);
});
