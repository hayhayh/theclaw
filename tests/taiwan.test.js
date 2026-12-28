import test from 'node:test';
import * as CANNON from 'cannon-es';
import assert from 'node:assert/strict';
import { createGame, describe, COIN_PLAYS, loadSave, SAVE_KEY } from '../src/taiwan/game.js';
import { MACHINES, PRIZES, PLAY_COST, PLAY_SECONDS, THROW_WAY, getMachine, rarityOf, roomOf } from '../src/taiwan/config.js';
import { createTaiwanPhysics, PHASE, STEP } from '../src/taiwan/physics.js';
import { createBrain, finish, steady } from '../src/taiwan/brain.js';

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
  assert.equal(MACHINES.length, 9);
  const small = MACHINES.slice(0, 6).map((m) => Object.keys(m.stock));
  assert.ok(small.every((keys) => keys.length === 1));
  assert.equal(new Set(small.flat()).size, 6);
  for (const k of Object.keys(MACHINES[6].stock)) assert.ok(small.flat().every((s) => PRIZES[k].size > PRIZES[s].size), k);
  assert.equal(getMachine('nightmarket').id, 'bao', 'a save from the mixed machine opens the first one');
});

test('large plush lean in a heap that reaches over the chute wall, all of them in and clear of the claw', () => {
  for (const machine of MACHINES.filter((m) => m.seats)) {
    const { chute } = roomOf(machine);
    let over = 0;
    for (const seed of [1, 2, 3, 4]) {
      const ph = createTaiwanPhysics({ machine, rng: seeded(seed * 77) });
      ph.stock();
      assert.ok(ph.getPrizes().length >= machine.seats.length - 1, machine.id);
      for (const { body } of ph.getPrizes()) {
        const at = body.position;
        assert.ok(!(at.x < chute.maxX && at.z > chute.minZ), `${machine.id}: one starts in the chute`);
        assert.ok(at.y < 0.62, `${machine.id}: one is ${at.y.toFixed(2)} up`);
      }
      over += Math.max(...ph.getPrizes().map(({ body }) => body.position.y)) > machine.wall;
    }
    assert.ok(over >= 2, `${machine.id}: the heap stays below the wall`);
  }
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
  for (const [id, key] of [['bao', 'bao'], ['shark', 'shark']]) {
    const deeper = [], flown = [];
    for (let turn = 0; turn < 12; turn++) { // aimed 2 cm off the middle, all the way round
      const dx = 0.02 * Math.cos((turn * Math.PI) / 6), dz = 0.02 * Math.sin((turn * Math.PI) / 6);
      const ph = createTaiwanPhysics({ machine: { ...getMachine(id), stock: {}, seats: undefined } });
      ph.stock([[key, 0.08, 0.13, 0.05, 0, 0, 0, 1]]);
      run(ph, 1.5);
      const [p] = ph.getPrizes();
      run(ph, 3, () => ph.setStick((p.body.position.x + dx - ph.getClaw().cart.x) * 9, (p.body.position.z + dz - ph.getClaw().cart.z) * 9));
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
      deeper.push(-far.z); flown.push(along(far));
    }
    assert.ok(deeper.length >= 6, `${key} held ${deeper.length}`);
    const mean = (list) => list.reduce((a, b) => a + b) / list.length;
    assert.ok(mean(deeper) > 0.04 && mean(flown) > 0.1 && flown.filter((d) => d > 0.06).length >= flown.length * 0.75, `${key} deeper ${deeper}, flew ${flown}`);
  }
});

// Its cabinet is too tight to judge by where a bear ends up: it bounces off the glass and its neighbours.
test('big plush leave the claw to the right and deeper too', () => {
  const machine = getMachine('big'), { chute } = roomOf(machine), rng = seeded(4), went = [];
  for (let pile = 0; pile < 7; pile++) {
    let after = -1;
    const ph = createTaiwanPhysics({ machine, rng, onEvent: (e) => { if (e === 'letgo') after = 0; } });
    ph.stock();
    for (let k = 0; k < 6; k++) { // they are packed tight at first, and come up more easily once the pile is loose
      const near = ph.getPrizes().filter((p) => !p.won && p.body.position.x > chute.maxX - 0.07);
      if (!near.length) break;
      const at = near[Math.floor(rng() * near.length)].body.position.clone();
      const dx = (rng() - 0.5) * 0.03, dz = (rng() - 0.5) * 0.03;
      run(ph, 2.4, () => ph.setStick((at.x + dx - ph.getClaw().cart.x) * 9, (at.z + dz - ph.getClaw().cart.z) * 9));
      ph.setStick(0, 0); run(ph, 1);
      after = -1;
      ph.drop();
      let held = null, from = null;
      run(ph, 9, () => {
        if (after === 0) { held = ph.getPrizes().find((p) => p.body.position.y > 0.55); from = held?.body.position.clone(); }
        if (after >= 0) after += STEP;
        if (held && after >= 0.3) { const d = held.body.position.vsub(from); went.push(d.x * THROW_WAY.x + d.z * THROW_WAY.z); held = null; }
        return ph.isBusy();
      });
    }
  }
  assert.ok(went.length >= 10, `held ${went.length}`);
  assert.ok(went.reduce((a, b) => a + b) / went.length > 0.05 && went.filter((d) => d > 0.02).length > went.length * 0.6, `went ${went}`);
});

// In the owner's film of a real machine the claw and its plush turn by a third to half a turn on the way up, held by the cord.
test('the cord keeps the claw from spinning while it carries a plush', () => {
  for (const id of ['shark', 'big']) {
    const ph = createTaiwanPhysics({ machine: getMachine(id), rng: seeded(3) });
    ph.stock();
    const { head } = ph.getClaw();
    head.angularVelocity.y = 15;
    let last = 0, turned = 0, most = 0;
    run(ph, 3, () => {
      const q = head.quaternion, yaw = Math.atan2(2 * (q.w * q.y + q.x * q.z), 1 - 2 * (q.y * q.y + q.x * q.x));
      turned += yaw - last - Math.round((yaw - last) / (2 * Math.PI)) * 2 * Math.PI; last = yaw;
      most = Math.max(most, Math.abs(turned));
    });
    assert.ok(most < Math.PI, `${id} turned ${most}`);
    assert.ok(Math.abs(turned) < 0.2, `${id} ends at ${turned}`);
  }
});

test('staff bring plush forward when the front runs low, and leave the rest alone', () => {
  const wins = [];
  const ph = createTaiwanPhysics({ machine: getMachine('cat'), rng: seeded(9), onWin: (p) => wins.push(p) });
  ph.stock();
  assert.equal(ph.frontLow(), false, 'a fresh machine is even');
  const pile = ph.exportPrizes().filter(([, x, , z]) => !(x > -0.13 && z > 0.06)); // everything at the front is gone
  const low = createTaiwanPhysics({ machine: getMachine('cat'), rng: seeded(9), onWin: (p) => wins.push(p) });
  low.stock(pile);
  assert.equal(low.frontLow(), true);
  low.tidy();
  assert.equal(low.frontLow(), false);
  assert.ok(low.getPrizes().length >= pile.length - 1);
  for (const p of low.getPrizes()) p.body.wakeUp();
  run(low, 3);
  assert.equal(wins.length, 0);
});

test('staff leave the claw hanging ready for the next play', () => {
  for (const id of ['cat', 'big']) {
    const machine = getMachine(id), edge = roomOf(machine).chute.maxX;
    const full = createTaiwanPhysics({ machine, rng: seeded(9) });
    full.stock();
    const ph = createTaiwanPhysics({ machine, rng: seeded(9) });
    ph.stock(full.exportPrizes().filter(([, x, , z]) => !(x > edge && z > 0.06)));
    const before = ph.getClaw().head.position.y;
    ph.tidy();
    const { head } = ph.getClaw();
    assert.ok(Math.abs(head.position.y - before) < 0.02, `${id} hangs at ${head.position.y}`);
    let low = head.position.y, high = head.position.y, bent = 0;
    const watch = () => { low = Math.min(low, head.position.y); high = Math.max(high, head.position.y); bent = Math.max(bent, ...ph.getClaw().angles.map(Math.abs)); };
    run(ph, 1, watch);
    ph.drop();
    run(ph, 9, watch);
    assert.equal(ph.isBusy(), false);
    assert.ok(low < before - 0.15 && low > 0, `${id} came down to ${low}`);
    assert.ok(high < before + 0.1 && bent < 1.6, `${id} rose to ${high}, arms bent ${bent}`);
  }
});

test('staff never touch a plush that is about to drop, or one worked up behind the chute', () => {
  const machine = getMachine('big'), { chute } = roomOf(machine), wins = [];
  const ph = createTaiwanPhysics({ machine, rng: seeded(2), onWin: (p) => wins.push(p) });
  const mid = (chute.minX + chute.maxX) / 2, deep = (chute.minZ + chute.maxZ) / 2;
  ph.stock([['bigTeddy', mid, 0.31, -0.1, 0, 0, 0, 1], ['bigTeddy', 0.25, 0.13, -0.24, 0, 0, 0, 1]]);
  const worked = ph.getPrizes()[0];
  assert.equal(ph.frontLow(), true);
  ph.tidy();
  assert.ok(worked.body.position.x < chute.maxX && worked.body.position.z < chute.minZ, `moved to ${worked.body.position}`);
  ph.stock(machine.seats.slice(0, 4).map(([x, z, turn]) => ['bigTeddy', x, 0.19, z, 0, Math.sin(turn / 2), 0, Math.cos(turn / 2)]));
  assert.equal(ph.frontLow(), true, 'four left and none at the front');
  ph.tidy();
  assert.equal(ph.frontLow(), false);
  ph.stock([['bigTeddy', mid, 0.3, deep, 0, 0, 0, 1], ['bigTeddy', 0.25, 0.13, -0.24, 0, 0, 0, 1]]);
  assert.equal(ph.frontLow(), false, 'one is falling into the chute');
  run(ph, 2);
  assert.equal(wins.length, 1);
});

test('a big plush that lands across the chute sags in and counts as won', () => {
  const machine = getMachine('big'), { chute } = roomOf(machine), rng = seeded(11);
  let won = 0;
  for (let k = 0; k < 90; k++) {
    let mine = 0;
    const ph = createTaiwanPhysics({ machine, rng, onWin: () => mine++ });
    const [a, b, u] = [rng() * 6.28, rng() * 6.28, rng()], s = Math.sqrt(1 - u), c = Math.sqrt(u);
    ph.stock([['bigTeddy', -0.21 + (rng() - 0.5) * 0.1, 0.5, 0.17 + (rng() - 0.5) * 0.1, s * Math.sin(a), s * Math.cos(a), c * Math.sin(b), c * Math.cos(b)]]);
    const { body } = ph.getPrizes()[0], claw = ph.getClaw(); // the empty claw is moved to the far corner, clear of the drop
    const dx = 0.24 - claw.cart.x, dz = -0.21 - claw.cart.z;
    for (const part of [claw.head, ...claw.arms]) { part.position.x += dx; part.position.z += dz; }
    claw.cart.x += dx; claw.cart.z += dz;
    body.wakeUp();
    run(ph, 5, () => !mine);
    won += mine;
    assert.ok(mine || !(body.position.x < chute.maxX && body.position.z > chute.minZ), `stuck at ${body.position}`);
  }
  assert.ok(won > 60, `won ${won}`);
});

test('no plush starts inside another one, and none moves far or falls in by itself', () => {
  const inside = (ph) => {
    const balls = ph.getPrizes().map(({ body }) => body.shapes.map((s, i) => ({ at: body.quaternion.vmult(body.shapeOffsets[i]).vadd(body.position), r: s.radius })));
    let deepest = 0;
    balls.forEach((a, i) => balls.slice(i + 1).forEach((b) => a.forEach((p) => b.forEach((q) => { deepest = Math.max(deepest, p.r + q.r - p.at.distanceTo(q.at)); }))));
    return deepest;
  };
  for (const machine of MACHINES) for (const seed of [1, 2, 3]) {
    let won = 0;
    const ph = createTaiwanPhysics({ machine, rng: seeded(seed * 1001), onWin: () => won++ });
    ph.stock();
    assert.ok(inside(ph) < (machine.seats ? 0.018 : 0.011), `${machine.id} ${seed}: ${(inside(ph) * 1000).toFixed(0)} mm inside each other`);
    const before = ph.getPrizes().map(({ body }) => body.position.clone());
    for (const { body } of ph.getPrizes()) body.wakeUp();
    run(ph, 3);
    ph.getPrizes().forEach(({ body }, i) => assert.ok(body.position.distanceTo(before[i]) < 0.09, `${machine.id} ${seed}: one moved ${body.position.distanceTo(before[i]).toFixed(2)} m`));
    assert.equal(won, 0, machine.id);
  }
});

test('a saved pile with one plush inside another is sorted out when it is loaded', () => {
  let won = 0;
  const ph = createTaiwanPhysics({ machine: getMachine('cat'), rng: seeded(3), onWin: () => won++ });
  ph.stock([['cat', 0.05, 0.05, 0, 0, 0, 0, 1], ['cat', 0.06, 0.06, 0.01, 0, 0, 0, 1], ['cat', 0.2, 0.05, 0.1, 0, 0, 0, 1]]);
  const [a, b] = ph.getPrizes().map((p) => p.body.position);
  assert.ok(a.distanceTo(b) > 0.05, `still ${a.distanceTo(b).toFixed(3)} apart`);
  run(ph, 3);
  assert.equal(won, 0);
});

test('on every machine a swing in time beats the throw, and a straight drop does not', () => {
  for (const machine of [getMachine('bao'), getMachine('pineapple'), getMachine('big')]) {
    const brain = createBrain({ machine, rng: seeded(5) });
    finish(brain.learn());
    const angle = (move) => {
      const ph = createTaiwanPhysics({ machine, rng: seeded(5) });
      finish(brain.play(ph, { x: 0.1, z: 0, ...move }, steady, { quick: true }));
      return ph.getClaw().entry;
    };
    assert.ok(angle({ kind: 'full' }) < machine.catch / 2, `${machine.id} straight ${angle({ kind: 'full' }).toFixed(3)}`);
    const best = Math.max(...brain.learned.map(angle));
    assert.ok(best > 1.3 * machine.catch, `${machine.id} best swing ${best.toFixed(3)}`);
  }
});

test('the move a hint shows plays out just as it did when it was tried', () => {
  const machine = getMachine('bao'), pile = createTaiwanPhysics({ machine, rng: seeded(21) });
  pile.stock();
  const poses = pile.exportPrizes(), brain = createBrain({ machine, rng: seeded(4) }), found = finish(brain.lesson(poses));
  assert.ok(found.won, 'a full pile has a winning move');
  const [a, b] = [0, 1].map(() => {
    let won = 0;
    const { r, seed } = brain.take(found.n), ph = createTaiwanPhysics({ machine, rng: seed, onWin: () => won++ });
    ph.stock(poses);
    finish(brain.play(ph, found.move, r));
    return { won, pile: JSON.stringify(ph.exportPrizes()) };
  });
  assert.ok(a.won > 0);
  assert.deepEqual(a, b);
});
