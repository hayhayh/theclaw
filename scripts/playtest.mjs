// End-to-end playtest in a real browser.
// Usage: node scripts/playtest.mjs [desktop] [se]   (default: both)
// Env: SHOTS_DIR (default playtest-shots).
// Game time is driven through window.__GAME__.advance, so slow software rendering does not matter.
import { getMachine, DEFAULT_MACHINE_ID } from '../src/machines.js';
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const SHOTS_DIR = process.env.SHOTS_DIR || path.join(ROOT, 'playtest-shots');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
};

const VIEWPORTS = {
  desktop: { viewport: { width: 1180, height: 740 } },
  se: { viewport: { width: 375, height: 667 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
};

const GANTRY = { homeX: -0.74, homeZ: 0.52, speedX: 0.56, speedZ: 0.54 };

export function startStaticServer() {
  return new Promise((resolve) => {
    const server = http.createServer(async (req, res) => {
      try {
        const cleanUrl = (req.url || '/').split('?')[0];
        const relPath = cleanUrl === '/' ? 'index.html' : cleanUrl.replace(/^\/+/, '');
        const fullPath = path.join(ROOT, relPath);
        if (!fullPath.startsWith(ROOT)) {
          res.writeHead(403);
          res.end('Forbidden');
          return;
        }
        // the page declares no icon; the browser asks for one anyway
        if (relPath === 'favicon.ico') {
          res.writeHead(204);
          res.end();
          return;
        }
        const data = await fs.readFile(fullPath);
        res.writeHead(200, { 'Content-Type': MIME[path.extname(fullPath)] || 'application/octet-stream' });
        res.end(data);
      } catch {
        res.writeHead(404);
        res.end('Not found');
      }
    });
    server.listen(0, '127.0.0.1', () => {
      resolve({ server, url: `http://127.0.0.1:${server.address().port}` });
    });
  });
}

export async function launchBrowser() {
  const args = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--no-sandbox'];
  try {
    return await chromium.launch({ headless: true, args });
  } catch {
    return chromium.launch({ headless: true, args, executablePath: '/opt/pw-browsers/chromium' });
  }
}

export async function openGame(browser, url, kind, errors) {
  const context = await browser.newContext(VIEWPORTS[kind]);
  const page = await context.newPage();
  page.setDefaultTimeout(60000);
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(`${kind} console.error: ${msg.text()}`);
  });
  page.on('pageerror', (err) => errors.push(`${kind} pageerror: ${err.message}`));
  await page.goto(url, { waitUntil: 'networkidle', timeout: 60000 });
  await page.waitForFunction(() => Boolean(window.__GAME__), undefined, { timeout: 60000 });
  await page.evaluate(() => {
    window.__GAME__.setManualClock(true);
    window.__GAME__.advance(1.5);
  });
  return { page, context, touch: Boolean(VIEWPORTS[kind].hasTouch) };
}

const game = (page, fn, arg) => page.evaluate(fn, arg);

// A phone with the browser's bar showing: while judging the second axis the monitor must leave the claw clear
async function shortPhone(ctx, check, shot) {
  const page = await ctx.context.newPage();
  page.setDefaultTimeout(60000);
  await page.setViewportSize({ width: 375, height: 548 });
  await page.goto(ctx.page.url(), { waitUntil: 'networkidle', timeout: 60000 });
  await page.waitForFunction(() => Boolean(window.__GAME__), undefined, { timeout: 60000 });
  await game(page, () => window.__GAME__.setManualClock(true));
  await advance(page, 1.5, true);
  await page.keyboard.down('d');
  await advance(page, 0.8, true);
  await page.keyboard.up('d');
  await page.click('#btn-view-side');
  await advance(page, 1.5, true);
  const seen = await game(page, () => {
    const monitor = document.getElementById('side-inset');
    return {
      shown: !monitor.hidden,
      monitorBottom: monitor.getBoundingClientRect().bottom,
      clawTop: window.__GAME__.getScreenBoxes().claw.top,
    };
  });
  await shot(page, '12-short-phone');
  check('monitorClearOfClawShort', seen.shown && seen.monitorBottom <= seen.clawTop + 4, seen);
  await page.close();
}
export const advance = (page, seconds, draw = false) =>
  game(page, ([s, d]) => window.__GAME__.advance(s, d), [seconds, draw]);
export const state = (page) => game(page, () => window.__GAME__.getState());
export const bannerOpen = (page) => game(page, () => !document.getElementById('win-banner').hidden);
export const toastText = (page) =>
  game(page, () => {
    const el = document.getElementById('arcade-toast');
    return el.hidden ? '' : el.textContent;
  });

// Press or release one of the two cabinet buttons the way a player would
export async function button(ctx, id, down) {
  const { page, touch } = ctx;
  const box = await page.locator(id).boundingBox();
  const x = box.x + box.width / 2;
  const y = box.y + Math.min(box.height / 2, 36);
  if (touch) {
    ctx.cdp ??= await page.context().newCDPSession(page);
    await ctx.cdp.send('Input.dispatchTouchEvent', {
      type: down ? 'touchStart' : 'touchEnd',
      touchPoints: down ? [{ x, y }] : [],
    });
  } else {
    await page.mouse.move(x, y);
    await (down ? page.mouse.down() : page.mouse.up());
  }
}

/** Drive the claw to (x, z) with the two buttons; the claw starts dropping on return. */
export async function aim(ctx, x, z, onPhase = async () => {}) {
  const { page } = ctx;
  await button(ctx, '#btn-move-x', true);
  await advance(page, Math.max(0.05, (x - GANTRY.homeX) / GANTRY.speedX), true);
  await onPhase('aim-x');
  await button(ctx, '#btn-move-x', false);
  await advance(page, 0.05, true);
  await onPhase('wait-z');
  await button(ctx, '#btn-move-z', true);
  await advance(page, Math.max(0.05, (GANTRY.homeZ - z) / GANTRY.speedZ), true);
  await onPhase('aim-z');
  await button(ctx, '#btn-move-z', false);
  await advance(page, 0.02, true);
}

/** Run until the claw is home, calling onState once for every state reached. */
export async function finishTurn(page, onState = async () => {}) {
  const seen = [];
  let banner = false;
  for (let i = 0; i < 400; i++) {
    const st = await state(page);
    if (seen.at(-1) !== st) {
      seen.push(st);
      await onState(st);
    }
    banner ||= await bannerOpen(page);
    if (st === 'IDLE') break;
    await advance(page, 0.25);
  }
  return { seen, banner };
}

const prizes = (page) => game(page, () => window.__GAME__.getPrizes());

const VIEW_KEYS = ['btn-view-front', 'btn-view-side', 'btn-zoom-out', 'btn-zoom-reset', 'btn-zoom-in'];

// Keys that are missing, small, or have something standing on them
const badViewKeys = (page) =>
  game(page, (ids) => ids.filter((id) => {
    const el = document.getElementById(id);
    const r = el.getBoundingClientRect();
    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return !(r.width >= 44 && r.height >= 44 && r.bottom <= window.innerHeight && el.contains(hit));
  }), VIEW_KEYS);

// The view keys, zoom and the monitor, all used while a play button is held
async function viewChecks(ctx, check, shot) {
  const { page, touch } = ctx;
  const centre = async (id) => {
    const r = await page.locator(id).boundingBox();
    return { x: r.x + r.width / 2, y: r.y + Math.min(r.height / 2, 36) };
  };
  const touches = async (type, points) => {
    ctx.cdp ??= await page.context().newCDPSession(page);
    await ctx.cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points });
  };
  // Tap while another control is held: a second finger, or the keyboard beside the mouse.
  // The finger from button() has id 0; touchEnd lifts only the points it names.
  const tapBeside = async (held, id, key) => {
    if (!touch) return page.keyboard.press(key);
    const first = { ...(await centre(held)), id: 0 };
    const second = { ...(await centre(id)), id: 1 };
    await touches('touchStart', [first, second]);
    return touches('touchEnd', [second]);
  };
  const look = () =>
    game(page, () => {
      const g = window.__GAME__;
      const monitor = document.getElementById('side-inset');
      const boxes = g.getScreenBoxes();
      const deck = document.getElementById('control-deck').getBoundingClientRect().top;
      const inside = (b) => b.left >= -2 && b.right <= window.innerWidth + 2 && b.top >= -2 && b.bottom <= deck + 4;
      return {
        state: g.getState(),
        view: g.getCameraView(),
        zoom: g.getZoomLevel(),
        x: g.getGantryTarget().x,
        monitor: monitor.hidden ? null : document.getElementById('side-inset-label').textContent,
        clearOfClaw: monitor.hidden || monitor.getBoundingClientRect().bottom <= boxes.claw.top + 4
          || monitor.getBoundingClientRect().right <= boxes.claw.left + 4,
        onScreen: inside(boxes.claw) && inside(boxes.prize),
        boxes,
        held: document.querySelector('.arcade-btn.is-active')?.id ?? null,
      };
    });
  // drawn frames, so the eased zoom arrives. Keep it short while a button is held: the claw is moving
  const settle = async (frames = 2) => {
    for (let i = 0; i < frames; i++) await advance(page, 0.2, true);
  };

  if (await bannerOpen(page)) await page.click('#btn-win-play-again');
  await game(page, () => window.__GAME__.selectMachine('kuma'));
  if ((await game(page, () => window.__GAME__.getEconomy().yen)) < 100) await page.click('#btn-insert-coin');
  await page.click('#btn-menu');
  await page.click('#btn-staff-reset');
  await advance(page, 1.5, true);

  const keys = { IDLE: await badViewKeys(page) };
  const monitors = [];

  await button(ctx, '#btn-move-x', true);
  await advance(page, 0.3, true);
  keys.MOVING_X = await badViewKeys(page);
  const before = await look();
  await tapBeside('#btn-move-x', '#btn-view-side', 'KeyV');
  await advance(page, 0.3, true);
  const afterSwitch = await look();
  await tapBeside('#btn-move-x', '#btn-view-front', 'KeyV');
  await tapBeside('#btn-move-x', '#btn-zoom-in', 'Equal');
  await tapBeside('#btn-move-x', '#btn-zoom-in', 'Equal');
  await advance(page, 0.3, true);
  await settle();
  const zoomedX = await look();
  await shot(page, '08-aim-x-zoomed');
  check(
    'viewSwitchKeepsHold',
    before.state === 'MOVING_X' && afterSwitch.state === 'MOVING_X' && afterSwitch.view === 'SIDE'
      && afterSwitch.held === 'btn-move-x' && afterSwitch.x > before.x
      && zoomedX.view === 'FRONT' && zoomedX.state === 'MOVING_X' && zoomedX.x > afterSwitch.x,
    { before, afterSwitch, zoomedX },
  );
  check('zoomInTurn', zoomedX.zoom > 1.7 && zoomedX.onScreen, zoomedX);
  monitors.push(zoomedX);

  if (touch) {
    // two fingers on the glass pinch the zoom back out; the held button stays held
    const first = { ...(await centre('#btn-move-x')), id: 0 };
    const spread = (gap) => [{ x: 187 - gap, y: 240, id: 1 }, { x: 187 + gap, y: 240, id: 2 }];
    await touches('touchStart', [first, ...spread(110)]);
    await touches('touchMove', [first, ...spread(60)]);
    await touches('touchEnd', spread(60));
    const pinched = await look();
    check('pinchKeepsHold', pinched.zoom < zoomedX.zoom && pinched.zoom >= 1 && pinched.held === 'btn-move-x' && pinched.state === 'MOVING_X', pinched);
    await tapBeside('#btn-move-x', '#btn-zoom-in', 'Equal');
    await tapBeside('#btn-move-x', '#btn-zoom-in', 'Equal');
  }

  await button(ctx, '#btn-move-x', false);
  await advance(page, 0.05, true);
  await settle(7);
  keys.WAIT_Z = await badViewKeys(page);
  monitors.push(await look());

  await button(ctx, '#btn-move-z', true);
  await advance(page, 0.1, true);
  await settle();
  const aimZ = await look();
  monitors.push(aimZ);
  keys.MOVING_Z = await badViewKeys(page);
  await shot(page, '09-aim-z-zoomed');
  // tapping the monitor swaps the views; zoom is kept per view
  if (touch) await tapBeside('#btn-move-z', '#side-inset', 'KeyV');
  else await page.keyboard.press('KeyV');
  await advance(page, 0.05, true);
  await settle();
  const swapped = await look();
  await shot(page, '10-aim-z-side');
  check(
    'monitorSwaps',
    aimZ.monitor === 'Side view' && swapped.monitor === 'Front view' && swapped.view === 'SIDE'
      && swapped.state === 'MOVING_Z' && swapped.held === 'btn-move-z' && swapped.zoom === 1 && aimZ.zoom > 1.7,
    { aimZ, swapped },
  );
  // let go while still on the side view: the grab must come back to the front
  await button(ctx, '#btn-move-z', false);
  await advance(page, 0.1, true);
  await settle();
  const later = {};
  for (let i = 0; i < 300; i++) {
    const st = await state(page);
    if (st === 'IDLE') break;
    if (!later[st]) {
      // grabbing is over quickly; the others have time for the picture to arrive
      if (st !== 'GRABBING' && st !== 'RELEASING') await settle(st === 'DROPPING' ? 4 : 5);
      later[st] = await look();
      keys[st] = await badViewKeys(page);
      if (st === 'LIFTING') await shot(page, '11-lift-zoomed');
    }
    await advance(page, 0.2);
  }
  await advance(page, 2, true);
  if (await bannerOpen(page)) await page.click('#btn-win-play-again');
  await settle(7);
  const end = await look();

  check('grabResetsToFront', swapped.view === 'SIDE' && later.DROPPING?.view === 'FRONT' && later.LIFTING?.view === 'FRONT', {
    aiming: swapped.view,
    dropping: later.DROPPING?.view,
    lifting: later.LIFTING?.view,
  });
  check('viewKeysAlwaysUsable', Object.keys(keys).length >= 7 && Object.values(keys).every((bad) => bad.length === 0), keys);
  check(
    'monitorOnlyWhenUseful',
    monitors[0].monitor === null && monitors[1].monitor !== null && monitors[2].monitor !== null
      && later.DROPPING?.monitor && !later.LIFTING?.monitor && end.monitor === null,
    { seen: monitors.map((m) => m.monitor), later: Object.fromEntries(Object.entries(later).map(([k, v]) => [k, v.monitor])) },
  );
  const zoomedShots = [zoomedX, monitors[1], aimZ, later.DROPPING, later.LIFTING].filter(Boolean);
  check('zoomKeepsClawAndPrize', end.zoom > 1.7 && zoomedShots.every((m) => m.onScreen), {
    end: end.zoom,
    shots: zoomedShots.map((m) => [m.state, m.onScreen, m.boxes]),
  });
  check('monitorClearOfClaw', [...monitors, later.DROPPING].every((m) => m?.clearOfClaw), monitors.map((m) => m.boxes));
  await page.click('#btn-zoom-reset');
  await settle();
  check('fullViewInOneTap', (await look()).zoom === 1);
}

async function selectFromHud(page, id) {
  await page.click('#btn-machine-name');
  await page.click(`[data-machine-id="${id}"]`);
  await advance(page, 0.5, true);
}

// The rarity mark is on screen before paying, and the list carries it for every machine.
async function rarityShown(page) {
  return game(page, () => {
    const mark = document.getElementById('machine-rank');
    const box = mark.getBoundingClientRect();
    const belt = document.getElementById('machine-picker').getBoundingClientRect();
    const rows = [...document.querySelectorAll('.machine-option')];
    return {
      text: mark.textContent,
      stars: mark.querySelectorAll('.star.is-on').length,
      inBelt: box.height > 0 && box.top >= belt.top - 0.5 && box.bottom <= belt.bottom + 0.5 && box.left >= belt.left && box.right <= belt.right,
      rows: rows.length,
      rowsMarked: rows.filter((r) => r.querySelector('.rank-word')?.textContent && r.querySelector('.star.is-on')).length,
    };
  });
}

// A prize forced out of reach brings up the staff offer, which charges and counts nothing.
async function staffHelp(ctx, check, shot) {
  const { page } = ctx;
  const offered = () => game(page, () => !document.getElementById('staff-prompt').hidden);
  const counts = () => game(page, () => ({
    yen: window.__GAME__.getEconomy().yen,
    plays: window.__GAME__.getPayoutStatus().playsSinceWin,
  }));
  // forced poses are judged at once, before the plush can roll back
  const strand = (z = 0.72) => game(page, (at) => window.__GAME__.placePrize(1.0, 0.6, at), z);
  await selectFromHud(page, 'kuma');
  const quiet = !(await offered());
  await strand();
  const shown = await offered();
  const fits = await game(page, () => {
    const box = (id) => document.getElementById(id).getBoundingClientRect();
    const [p, deck, move] = [box('staff-prompt'), box('control-deck'), box('btn-move-x')];
    return p.top >= deck.top - 0.5 && p.bottom <= move.top + 0.5 && p.width >= 200;
  });
  await shot(page, '09-staff-prompt');
  if (shown) await page.click('#btn-staff-dismiss');
  await strand(); // it has not moved, so the offer stays away
  const dismissed = !(await offered());
  const before = await counts();
  await strand(-0.7);
  const again = await offered();
  if (again) await page.click('#btn-staff-move');
  await advance(page, 3, true);
  const after = await counts();
  const prize = await game(page, () => window.__GAME__.getPrizes()[0]);
  check('staffPromptForStrandedPrize', quiet && shown && fits && dismissed && again, { quiet, shown, fits, dismissed, again });
  check('staffMoveIsFree', !(await offered()) && prize.x < 0.9 && before.yen === after.yen && before.plays === after.plays, { prize, before, after });

  // two payout plays in a row that lift nothing (the claw drops over the chute) bring the offer too
  const offers = [];
  for (let play = 0; play < 2; play++) {
    await game(page, () => window.__GAME__.forceBoost(true));
    await aim(ctx, GANTRY.homeX, GANTRY.homeZ);
    await advance(page, 25, true);
    offers.push(await offered());
  }
  check('staffPromptAfterTwoEmptyPayoutPlays', !offers[0] && offers[1], offers);
  if (offers[1]) await page.click('#btn-staff-dismiss');
}

async function run(kind, browser, url) {
  const errors = [];
  const checks = {};
  const info = {};
  const check = (name, ok, detail) => {
    checks[name] = Boolean(ok);
    if (detail !== undefined) info[name] = detail;
  };
  const shot = (page, name) => page.screenshot({ path: path.join(SHOTS_DIR, `${kind}-${name}.png`) });

  const ctx = await openGame(browser, url, kind, errors);
  const { page } = ctx;
  try {
    const start = await game(page, () => ({
      state: window.__GAME__.getState(),
      machine: window.__GAME__.getMachineId(),
      mode: window.__GAME__.getPayoutStatus().mode,
      yen: window.__GAME__.getEconomy().yen,
    }));
    const rarity = await rarityShown(page);
    check('rarityShownBeforePaying', rarity.inBelt && rarity.stars >= 1 && rarity.rows === rarity.rowsMarked && rarity.rows > 1, rarity);
    check('startsIdleOnDefaultArcade', start.state === 'IDLE' && start.machine === DEFAULT_MACHINE_ID && start.mode === 'arcade', start);
    // the rest of the run plays the bear
    await game(page, () => window.__GAME__.selectMachine('kuma'));
    await advance(page, 0.1, true);
    await shot(page, '01-idle');

    // 1) a normal turn
    const [spawn] = await prizes(page);
    await aim(ctx, spawn.x, spawn.z);
    check('switchBlockedDuringTurn', !(await game(page, () => window.__GAME__.selectMachine('mix'))));
    const turn = await finishTurn(page, async (st) => {
      if (st === 'LIFTING') {
        await advance(page, 0.3, true);
        await shot(page, '02-lift');
      }
    });
    await advance(page, 2, true);
    const status = await game(page, () => window.__GAME__.getPayoutStatus());
    const yen = (await game(page, () => window.__GAME__.getEconomy())).yen;
    check(
      'normalTurn',
      ['DROPPING', 'GRABBING', 'LIFTING', 'RETURNING', 'RELEASING', 'IDLE'].every((s) => turn.seen.includes(s)) &&
        yen === start.yen - 100,
      { seen: turn.seen, yen, won: turn.banner, toast: await toastText(page) },
    );
    check('playCounted', turn.banner || status.playsSinceWin === 1, status);
    if (await bannerOpen(page)) await page.click('#btn-win-play-again');
    await advance(page, 0.2, true);

    // 2) switching machines keeps the prizes where they were left
    const left = await prizes(page);
    await selectFromHud(page, 'mix');
    const mixCount = (await prizes(page)).length;
    await shot(page, '03-mix');
    // walk on along the row until the bear comes round again
    for (let i = 0; i < 12 && (await game(page, () => window.__GAME__.getMachineId())) !== 'kuma'; i++) await page.click('#btn-machine-next');
    await advance(page, 0.05, true);
    const back = await prizes(page);
    const drift = Math.max(...left.map((p) => {
      const q = back.find((b) => b.id === p.id);
      return q ? Math.hypot(q.x - p.x, q.y - p.y, q.z - p.z) : Infinity;
    }));
    const backId = await game(page, () => window.__GAME__.getMachineId());
    const saved = await game(page, () => localStorage.getItem('claw_machine_v1'));
    check('switchKeepsPositions', mixCount === getMachine('mix').catalog.length && backId === 'kuma' && saved === 'kuma' && drift < 0.03, {
      mixCount,
      backId,
      drift,
    });

    // 2b) and a reload keeps them too, instead of undoing the progress made
    await advance(page, 1, true);
    const before = await prizes(page);
    await page.reload();
    await page.waitForFunction(() => window.__GAME__);
    await game(page, () => window.__GAME__.setManualClock(true));
    const after = await prizes(page);
    const moved = Math.max(...before.map((p) => {
      const q = after.find((b) => b.id === p.id);
      return q ? Math.hypot(q.x - p.x, q.y - p.y, q.z - p.z) : Infinity;
    }));
    check('reloadKeepsPositions', moved < 0.03, { moved });

    // 2c) the hint button searches, says what to do, and starting a drop takes it away
    await page.click('#btn-hint');
    await page.waitForFunction(() => window.__GAME__.getHint()?.status === 'ready', undefined, { timeout: 90000 });
    const hinted = await game(page, () => ({ ...window.__GAME__.getHint(), shown: !document.getElementById('hint-prompt').hidden }));
    await shot(page, '03b-hint');
    await page.click('#btn-hint-close');
    const closed = await game(page, () => window.__GAME__.getHint() === null && document.getElementById('hint-prompt').hidden);
    check('hintAnswers', hinted.shown && hinted.text.length > 10 && closed, { text: hinted.text, closed });

    // 3) timer expiry drops the claw, and a late press does not grab in mid-air
    await button(ctx, '#btn-move-x', true);
    await advance(page, 0.6);
    await button(ctx, '#btn-move-x', false);
    await advance(page, 28.5, true);
    const low = await game(page, () => window.__GAME__.getTimeLeft());
    await shot(page, '04-timer');
    let st = await state(page);
    for (let i = 0; i < 120 && st === 'WAIT_Z'; i++) st = await advance(page, 1 / 60);
    const expiryToast = await toastText(page);
    await page.keyboard.press('KeyW');
    const afterLate = await advance(page, 0.05);
    check('timerExpiry', low > 0 && low < 2 && st === 'DROPPING' && afterLate === 'DROPPING', {
      low,
      st,
      afterLate,
      expiryToast,
    });
    await finishTurn(page);
    await advance(page, 2, true);
    if (await bannerOpen(page)) await page.click('#btn-win-play-again');
    await advance(page, 0.2);

    // 4) a payout play wins, shows the banner, replays, and the machine restocks
    await game(page, () => window.__GAME__.selectMachine('kuma'));
    await page.click('#btn-menu');
    await page.click('#btn-staff-reset');
    await page.keyboard.press('Escape');
    await advance(page, 1.5);
    let won = false;
    const attempts = [];
    for (const [dx, dz] of [[0, 0], [0, -0.05], [0.05, 0], [-0.05, 0]]) {
      const money = await game(page, () => window.__GAME__.getEconomy().yen);
      if (money < 100) await page.click('#btn-insert-coin');
      const target = (await prizes(page))[0];
      await game(page, () => window.__GAME__.forceBoost());
      await aim(ctx, target.x + dx, target.z + dz);
      const result = await finishTurn(page);
      // a prize can still be sliding in once the claw is home
      for (let i = 0; i < 8 && !(await bannerOpen(page)); i++) await advance(page, 0.25);
      won = result.banner || (await bannerOpen(page));
      attempts.push({ dx, dz, won });
      if (won) break;
      await advance(page, 2);
    }
    check('boostedWin', won, attempts);
    if (won) {
      await advance(page, 0.5, true);
      await shot(page, '05-win');
      const whileOpen = (await prizes(page)).length;
      const reset = await game(page, () => window.__GAME__.getPayoutStatus().playsSinceWin);
      await page.click('#btn-win-replay');
      await advance(page, 2.5, true);
      await shot(page, '06-replay');
      const replay = await game(page, () => ({
        has: window.__GAME__.hasWinReplay(),
        machine: window.__GAME__.getReplayMachineId(),
      }));
      const emptyDuringReplay = (await prizes(page)).length;
      await page.click('#btn-replay-exit');
      await advance(page, 1, true);
      const restocked = await prizes(page);
      await shot(page, '07-restocked');
      check('replay', replay.has && replay.machine === 'kuma', replay);
      check('restock', whileOpen === 0 && emptyDuringReplay === 0 && restocked.length === 1 && reset === 0, {
        whileOpen,
        emptyDuringReplay,
        after: restocked.length,
        playsSinceWin: reset,
      });
    }

    await viewChecks(ctx, check, shot);

    // the deck never covers the playfield controls, and nothing scrolls sideways
    const layout = await game(page, () => ({
      deckTop: document.getElementById('control-deck').getBoundingClientRect().top,
      height: window.innerHeight,
      overflowX: document.documentElement.scrollWidth > window.innerWidth,
    }));
    check('layout', layout.deckTop > layout.height * 0.55 && !layout.overflowX, layout);
    // last, since its payout plays move the play count on
    await staffHelp(ctx, check, shot);
    if (ctx.touch) await shortPhone(ctx, check, shot);
  } finally {
    check('noConsoleErrors', errors.length === 0, errors);
    await ctx.context.close();
  }
  return { kind, ok: Object.values(checks).every(Boolean), checks, info };
}

async function main() {
  await fs.mkdir(SHOTS_DIR, { recursive: true });
  const kinds = process.argv.slice(2).filter((k) => k in VIEWPORTS);
  const { server, url } = await startStaticServer();
  const browser = await launchBrowser();
  try {
    for (const kind of kinds.length ? kinds : Object.keys(VIEWPORTS)) {
      const report = await run(kind, browser, url);
      console.log(JSON.stringify(report, null, 2));
      if (!report.ok) process.exitCode = 1;
    }
  } finally {
    await browser.close();
    server.close();
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
