import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const SHOTS_DIR = path.join(ROOT, 'playtest-shots');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
};

function startStaticServer() {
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
        const data = await fs.readFile(fullPath);
        const ext = path.extname(fullPath);
        res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
        res.end(data);
      } catch {
        res.writeHead(404);
        res.end('Not found');
      }
    });
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, url: `http://127.0.0.1:${addr.port}` });
    });
  });
}

async function waitForState(page, targetStates, timeoutMs = 15000) {
  const allowed = Array.isArray(targetStates) ? targetStates : [targetStates];
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const st = await page.evaluate(() => window.__GAME__?.getState());
    if (allowed.includes(st)) return st;
    await page.waitForTimeout(80);
  }
  const actual = await page.evaluate(() => window.__GAME__?.getState());
  throw new Error(`Timed out waiting for states [${allowed.join(', ')}], stuck at ${actual}`);
}

async function playTurnTargeting(page, targetX, targetZ, { shotPrefix = null } = {}) {
  await waitForState(page, 'IDLE', 12000);
  const startGantry = await page.evaluate(() => window.__GAME__.getGantryTarget());
  const dx = Math.max(0.05, targetX - startGantry.x);
  const dz = Math.max(0.05, startGantry.z - targetZ);

  // Press and hold D until gantry.x reaches targetX
  await page.keyboard.down('KeyD');
  const startXTime = Date.now();
  while (Date.now() - startXTime < 12000) {
    const cur = await page.evaluate(() => ({
      st: window.__GAME__.getState(),
      g: window.__GAME__.getGantryTarget(),
    }));
    if (cur.st !== 'MOVING_X' || cur.g.x >= targetX) break;
    await page.waitForTimeout(25);
  }
  await page.keyboard.up('KeyD');
  await waitForState(page, 'WAIT_Z', 4000);

  // Verify no-undo: pressing D again during WAIT_Z must NOT change X or state
  const lockedX = await page.evaluate(() => window.__GAME__.getGantryTarget().x);
  await page.keyboard.down('KeyD');
  await page.waitForTimeout(180);
  await page.keyboard.up('KeyD');
  const afterUndoAttempt = await page.evaluate(() => ({
    st: window.__GAME__.getState(),
    x: window.__GAME__.getGantryTarget().x,
  }));

  // Switch to SIDE view to align Z like a real player
  await page.keyboard.press('Space');
  await page.waitForTimeout(700);

  // Press and hold W until gantry.z reaches targetZ
  await page.keyboard.down('KeyW');
  const startZTime = Date.now();
  while (Date.now() - startZTime < 12000) {
    const cur = await page.evaluate(() => ({
      st: window.__GAME__.getState(),
      g: window.__GAME__.getGantryTarget(),
    }));
    if (cur.st !== 'MOVING_Z' || cur.g.z <= targetZ) break;
    await page.waitForTimeout(25);
  }
  await page.keyboard.up('KeyW');
  await waitForState(page, ['DROPPING', 'GRABBING'], 4000);

  if (shotPrefix) {
    await page.waitForTimeout(550);
    await page.screenshot({ path: path.join(SHOTS_DIR, `${shotPrefix}-dropping-side.png`) });
  }

  // Toggle back to FRONT view to watch grab & lift
  await page.keyboard.press('KeyV');
  await waitForState(page, ['GRABBING', 'LIFTING', 'RETURNING'], 45000);
  await page.waitForTimeout(550);

  if (shotPrefix) {
    await page.screenshot({ path: path.join(SHOTS_DIR, `${shotPrefix}-lifting-front.png`) });
  }

  // Track state progression until IDLE
  const statesSeen = new Set(['MOVING_X', 'WAIT_Z', 'MOVING_Z']);
  let winShotTaken = false;
  let winBannerSeen = false;
  const cycleStart = Date.now();
  while (Date.now() - cycleStart < 75000) {
    const snap = await page.evaluate(() => ({
      st: window.__GAME__.getState(),
      celebrating: window.__GAME__.isCelebrating(),
      bannerVisible: !document.getElementById('win-banner')?.hidden,
      eco: window.__GAME__.getEconomy(),
    }));
    statesSeen.add(snap.st);
    if (snap.bannerVisible) winBannerSeen = true;
    if ((snap.bannerVisible || snap.celebrating) && !winShotTaken && shotPrefix) {
      await page.screenshot({ path: path.join(SHOTS_DIR, '05-win-celebration.png') });
      winShotTaken = true;
    }
    if (snap.st === 'IDLE') break;
    await page.waitForTimeout(80);
  }

  return {
    dx,
    dz,
    noUndoVerified: afterUndoAttempt.st === 'WAIT_Z' && Math.abs(afterUndoAttempt.x - lockedX) < 0.001,
    statesSeen: [...statesSeen],
    winShotTaken,
    winBannerSeen,
  };
}

async function runPlaytest() {
  await fs.mkdir(SHOTS_DIR, { recursive: true });
  const { server, url } = await startStaticServer();
  const errors = [];

  const browser = await chromium.launch({
    headless: true,
    args: [
      '--use-gl=angle',
      '--use-angle=swiftshader',
      '--enable-webgl',
      '--ignore-gpu-blocklist',
      '--no-sandbox',
    ],
  });

  try {
    const context = await browser.newContext({ viewport: { width: 1180, height: 740 } });
    const page = await context.newPage();

    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(`console.error: ${msg.text()}`);
    });
    page.on('pageerror', (err) => {
      errors.push(`pageerror: ${err.message}`);
    });

    await page.goto(url, { waitUntil: 'networkidle', timeout: 30000 });
    await page.waitForFunction(() => Boolean(window.__GAME__), { timeout: 15000 });
    // Let physics settle & WebGL render crisp frames
    await page.waitForTimeout(1500);

    // 1) Initial Front View screenshot + checks
    const initial = await page.evaluate(() => ({
      state: window.__GAME__.getState(),
      view: window.__GAME__.getCameraView(),
      economy: window.__GAME__.getEconomy(),
      prizeCount: window.__GAME__.getPrizes().length,
      prizes: window.__GAME__.getPrizes(),
      operatorOpen: !document.getElementById('operator-drawer')?.classList.contains('closed'),
    }));
    await page.screenshot({ path: path.join(SHOTS_DIR, '01-front-idle.png') });

    // 2) Side View check
    await page.keyboard.press('Space');
    await page.waitForTimeout(1100);
    const sideView = await page.evaluate(() => window.__GAME__.getCameraView());
    await page.screenshot({ path: path.join(SHOTS_DIR, '02-side-view.png') });

    // Toggle back to Front View with V
    await page.keyboard.press('KeyV');
    await page.waitForTimeout(950);

    // 3) Turn 1 (Standard Namco Arcade): Target BIG Mochi Shiba to verify realistic voltage-drop slip & pile movement!
    const shiba = initial.prizes.find((p) => p.id === 'plush-shiba') || initial.prizes[0];
    const turn1 = await playTurnTargeting(page, shiba.x, shiba.z, { shotPrefix: '03-turn1' });
    await page.waitForTimeout(450);

    const afterTurn1 = await page.evaluate(() => ({
      economy: window.__GAME__.getEconomy(),
      prizeCount: window.__GAME__.getPrizes().length,
      prizes: window.__GAME__.getPrizes(),
      celebrating: window.__GAME__.isCelebrating(),
      bannerVisible: !document.getElementById('win-banner')?.hidden,
    }));
    const shibaAfterTurn1 = afterTurn1.prizes.find((p) => p.id === 'plush-shiba');
    const shibaMovedTurn1 = shibaAfterTurn1
      ? Math.hypot(shibaAfterTurn1.x - shiba.x, shibaAfterTurn1.z - shiba.z)
      : 'WON';

    // 4) Open Operator Drawer, capture live telemetry, switch to Generous preset, and capture a real WIN showcase!
    await page.click('#btn-operator-toggle');
    await page.waitForTimeout(350);
    await page.screenshot({ path: path.join(SHOTS_DIR, '07-operator-drawer.png') });
    const teleText = await page.evaluate(() => ({
      torque: document.getElementById('tele-torque')?.textContent,
      angles: document.getElementById('tele-angles')?.textContent,
      pos: document.getElementById('tele-pos')?.textContent,
    }));
    await page.click('#preset-generous');
    await page.waitForTimeout(150);
    await page.click('#btn-operator-toggle');
    await page.waitForTimeout(250);

    // Play Turn 2 on Generous targeting BIG Mochi Shiba (or BIG Berry Usagi) to showcase the zoomed-in 3D GET screen!
    const winTarget = afterTurn1.prizes.find((p) => p.id === 'plush-shiba') || afterTurn1.prizes[0];
    const turn2 = await playTurnTargeting(page, winTarget.x, winTarget.z, { shotPrefix: '04-turn2' });
    await page.waitForTimeout(350);

    // If win banner appeared during Turn 2 (or Turn 1), ensure we capture it cleanly & dismiss
    const bannerNow = await page.evaluate(() => !document.getElementById('win-banner')?.hidden);
    if (bannerNow) {
      await page.screenshot({ path: path.join(SHOTS_DIR, '05-win-celebration.png') });
      await page.click('#btn-win-play-again');
      await page.waitForTimeout(250);
    }

    const afterTurn2 = await page.evaluate(() => ({
      economy: window.__GAME__.getEconomy(),
      prizes: window.__GAME__.getPrizes(),
    }));
    const mechaMoved = shibaMovedTurn1;

    // 5) Trophy Shelf modal check
    await page.click('#btn-trophy-shelf');
    await page.waitForTimeout(350);
    await page.screenshot({ path: path.join(SHOTS_DIR, '06-trophy-shelf.png') });
    await page.click('#btn-close-trophy');
    await page.waitForTimeout(250);

    // 6) Insert ¥500 + Staff Reset
    const yenBeforeInsert = (await page.evaluate(() => window.__GAME__.getEconomy())).yen;
    await page.click('#btn-insert-coin');
    await page.waitForTimeout(200);
    const yenAfterInsert = (await page.evaluate(() => window.__GAME__.getEconomy())).yen;

    await page.click('#btn-staff-reset');
    await page.waitForTimeout(450);
    const prizeCountAfterReset = (await page.evaluate(() => window.__GAME__.getPrizes())).length;

    const report = {
      ok: errors.length === 0,
      errors,
      initial: {
        state: initial.state,
        view: initial.view,
        yen: initial.economy.yen,
        prizeCount: initial.prizeCount,
        operatorClosedByDefault: !initial.operatorOpen,
      },
      sideViewVerified: sideView === 'SIDE',
      turn1: {
        ...turn1,
        yenAfter: afterTurn1.economy.yen,
        spentAfter: afterTurn1.economy.totalSpent,
        winsAfter: afterTurn1.economy.totalWins,
        prizesRemaining: afterTurn1.prizeCount,
      },
      turn2: {
        ...turn2,
        yenAfter: afterTurn2.economy.yen,
        mechaMoved,
      },
      insertCoinDelta: yenAfterInsert - yenBeforeInsert,
      prizeCountAfterReset,
      operatorTelemetry: teleText,
      shotsDir: SHOTS_DIR,
    };

    console.log(JSON.stringify(report, null, 2));
    if (errors.length > 0) process.exitCode = 1;
  } finally {
    await browser.close();
    server.close();
  }
}

runPlaytest().catch((err) => {
  console.error(err);
  process.exit(1);
});
