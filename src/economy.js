import { ECONOMY_DEFAULTS, PRIZE_CATALOG } from './config.js';

function createDefaultState(startingYen) {
  return {
    yen: startingYen,
    totalSpent: 0,
    totalWins: 0,
    collection: {},
  };
}

function cloneCollection(collection) {
  const copy = {};
  for (const [id, entry] of Object.entries(collection)) {
    if (entry && typeof entry === 'object') {
      copy[id] = { ...entry };
    }
  }
  return copy;
}

function isNonNegativeNumber(value) {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}

function sanitizeLoadedState(raw, startingYen) {
  const fallback = createDefaultState(startingYen);
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return fallback;
  }

  return {
    yen: isNonNegativeNumber(raw.yen) ? raw.yen : fallback.yen,
    totalSpent: isNonNegativeNumber(raw.totalSpent) ? raw.totalSpent : fallback.totalSpent,
    totalWins: isNonNegativeNumber(raw.totalWins) ? raw.totalWins : fallback.totalWins,
    collection:
      raw.collection && typeof raw.collection === 'object' && !Array.isArray(raw.collection)
        ? cloneCollection(raw.collection)
        : {},
  };
}

function loadState(storage, storageKey, startingYen) {
  if (!storage || typeof storage.getItem !== 'function') {
    return createDefaultState(startingYen);
  }
  try {
    const serialized = storage.getItem(storageKey);
    if (!serialized) {
      return createDefaultState(startingYen);
    }
    const parsed = JSON.parse(serialized);
    return sanitizeLoadedState(parsed, startingYen);
  } catch {
    return createDefaultState(startingYen);
  }
}

function persistState(storage, storageKey, state) {
  if (!storage || typeof storage.setItem !== 'function') {
    return;
  }
  try {
    storage.setItem(storageKey, JSON.stringify(state));
  } catch {
    // Ignore storage quota or security errors
  }
}

function removePersistedState(storage, storageKey) {
  if (!storage || typeof storage.removeItem !== 'function') {
    return;
  }
  try {
    storage.removeItem(storageKey);
  } catch {
    // Ignore storage errors
  }
}

/**
 * Creates a reactive, storage-backed arcade economy & prize collection store.
 * @param {object} [options]
 * @param {Storage|null} [options.storage]
 * @param {Array<object>} [options.catalog]
 * @param {object} [options.defaults]
 */
export function createEconomy(options = {}) {
  let storage = options.storage;
  if (storage === undefined) {
    try {
      storage = globalThis.localStorage ?? null; // throws when the browser blocks all site data
    } catch {
      storage = null;
    }
  }
  const catalog = options.catalog ?? PRIZE_CATALOG;
  const resolvedDefaults = { ...ECONOMY_DEFAULTS, ...(options.defaults ?? {}) };
  const { startingYen, playCost, insertAmount, storageKey } = resolvedDefaults;

  let state = loadState(storage, storageKey, startingYen);
  const listeners = new Set();

  function getState() {
    return {
      yen: state.yen,
      totalSpent: state.totalSpent,
      totalWins: state.totalWins,
      collection: cloneCollection(state.collection),
      playCost,
      insertAmount,
    };
  }

  function notify() {
    const snapshot = getState();
    for (const listener of [...listeners]) {
      listener(snapshot);
    }
  }

  function saveAndNotify() {
    persistState(storage, storageKey, state);
    notify();
  }

  function canAffordPlay() {
    return state.yen >= playCost;
  }

  function spendForPlay() {
    if (!canAffordPlay()) {
      return false;
    }
    state.yen -= playCost;
    state.totalSpent += playCost;
    saveAndNotify();
    return true;
  }

  function insertCoins(amount = insertAmount) {
    if (typeof amount !== 'number' || !Number.isFinite(amount) || amount <= 0) {
      return state.yen;
    }
    state.yen += amount;
    saveAndNotify();
    return state.yen;
  }

  function recordWin(prize) {
    if (!prize || !prize.id) {
      return null;
    }
    const existing = state.collection[prize.id];
    const now = Date.now();
    const entry = {
      id: prize.id,
      name: prize.name ?? existing?.name ?? prize.id,
      jpName: prize.jpName ?? existing?.jpName ?? '',
      rarity: prize.rarity ?? existing?.rarity ?? 'Common',
      type: prize.type ?? existing?.type ?? 'box',
      color: prize.color ?? existing?.color ?? '#ffffff',
      accent: prize.accent ?? existing?.accent ?? '#ffffff',
      count: (Number(existing?.count) || 0) + 1,
      lastWonAt: now,
    };
    state.totalWins += 1;
    state.collection[prize.id] = entry;
    saveAndNotify();
    return { ...entry };
  }

  function getTrophyShelf() {
    return catalog.map((item) => {
      const entry = state.collection[item.id];
      const count = entry?.count ?? 0;
      return {
        ...item,
        count,
        won: count > 0,
        lastWonAt: entry?.lastWonAt ?? null,
      };
    });
  }

  function subscribe(listener) {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }

  function clearSavedData() {
    state = createDefaultState(startingYen);
    removePersistedState(storage, storageKey);
    notify();
  }

  return {
    getState,
    canAffordPlay,
    spendForPlay,
    insertCoins,
    recordWin,
    getTrophyShelf,
    subscribe,
    clearSavedData,
  };
}
