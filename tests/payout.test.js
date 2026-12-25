import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { MACHINES } from '../src/machines.js';
import { createPayout, getCeilingRange } from '../src/payout.js';

function memoryStorage(initial) {
  const data = new Map(initial ? [['claw_payout_v1', initial]] : []);
  return {
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => data.set(k, v),
  };
}

const make = (options = {}) => createPayout({ storage: memoryStorage(), rng: () => 0, ...options });

describe('createPayout', () => {
  it('defaults to arcade mode and draws inclusive ceilings per difficulty', () => {
    assert.equal(make().getMode(), 'arcade');
    for (const key of ['generous', 'standard', 'brutal']) {
      const [min, max] = getCeilingRange('a', key);
      for (const [rng, expected] of [[() => 0, min], [() => 0.999999, max]]) {
        const p = make({ rng });
        p.setDifficulty(key);
        assert.equal(p.getStatus('a').ceiling, expected);
      }
    }
  });

  it('boosts from play N until a win, per machine', () => {
    const p = make(); // standard, N = 10
    for (let i = 1; i < 10; i += 1) assert.equal(p.beginPlay('a').boosted, false);
    assert.equal(p.beginPlay('a').boosted, true);
    assert.equal(p.beginPlay('a').boosted, true);
    assert.equal(p.beginPlay('b').boosted, false);
    p.recordWin('a');
    assert.deepEqual(p.getStatus('a'), { mode: 'arcade', playsSinceWin: 0, ceiling: 10, boosted: false });
    assert.equal(p.getStatus('b').playsSinceWin, 1);
  });

  it('counts but never boosts in skill mode', () => {
    const p = make();
    p.setMode('skill');
    p.setMode('bogus');
    for (let i = 0; i < 20; i += 1) assert.equal(p.beginPlay('a').boosted, false);
    assert.equal(p.getStatus('a').playsSinceWin, 20);
  });

  it('redraws on difficulty change only when out of range, keeping the count', () => {
    let value = 0.999999;
    const p = make({ rng: () => value });
    p.beginPlay('a'); // ceiling 16
    value = 0;
    p.setDifficulty('standard');
    assert.equal(p.getStatus('a').ceiling, 16);
    p.setDifficulty('brutal');
    assert.equal(p.getStatus('a').ceiling, 20);
    assert.equal(p.getStatus('a').playsSinceWin, 1);
    p.setDifficulty('nope');
    assert.equal(p.getStatus('a').ceiling, 20);
  });

  it('replaces a saved ceiling from an older, easier range and keeps the count', () => {
    const saved = JSON.stringify({ mode: 'arcade', difficulty: 'standard', machines: { a: { playsSinceWin: 4, ceiling: 6 } } });
    const p = make({ storage: memoryStorage(saved) });
    assert.deepEqual(p.getStatus('a'), { mode: 'arcade', playsSinceWin: 4, ceiling: 10, boosted: false });
  });

  it('gives better prizes a higher ceiling, and scales it with the difficulty', () => {
    for (const { id, tier } of MACHINES) {
      const [g, s, b] = ['generous', 'standard', 'brutal'].map((key) => getCeilingRange(id, key));
      assert.ok(g[0] >= 1 && g[1] < s[1] && s[1] < b[1], id);
      for (const other of MACHINES) {
        if (other.tier > tier) assert.ok(getCeilingRange(other.id, 'standard')[0] > s[0], `${other.id} above ${id}`);
      }
    }
    assert.deepEqual(getCeilingRange('no-such-machine', 'standard'), [10, 16]);
  });

  it('persists mode, difficulty, ceiling and count', () => {
    const storage = memoryStorage();
    const first = createPayout({ storage, rng: () => 0.999999 });
    first.setDifficulty('brutal');
    first.beginPlay('a');
    first.setMode('skill');
    const second = createPayout({ storage, rng: () => 0 });
    assert.deepEqual(second.getStatus('a'), { mode: 'skill', playsSinceWin: 1, ceiling: 32, boosted: false });
  });

  it('sanitizes corrupted data and tolerates missing or throwing storage', () => {
    const bad = ['{oops', 'null', '[1]', JSON.stringify({ mode: 'x', difficulty: 'toString', machines: { a: { playsSinceWin: -3, ceiling: 999 } } })];
    for (const saved of bad) {
      const p = make({ storage: memoryStorage(saved) });
      assert.deepEqual(p.getStatus('a'), { mode: 'arcade', playsSinceWin: 0, ceiling: 10, boosted: false });
    }
    const boom = () => { throw new Error('denied'); };
    for (const storage of [null, { getItem: boom, setItem: boom }]) {
      const p = make({ storage });
      assert.equal(p.beginPlay('a').boosted, false);
      p.recordWin('a');
      assert.equal(p.getStatus('a').playsSinceWin, 0);
    }
  });
});
