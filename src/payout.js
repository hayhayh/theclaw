import { MACHINES } from './machines.js';

// Arcade payout: after a secret number of plays without a win, the claw holds
// at full power until a prize drops. Counted separately for every machine.

// Each machine has its own range for Standard (payoutRange); the other difficulties scale it.
const DIFFICULTY_SCALE = { generous: 0.5, standard: 1, brutal: 2 };
const DEFAULT_RANGE = [10, 16];

export function getCeilingRange(machineId, difficulty) {
  const range = MACHINES.find((m) => m.id === machineId)?.payoutRange ?? DEFAULT_RANGE;
  return range.map((n) => Math.round(n * DIFFICULTY_SCALE[difficulty]));
}

const MODES = ['arcade', 'skill'];

function isObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function isCount(value) {
  return Number.isInteger(value) && value >= 0;
}

function sanitizeLoadedState(raw) {
  const state = { mode: 'arcade', difficulty: 'standard', machines: new Map() };
  if (!isObject(raw)) return state;
  if (MODES.includes(raw.mode)) state.mode = raw.mode;
  if (Object.hasOwn(DIFFICULTY_SCALE, raw.difficulty)) state.difficulty = raw.difficulty;
  if (isObject(raw.machines)) {
    for (const [id, entry] of Object.entries(raw.machines)) {
      if (!isObject(entry)) continue;
      state.machines.set(id, {
        playsSinceWin: isCount(entry.playsSinceWin) ? entry.playsSinceWin : 0,
        ceiling: isCount(entry.ceiling) ? entry.ceiling : null,
      });
    }
  }
  return state;
}

function loadState(storage, storageKey) {
  try {
    return sanitizeLoadedState(JSON.parse(storage.getItem(storageKey)));
  } catch {
    return sanitizeLoadedState(null);
  }
}

/**
 * @param {object} [options]
 * @param {Storage|null} [options.storage]
 * @param {() => number} [options.rng] returns [0, 1)
 * @param {string} [options.storageKey]
 */
export function createPayout(options = {}) {
  const { rng = Math.random, storageKey = 'claw_payout_v1' } = options;
  let storage = options.storage;
  if (storage === undefined) {
    try {
      storage = globalThis.localStorage ?? null;
    } catch {
      storage = null;
    }
  }

  const state = loadState(storage, storageKey);

  function save() {
    try {
      storage.setItem(storageKey, JSON.stringify({
        mode: state.mode,
        difficulty: state.difficulty,
        machines: Object.fromEntries(state.machines),
      }));
    } catch {
      // Ignore missing storage, quota or security errors
    }
  }

  function inRange(machineId, ceiling) {
    const [min, max] = getCeilingRange(machineId, state.difficulty);
    return ceiling !== null && ceiling >= min && ceiling <= max;
  }

  function drawCeiling(machineId) {
    const [min, max] = getCeilingRange(machineId, state.difficulty);
    return min + Math.floor(rng() * (max - min + 1));
  }

  // Returns the machine's entry with a ceiling valid for the current difficulty.
  function getEntry(machineId) {
    let entry = state.machines.get(machineId);
    if (!entry) {
      entry = { playsSinceWin: 0, ceiling: null };
      state.machines.set(machineId, entry);
    }
    if (!inRange(machineId, entry.ceiling)) {
      entry.ceiling = drawCeiling(machineId);
      save();
    }
    return entry;
  }

  function isBoosted(entry) {
    return state.mode === 'arcade' && entry.playsSinceWin >= entry.ceiling;
  }

  function getMode() {
    return state.mode;
  }

  function setMode(mode) {
    if (!MODES.includes(mode)) return;
    state.mode = mode;
    save();
  }

  function setDifficulty(difficulty) {
    if (!Object.hasOwn(DIFFICULTY_SCALE, difficulty)) return;
    state.difficulty = difficulty;
    for (const id of state.machines.keys()) getEntry(id);
    save();
  }

  function beginPlay(machineId) {
    const entry = getEntry(machineId);
    entry.playsSinceWin += 1;
    save();
    return { boosted: isBoosted(entry) };
  }

  function recordWin(machineId) {
    const entry = getEntry(machineId);
    entry.playsSinceWin = 0;
    entry.ceiling = drawCeiling(machineId);
    save();
  }

  // boosted refers to the latest counted play.
  function getStatus(machineId) {
    const entry = getEntry(machineId);
    return {
      mode: state.mode,
      playsSinceWin: entry.playsSinceWin,
      ceiling: entry.ceiling,
      boosted: isBoosted(entry),
    };
  }

  const getDifficulty = () => state.difficulty;

  return { getMode, getDifficulty, setMode, setDifficulty, beginPlay, recordWin, getStatus };
}
