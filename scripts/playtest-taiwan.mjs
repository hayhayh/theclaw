// Plays Taiwan mode in a real browser. Usage: node scripts/playtest-taiwan.mjs [phone] [iphone] [small] [desktop] [wide]
// The page clock is driven by hand (window.__TAIWAN__.advance), so slow software rendering does not matter.
import fs from 'node:fs/promises';
import path from 'node:path';
import { launchBrowser, startStaticServer } from './playtest.mjs';
import { MACHINES } from '../src/taiwan/config.js';

const SHOTS = process.env.SHOTS_DIR || 'playtest-shots';
const SIZES = {
  phone: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 },
  iphone: { viewport: { width: 375, height: 549 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 },
  small: { viewport: { width: 320, height: 568 }, isMobile: true, hasTouch: true },
  desktop: { viewport: { width: 1280, height: 800 } },
  wide: { viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true },
};
const checks = [];
const check = (name, ok, extra = '') => { checks.push(ok); console.log(`${name}: ${ok ? 'true' : 'false,'} ${extra}`); };

async function run(name, base, browser) {
  const context = await browser.newContext(SIZES[name]);
  const page = await context.newPage();
  const problems = [];
  page.on('pageerror', (e) => problems.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') problems.push(m.text()); });
  await page.route('https://esm.sh/**', async (route) => {
    const three = route.request().url().includes('three');
    route.fulfill({ contentType: 'application/javascript', headers: { 'access-control-allow-origin': '*' },
      body: await fs.readFile(three ? 'node_modules/three/build/three.module.js' : 'node_modules/cannon-es/dist/cannon-es.js') });
  });
  await page.goto(`${base}/taiwan.html`);
  await page.waitForFunction(() => window.__TAIWAN__?.ready, null, { timeout: 60000 });
  await page.evaluate(() => window.__TAIWAN__.hold(true));
  const shot = (s) => page.screenshot({ path: path.join(SHOTS, `taiwan-${name}-${s}.png`) });
  const adv = (s) => page.evaluate((t) => window.__TAIWAN__.advance(t), s);
  const settled = () => page.waitForFunction(() => window.__TAIWAN__.ready, null, { timeout: 30000 });
  const text = (id) => page.getByTestId(id).innerText();

  check(`${name} help is shown first`, await page.getByTestId('tw-help').isVisible());
  await shot('help');
  await page.getByTestId('tw-help-ok').click();
  await adv(0.1);
  const fits = await page.evaluate(() => [...document.querySelectorAll('#tw-back, #tw-hint, .belt, .key, .stick, .coin, .drop')].filter((e) => e.offsetParent).every((e) => {
    const r = e.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth + 0.5 && r.top >= 0 && r.bottom <= innerHeight + 0.5 && r.width >= 40 && r.height >= 36;
  }));
  check(`${name} every control is on the screen`, fits);
  await shot('ready');

  const played = () => page.evaluate(() => window.__TAIWAN__.game.playing);
  check(`${name} the claw button does nothing before a play`, await page.getByTestId('tw-drop').isDisabled());
  await page.evaluate(() => window.__TAIWAN__.setStick(1, 0)); await page.evaluate(() => window.__TAIWAN__.setStick(0, 0));
  check(`${name} without a coin the stick asks for one`, !await played() && /coin/i.test(await text('tw-toast')));
  await page.getByTestId('tw-coin').click();
  check(`${name} the coin button only buys plays`, !await played() && await text('tw-credit') === '5');
  const size = () => page.evaluate(() => { const T = window.__TAIWAN__; return T.scene.getZoom(); });
  await page.getByTestId('tw-zoom-in').click(); await adv(1.5);
  check(`${name} zoom in and back`, await size() > 1.3 && await text('tw-zoom') === '1.4x');
  await shot('zoom');
  if (await page.getByTestId('tw-zoom').isVisible()) await page.getByTestId('tw-zoom').click(); else await page.getByTestId('tw-zoom-out').click(); await adv(1);

  // Push the real joystick with the real pointer
  const box = await page.getByTestId('tw-stick').boundingBox();
  const cx = box.x + box.width / 2, cy = box.y + box.height / 2;
  const cart = () => page.evaluate(() => { const c = window.__TAIWAN__.physics.getClaw().cart; return { x: c.x, z: c.z }; });
  const start = await cart();
  await page.mouse.move(cx, cy); await page.mouse.down(); await page.mouse.move(cx + 60, cy, { steps: 2 });
  await adv(0.6);
  const right = await cart();
  check(`${name} the stick starts a play and moves the claw right`, right.x > start.x + 0.1 && await page.evaluate(() => window.__TAIWAN__.game.playing));
  await page.mouse.move(cx - 60, cy, { steps: 2 });
  let swing = 0;
  const look = async () => { for (let i = 0; i < 6; i++) { await adv(0.05); swing = Math.max(swing, await page.evaluate(() => Math.abs(window.__TAIWAN__.physics.swing().x))); } };
  await look();
  await page.mouse.move(cx + 60, cy, { steps: 2 }); await look();
  await shot('rock');
  await page.mouse.up(); await adv(0.1);
  check(`${name} rocking makes the claw swing`, swing > 0.03, swing.toFixed(3));
  await shot('swing');
  await page.getByTestId('tw-side').click(); await adv(1);
  await shot('side');
  await page.mouse.move(cx, cy); await page.mouse.down(); await page.mouse.move(cx + 60, cy, { steps: 2 }); await adv(0.4); await page.mouse.up();
  check(`${name} from the side, right on the screen is the back`, (await cart()).z < right.z - 0.05);
  await page.getByTestId('tw-front').click(); await adv(0.8);

  // The stick is still held over while the button goes down
  await page.evaluate(() => window.__TAIWAN__.setStick(1, 0));

  // One press, by touch where there is one, and the play runs to its end
  const button = await page.getByTestId('tw-drop').boundingBox();
  if (SIZES[name].hasTouch) await page.touchscreen.tap(button.x + button.width / 2, button.y + button.height / 2);
  else await page.mouse.click(button.x + button.width / 2, button.y + button.height / 2);
  check(`${name} one press drops the claw once`, await page.evaluate(() => window.__TAIWAN__.physics.getPhase()) === 'DROP');
  await adv(1.3); await shot('grab');
  await adv(0.9); await shot('lift');
  await adv(6);
  check(`${name} the play ends and says what happened`, await page.evaluate(() => !window.__TAIWAN__.game.playing && !window.__TAIWAN__.physics.isBusy()));

  check(`${name} sound is running after a touch`, await page.evaluate(() => window.__TAIWAN__.soundOn));
  const rest = await cart();
  await adv(1);
  check(`${name} the claw stays put until the next coin`, Math.hypot((await cart()).x - rest.x, (await cart()).z - rest.z) < 0.005);
  if (await page.getByTestId('tw-win').isVisible()) { await page.getByTestId('tw-win-stay').click(); await settled(); }
  const won = await page.evaluate(() => window.__TAIWAN__.game.save.wins);

  // The hint: shown on a copy, so the pile, the wins and the money are the same after as before
  const now = () => page.evaluate(() => { const T = window.__TAIWAN__; return JSON.stringify([T.physics.exportPrizes(), T.game.save.wins, T.game.save.spent, T.game.save.credit, T.game.playing]); });
  const before = await now();
  await page.getByTestId('tw-hint').click(); await adv(0.05);
  check(`${name} the hint thinks first`, await page.getByTestId('tw-lesson').isVisible() && await page.evaluate(() => window.__TAIWAN__.hint?.stage !== 'show'));
  await shot('hint-thinking');
  for (let i = 0; i < 80 && await page.evaluate(() => window.__TAIWAN__.hint && window.__TAIWAN__.hint.stage !== 'show'); i++) await adv(1);
  await adv(1);
  check(`${name} then plays a move`, await page.evaluate(() => window.__TAIWAN__.hint?.stage === 'show') && /^[123]\. /.test(await text('tw-lesson-text')), await text('tw-lesson-text'));
  await shot('hint-move'); for (let i = 0; i < 40 && !/^2/.test(await text('tw-lesson-text')); i++) await adv(0.2); await shot('hint-swing'); for (let i = 0; i < 40 && !/^3|throws|goes|No win/.test(await text('tw-lesson-text')); i++) await adv(0.2); await shot('hint-press');
  const clear = await page.evaluate(() => {
    const box = (id) => document.getElementById(id).getBoundingClientRect(), panel = box('tw-lesson'), stop = box('tw-lesson-stop'), words = document.getElementById('tw-lesson-text');
    const wide = innerWidth > innerHeight && innerHeight <= 560;
    return document.elementFromPoint(stop.left + stop.width / 2, stop.top + stop.height / 2)?.id === 'tw-lesson-stop'
      && (wide ? panel.left > innerWidth * 0.68 : panel.top >= box('tw-deck').top - 1) && words.offsetHeight <= panel.height && box('tw-inset').bottom <= (wide ? innerHeight : panel.top);
  });
  check(`${name} the hint text is off the picture and can be read`, clear);
  const over = async () => { for (let i = 0; i < 40 && !await page.evaluate(() => window.__TAIWAN__.hint?.over); i++) await adv(1); return text('tw-lesson-text'); };
  const said = await over();
  await shot('hint-over');
  await page.getByTestId('tw-lesson-again').click(); await adv(0.05);
  const again = await page.evaluate(() => window.__TAIWAN__.hint?.stage === 'show' && !window.__TAIWAN__.hint.over) && !await page.getByTestId('tw-lesson-again').isVisible();
  check(`${name} Replay shows the same hint again`, again && await over() === said, said);
  await page.getByTestId('tw-lesson-stop').click(); await adv(0.05);
  check(`${name} and everything is back as it was`, await now() === before && !await page.getByTestId('tw-lesson').isVisible());
  await page.getByTestId('tw-hint').click(); await adv(0.05);
  check(`${name} Hint on the same pile needs no thinking`, await page.evaluate(() => window.__TAIWAN__.hint?.stage === 'show'));
  await page.getByTestId('tw-lesson-stop').click(); await adv(0.05);

  // A prize over the chute falls, is counted and shown
  await page.evaluate(() => { const p = window.__TAIWAN__.physics.getPrizes()[0].body; p.wakeUp(); p.velocity.setZero(); p.position.set(-0.26, 0.3, 0.22); });
  for (let i = 0; i < 40 && await page.evaluate(() => window.__TAIWAN__.game.save.wins) === won; i++) await adv(0.1);
  await page.evaluate(() => { window.__TAIWAN__.setStick(1, 0); window.__TAIWAN__.drop(); });
  check(`${name} nothing can be paid or switched while a win is on its way`, await page.evaluate(() => !window.__TAIWAN__.game.playing) && await page.getByTestId('tw-next').isDisabled());
  await page.evaluate(() => window.__TAIWAN__.setStick(0, 0));
  await adv(1.5);
  check(`${name} a prize in the chute opens the win card`, await page.getByTestId('tw-win').isVisible(), await text('tw-win-name'));
  await shot('win');
  await page.getByTestId('tw-win-stay').click(); await settled();
  await page.evaluate(() => { const T = window.__TAIWAN__; if (!T.game.save.credit) T.insertCoin(); T.setStick(1, 0); }); await adv(2.2); // well clear of the chute
  await page.getByTestId('tw-side').click();
  await page.evaluate(() => { const T = window.__TAIWAN__; T.setStick(0, 0); T.drop(); });
  check(`${name} a drop is watched from the front`, await page.getByTestId('tw-front').getAttribute('aria-pressed') === 'true');
  await adv(1);
  await page.evaluate(() => { const p = window.__TAIWAN__.physics.getPrizes().find((q) => !q.won).body; p.wakeUp(); p.velocity.setZero(); p.position.set(-0.26, 0.3, 0.22); });
  for (let i = 0; i < 20 && !await page.getByTestId('tw-win').isVisible(); i++) await adv(0.5);
  await page.getByTestId('btn-win-replay').click(); await adv(0.5);
  const at = () => page.evaluate(() => window.__TAIWAN__.player?.getProgress() ?? -1), early = await at();
  const inside = await page.evaluate(() => [...document.querySelectorAll('.replay-bar .key')].filter((e) => !e.hidden).every((e) => { const r = e.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight && r.height >= 36; }));
  await shot('replay');
  await adv(1);
  check(`${name} the win plays back`, early > 0 && await at() > early && inside && !await page.getByTestId('tw-win').isVisible(), `${early} ${await at()} ${inside}`);
  await page.getByTestId('btn-replay-exit').click();
  check(`${name} and the win card comes back after it`, await page.getByTestId('tw-win').isVisible() && !await page.getByTestId('replay-bar').isVisible());
  await page.getByTestId('tw-win-shelf').click(); await adv(0.1);
  check(`${name} the prize shelf is the 3D one`, await page.locator('#tw-stage canvas').count() === 1);
  await page.getByTestId('tw-prize-bao').click(); await adv(0.1);
  check(`${name} a prize on it can be looked at up close`, /Soup Dumpling/.test(await text('tw-stage-note')));
  await shot('shelf');
  await page.getByTestId('tw-prizes-close').click();
  await page.getByTestId('tw-win-next').click(); await settled(); await adv(0.5);
  check(`${name} the win card leads to the next machine`, await text('tw-name') === 'Bubble Tea Bar', await text('tw-name'));
  await page.evaluate(() => window.__TAIWAN__.useMachine('big')); await settled(); await adv(0.5);
  check(`${name} the machine bar says how rare it is`, await text('tw-rarity') === `${MACHINES.length}/${MACHINES.length} Ultra Rare`, await text('tw-rarity'));
  await shot('big');
  await page.evaluate(() => { const T = window.__TAIWAN__; T.insertCoin(); T.setStick(1, -0.3); }); await adv(0.6);
  await page.evaluate(() => window.__TAIWAN__.setStick(-1, 0)); await adv(0.3);
  await shot('big-swing');
  await page.evaluate(() => { const T = window.__TAIWAN__; T.setStick(0, 0); T.drop(); }); await adv(2.6);
  await shot('big-lift');
  await adv(6);
  if (await page.getByTestId('tw-win').isVisible()) { await page.getByTestId('tw-win-stay').click(); await settled(); } // that play can win too
  await page.getByTestId('tw-menu-btn').click();
  check(`${name} the shelf shows the prize`, (await text('tw-wins')) === String(await page.evaluate(() => window.__TAIWAN__.game.save.wins)) && Number(await text('tw-wins')) >= 1, await text('tw-wins'));
  await shot('menu');
  await page.getByTestId('tw-menu-close').click();
  // The list of machines
  await page.getByTestId('tw-pick').click();
  check(`${name} the machine list has them all, this one marked`, await page.locator('#tw-list .pick').count() === MACHINES.length && await page.locator('#tw-list [aria-current="true"]').count() === 1);
  await shot('machines');
  await page.getByTestId('tw-pick-seal').click(); await settled();
  check(`${name} picking one goes to it`, (await text('tw-name')) === 'Seal Bay' && !await page.getByTestId('tw-machines').isVisible(), await text('tw-name'));
  await page.getByTestId('tw-pick').click(); await page.getByTestId('tw-pick-big').click(); await settled();
  // A prize that rolls in late, while the next play is being aimed, waits for that play to end
  await page.evaluate(() => {
    const T = window.__TAIWAN__;
    T.setStick(1, 0); T.setStick(0, 0);
    const p = T.physics.getPrizes()[0].body; p.wakeUp(); p.velocity.setZero(); p.position.set(-0.26, 0.3, 0.22);
  });
  await adv(2.5);
  check(`${name} a late win does not interrupt or lock a paid play`, await page.evaluate(() => window.__TAIWAN__.game.save.wins >= 2 && window.__TAIWAN__.game.playing) && await page.getByTestId('tw-drop').isEnabled() && !await page.getByTestId('tw-win').isVisible());
  await page.evaluate(() => window.__TAIWAN__.drop()); await adv(9);
  check(`${name} and its card comes after that play`, await page.getByTestId('tw-win').isVisible());
  await page.getByTestId('tw-win-stay').click(); await settled();
  if (name === 'desktop') {
    await page.keyboard.press('KeyC'); await page.keyboard.down('ArrowRight'); await adv(0.5); await page.keyboard.up('ArrowRight'); await adv(0.1);
    await page.keyboard.press('Space'); await adv(0.2);
    check(`${name} keyboard: arrows aim, space drops`, await page.evaluate(() => window.__TAIWAN__.physics.isBusy()));
  } else {
    await page.evaluate(() => window.__TAIWAN__.setStick(1, 0)); await page.evaluate(() => window.__TAIWAN__.setStick(0, 0));
    await adv(30.2);
    check(`${name} the claw drops by itself after 30 seconds`, await page.evaluate(() => window.__TAIWAN__.physics.isBusy()));
  }
  check(`${name} no errors`, problems.length === 0, problems.slice(0, 3).join(' | '));
  await context.close();
}

const names = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(SIZES);
await fs.mkdir(SHOTS, { recursive: true });
const { server, url } = await startStaticServer();
const browser = await launchBrowser();
try { for (const n of names) await run(n, url, browser); } finally { await browser.close(); server.close(); }
if (checks.includes(false)) process.exit(1);
