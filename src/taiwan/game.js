// Rules of a play in Taiwan mode, without any drawing: paying, the timer, the guarantee, and what a play did.
import { PLAY_COST, PLAY_SECONDS, MACHINES, getMachine, PRIZES, roomOf } from './config.js';

export const SAVE_KEY = 'taiwan-mode-v1';
export const restockBelow = (machine) => machine.restock ?? 10; // staff refill the machine when it gets this empty

const LAYOUT = 5; // piles saved with an older chute or wall would sit inside the new one, so they are poured again
export const COIN_PLAYS = 5; // one coin buys this many plays, as on the Japanese machines

const count = (v) => (Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);

export function loadSave(storage) {
  let raw = null;
  try { raw = JSON.parse(storage?.getItem(SAVE_KEY) ?? 'null'); } catch { /* damaged save: start again */ }
  const save = { layout: LAYOUT, machine: getMachine(raw?.machine).id, spent: count(raw?.spent), wins: count(raw?.wins), credit: Math.min(99, count(raw?.credit)), sinceWin: {}, shelf: {}, piles: {} };
  for (const m of MACHINES) {
    const paid = raw?.sinceWin?.[m.id] ?? (m === MACHINES[0] ? raw?.sinceWin?.nightmarket : 0); // money put into the mixed machine these replaced
    const reached = m.id === 'big' && !(raw?.layout >= 4) && paid >= 290; // full grip came at NT$290 there before, and it stays earned
    save.sinceWin[m.id] = reached ? m.ceiling : Math.min(m.ceiling, count(paid));
    const pile = raw?.piles?.[m.id];
    const fits = raw?.layout === LAYOUT || (raw?.layout === 4 && m.id !== 'big'); // only Big Plush changed after 4
    if (fits && Array.isArray(pile) && pile.length >= restockBelow(m) && pile.length <= 40
      && pile.every((p) => Array.isArray(p) && p.length === 8 && PRIZES[p[0]] && p.slice(1).every(Number.isFinite))) save.piles[m.id] = pile;
  }
  for (const key of Object.keys(PRIZES)) save.shelf[key] = count(raw?.shelf?.[key]);
  return save;
}

export function createGame({ storage = null } = {}) {
  const save = loadSave(storage);
  let playing = false; // paid, the claw can be moved
  let timeLeft = 0;
  let before = null;   // where every prize was when the claw went down
  let wonThisPlay = [];

  const store = () => { try { storage?.setItem(SAVE_KEY, JSON.stringify(save)); } catch { /* private mode */ } };
  const machine = () => getMachine(save.machine);
  // How far a prize is from the edge of the chute, seen from above
  const toChute = ({ body: { position: { x, z } } }) => {
    const { chute } = roomOf(machine());
    return Math.hypot(Math.max(chute.minX - x, 0, x - chute.maxX), Math.max(chute.minZ - z, 0, z - chute.maxZ));
  };

  return {
    save, machine, store,
    get playing() { return playing; },
    get timeLeft() { return timeLeft; },
    spentHere: () => save.sinceWin[save.machine],
    // The play that follows this much money holds on until something is won
    guaranteed: () => save.sinceWin[save.machine] >= machine().ceiling,
    left: () => Math.max(0, machine().ceiling - save.sinceWin[save.machine]),
    setMachine(id) { save.machine = getMachine(id).id; playing = false; before = null; store(); },
    insertCoin() {
      if (save.credit + COIN_PLAYS > 99) return false;
      save.credit += COIN_PLAYS;
      store();
      return true;
    },
    // Starts a play with one from the credit
    start() {
      if (playing || save.credit < 1) return false;
      save.credit -= 1;
      playing = true;
      timeLeft = PLAY_SECONDS;
      wonThisPlay = [];
      save.spent += PLAY_COST;
      save.sinceWin[save.machine] = Math.min(machine().ceiling, save.sinceWin[save.machine] + PLAY_COST);
      store();
      return true;
    },
    // true when the time is up and the claw must drop by itself
    countDown(dt) {
      if (!playing || before) return false;
      timeLeft = Math.max(0, timeLeft - dt);
      return timeLeft === 0;
    },
    dropped(prizes) { before = new Map(prizes.map((p) => [p.id, { gap: toChute(p), y: p.body.position.y, top: p.body.position.y }])); },
    watch(prizes) { if (before) for (const p of prizes) { const b = before.get(p.id); if (b) b.top = Math.max(b.top, p.body.position.y); } },
    win(prize) {
      save.wins += 1;
      save.shelf[prize.spec.key] += 1;
      save.sinceWin[save.machine] = 0;
      wonThisPlay.push(prize.spec);
      store();
    },
    // What the play did to the prize it lifted highest: { won, lifted, spec, cm } with cm > 0 for "away from the chute"
    finish(prizes) {
      let best = null;
      if (before) for (const p of prizes) {
        const b = before.get(p.id);
        if (!b || p.won) continue;
        const rise = b.top - b.y;
        if (rise > 0.05 && (!best || rise > best.rise)) best = { spec: p.spec, rise, cm: Math.round((toChute(p) - b.gap) * 100) };
      }
      playing = false;
      before = null;
      return { won: wonThisPlay, lifted: Boolean(best), spec: best?.spec ?? null, cm: best?.cm ?? 0 };
    },
  };
}

export function describe(result) {
  if (result.won.length) return null;
  if (!result.lifted) return 'Nothing came up.';
  if (result.cm >= 6) return `Thrown ${result.cm} cm away from the chute.`;
  if (result.cm <= -3) return `${-result.cm} cm closer to the chute!`;
  return 'Lifted, but it fell back in the same place.';
}
