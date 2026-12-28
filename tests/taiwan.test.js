import test from 'node:test';
import * as CANNON from 'cannon-es';
import assert from 'node:assert/strict';
import { createGame, describe, COIN_PLAYS, loadSave, SAVE_KEY } from '../src/taiwan/game.js';
import { MACHINES, PRIZES, PLAY_COST, PLAY_SECONDS, THROW_WAY, getMachine, rarityOf } from '../src/taiwan/config.js';
import { createTaiwanPhysics, PHASE, STEP } from '../src/taiwan/physics.js';

const memory = (value) => { const m = new Map(value ? [[SAVE_KEY, value]] : []); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }; };
const seeded = (s) => () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
const run = (ph, seconds, each) => { for (let i = 0; i < seconds / STEP; i++) { if (each?.() === false) return; ph.tick(STEP); } };
const pay = (game) => { if (!game.save.credit) game.insertCoin(); return game.start(); };
const prize = (id, x, y, spec = PRIZES.bao) => ({ id, spec, won: false, body: { position: { x, y, z: 0.1 } } });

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
  game.setMachine('big');
  assert.equal(game.spentHere(), 0);
  assert.equal(createGame({ storage }).save.sinceWin.bao, PLAY_COST);
  assert.equal(createGame({ storage }).save.machine, 'big');
});

test('an old pile is poured again, but credit and money spent are kept', () => {
  const pile = Array.from({ length: 12 }, () => ['bao', 0, 0.1, 0, 0, 0, 0, 1]);
  const old = { machine: 'nightmarket', spent: 70, credit: 3, sinceWin: { nightmarket: 40 }, piles: { nightmarket: pile } };
  const save = loadSave(memory(JSON.stringify(old)));
  assert.deepEqual([save.machine, save.spent, save.credit, save.piles, save.sinceWin.bao], ['bao', 70, 3, {}, 40]);
  assert.equal(loadSave(memory(JSON.stringify({ ...save, piles: { bao: pile } }))).piles.bao.length, 12);
});

test('full grip already earned on the big machine is not taken back by its higher price', () => {
  const paid = (layout, big) => loadSave(memory(JSON.stringify({ layout, sinceWin: { big } }))).sinceWin.big;
  assert.equal(paid(3, 290), getMachine('big').ceiling);
  assert.equal(paid(3, 280), 280);
  assert.equal(paid(4, 300), 300);
});

test('a damaged save starts again instead of breaking the page', () => {
  for (const bad of ['{', 'null', '[]', '{"machine":"x","spent":"a","piles":{"big":[["nope",0,0,0,0,0,0,1]]},"sinceWin":{"big":1e9}}']) {
    const save = loadSave(memory(bad));
    assert.equal(save.machine, 'bao');
    assert.equal(save.spent, 0);
    assert.deepEqual(save.piles, {});
    assert.ok(save.sinceWin.big <= 390);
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
  const play = (dx, lift = 0.4, dz = 0) => {
    const game = createGame();
    const p = prize(1, 0, 0.1);
    pay(game); game.dropped([p]);
    p.body.position.y = 0.1 + lift; game.watch([p]);
    p.body.position.y = 0.1; p.body.position.x = dx; p.body.position.z += dz;
    return describe(game.finish([p]));
  };
  assert.match(play(0.2), /Thrown 20 cm away/);
  assert.match(play(-0.07), /7 cm closer/);
  assert.match(play(0), /same place/);
  assert.match(play(0.2, 0.01), /Nothing/);
  assert.match(play(0.05, 0.4, -0.3), /Thrown \d\d cm away/, 'thrown mostly to the back');
});

test('machines get harder in ways the player can see, never by a different grip', () => {
  const ranks = ['Common', 'Rare', 'Super Rare', 'Ultra Rare'];
  MACHINES.slice(1).forEach((m, i) => {
    const easier = MACHINES[i];
    for (const k of ['throwTilt', 'wall', 'ceiling']) assert.ok(m[k] > easier[k], `${m.id} ${k}`);
    assert.ok(ranks.indexOf(rarityOf(m)) >= ranks.indexOf(rarityOf(easier)), `${m.id} rarity`);
  });
  for (const m of MACHINES) { assert.ok(!('grip' in m) && !('friction' in m)); for (const k of Object.keys(m.stock)) assert.ok(PRIZES[k]); }
});

test('six machines of one small plush each, then the big ones', () => {
  assert.equal(MACHINES.length, 7);
  const small = MACHINES.slice(0, 6).map((m) => Object.keys(m.stock));
  assert.ok(small.every((keys) => keys.length === 1));
  assert.equal(new Set(small.flat()).size, 6);
  for (const k of Object.keys(MACHINES[6].stock)) assert.ok(small.flat().every((s) => PRIZES[k].size > PRIZES[s].size), k);
  assert.equal(getMachine('nightmarket').id, 'bao', 'a save from the mixed machine opens the first one');
});

test('big plush sit upright in rows, in one layer, each in its own seat', () => {
  const machine = getMachine('big');
  const ph = createTaiwanPhysics({ machine, rng: seeded(5) });
  ph.stock();
  const up = new CANNON.Vec3();
  assert.equal(ph.getPrizes().length, machine.seats.length);
  ph.getPrizes().forEach(({ body }) => {
    body.quaternion.vmult(new CANNON.Vec3(0, 1, 0), up);
    assert.ok(up.y > 0.9 && body.position.y < 0.24, `up ${up.y} at ${body.position.y}`);
    assert.ok(machine.seats.some(([x, z]) => Math.hypot(body.position.x - x, body.position.z - z) < 0.06));
  });
});

// Read off a filmed Taiwanese machine: the claw rocks about its own cap in roughly 0.6 s, leans 35-45 degrees when the
// player rocks it, and the swing opens out to 6-10 cm or more as the cable runs out.
test('rocking the stick swings the claw like the filmed machine', () => {
  for (const machine of MACHINES) {
    const ph = createTaiwanPhysics({ machine: { ...machine, stock: {}, seats: undefined } });
    ph.stock([]);
    const lean = () => { const q = ph.getClaw().head.quaternion; return Math.acos(1 - 2 * (q.x * q.x + q.z * q.z)) * 57.3; };
    let most = 0, wide = 0, crossings = [], t = 0, prev = 0;
    for (const x of [1, -1, 1, -1]) { ph.setStick(x, 0); run(ph, 0.31, () => { most = Math.max(most, lean()); }); }
    ph.setStick(0, 0);
    run(ph, 2, () => { const u = ph.swing().x; if (prev * u < 0) crossings.push(t); prev = u; t += STEP; });
    const period = (2 * (crossings.at(-1) - crossings[0])) / (crossings.length - 1);
    assert.ok(period > 0.5 && period < 0.85, `${machine.id} period ${period}`);
    assert.ok(most > 28 && most < 55, `${machine.id} lean ${most}`);
    for (const x of [1, -1, 1, -1]) { ph.setStick(x, 0); run(ph, 0.31); }
    ph.setStick(0, 0);
    ph.drop();
    run(ph, 9, () => { if (ph.getPhase() === PHASE.DROP) wide = Math.max(wide, Math.abs(ph.swing().x)); return ph.isBusy(); });
    assert.ok(wide > 0.03 && wide < 0.2, `${machine.id} widest ${wide}`);
    run(ph, 9);
    assert.ok(Math.hypot(ph.swing().x, ph.swing().z) < 0.02);
  }
});

// Followed only until it comes down: with the rest of the pile taken out it goes on to roll off the step.
test('a plush held to the top is thrown to the right and deeper, away from the chute', () => {
  for (const [id, key] of [['bao', 'bao'], ['shark', 'shark'], ['big', 'bigBear']]) {
    const deeper = [];
    for (const off of [0.01, 0.02, 0.03, 0.04]) {
      const ph = createTaiwanPhysics({ machine: { ...getMachine(id), stock: {}, seats: undefined } });
      ph.stock([[key, 0.08, 0.13, 0.05, 0, 0, 0, 1]]);
      run(ph, 1.5);
      const [p] = ph.getPrizes();
      run(ph, 3, () => ph.setStick((p.body.position.x + off - ph.getClaw().cart.x) * 9, (p.body.position.z - ph.getClaw().cart.z) * 9));
      ph.setStick(0, 0); run(ph, 3);
      const from = p.body.position.clone();
      ph.drop();
      let top = 0, far = new CANNON.Vec3();
      const along = (v) => v.x * THROW_WAY.x + v.z * THROW_WAY.z;
      run(ph, 9, () => {
        if (ph.getPhase() === PHASE.THROW) top = Math.max(top, p.body.position.y);
        const went = p.body.position.vsub(from);
        if (top && along(went) > along(far)) far = went;
        return ph.isBusy();
      });
      if (top <= 0.35) continue;
      deeper.push(-far.z);
      assert.ok(far.x > 0.04 && along(far) > 0.1, `${key} went ${far}`);
    }
    assert.ok(deeper.length >= 2, `${key} held ${deeper.length}`);
    assert.ok(deeper.reduce((a, b) => a + b) / deeper.length > 0.04, `${key} deeper ${deeper}`);
  }
});
