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
import { createUI } from '../src/ui.js';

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

  reg('btn-camera-toggle', 'button');
  reg('camera-view-label', 'span');
  reg('btn-inspect-wide', 'button', { attrs: { 'data-inspect': 'wide' } });
  reg('btn-inspect-prizes', 'button', { attrs: { 'data-inspect': 'prizes' } });
  reg('btn-inspect-claw', 'button', { attrs: { 'data-inspect': 'claw' } });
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
  reg('btn-win-play-again', 'button');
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

  assert.match(html, /<title>UFO CATCHER DX — 3D Japanese Claw Machine<\/title>/);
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
    'btn-camera-toggle',
    'btn-inspect-wide',
    'btn-inspect-prizes',
    'btn-inspect-claw',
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
  assert.match(html, /id="status-pill"[^>]*>READY · HOLD ① \(D\/→\)</);
  assert.match(html, /id="slider-grip"[^>]*min="0\.02"/);
  assert.match(html, /id="slider-friction"[^>]*max="1\.50"/);
});

test('style.css exists and defines clean Japanese hardware palette, layout, and state styles', () => {
  const cssPath = path.join(ROOT_DIR, 'style.css');
  assert.ok(fs.existsSync(cssPath), 'style.css must exist');
  const css = fs.readFileSync(cssPath, 'utf8');

  assert.match(css, /#dc2626/i, 'Should use Sanwa vermilion red for Button 1');
  assert.match(css, /#0284c7/i, 'Should use arcade cobalt blue for Button 2');
  assert.doesNotMatch(css, /#ff3b9a/i, 'Should remove vibe-coded neon magenta from UI');
  assert.doesNotMatch(css, /#00e5ff/i, 'Should remove vibe-coded neon cyan from UI');
  assert.match(css, /tabular-nums/);
  assert.match(css, /#game-canvas/);
  assert.match(css, /#operator-drawer\.closed/);
  assert.match(css, /\.operator-telemetry/);
  assert.match(css, /\.trophy-emblem svg/);
});

test('createUI updates machine state, button readiness/locks, and camera label across all states', () => {
  const doc = createMockDocument();
  const ui = createUI({}, { document: doc });

  const statusPill = doc.getElementById('status-pill');
  const btn1 = doc.getElementById('btn-move-x');
  const btn2 = doc.getElementById('btn-move-z');
  const camLabel = doc.getElementById('camera-view-label');

  ui.updateMachineState(STATES.IDLE, CAMERA_VIEWS.FRONT);
  assert.match(statusPill.textContent, /READY/i);
  assert.equal(btn1.disabled, false);
  assert.ok(btn1.classList.contains('is-ready'));
  assert.equal(btn2.disabled, true);
  assert.ok(btn2.classList.contains('is-locked'));
  assert.equal(camLabel.textContent, 'FRONT VIEW');

  ui.updateMachineState(STATES.MOVING_X, CAMERA_VIEWS.SIDE);
  assert.equal(btn1.disabled, false);
  assert.ok(btn1.classList.contains('is-active'));
  assert.equal(btn2.disabled, true);
  assert.equal(camLabel.textContent, 'SIDE VIEW');

  ui.updateMachineState(STATES.WAIT_Z, CAMERA_VIEWS.FRONT);
  assert.match(statusPill.textContent, /LOCKED X/i);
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
  assert.match(statusPill.textContent, /DROPPING/i);
  assert.equal(btn1.disabled, true);
  assert.equal(btn2.disabled, false);
  assert.ok(btn2.classList.contains('is-ready'));
  assert.ok(btn2.classList.contains('is-early-stop'));
  assert.match(doc.getElementById('btn-move-z-title').textContent, /STOP/i);

  for (const [state, expected] of [
    [STATES.GRABBING, 'GRABBING!'],
    [STATES.LIFTING, 'LIFTING!'],
    [STATES.RETURNING, 'RETURNING'],
    [STATES.RELEASING, 'RELEASING'],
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
  assert.equal(doc.getElementById('trophy-progress').textContent, `2 / ${PRIZE_CATALOG.length} Collected`);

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
    dropDepth: TUNING_PRESETS.brutal.dropDepth,
  });
  assert.equal(Number(doc.getElementById('slider-grip').value), TUNING_PRESETS.brutal.gripStrength);

  // updateTuning syncs sliders & labels
  ui.updateTuning({ gripStrength: 0.75, clawFriction: 0.80, dropDepth: 0.65 });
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

  // updateTelemetry formats active Namco voltage gripPhase when supplied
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

test('createUI wires pre-play observation inspect modes (wide/prizes/claw) and zoom buttons', () => {
  const doc = createMockDocument();
  const inspectCalls = [];
  const zoomCalls = [];
  const ui = createUI({
    onInspectModeChange: (m) => inspectCalls.push(m),
    onZoomStep: (d) => zoomCalls.push(d),
  }, { document: doc });

  doc.getElementById('btn-inspect-prizes').dispatchEvent({ type: 'click' });
  doc.getElementById('btn-inspect-claw').dispatchEvent({ type: 'click' });
  doc.getElementById('btn-inspect-wide').dispatchEvent({ type: 'click' });
  assert.deepEqual(inspectCalls, ['prizes', 'claw', 'wide']);

  ui.updateInspectMode('claw');
  assert.ok(doc.getElementById('btn-inspect-claw').classList.contains('is-active'));
  assert.ok(!doc.getElementById('btn-inspect-wide').classList.contains('is-active'));

  doc.getElementById('btn-zoom-in').dispatchEvent({ type: 'click' });
  doc.getElementById('btn-zoom-out').dispatchEvent({ type: 'click' });
  assert.deepEqual(zoomCalls, [1, -1]);
});

test('createUI handles mute state, win banner auto-dismiss/click dismiss, and toasts', async () => {
  const doc = createMockDocument();
  const calls = [];
  const ui = createUI({
    onToggleMute: () => calls.push('mute'),
    onToggleCamera: () => calls.push('camera'),
    onInsertCoin: () => calls.push('coin'),
    onStaffReset: () => calls.push('reset'),
  }, { document: doc, winBannerDurationMs: 40, toastDurationMs: 40 });

  doc.getElementById('btn-mute').dispatchEvent({ type: 'click' });
  doc.getElementById('btn-camera-toggle').dispatchEvent({ type: 'click' });
  doc.getElementById('btn-insert-coin').dispatchEvent({ type: 'click' });
  doc.getElementById('btn-staff-reset').dispatchEvent({ type: 'click' });
  assert.deepEqual(calls, ['mute', 'camera', 'coin', 'reset']);

  ui.setMuted(true);
  assert.equal(doc.getElementById('btn-mute').textContent, '🔇');
  assert.equal(doc.getElementById('btn-mute').getAttribute('aria-pressed'), 'true');
  ui.setMuted(false);
  assert.equal(doc.getElementById('btn-mute').textContent, '🔊');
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
  assert.match(html, /★ PRIZE GET!! ★/);
  assert.match(html, /景品獲得おめでとう!!/);
  for (const id of [
    'win-banner-status',
    'win-banner-progress-fill',
    'win-banner-progress-text',
    'btn-win-play-again',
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
  assert.match(css, /conic-gradient/);
  assert.match(css, /#win-banner-emblem\s+svg|win-emblem\s+svg/);
  assert.match(css, /64px/);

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
  assert.match(statusBadge.textContent, /NEW/);
  assert.equal(statusBadge.getAttribute('data-status'), 'new');
  assert.equal(progressFill.style.getPropertyValue('width'), '10%');
  assert.match(progressText.textContent, /1\s*\/\s*10/);
  assert.match(progressText.textContent, /10%/);
  assert.match(progressText.textContent, /Total Wins:\s*1/);

  // Clicking PLAY AGAIN! dismisses banner cleanly
  doc.getElementById('btn-win-play-again').dispatchEvent({ type: 'click' });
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
  assert.match(progressText.textContent, /Total Wins:\s*4/);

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
