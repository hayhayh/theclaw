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

async function selectFromHud(page, id) {
  await page.click('#btn-machine-name');
  await page.click(`[data-machine-id="${id}"]`);
  await advance(page, 0.5, true);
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
    await page.click('#btn-machine-next'); // the row wraps from mix to the first machine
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

    // the deck never covers the playfield controls, and nothing scrolls sideways
    const layout = await game(page, () => ({
      deckTop: document.getElementById('control-deck').getBoundingClientRect().top,
      height: window.innerHeight,
      overflowX: document.documentElement.scrollWidth > window.innerWidth,
    }));
    check('layout', layout.deckTop > layout.height * 0.55 && !layout.overflowX, layout);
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
