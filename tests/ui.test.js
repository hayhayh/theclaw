import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  STATES,
  CAMERA_VIEWS,
  TUNING_DEFAULTS,
  TUNING_PRESETS,
  PRIZE_CATALOG,
} from '../src/config.js';
import { MACHINES } from '../src/machines.js';
import { createUI, renderSegments, rankOf, rarityStars, RARITIES } from '../src/ui.js';
import { createEconomy } from '../src/economy.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');

function createMockClassList(initial = []) {
  const set = new Set(initial);
  return {
    add(...tokens) {
      for (const t of tokens) if (t) set.add(t);
    },
    remove(...tokens) {
      for (const t of tokens) set.delete(t);
    },
    toggle(token, force) {
      if (force === undefined) {
        if (set.has(token)) {
          set.delete(token);
          return false;
        }
        set.add(token);
        return true;
      }
      if (force) {
        set.add(token);
        return true;
      }
      set.delete(token);
      return false;
    },
    contains(token) {
      return set.has(token);
    },
    toArray() {
      return [...set];
    },
  };
}

function createMockElement(tagName = 'div', { id = '', classes = [], attrs = {}, value = '' } = {}) {
  const listeners = new Map();
  const attributes = new Map(Object.entries(attrs));
  const styleProps = {};
  const capturedPointers = new Set();

  const el = {
    tagName: tagName.toUpperCase(),
    id,
    value,
    disabled: false,
    hidden: false,
    textContent: '',
    innerHTML: '',
    children: [],
    dataset: {},
    classList: createMockClassList(classes),
    style: {
      setProperty(k, v) {
        styleProps[k] = v;
      },
      getPropertyValue(k) {
        return styleProps[k] ?? '';
      },
      ...styleProps,
    },
    appendChild(child) {
      this.children.push(child);
      return child;
    },
    replaceChildren(...nodes) {
      this.children = [...nodes];
    },
    setAttribute(name, val) {
      attributes.set(name, String(val));
      if (name.startsWith('data-')) {
        const key = name
          .slice(5)
          .replace(/-([a-z])/g, (_, c) => c.toUpperCase());
        this.dataset[key] = String(val);
      }
    },
    getAttribute(name) {
      return attributes.has(name) ? attributes.get(name) : null;
    },
    removeAttribute(name) {
      attributes.delete(name);
    },
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type).add(fn);
    },
    removeEventListener(type, fn) {
      listeners.get(type)?.delete(fn);
    },
    dispatchEvent(event) {
      const evt = {
        type: event.type,
        target: event.target ?? el,
        currentTarget: el,
        pointerId: event.pointerId ?? 1,
        button: event.button ?? 0,
        key: event.key ?? '',
        defaultPrevented: false,
        preventDefault() {
          this.defaultPrevented = true;
        },
        stopPropagation() {},
        ...event,
      };
      for (const fn of listeners.get(event.type) ?? []) {
        fn(evt);
      }
      return !evt.defaultPrevented;
    },
    setPointerCapture(pointerId) {
      capturedPointers.add(pointerId);
    },
    releasePointerCapture(pointerId) {
      capturedPointers.delete(pointerId);
    },
    hasPointerCapture(pointerId) {
      return capturedPointers.has(pointerId);
    },
    querySelectorAll() {
      return [];
    },
    querySelector() {
      return null;
    },
  };
  return el;
}

function createMockDocument() {
  const byId = new Map();
  const docListeners = new Map();

  function reg(id, tagName = 'div', opts = {}) {
    const el = createMockElement(tagName, { id, ...opts });
    byId.set(id, el);
    return el;
  }

  reg('status-pill', 'span');
  reg('hud-yen', 'span');
  reg('hud-spent', 'span');
  reg('hud-wins', 'span');
  reg('btn-insert-coin', 'button');
  reg('btn-staff-reset', 'button');
  reg('btn-trophy-shelf', 'button');
  reg('trophy-badge', 'span');
  reg('btn-mute', 'button');
  reg('btn-operator-toggle', 'button');

  reg('btn-view-front', 'button', { attrs: { 'data-view': 'FRONT' } });
  reg('btn-view-side', 'button', { attrs: { 'data-view': 'SIDE' } });
  reg('btn-zoom-reset', 'button');
  reg('btn-zoom-in', 'button');
  reg('btn-zoom-out', 'button');
  reg('btn-move-x', 'button');
  reg('btn-move-z', 'button');
  reg('btn-move-z-title', 'span');
  reg('btn-move-z-hint', 'span');

  const winBanner = reg('win-banner', 'div', { classes: ['hidden'], attrs: { 'aria-hidden': 'true' } });
  winBanner.hidden = true;
  reg('win-banner-backdrop', 'div');
  reg('win-banner-name', 'div');
  reg('win-banner-jp', 'div');
  reg('win-banner-rarity', 'span');
  reg('win-banner-emblem', 'div');
  reg('win-banner-status', 'span');
  reg('win-banner-progress-fill', 'div');
  reg('win-banner-progress-text', 'div');
  reg('btn-win-next', 'button');
  reg('btn-win-replay', 'button');
  reg('btn-win-open-shelf', 'button');

  const replayBar = reg('replay-bar', 'div', { classes: ['hidden'], attrs: { 'aria-hidden': 'true' } });
  replayBar.hidden = true;
  reg('replay-progress-fill', 'div');
  reg('btn-replay-speed', 'button');
  reg('btn-replay-restart', 'button');
  reg('btn-replay-exit', 'button');

  const toast = reg('arcade-toast', 'div', { classes: ['hidden'], attrs: { 'aria-hidden': 'true' } });
  toast.hidden = true;

  const trophyModal = reg('trophy-modal', 'div', { classes: ['hidden'], attrs: { 'aria-hidden': 'true' } });
  trophyModal.hidden = true;
  reg('btn-close-trophy', 'button');
  reg('trophy-progress', 'span');
  reg('trophy-grid', 'div');

  reg('operator-drawer', 'aside', { classes: ['closed'], attrs: { 'aria-hidden': 'true' } });
  reg('btn-close-operator', 'button');
  reg('slider-grip', 'input', { value: String(TUNING_DEFAULTS.gripStrength) });
  reg('value-grip', 'span');
  reg('slider-friction', 'input', { value: String(TUNING_DEFAULTS.clawFriction) });
  reg('value-friction', 'span');
  reg('slider-lift', 'input', { value: String(TUNING_DEFAULTS.liftGrip) });
  reg('value-lift', 'span');
  reg('slider-depth', 'input', { value: String(TUNING_DEFAULTS.dropDepth) });
  reg('value-depth', 'span');
  reg('tele-torque', 'span');
  reg('tele-angles', 'span');
  reg('tele-pos', 'span');

  const pGen = reg('preset-generous', 'button', { attrs: { 'data-preset': 'generous' } });
  const pStd = reg('preset-standard', 'button', { attrs: { 'data-preset': 'standard' } });
  const pBru = reg('preset-brutal', 'button', { attrs: { 'data-preset': 'brutal' } });

  reg('btn-prongs-2', 'button', { attrs: { 'data-prongs': '2' } });
  reg('btn-prongs-3', 'button', { attrs: { 'data-prongs': '3' } });

  const presetButtons = [pGen, pStd, pBru];

  return {
    byId,
    getElementById(id) {
      return byId.get(id) ?? null;
    },
    querySelectorAll(selector) {
      if (selector === '[data-preset]') return presetButtons;
      return [];
    },
    createElement(tag) {
      return createMockElement(tag);
    },
    addEventListener(type, fn) {
      if (!docListeners.has(type)) docListeners.set(type, new Set());
      docListeners.get(type).add(fn);
    },
    removeEventListener(type, fn) {
      docListeners.get(type)?.delete(fn);
    },
    dispatchEvent(event) {
      for (const fn of docListeners.get(event.type) ?? []) {
        fn(event);
      }
    },
  };
}

test('index.html contains required title, importmap, canvas, script, and all HUD/control IDs + data-testids', () => {
  const htmlPath = path.join(ROOT_DIR, 'index.html');
  assert.ok(fs.existsSync(htmlPath), 'index.html must exist');
  const html = fs.readFileSync(htmlPath, 'utf8');

  assert.match(html, /<title>PLUSH CATCHER DX - 3D Japanese Claw Machine<\/title>/);
  assert.match(html, /<script type="importmap">/);
  assert.match(html, /"three"\s*:\s*"https:\/\/esm\.sh\/three@0\.170\.0"/);
  assert.match(html, /"cannon-es"\s*:\s*"https:\/\/esm\.sh\/cannon-es@0\.20\.0"/);
  assert.match(html, /href="\.\/style\.css(\?v=[^"]+)?"/);
  assert.match(html, /<script type="module" src="\.\/main\.js(\?v=[^"]+)?"><\/script>/);
  assert.match(html, /id="app-version"/);
  assert.match(html, /<canvas[^>]*id="game-canvas"/);

  const requiredIds = [
    'status-pill',
    'hud-yen',
    'hud-spent',
    'hud-wins',
    'btn-insert-coin',
    'btn-staff-reset',
    'btn-trophy-shelf',
    'trophy-badge',
    'btn-mute',
    'btn-operator-toggle',
    'view-bar',
    'btn-view-front',
    'btn-view-side',
    'btn-zoom-reset',
    'side-inset',
    'btn-zoom-in',
    'btn-zoom-out',
    'btn-move-x',
    'btn-move-z',
    'win-banner',
    'arcade-toast',
    'trophy-modal',
    'btn-close-trophy',
    'operator-drawer',
    'slider-grip',
    'slider-friction',
    'slider-lift',
    'slider-depth',
    'preset-generous',
    'preset-standard',
    'preset-brutal',
    'btn-prongs-2',
    'btn-prongs-3',
    'tele-torque',
    'tele-angles',
    'tele-pos',
  ];

  for (const id of requiredIds) {
    assert.match(html, new RegExp(`id="${id}"`), `index.html missing id="${id}"`);
    assert.match(html, new RegExp(`data-testid="${id}"`), `index.html missing data-testid="${id}"`);
  }

  // Operator drawer closed by default
  assert.match(html, /id="operator-drawer"[^>]*class="[^"]*\bclosed\b/);
  assert.match(html, /id="operator-drawer"[^>]*aria-hidden="true"/);
  // Trophy modal and win banner hidden by default
  assert.match(html, /id="trophy-modal"[^>]*aria-hidden="true"/);
  assert.match(html, /id="win-banner"[^>]*aria-hidden="true"/);
  assert.match(html, /id="status-pill"[^>]*>Ready\. Hold 1</);
  assert.match(html, /id="slider-grip"[^>]*min="0\.02"/);
  assert.match(html, /id="slider-friction"[^>]*max="1\.50"/);
});

test('style.css keeps to one ink, one display tone and one machine accent', () => {
  const css = fs.readFileSync(path.join(ROOT_DIR, 'style.css'), 'utf8');
  assert.match(css, /#game-canvas/);
  assert.match(css, /#operator-drawer\.closed/);
  assert.match(css, /tabular-nums/);
  assert.match(css, /prefers-reduced-motion/);
  assert.match(css, /safe-area-inset-bottom/);

  // Raw colours live in :root. Outside it only shadow black, the scrim and one hover white are allowed.
  const rest = css.slice(css.indexOf('}', css.indexOf(':root')));
  const strays = [...rest.matchAll(/#[0-9a-f]{3,8}\b|rgba?\([^)]*\)/gi)].map((m) => m[0].toLowerCase());
  const allowed = new Set([
    '#000', 'rgba(31, 29, 27, 0.45)', '#fffdf8',
    '#d3cab9', '#a49a87', '#e6dfd1', '#6b6357', // unlit button cap
  ]);
  assert.deepEqual(strays.filter((c) => !allowed.has(c)), []);
});

// WCAG contrast between two hex colours.
function contrast(a, b) {
  const lum = (hex) => [1, 3, 5]
    .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
    .reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0);
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

test('text colours reach AA on the shell, the display and every machine accent', () => {
  const css = fs.readFileSync(path.join(ROOT_DIR, 'style.css'), 'utf8');
  const v = (name) => css.match(new RegExp(`--${name}: (#[0-9a-f]{6})`))[1];
  for (const [fg, bg] of [
    ['ink', 'shell'], ['ink-soft', 'shell'], ['ink-soft', 'shell-hi'], ['ink-soft', 'shell-lo'],
    ['display-text', 'display'], ['display-soft', 'display'],
  ]) {
    assert.ok(contrast(v(fg), v(bg)) >= 4.5, `${fg} on ${bg}: ${contrast(v(fg), v(bg)).toFixed(2)}`);
  }
  for (const machine of MACHINES) {
    assert.ok(contrast(v('ink'), machine.theme.accent) >= 4.5, machine.id);
  }
});

test('createUI updates machine state, button readiness/locks, and camera label across all states', () => {
  const doc = createMockDocument();
  const ui = createUI({}, { document: doc });

  const statusPill = doc.getElementById('status-pill');
  const btn1 = doc.getElementById('btn-move-x');
  const btn2 = doc.getElementById('btn-move-z');
  const front = doc.getElementById('btn-view-front');
  const side = doc.getElementById('btn-view-side');
  const lit = () => [front, side].map((b) => b.getAttribute('aria-pressed'));

  ui.updateMachineState(STATES.IDLE, CAMERA_VIEWS.FRONT);
  assert.match(statusPill.textContent, /READY/i);
  assert.equal(btn1.disabled, false);
  assert.ok(btn1.classList.contains('is-ready'));
  assert.equal(btn2.disabled, true);
  assert.ok(btn2.classList.contains('is-locked'));
  assert.deepEqual(lit(), ['true', 'false']);

  ui.updateMachineState(STATES.MOVING_X, CAMERA_VIEWS.SIDE);
  assert.equal(btn1.disabled, false);
  assert.ok(btn1.classList.contains('is-active'));
  assert.equal(btn2.disabled, true);
  assert.deepEqual(lit(), ['false', 'true']);
  assert.ok(side.classList.contains('is-selected'));

  ui.updateMachineState(STATES.WAIT_Z, CAMERA_VIEWS.FRONT);
  assert.match(statusPill.textContent, /hold 2/i);
  assert.equal(btn1.disabled, true);
  assert.ok(btn1.classList.contains('is-locked'));
  assert.equal(btn2.disabled, false);
  assert.ok(btn2.classList.contains('is-ready'));

  ui.updateMachineState(STATES.MOVING_Z, CAMERA_VIEWS.FRONT);
  assert.equal(btn1.disabled, true);
  assert.equal(btn2.disabled, false);
  assert.ok(btn2.classList.contains('is-active'));

  // DROPPING allows Button 2 early-grab stop (kakou teishi)!
  ui.updateMachineState(STATES.DROPPING, CAMERA_VIEWS.FRONT);
  assert.match(statusPill.textContent, /press 2/i);
  assert.equal(btn1.disabled, true);
  assert.equal(btn2.disabled, false);
  assert.ok(btn2.classList.contains('is-ready'));
  assert.ok(btn2.classList.contains('is-early-stop'));
  assert.match(doc.getElementById('btn-move-z-title').textContent, /STOP/i);

  for (const [state, expected] of [
    [STATES.GRABBING, 'Grabbing'],
    [STATES.LIFTING, 'Lifting'],
    [STATES.RETURNING, 'Returning'],
    [STATES.RELEASING, 'Releasing'],
  ]) {
    ui.updateMachineState(state, CAMERA_VIEWS.FRONT);
    assert.equal(statusPill.textContent, expected);
    assert.equal(btn1.disabled, true);
    assert.equal(btn2.disabled, true);
    assert.ok(!btn2.classList.contains('is-early-stop'));
  }
});

test('createUI handles pointerdown/pointerup/pointercancel/pointerleave with pointer capture cleanly', () => {
  const doc = createMockDocument();
  const events = [];
  createUI({
    onButton1Down: () => events.push('1down'),
    onButton1Up: () => events.push('1up'),
    onButton2Down: () => events.push('2down'),
    onButton2Up: () => events.push('2up'),
  }, { document: doc });

  const btn1 = doc.getElementById('btn-move-x');
  const btn2 = doc.getElementById('btn-move-z');

  // Press & capture -> pointerleave while captured must NOT release -> pointerup releases once
  btn1.dispatchEvent({ type: 'pointerdown', pointerId: 7, button: 0 });
  assert.ok(btn1.hasPointerCapture(7));
  assert.ok(btn1.classList.contains('is-held'));
  btn1.dispatchEvent({ type: 'pointerleave', pointerId: 7 });
  assert.deepEqual(events, ['1down']);

  btn1.dispatchEvent({ type: 'pointerup', pointerId: 7 });
  assert.ok(!btn1.classList.contains('is-held'));
  assert.deepEqual(events, ['1down', '1up']);

  // Duplicate pointerup should not double-fire
  btn1.dispatchEvent({ type: 'pointerup', pointerId: 7 });
  assert.deepEqual(events, ['1down', '1up']);

  // Button 2 pointercancel releases cleanly
  btn2.dispatchEvent({ type: 'pointerdown', pointerId: 9, button: 0 });
  btn2.dispatchEvent({ type: 'pointercancel', pointerId: 9 });
  assert.deepEqual(events, ['1down', '1up', '2down', '2up']);

  // If pointer capture was not active, pointerleave releases to prevent stuck hold
  btn1.setPointerCapture = () => {
    throw new Error('unsupported');
  };
  btn1.dispatchEvent({ type: 'pointerdown', pointerId: 11, button: 0 });
  btn1.dispatchEvent({ type: 'pointerleave', pointerId: 11 });
  assert.deepEqual(events, ['1down', '1up', '2down', '2up', '1down', '1up']);
});

test('createUI updates economy readouts, trophy badge, and trophy shelf modal cards', () => {
  const doc = createMockDocument();
  const ui = createUI({}, { document: doc });

  const shelf = PRIZE_CATALOG.map((item, idx) => ({
    ...item,
    count: idx === 0 ? 2 : idx === 1 ? 1 : 0,
    won: idx < 2,
    lastWonAt: idx < 2 ? 1700000000000 : null,
  }));

  ui.updateEconomy({ yen: 1400, totalSpent: 300, totalWins: 3 }, shelf);

  assert.equal(doc.getElementById('hud-yen').textContent, '¥1,400');
  assert.equal(doc.getElementById('hud-spent').textContent, '¥300');
  assert.equal(doc.getElementById('hud-wins').textContent, '3');
  assert.equal(doc.getElementById('trophy-badge').textContent, `2/${PRIZE_CATALOG.length}`);
  assert.equal(doc.getElementById('trophy-progress').textContent, `2 / ${PRIZE_CATALOG.length} collected`);

  const grid = doc.getElementById('trophy-grid');
  assert.equal(grid.children.length, PRIZE_CATALOG.length);
  assert.ok(grid.children[0].classList.contains('is-won'));
  assert.ok(grid.children[2].classList.contains('is-locked'));

  // Trophy cards render crisp inline SVG icons per prize type
  const wonEmblem = grid.children[0].children[0];
  const lockedEmblem = grid.children[2].children[0];
  assert.match(wonEmblem.innerHTML, /<svg\b/);
  assert.match(lockedEmblem.innerHTML, /<svg\b/);

  // Open & close modal
  const modal = doc.getElementById('trophy-modal');
  assert.equal(modal.getAttribute('aria-hidden'), 'true');
  doc.getElementById('btn-trophy-shelf').dispatchEvent({ type: 'click' });
  assert.equal(modal.getAttribute('aria-hidden'), 'false');
  assert.equal(modal.hidden, false);
  doc.getElementById('btn-close-trophy').dispatchEvent({ type: 'click' });
  assert.equal(modal.getAttribute('aria-hidden'), 'true');
  assert.equal(modal.hidden, true);
});

test('createUI manages operator drawer, tuning sliders, and presets', () => {
  const doc = createMockDocument();
  const tuningCalls = [];
  const ui = createUI({
    onTuningChange: (t) => tuningCalls.push(t),
  }, { document: doc });

  const drawer = doc.getElementById('operator-drawer');
  assert.equal(ui.isOperatorOpen(), false);
  assert.ok(drawer.classList.contains('closed'));

  doc.getElementById('btn-operator-toggle').dispatchEvent({ type: 'click' });
  assert.equal(ui.isOperatorOpen(), true);
  assert.ok(!drawer.classList.contains('closed'));
  assert.equal(drawer.getAttribute('aria-hidden'), 'false');

  // Slider input
  const gripSlider = doc.getElementById('slider-grip');
  gripSlider.value = '0.91';
  gripSlider.dispatchEvent({ type: 'input' });
  assert.equal(doc.getElementById('value-grip').textContent, '0.91');
  assert.equal(tuningCalls.at(-1).gripStrength, 0.91);

  // Preset click
  doc.getElementById('preset-brutal').dispatchEvent({ type: 'click' });
  assert.deepEqual(tuningCalls.at(-1), {
    gripStrength: TUNING_PRESETS.brutal.gripStrength,
    clawFriction: TUNING_PRESETS.brutal.clawFriction,
    liftGrip: TUNING_PRESETS.brutal.liftGrip,
    dropDepth: TUNING_PRESETS.brutal.dropDepth,
  });
  assert.equal(Number(doc.getElementById('slider-grip').value), TUNING_PRESETS.brutal.gripStrength);

  // updateTuning syncs sliders & labels
  ui.updateTuning({ gripStrength: 0.75, clawFriction: 0.80, liftGrip: 3.4, dropDepth: 0.65 });
  assert.equal(doc.getElementById('value-lift').textContent, '3.4');
  assert.equal(doc.getElementById('value-grip').textContent, '0.75');
  assert.equal(doc.getElementById('value-friction').textContent, '0.80');
  assert.equal(doc.getElementById('value-depth').textContent, '0.65');

  // updateTelemetry safely formats torque, prong angles (rad -> deg), and claw position
  ui.updateTelemetry({
    torqueNm: 1.423,
    prongAngles: { left: (31 * Math.PI) / 180, right: (31 * Math.PI) / 180 },
    clawPos: { x: -0.8, y: 1.58, z: 0.56 },
  });
  assert.equal(doc.getElementById('tele-torque').textContent, '1.42 N·m');
  assert.equal(doc.getElementById('tele-angles').textContent, '31° / 31°');
  assert.equal(doc.getElementById('tele-pos').textContent, '-0.80, 1.58, 0.56');

  // updateTelemetry formats the voltage gripPhase when supplied
  ui.updateTelemetry({
    torqueNm: 0.78,
    gripPhase: 'LOOSENED',
  });
  assert.equal(doc.getElementById('tele-torque').textContent, '0.78 N·m · LOOSENED');

  ui.updateTelemetry({
    torqueNm: 1.64,
    gripPhase: 'GRAB',
  });
  assert.equal(doc.getElementById('tele-torque').textContent, '1.64 N·m · GRAB');

  // 3-prong telemetry formatting
  ui.updateTelemetry({
    prongAngles: { angles: [(35 * Math.PI) / 180, (36 * Math.PI) / 180, (34 * Math.PI) / 180] },
  });
  assert.equal(doc.getElementById('tele-angles').textContent, '35° / 36° / 34°');

  // Prong selector buttons (2-Prong / 3-Prong)
  const prongCalls = [];
  const ui2 = createUI({ onProngCountChange: (n) => prongCalls.push(n) }, { document: doc });
  doc.getElementById('btn-prongs-3').dispatchEvent({ type: 'click' });
  assert.deepEqual(prongCalls, [3]);
  assert.ok(doc.getElementById('btn-prongs-3').classList.contains('is-active'));
  assert.ok(!doc.getElementById('btn-prongs-2').classList.contains('is-active'));
  ui2.updateProngCount(2);
  assert.ok(doc.getElementById('btn-prongs-2').classList.contains('is-active'));
  assert.ok(!doc.getElementById('btn-prongs-3').classList.contains('is-active'));
});

test('createUI wires the view switch and the zoom keys', () => {
  const doc = createMockDocument();
  const views = [];
  const zoomCalls = [];
  const ui = createUI({
    onSelectView: (v) => views.push(v),
    onZoomStep: (d) => zoomCalls.push(d),
    onZoomReset: () => zoomCalls.push('reset'),
  }, { document: doc });
  const key = (id) => doc.getElementById(id);

  // at 1x there is nothing to zoom out of
  assert.equal(key('btn-zoom-out').disabled, true);
  assert.equal(key('btn-zoom-reset').textContent, '1×');

  key('btn-view-side').dispatchEvent({ type: 'click' });
  key('btn-view-front').dispatchEvent({ type: 'click' });
  assert.deepEqual(views, ['SIDE', 'FRONT']);

  key('btn-zoom-in').dispatchEvent({ type: 'click' });
  ui.updateZoom(1.8225);
  assert.equal(key('btn-zoom-reset').textContent, '1.8×');
  assert.ok(key('btn-zoom-reset').classList.contains('is-selected'));
  key('btn-zoom-out').dispatchEvent({ type: 'click' });
  key('btn-zoom-reset').dispatchEvent({ type: 'click' });
  assert.deepEqual(zoomCalls, [1, -1, 'reset']);
  ui.updateZoom(2.4);
  assert.equal(key('btn-zoom-in').disabled, true);
});

test('createUI handles mute state, win banner auto-dismiss/click dismiss, and toasts', async () => {
  const doc = createMockDocument();
  const calls = [];
  const ui = createUI({
    onToggleMute: () => calls.push('mute'),
    onSelectView: () => calls.push('camera'),
    onInsertCoin: () => calls.push('coin'),
    onStaffReset: () => calls.push('reset'),
  }, { document: doc, winBannerDurationMs: 40, toastDurationMs: 40 });

  doc.getElementById('btn-mute').dispatchEvent({ type: 'click' });
  doc.getElementById('btn-view-side').dispatchEvent({ type: 'click' });
  doc.getElementById('btn-insert-coin').dispatchEvent({ type: 'click' });
  doc.getElementById('btn-staff-reset').dispatchEvent({ type: 'click' });
  assert.deepEqual(calls, ['mute', 'camera', 'coin', 'reset']);

  ui.setMuted(true);
  assert.equal(doc.getElementById('btn-mute').textContent, 'Sound: Off');
  assert.equal(doc.getElementById('btn-mute').getAttribute('aria-pressed'), 'true');
  ui.setMuted(false);
  assert.equal(doc.getElementById('btn-mute').textContent, 'Sound: On');
  assert.equal(doc.getElementById('btn-mute').getAttribute('aria-pressed'), 'false');

  // Win banner shows prize and auto-dismisses
  const banner = doc.getElementById('win-banner');
  ui.showWinBanner(PRIZE_CATALOG[0]);
  assert.equal(banner.hidden, false);
  assert.equal(doc.getElementById('win-banner-name').textContent, PRIZE_CATALOG[0].name);
  assert.equal(doc.getElementById('win-banner-jp').textContent, PRIZE_CATALOG[0].jpName);
  assert.equal(doc.getElementById('win-banner-rarity').textContent, PRIZE_CATALOG[0].rarity);

  await new Promise((r) => setTimeout(r, 60));
  assert.equal(banner.hidden, true);

  // Win banner click dismisses early
  ui.showWinBanner(PRIZE_CATALOG[1]);
  assert.equal(banner.hidden, false);
  banner.dispatchEvent({ type: 'click' });
  assert.equal(banner.hidden, true);

  // Toast shows variant & auto-hides
  const toast = doc.getElementById('arcade-toast');
  ui.showToast('INSERT COIN!', 'warn');
  assert.equal(toast.hidden, false);
  assert.equal(toast.textContent, 'INSERT COIN!');
  assert.equal(toast.getAttribute('data-variant'), 'warn');

  await new Promise((r) => setTimeout(r, 60));
  assert.equal(toast.hidden, true);
});

test('win banner showcase renders SVG emblem, NEW/duplicate status, progress bar, and action buttons', () => {
  const html = fs.readFileSync(path.join(ROOT_DIR, 'index.html'), 'utf8');
  assert.match(html, /Prize get/);
  assert.match(html, /景品獲得/);
  assert.doesNotMatch(html, /[★✦✨]|\p{Emoji_Presentation}/u, 'no star or emoji decoration');
  for (const id of [
    'win-banner-status',
    'win-banner-progress-fill',
    'win-banner-progress-text',
    'btn-win-next',
    'btn-win-replay',
    'btn-win-open-shelf',
    'replay-bar',
    'btn-replay-speed',
    'btn-replay-restart',
    'btn-replay-exit',
  ]) {
    assert.match(html, new RegExp(`id="${id}"`), `index.html missing id="${id}"`);
  }

  const css = fs.readFileSync(path.join(ROOT_DIR, 'style.css'), 'utf8');
  assert.match(css, /\.win-emblem\s+svg/);
  assert.match(css, /\.win-3d-canvas/);

  const doc = createMockDocument();
  const ui = createUI({}, { document: doc, winBannerDurationMs: 6500 });

  const banner = doc.getElementById('win-banner');
  const trophyModal = doc.getElementById('trophy-modal');
  const statusBadge = doc.getElementById('win-banner-status');
  const progressFill = doc.getElementById('win-banner-progress-fill');
  const progressText = doc.getElementById('win-banner-progress-text');
  const emblem = doc.getElementById('win-banner-emblem');

  ui.showWinBanner(PRIZE_CATALOG[0], {
    isNew: true,
    count: 1,
    collectedCount: 1,
    totalCatalog: 10,
    totalWins: 1,
  });

  assert.equal(banner.hidden, false);
  assert.equal(banner.getAttribute('data-rarity'), PRIZE_CATALOG[0].rarity);
  assert.match(emblem.innerHTML, /<svg\b/);
  assert.match(statusBadge.textContent, /new/i);
  assert.equal(statusBadge.getAttribute('data-status'), 'new');
  assert.equal(progressFill.style.getPropertyValue('width'), '10%');
  assert.match(progressText.textContent, /1\s*\/\s*10/);

  // Next machine dismisses the banner cleanly
  doc.getElementById('btn-win-next').dispatchEvent({ type: 'click' });
  assert.equal(banner.hidden, true);
  assert.equal(banner.getAttribute('aria-hidden'), 'true');

  // Duplicate prize shows ×2 IN COLLECTION! and VIEW TROPHY SHELF opens Trophy Shelf
  const ultraRare = PRIZE_CATALOG.find((p) => p.rarity === 'Ultra Rare') ?? PRIZE_CATALOG[0];
  ui.showWinBanner(ultraRare, {
    isNew: false,
    count: 2,
    collectedCount: 3,
    totalCatalog: 10,
    totalWins: 4,
  });

  assert.equal(banner.hidden, false);
  assert.equal(banner.getAttribute('data-rarity'), ultraRare.rarity);
  assert.match(statusBadge.textContent, /×2/);
  assert.equal(progressFill.style.getPropertyValue('width'), '30%');
  assert.match(progressText.textContent, /3\s*\/\s*10/);

  doc.getElementById('btn-win-open-shelf').dispatchEvent({ type: 'click' });
  assert.equal(banner.hidden, true);
  assert.equal(trophyModal.hidden, false);
  assert.equal(trophyModal.getAttribute('aria-hidden'), 'false');
});

test('createUI wires Win Replay button and floating replay playback bar', () => {
  const doc = createMockDocument();
  const events = [];
  const ui = createUI({
    onWatchReplay: () => events.push('watch'),
    onReplayToggleSpeed: () => events.push('speed'),
    onReplayRestart: () => events.push('restart'),
    onReplayExit: () => events.push('exit'),
  }, { document: doc });

  ui.showWinBanner(PRIZE_CATALOG[0], { hasReplay: true });
  assert.equal(doc.getElementById('btn-win-replay').hidden, false);
  doc.getElementById('btn-win-replay').dispatchEvent({ type: 'click' });
  assert.deepEqual(events, ['watch']);

  ui.setReplayBarState({ active: true, progress: 0.45, speed: 0.65 });
  assert.equal(doc.getElementById('replay-bar').hidden, false);
  assert.match(doc.getElementById('btn-replay-speed').textContent, /0\.65×|0\.6×|Slow/i);

  doc.getElementById('btn-replay-speed').dispatchEvent({ type: 'click' });
  doc.getElementById('btn-replay-restart').dispatchEvent({ type: 'click' });
  doc.getElementById('btn-replay-exit').dispatchEvent({ type: 'click' });
  assert.deepEqual(events, ['watch', 'speed', 'restart', 'exit']);
});

// Adds the v2 elements to the basic mock.
function createV2Document() {
  const doc = createMockDocument();
  const add = (id, tag = 'button', hidden = false) => {
    const el = createMockElement(tag, { id });
    el.hidden = hidden;
    el.focus = () => {
      doc.activeElement = el;
    };
    doc.byId.set(id, el);
    return el;
  };
  for (const id of [
    'btn-menu', 'btn-close-menu', 'btn-machine-prev', 'btn-machine-next', 'btn-machine-name',
    'btn-close-machines', 'btn-payout-arcade', 'btn-payout-skill',
  ]) add(id);
  for (const id of ['machine-name', 'machine-jp', 'machine-list', 'payout-status', 'btn-move-x-hint', 'side-inset-window']) {
    add(id, 'div');
  }
  for (const id of ['menu-sheet', 'machine-sheet', 'machine-picker', 'side-inset']) add(id, 'div', true);
  doc.body = createMockElement('body');
  doc.byId.get('side-inset-window').getBoundingClientRect = () => ({ left: 10, top: 20, width: 160, height: 100 });
  return doc;
}

const click = (doc, id) => doc.getElementById(id).dispatchEvent({ type: 'click' });

test('index.html has the v2 elements and no old branding', () => {
  const html = fs.readFileSync(path.join(ROOT_DIR, 'index.html'), 'utf8');
  for (const id of [
    'btn-menu', 'menu-sheet', 'btn-close-menu', 'machine-picker', 'btn-machine-prev', 'btn-machine-name',
    'btn-machine-next', 'machine-sheet', 'machine-list', 'btn-close-machines', 'side-inset',
    'btn-payout-arcade', 'btn-payout-skill', 'payout-status',
  ]) {
    assert.match(html, new RegExp(`id="${id}"`), `index.html missing id="${id}"`);
  }
  assert.match(html, /Hold power \(after lift\)/);
  assert.match(html, /v2\.0/);
  assert.doesNotMatch(html, /UFO CATCHER|SEGA|Namco/i);
});

test('Next machine on the win card moves on, waiting for the claw if it must', () => {
  const doc = createV2Document();
  const picked = [];
  const ui = createUI({ onMachineSelect: (id) => picked.push(id) }, { document: doc });
  ui.updateMachines([{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }], 'b');
  ui.showWinBanner(PRIZE_CATALOG[0]);
  click(doc, 'btn-win-next');
  assert.equal(doc.getElementById('win-banner').hidden, true);
  assert.deepEqual(picked, ['a'], 'the last machine leads back to the first');

  ui.setMachineSwitchEnabled(false);
  ui.showWinBanner(PRIZE_CATALOG[0]);
  click(doc, 'btn-win-next');
  assert.equal(picked.length, 1);
  ui.setMachineSwitchEnabled(true);
  ui.setMachineSwitchEnabled(true);
  assert.equal(picked.length, 2, 'moves on once');
});

test('machine picker steps, lists, and is disabled during a turn', () => {
  const doc = createV2Document();
  const picked = [];
  const ui = createUI({ onMachineSelect: (id) => picked.push(id) }, { document: doc });
  const machines = [
    { id: 'a', name: 'A', jpName: 'あ' },
    { id: 'b', name: 'B', jpName: 'び' },
    { id: 'c', name: 'C', jpName: 'し' },
  ];
  ui.updateMachines(machines, 'a');
  assert.equal(doc.getElementById('machine-picker').hidden, false);
  assert.equal(doc.getElementById('machine-name').textContent, 'A');
  assert.equal(doc.getElementById('machine-jp').textContent, 'あ');

  click(doc, 'btn-machine-prev');
  click(doc, 'btn-machine-next');
  assert.deepEqual(picked, ['c', 'b']);

  click(doc, 'btn-machine-name');
  assert.equal(doc.getElementById('machine-sheet').hidden, false);
  doc.getElementById('machine-list').children[2].dispatchEvent({ type: 'click' });
  assert.equal(doc.getElementById('machine-sheet').hidden, true);
  assert.deepEqual(picked, ['c', 'b', 'c']);

  ui.updateMachineState(STATES.MOVING_X, CAMERA_VIEWS.FRONT);
  assert.equal(doc.body.getAttribute('data-turn'), 'active');
  assert.equal(doc.getElementById('btn-machine-next').disabled, true);
  click(doc, 'btn-machine-next');
  assert.equal(picked.length, 3);

  ui.updateMachineState(STATES.IDLE, CAMERA_VIEWS.FRONT);
  assert.equal(doc.body.getAttribute('data-turn'), 'idle');
  assert.equal(doc.getElementById('btn-machine-next').disabled, false);
  ui.setMachineSwitchEnabled(false);
  assert.equal(doc.getElementById('btn-machine-next').disabled, true);
});

test('the monitor shows the other view while the second axis is judged', () => {
  const doc = createV2Document();
  doc.body = createMockElement('body');
  doc.byId.set('side-inset-label', createMockElement('span', { id: 'side-inset-label' }));
  const swaps = [];
  const ui = createUI({ onToggleCamera: () => swaps.push('swap') }, { document: doc });
  const label = doc.getElementById('side-inset-label');
  const on = [STATES.WAIT_Z, STATES.MOVING_Z, STATES.DROPPING];
  assert.equal(ui.getSideInsetRect(), null);
  for (const [view, other] of [[CAMERA_VIEWS.FRONT, 'Side view'], [CAMERA_VIEWS.SIDE, 'Front view']]) {
    for (const state of Object.values(STATES)) {
      ui.updateMachineState(state, view);
      assert.equal(ui.getSideInsetRect() !== null, on.includes(state), `${state} ${view}`);
      assert.equal(doc.getElementById('side-inset').hidden, !on.includes(state));
      assert.equal(label.textContent, other);
    }
  }
  ui.updateMachineState(STATES.WAIT_Z, CAMERA_VIEWS.FRONT);
  assert.deepEqual(ui.getSideInsetRect(), { left: 10, top: 20, width: 160, height: 100 });
  click(doc, 'side-inset');
  assert.deepEqual(swaps, ['swap']);
});

test('the view switch and zoom sit on the deck and stay usable in every state', () => {
  const html = fs.readFileSync(path.join(ROOT_DIR, 'index.html'), 'utf8');
  const deck = html.slice(html.indexOf('<footer id="control-deck"'), html.indexOf('</footer>'));
  const menu = html.slice(html.indexOf('id="menu-sheet"'), html.indexOf('id="machine-sheet"'));
  const ids = ['btn-view-front', 'btn-view-side', 'btn-zoom-out', 'btn-zoom-reset', 'btn-zoom-in'];
  for (const id of ids) {
    assert.ok(deck.includes(`id="${id}"`), `${id} is not on the deck`);
    assert.ok(!menu.includes(id));
  }
  assert.doesNotMatch(html, /btn-camera-toggle|btn-inspect-|btn-view-reset/);
  const css = fs.readFileSync(path.join(ROOT_DIR, 'style.css'), 'utf8');
  assert.doesNotMatch(css, /data-turn[^{]*\.(view-bar|view-switch|zoom-keys|view-key)/);
  assert.match(css, /\.view-bar \.key \{[^}]*height: 44px/);

  const doc = createMockDocument();
  const calls = [];
  const ui = createUI({
    onSelectView: (v) => calls.push(v),
    onZoomStep: (d) => calls.push(d),
  }, { document: doc });
  ui.updateZoom(1.35);
  for (const state of Object.values(STATES)) {
    ui.updateMachineState(state, CAMERA_VIEWS.FRONT);
    for (const id of ids) {
      assert.equal(doc.getElementById(id).disabled, false, `${id} in ${state}`);
      assert.equal(doc.getElementById(id).hidden, false);
    }
    calls.length = 0;
    click(doc, 'btn-view-side');
    click(doc, 'btn-zoom-in');
    assert.deepEqual(calls, ['SIDE', 1], state);
  }
});

test('a second finger can switch view and zoom without touching a held play button', () => {
  const doc = createMockDocument();
  const calls = [];
  const ui = createUI({
    onButton1Down: () => calls.push('1down'),
    onButton1Up: () => calls.push('1up'),
    onButton2Down: () => calls.push('2down'),
    onButton2Up: () => calls.push('2up'),
    onSelectView: (v) => calls.push(v),
    onZoomStep: (d) => calls.push(d),
  }, { document: doc });
  const el = (id) => doc.getElementById(id);
  const tap = (id) => {
    el(id).dispatchEvent({ type: 'pointerdown', pointerId: 2 });
    el(id).dispatchEvent({ type: 'pointerup', pointerId: 2 });
  };

  for (const [button, state, down, up] of [
    ['btn-move-x', STATES.MOVING_X, '1down', '1up'],
    ['btn-move-z', STATES.MOVING_Z, '2down', '2up'],
  ]) {
    ui.updateMachineState(state === STATES.MOVING_X ? STATES.IDLE : STATES.WAIT_Z, CAMERA_VIEWS.FRONT);
    calls.length = 0;
    el(button).dispatchEvent({ type: 'pointerdown', pointerId: 1 });
    ui.updateMachineState(state, CAMERA_VIEWS.FRONT);
    // no click event exists for a second finger, so pointerup alone has to work
    tap('btn-view-side');
    ui.updateMachineState(state, CAMERA_VIEWS.SIDE);
    tap('btn-zoom-in');
    assert.deepEqual(calls, [down, 'SIDE', 1]);
    assert.ok(el(button).classList.contains('is-held'));
    assert.ok(el(button).classList.contains('is-active'));
    // the click a first finger or mouse also makes does not repeat the tap
    el('btn-zoom-in').dispatchEvent({ type: 'click', detail: 1 });
    assert.equal(calls.length, 3);
    el(button).dispatchEvent({ type: 'pointerup', pointerId: 1 });
    assert.deepEqual(calls, [down, 'SIDE', 1, up]);
  }
});

test('key hints appear only with a fine pointer', () => {
  for (const [matches, idle, hint, drop] of [
    [false, 'Ready. Hold 1', 'Hold', 'Tap'],
    [true, 'Ready. Hold 1', 'Hold D / →', 'Tap W / ↑'],
  ]) {
    const doc = createV2Document();
    const ui = createUI({}, { document: doc, matchMedia: () => ({ matches }) });
    ui.updateMachineState(STATES.IDLE, CAMERA_VIEWS.FRONT);
    assert.equal(doc.getElementById('status-pill').textContent, idle);
    assert.equal(doc.getElementById('btn-move-x-hint').textContent, hint);
    ui.updateMachineState(STATES.DROPPING, CAMERA_VIEWS.FRONT);
    assert.equal(doc.getElementById('btn-move-z-hint').textContent, drop);
  }
});

test('menu sheet closes on Escape and returns focus; turn start closes it', () => {
  const doc = createV2Document();
  const ui = createUI({}, { document: doc });
  const sheet = doc.getElementById('menu-sheet');
  click(doc, 'btn-menu');
  assert.equal(sheet.hidden, false);
  assert.equal(ui.isDialogOpen(), true);
  let stopped = false;
  doc.dispatchEvent({ type: 'keydown', key: 'Escape', stopPropagation: () => { stopped = true; } });
  assert.equal(sheet.hidden, true);
  assert.equal(stopped, true);
  assert.equal(doc.activeElement, doc.getElementById('btn-menu'));

  click(doc, 'btn-menu');
  click(doc, 'btn-operator-toggle');
  assert.equal(sheet.hidden, true);
  assert.equal(ui.isOperatorOpen(), true);
  ui.updateMachineState(STATES.MOVING_X, CAMERA_VIEWS.FRONT);
  assert.equal(ui.isOperatorOpen(), false);
});

test('payout toggle, payout status and difficulty presets report to callbacks', () => {
  const doc = createV2Document();
  const modes = [];
  const levels = [];
  const ui = createUI({
    onPayoutModeChange: (m) => modes.push(m),
    onDifficultyChange: (k) => levels.push(k),
  }, { document: doc });

  click(doc, 'btn-payout-skill');
  click(doc, 'btn-payout-arcade');
  assert.deepEqual(modes, ['skill', 'arcade']);
  click(doc, 'preset-brutal');
  assert.deepEqual(levels, ['brutal']);

  const line = doc.getElementById('payout-status');
  ui.updatePayoutStatus({ mode: 'arcade', playsSinceWin: 6, ceiling: 6, boosted: true });
  assert.equal(line.textContent, 'Plays since win: 6 / 6. Payout play: full power');
  ui.updatePayoutStatus({ mode: 'skill', playsSinceWin: 2, ceiling: 7, boosted: false });
  assert.equal(line.textContent, 'Skill only. Plays since win: 2');
  assert.ok(doc.getElementById('btn-payout-skill').classList.contains('is-active'));
});

test('the current machine sets the one accent colour of the interface', () => {
  const doc = createV2Document();
  doc.documentElement = createMockElement('html');
  const ui = createUI({}, { document: doc });
  const accent = () => doc.documentElement.style.getPropertyValue('--accent');
  for (const machine of MACHINES) {
    ui.updateMachines(MACHINES, machine.id);
    assert.equal(accent(), machine.theme.accent);
    assert.match(doc.documentElement.style.getPropertyValue('--accent-lo'), /^#[0-9a-f]{6}$/);
  }
  ui.updateMachines([{ id: 'x', name: 'X' }], 'x');
  assert.match(accent(), /^#[0-9a-f]{6}$/, 'a machine without a theme falls back');
});

test('display shows credit and time; the coin key lights when a play is not covered', () => {
  const doc = createV2Document();
  for (const id of ['hud-yen-segments', 'hud-time', 'hud-time-segments']) {
    doc.byId.set(id, createMockElement('span', { id }));
  }
  const ui = createUI({}, { document: doc });
  const time = doc.getElementById('hud-time');
  const segments = doc.getElementById('hud-time-segments');
  assert.equal(time.textContent, '');
  ui.updateTimeLeft(17.2);
  assert.equal(time.textContent, '18 seconds');
  assert.equal(segments.innerHTML, renderSegments('18', { ghosts: true }));
  assert.equal(segments.classList.contains('is-low'), false);
  ui.updateTimeLeft(3);
  assert.equal(segments.classList.contains('is-low'), true);
  ui.updateTimeLeft(null);
  assert.equal(time.textContent, '');

  // 8 lights all seven segments, 1 lights two.
  assert.equal(renderSegments('8').match(/class="on"/g).length, 7);
  assert.equal(renderSegments('1').match(/class="on"/g).length, 2);

  const coin = doc.getElementById('btn-insert-coin');
  ui.updateEconomy({ yen: 0, totalSpent: 1000, totalWins: 0 });
  assert.ok(coin.classList.contains('is-lit'));
  ui.updateEconomy({ yen: 500, totalSpent: 1000, totalWins: 0 });
  assert.ok(!coin.classList.contains('is-lit'));
});

test('the area kept for the zoomed picture excludes the monitor and the view pod', () => {
  const doc = createV2Document();
  const box = (left, top, width, height) => () => ({ left, top, width, height, right: left + width, bottom: top + height });
  const add = (id) => {
    const el = createMockElement('div', { id });
    doc.byId.set(id, el);
    return el;
  };
  add('control-deck').getBoundingClientRect = box(0, 280, 667, 95);
  add('view-bar').getBoundingClientRect = box(515, 180, 152, 100);
  doc.byId.get('side-inset').getBoundingClientRect = box(6, 0, 170, 250);
  const width = globalThis.innerWidth;
  globalThis.innerWidth = 667;
  try {
    const ui = createUI({}, { document: doc });
    assert.deepEqual(ui.getSafeRect(), { left: 0, top: 0, right: 515, bottom: 280 });
    ui.updateMachineState(STATES.MOVING_Z, CAMERA_VIEWS.FRONT);
    assert.deepEqual(ui.getSafeRect(), { left: 176, top: 0, right: 515, bottom: 280 });
  } finally {
    globalThis.innerWidth = width;
  }
});

test('coin and menu keys are off during a turn, and toasts drop emoji', () => {
  const doc = createV2Document();
  const ui = createUI({}, { document: doc });
  for (const [state, off] of [[STATES.WAIT_Z, true], [STATES.IDLE, false]]) {
    ui.updateMachineState(state, CAMERA_VIEWS.FRONT);
    assert.equal(doc.getElementById('btn-insert-coin').disabled, off);
    assert.equal(doc.getElementById('btn-menu').disabled, off);
  }
  ui.showToast('\u{1F50A} Sound on');
  assert.equal(doc.getElementById('arcade-toast').textContent, 'Sound on');
});

test('a v1.10 save and damaged saves load into the shelf', () => {
  // Written by v1.10's economy.js: the key and shape are unchanged since
  const v110 = '{"yen":1300,"totalSpent":700,"totalWins":2,"collection":{"plush-bear":{"id":"plush-bear",'
    + '"name":"BIG Caramel Kuma","jpName":"","rarity":"Rare","type":"plushie","color":"#b87a4b",'
    + '"accent":"#f5e4c8","count":2,"lastWonAt":1760000000000}}}';
  const load = (raw) => {
    const writes = [];
    const economy = createEconomy({
      storage: { getItem: (k) => (k === 'ufo_catcher_dx_save_v1' ? raw : null), setItem: (k, v) => writes.push([k, v]) },
    });
    const doc = createV2Document();
    createUI({}, { document: doc }).updateEconomy(economy.getState(), economy.getTrophyShelf());
    return { economy, doc, writes };
  };

  const old = load(v110);
  assert.equal(old.economy.getState().yen, 1300);
  assert.equal(old.economy.getState().totalWins, 2);
  assert.equal(old.doc.getElementById('trophy-badge').textContent, `1/${PRIZE_CATALOG.length}`);
  old.economy.spendForPlay();
  assert.equal(JSON.parse(old.writes[0][1]).collection['plush-bear'].count, 2);

  for (const raw of [
    '', '{', 'null', '[]', '"x"', '42', v110.slice(0, 90),
    '{"yen":-5,"totalWins":"3","collection":[1]}',
    '{"yen":null,"collection":{"plush-bear":null,"gone":{"count":1}}}',
  ]) {
    const { economy, doc } = load(raw);
    assert.equal(economy.getState().yen, 1000, raw);
    assert.equal(economy.getState().totalWins, 0, raw);
    assert.equal(doc.getElementById('trophy-badge').textContent, `0/${PRIZE_CATALOG.length}`, raw);
  }
});

test('the win dialog takes focus on Next machine and ignores a key held from play', () => {
  const doc = createV2Document();
  const banner = doc.getElementById('win-banner');
  const again = doc.getElementById('btn-win-next');
  const opener = doc.getElementById('btn-move-x');
  for (const el of [again, opener]) el.focus = () => { doc.activeElement = el; };
  banner.contains = (el) => el === again;
  doc.activeElement = opener;
  const ui = createUI({}, { document: doc });
  ui.showWinBanner(PRIZE_CATALOG[0]);
  assert.equal(doc.activeElement, again);
  const press = (type, key, repeat = false) => {
    let prevented = false;
    doc.dispatchEvent({ type, key, repeat, target: again, preventDefault() { prevented = true; } });
    return prevented;
  };
  assert.equal(press('keydown', 'Enter', true), true);
  assert.equal(press('keyup', ' '), true);
  assert.equal(press('keydown', ' '), false);
  assert.equal(press('keyup', ' '), false);
  ui.hideWinBanner();
  assert.equal(doc.activeElement, opener);
});

test('each machine ranks from its prize rarity, and the ladder never gets easier', () => {
  let last = 0;
  for (const machine of MACHINES) {
    const rank = rankOf(machine);
    assert.equal(rank.stars, Math.min(...machine.catalog.map((p) => rarityStars(p.rarity))), machine.id);
    assert.equal(rank.rarity, RARITIES[rank.stars - 1]);
    assert.ok(['Easy', 'Medium', 'Hard', 'Very hard'].includes(rank.difficulty));
    assert.ok(rank.stars >= last, `${machine.id} is out of order`);
    last = rank.stars;
  }
  assert.deepEqual(rankOf({ id: 'bare' }), { rarity: 'Common', stars: 1, difficulty: 'Easy' });
});

test('rarity shows before paying: title, machine list, win dialog and shelf', () => {
  const doc = createMockDocument();
  const rankEl = createMockElement('span', { id: 'machine-rank' });
  const starsEl = createMockElement('span', { id: 'win-banner-stars' });
  const find = doc.getElementById.bind(doc);
  const extra = {
    'machine-rank': rankEl,
    'win-banner-stars': starsEl,
    'btn-machine-name': createMockElement('button'),
    'machine-list': createMockElement('div'),
  };
  doc.getElementById = (id) => extra[id] ?? find(id);
  const ui = createUI({}, { document: doc });
  const filled = (html) => (html.match(/star is-on/g) ?? []).length;
  const top = MACHINES[MACHINES.length - 1];
  const rank = rankOf(top);

  ui.updateMachines(MACHINES, top.id);
  assert.equal(filled(rankEl.innerHTML), rank.stars);
  assert.ok(rankEl.innerHTML.includes(rank.rarity) && rankEl.innerHTML.includes(rank.difficulty));
  const label = doc.getElementById('btn-machine-name').getAttribute('aria-label');
  assert.ok(label.includes(`${rank.rarity}, ${rank.stars} of 4 stars, ${rank.difficulty}`), label);

  const row = () => doc.getElementById('machine-list').children[MACHINES.length - 1];
  assert.match(row().getAttribute('aria-label'), /Not won yet/);
  ui.updateEconomy(null, [{ ...top.catalog[0], won: true, count: 2 }]);
  assert.match(row().getAttribute('aria-label'), /On your shelf \u00d72/);
  const card = doc.getElementById('trophy-grid').children[0];
  assert.equal(card.getAttribute('data-rarity'), top.catalog[0].rarity);

  ui.showWinBanner(top.catalog[0], {});
  assert.equal(filled(starsEl.innerHTML), rank.stars);
  assert.equal(doc.getElementById('win-banner-rarity').textContent, rank.rarity);
  ui.hideWinBanner?.();

  const html = fs.readFileSync(path.join(ROOT_DIR, 'index.html'), 'utf8');
  for (const id of ['ic-star', 'machine-rank', 'win-banner-stars']) assert.ok(html.includes(`id="${id}"`), id);
  assert.match(html, /Operator setting[^<]*changes the odds/);
});

test('the staff prompt shows on request and reports Move it and dismiss', () => {
  const doc = createMockDocument();
  const extra = {
    'staff-prompt': createMockElement('div', { classes: ['hidden'] }),
    'btn-staff-move': createMockElement('button'),
    'btn-staff-dismiss': createMockElement('button'),
  };
  const find = doc.getElementById.bind(doc);
  doc.getElementById = (id) => extra[id] ?? find(id);
  const calls = [];
  const ui = createUI({ onStaffMove: () => calls.push('move'), onStaffDismiss: () => calls.push('dismiss') }, { document: doc });

  ui.setStaffPrompt(true);
  assert.equal(extra['staff-prompt'].hidden, false);
  extra['btn-staff-move'].dispatchEvent({ type: 'click' });
  extra['btn-staff-dismiss'].dispatchEvent({ type: 'click' });
  assert.deepEqual(calls, ['move', 'dismiss']);
  ui.setStaffPrompt(false);
  assert.equal(extra['staff-prompt'].hidden, true);

  const html = fs.readFileSync(path.join(ROOT_DIR, 'index.html'), 'utf8');
  const picker = html.slice(html.indexOf('id="machine-picker"'), html.indexOf('id="view-bar"'));
  assert.ok(picker.includes('id="staff-prompt"') && picker.includes('Stuck? Staff can move it back.'), 'on the title plate');
});
