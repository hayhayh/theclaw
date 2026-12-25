import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { ECONOMY_DEFAULTS, PRIZE_CATALOG } from '../src/config.js';
import { createEconomy } from '../src/economy.js';

function createMemoryStorage(initial = {}) {
  const store = new Map(Object.entries(initial));
  return {
    getItem(key) {
      return store.has(key) ? store.get(key) : null;
    },
    setItem(key, value) {
      store.set(key, String(value));
    },
    removeItem(key) {
      store.delete(key);
    },
    _dump() {
      return Object.fromEntries(store.entries());
    },
  };
}

describe('Economy module (createEconomy)', () => {
  it('starts at ¥1,000, ¥0 spent, 0 wins, empty collection, and default playCost/insertAmount', () => {
    const storage = createMemoryStorage();
    const economy = createEconomy({ storage });

    const state = economy.getState();
    assert.equal(state.yen, 1000);
    assert.equal(state.totalSpent, 0);
    assert.equal(state.totalWins, 0);
    assert.deepEqual(state.collection, {});
    assert.equal(state.playCost, ECONOMY_DEFAULTS.playCost);
    assert.equal(state.insertAmount, ECONOMY_DEFAULTS.insertAmount);
    assert.equal(economy.canAffordPlay(), true);
  });

  it('works cleanly when storage is null', () => {
    const economy = createEconomy({ storage: null });
    assert.equal(economy.getState().yen, 1000);
    assert.equal(economy.spendForPlay(), true);
    assert.equal(economy.getState().yen, 900);
    assert.equal(economy.insertCoins(500), 1400);
  });

  it('spending deducts ¥100, increments totalSpent, persists, and fails cleanly when yen < 100', () => {
    const storage = createMemoryStorage();
    const economy = createEconomy({ storage });

    for (let i = 0; i < 10; i++) {
      assert.equal(economy.canAffordPlay(), true);
      const ok = economy.spendForPlay();
      assert.equal(ok, true);
    }

    let state = economy.getState();
    assert.equal(state.yen, 0);
    assert.equal(state.totalSpent, 1000);
    assert.equal(economy.canAffordPlay(), false);

    // Fails cleanly when yen < 100
    assert.equal(economy.spendForPlay(), false);
    state = economy.getState();
    assert.equal(state.yen, 0);
    assert.equal(state.totalSpent, 1000);

    // Also test partial yen < playCost (e.g. 50)
    const partialEconomy = createEconomy({
      storage: createMemoryStorage(),
      defaults: { ...ECONOMY_DEFAULTS, startingYen: 50 },
    });
    assert.equal(partialEconomy.canAffordPlay(), false);
    assert.equal(partialEconomy.spendForPlay(), false);
    assert.equal(partialEconomy.getState().yen, 50);
    assert.equal(partialEconomy.getState().totalSpent, 0);
  });

  it('insertCoins adds ¥500 by default (or custom amount > 0) and persists', () => {
    const storage = createMemoryStorage();
    const economy = createEconomy({ storage });

    const updated = economy.insertCoins();
    assert.equal(updated, 1500);
    assert.equal(economy.getState().yen, 1500);

    const updatedCustom = economy.insertCoins(200);
    assert.equal(updatedCustom, 1700);
    assert.equal(economy.getState().yen, 1700);

    // Non-positive or invalid amounts must not add yen
    assert.equal(economy.insertCoins(0), 1700);
    assert.equal(economy.insertCoins(-500), 1700);
    assert.equal(economy.insertCoins(Number.NaN), 1700);
    assert.equal(economy.getState().yen, 1700);

    const saved = JSON.parse(storage.getItem(ECONOMY_DEFAULTS.storageKey));
    assert.equal(saved.yen, 1700);
  });

  it('recordWin updates totalWins, counts duplicates properly, and updates Trophy Shelf', () => {
    const storage = createMemoryStorage();
    const economy = createEconomy({ storage });

    const firstPrize = PRIZE_CATALOG[0];
    const secondPrize = PRIZE_CATALOG[3];

    const entry1 = economy.recordWin(firstPrize);
    assert.equal(entry1.id, firstPrize.id);
    assert.equal(entry1.name, firstPrize.name);
    assert.equal(entry1.jpName, firstPrize.jpName);
    assert.equal(entry1.rarity, firstPrize.rarity);
    assert.equal(entry1.type, firstPrize.type);
    assert.equal(entry1.color, firstPrize.color);
    assert.equal(entry1.accent, firstPrize.accent);
    assert.equal(entry1.count, 1);
    assert.equal(typeof entry1.lastWonAt, 'number');

    const entry1Dup = economy.recordWin(firstPrize);
    assert.equal(entry1Dup.count, 2);
    assert.ok(entry1Dup.lastWonAt >= entry1.lastWonAt);

    economy.recordWin(secondPrize);

    const state = economy.getState();
    assert.equal(state.totalWins, 3);
    assert.equal(state.collection[firstPrize.id].count, 2);
    assert.equal(state.collection[secondPrize.id].count, 1);

    const shelf = economy.getTrophyShelf();
    assert.equal(shelf.length, PRIZE_CATALOG.length);

    const shelfFirst = shelf.find((item) => item.id === firstPrize.id);
    assert.equal(shelfFirst.won, true);
    assert.equal(shelfFirst.count, 2);
    assert.equal(typeof shelfFirst.lastWonAt, 'number');

    const shelfSecond = shelf.find((item) => item.id === secondPrize.id);
    assert.equal(shelfSecond.won, true);
    assert.equal(shelfSecond.count, 1);

    const shelfUnwon = shelf.find((item) => item.id === PRIZE_CATALOG[1].id);
    assert.equal(shelfUnwon.won, false);
    assert.equal(shelfUnwon.count, 0);
    assert.equal(shelfUnwon.lastWonAt, null);
  });

  it('persists round-trip across economy instances', () => {
    const storage = createMemoryStorage();
    const econ1 = createEconomy({ storage });

    econ1.spendForPlay();
    econ1.spendForPlay();
    econ1.insertCoins(500);
    econ1.recordWin(PRIZE_CATALOG[0]);
    econ1.recordWin(PRIZE_CATALOG[0]);
    econ1.recordWin(PRIZE_CATALOG[8]);

    const state1 = econ1.getState();
    assert.equal(state1.yen, 1300);
    assert.equal(state1.totalSpent, 200);
    assert.equal(state1.totalWins, 3);

    const econ2 = createEconomy({ storage });
    const state2 = econ2.getState();
    assert.equal(state2.yen, 1300);
    assert.equal(state2.totalSpent, 200);
    assert.equal(state2.totalWins, 3);
    assert.equal(state2.collection[PRIZE_CATALOG[0].id].count, 2);
    assert.equal(state2.collection[PRIZE_CATALOG[8].id].count, 1);
  });

  it('falls back cleanly to defaults when storage contains corrupt JSON without throwing', () => {
    const storage = createMemoryStorage({
      [ECONOMY_DEFAULTS.storageKey]: '{not valid json!!!',
    });

    const economy = createEconomy({ storage });
    const state = economy.getState();
    assert.equal(state.yen, 1000);
    assert.equal(state.totalSpent, 0);
    assert.equal(state.totalWins, 0);
    assert.deepEqual(state.collection, {});
  });

  it('notifies subscribers on changes and stops notifications after unsubscribe', () => {
    const storage = createMemoryStorage();
    const economy = createEconomy({ storage });

    const received = [];
    const unsubscribe = economy.subscribe((nextState) => {
      received.push(nextState);
    });

    economy.spendForPlay();
    economy.insertCoins(500);
    economy.recordWin(PRIZE_CATALOG[2]);

    assert.equal(received.length, 3);
    assert.equal(received[0].yen, 900);
    assert.equal(received[1].yen, 1400);
    assert.equal(received[2].totalWins, 1);

    // Failed spend should not notify subscribers
    const econLow = createEconomy({
      storage: createMemoryStorage(),
      defaults: { ...ECONOMY_DEFAULTS, startingYen: 0 },
    });
    let lowCalls = 0;
    econLow.subscribe(() => {
      lowCalls += 1;
    });
    assert.equal(econLow.spendForPlay(), false);
    assert.equal(lowCalls, 0);

    unsubscribe();

    economy.spendForPlay();
    economy.insertCoins(500);
    assert.equal(received.length, 3);
  });

  it('clearSavedData resets state to defaults, removes storage key, and notifies subscribers', () => {
    const storage = createMemoryStorage();
    const economy = createEconomy({ storage });

    economy.spendForPlay();
    economy.insertCoins(500);
    economy.recordWin(PRIZE_CATALOG[0]);
    assert.notEqual(storage.getItem(ECONOMY_DEFAULTS.storageKey), null);

    let notifiedState = null;
    economy.subscribe((state) => {
      notifiedState = state;
    });

    economy.clearSavedData();

    assert.equal(storage.getItem(ECONOMY_DEFAULTS.storageKey), null);
    const state = economy.getState();
    assert.equal(state.yen, 1000);
    assert.equal(state.totalSpent, 0);
    assert.equal(state.totalWins, 0);
    assert.deepEqual(state.collection, {});
    assert.deepEqual(notifiedState, state);
  });
});

describe('blocked browser storage', () => {
  it('still starts when reading localStorage throws', () => {
    const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      get() { throw new Error('blocked'); },
    });
    try {
      assert.equal(createEconomy().getState().yen, ECONOMY_DEFAULTS.startingYen);
    } finally {
      if (original) Object.defineProperty(globalThis, 'localStorage', original);
      else delete globalThis.localStorage;
    }
  });
});
