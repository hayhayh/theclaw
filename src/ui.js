import {
  CAMERA_VIEWS,
  STATES,
  TUNING_DEFAULTS,
  TUNING_PRESETS,
} from './config.js';

const STATUS_LABELS = Object.freeze({
  [STATES.IDLE]: 'Ready. Hold 1',
  [STATES.MOVING_X]: 'Release to stop',
  [STATES.WAIT_Z]: 'Now hold 2',
  [STATES.MOVING_Z]: 'Release to drop',
  [STATES.DROPPING]: 'Press 2 to stop',
  [STATES.GRABBING]: 'Grabbing',
  [STATES.LIFTING]: 'Lifting',
  [STATES.RETURNING]: 'Returning',
  [STATES.RELEASING]: 'Releasing',
});

const FINE_POINTER_QUERY = '(hover: hover) and (pointer: fine)';
const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';
const PLAY_PRICE = 100;
const MAX_ZOOM = 2.4;
// The other view is worth showing only while the second axis is being judged
const MONITOR_STATES = new Set([STATES.WAIT_Z, STATES.MOVING_Z, STATES.DROPPING]);
const LOW_TIME = 5;

// Prize glyphs: 28 px grid, one stroke weight. Silhouettes take --glyph-fill, faces stay as line.
const GLYPHS = Object.freeze({
  bear: `<circle cx="7.8" cy="8" r="3.4"/><circle cx="20.2" cy="8" r="3.4"/><ellipse cx="14" cy="15.5" rx="9.2" ry="8"/>
    <ellipse class="line" cx="14" cy="18.2" rx="3.4" ry="2.5"/><path class="eye" d="M10 14v.01M18 14v.01M14 17.4v.01"/>`,
  shiba: `<path d="M5.4 13 6.6 4.6l5 3.2a10 10 0 0 1 4.8 0l5-3.2L22.6 13c.6 6-3.2 10.5-8.6 10.500S4.8 19 5.4 13Z"/>
    <path class="line" d="M6 17.200c2.8-1.2 5.8-1 8 1.2 2.2-2.2 5.2-2.4 8-1.2"/><path class="eye" d="M10 13.200v.01M18 13.200v.01M14 17.400v.01"/>`,
  bunny: `<ellipse cx="10" cy="7" rx="2.5" ry="5" transform="rotate(-8 10 7)"/><ellipse cx="18" cy="7" rx="2.5" ry="5" transform="rotate(8 18 7)"/>
    <ellipse cx="14" cy="17.3" rx="8.6" ry="7"/><path class="line" d="M12.6 19.2 14 20.200l1.4-1"/><path class="eye" d="M10.3 16.600v.01M17.7 16.600v.01"/>`,
  frog: `<path d="M4.5 17c0-2.6 1-4.6 2.2-5.800a3.6 3.6 0 1 1 6.1-2.400h2.400a3.6 3.6 0 1 1 6.1 2.400c1.2 1.2 2.2 3.2 2.2 5.8 0 4.2-4.2 6.5-9.5 6.500S4.5 21.2 4.5 17Z"/>
    <path class="line" d="M9 16.800c2.8 2.4 7.2 2.4 10 0"/><path class="eye" d="M9.3 8.700v.01M18.7 8.700v.01"/>`,
  penguin: `<path d="M6.2 13.500C4.6 15 3.6 17 3.8 19.200c1.4 0 2.4-.6 3-1.400M21.8 13.500c1.6 1.5 2.6 3.5 2.4 5.7-1.4 0-2.4-.6-3-1.4"/>
    <path d="M14 4c5 0 8 3.8 8 9.500s-2.5 10-8 10-8-4.3-8-10S9 4 14 4Z"/>
    <path class="line" d="M9.2 22.300c-1-5 .8-8.3 4.8-8.300s5.8 3.3 4.8 8.3"/><path class="line" d="M12.4 10.800h3.200L14 12.500Z"/><path class="eye" d="M10.8 8.800v.01M17.2 8.800v.01"/>`,
  onigiri: `<path d="M14 4.200c2 0 3.300 1.200 4.300 3l5.900 10.300c1.500 2.700 0 5.800-3.200 5.800H7c-3.200 0-4.700-3.100-3.200-5.800L9.700 7.200c1-1.800 2.300-3 4.300-3Z"/>
    <path class="line" d="M4.200 17.800h19.600"/><path class="eye" d="M11.200 12.800v.01M16.800 12.800v.01M14 14.600v.01"/>`,
  daruma: `<path d="M14 3.800c5.800 0 10 4.500 10 10.200 0 6-4 10-10 10S4 20 4 14C4 8.300 8.200 3.800 14 3.800Z"/>
    <path class="line" d="M8 10.200c1.200-1.500 3.200-1.700 4.800-.6M20 10.200c-1.200-1.500-3.200-1.700-4.800-.6M12.400 17.200c1 .8 2.200.8 3.200 0"/><path class="eye" d="M10.600 13.200v.01M17.400 13.200v.01"/>`,
  prawn: `<path d="M19 13.600c1-1.700 2-4.300 2-7.600 2.600 1 4.400 3.600 3.600 6.400M3.600 17.600c0-3 2.400-5 5.600-5 4 0 7-.2 9.800-1.600 2 .8 3 2.200 3 4.200-2.600 5-7.600 7.400-12.800 7.400-3.200 0-5.600-2-5.600-5Z"/>
    <path class="eye" d="M8 16.600v.01M12 16.600v.01M10 18.400v.01"/>`,
  kotatsu: `<path d="M3 8h22v3.600H3zM5 11.600h18l1.600 11H3.400Z"/><ellipse class="line" cx="14" cy="18.600" rx="4.600" ry="3.800"/><path class="eye" d="M12.200 18.200v.01M15.800 18.200v.01"/>`,
  golden: `<path d="M5.5 14 6.5 5l4.7 3.300a9.5 9.5 0 0 1 5.6 0L21.5 5l1 9c.5 5.5-3.5 9.5-8.5 9.500S5 19.5 5.5 14Z"/>
    <path class="line" d="M12.2 18c.6.7 1.3.7 1.8 0 .5.7 1.2.7 1.8 0M8 16.500l-3.5-.5M8 19l-3 1M20 16.500l3.5-.5M20 19l3 1"/><path class="eye" d="M10.5 14.500v.01M17.5 14.500v.01"/>`,
  box: `<path d="M4.5 9.500h19v13h-19zM4.5 9.5 7.5 5h13l3 4.5"/><path class="line" d="M11 9.500v5l3-1.7 3 1.700v-5"/>`,
  capsule: `<circle cx="14" cy="14" r="9.5"/><path class="line" d="M4.5 14h19"/>`,
  mix: `<ellipse cx="9" cy="19" rx="5.5" ry="4.5"/><ellipse cx="19.5" cy="19" rx="5" ry="4.5"/><circle cx="10.8" cy="7.8" r="2"/><circle cx="17.2" cy="7.8" r="2"/><ellipse cx="14" cy="12" rx="5.6" ry="5"/>
    <path class="eye" d="M12 11.500v.01M16 11.500v.01"/>`,
});

function glyphKey(item) {
  if (!item) return 'mix';
  if (item.type === 'plushie') return GLYPHS[item.species] ? item.species : 'bear';
  return GLYPHS[item.type] ? item.type : 'box';
}

function renderPrizeSvg(item) {
  return `<svg class="glyph" viewBox="0 0 28 28" aria-hidden="true">${GLYPHS[glyphKey(item)]}</svg>`;
}

// The rarity ladder, read from the prize data. Stars rank the machines against each other.
export const RARITIES = Object.freeze(['Common', 'Rare', 'Super Rare', 'Ultra Rare']);
const DIFFICULTY_WORDS = Object.freeze(['Easy', 'Medium', 'Hard']);

export function rarityStars(rarity) {
  return Math.max(0, RARITIES.indexOf(rarity)) + 1;
}

export function rankOf(machine) {
  const prizes = machine?.catalog?.length ? machine.catalog : [{}];
  const stars = Math.min(...prizes.map((p) => rarityStars(p.rarity)));
  const difficulty = stars === RARITIES.length ? 'Very hard' : DIFFICULTY_WORDS[(machine?.tier ?? stars) - 1] ?? 'Hard';
  return { rarity: RARITIES[stars - 1], stars, difficulty };
}

// Filled and outlined stars, so the count reads without colour.
function renderStars(count) {
  const star = (_, i) => `<svg class="star${i < count ? ' is-on' : ''}" viewBox="0 0 24 24"><use href="#ic-star" /></svg>`;
  return `<span class="stars" aria-hidden="true">${RARITIES.map(star).join('')}</span>`;
}

function renderRank({ rarity, stars, difficulty }) {
  return `${renderStars(stars)}<span class="rank-word">${rarity}</span><span class="rank-level">${difficulty}</span>`;
}

// A small front view of one machine, painted in its own colour.
function renderCabinetSvg(machine) {
  const accent = machine.theme?.accent ?? DEFAULT_ACCENT;
  const glass = machine.theme?.backdrop ?? '#f4f0e6';
  const prize = machine.featuredPrizeId ? machine.catalog?.[0] : null;
  return `<svg class="cabinet" viewBox="0 0 64 92" aria-hidden="true">
    <rect x="5" y="4" width="54" height="84" rx="5" fill="var(--shell-hi)"/>
    <path d="M10 4h44a5 5 0 0 1 5 5v7H5V9a5 5 0 0 1 5-5Z" fill="${accent}"/>
    <rect x="9" y="16" width="46" height="42" fill="${glass}"/>
    <path class="line" d="M9 21h46M40 21v5M36 31l1-3.500h6l1 3.5"/>
    <g class="glyph" transform="translate(13 27) scale(1.1)">${GLYPHS[glyphKey(prize)]}</g>
    <rect x="5" y="58" width="54" height="8" fill="${accent}"/>
    <rect x="11" y="71" width="15" height="11" rx="1.5" fill="var(--display)"/>
    <path class="line" d="M37 62h.01M46 62h.01" stroke-width="4.5"/>
    <rect class="line" x="5" y="4" width="54" height="84" rx="5"/>
  </svg>`;
}

const DEFAULT_ACCENT = '#e28185';

function mixHex(hex, target, amount) {
  const parse = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const to = parse(target);
  return `#${parse(hex)
    .map((c, i) => Math.round(c + (to[i] - c) * amount).toString(16).padStart(2, '0'))
    .join('')}`;
}

// Seven segment readout. Bits: top, top right, bottom right, bottom, bottom left, top left, middle.
const DIGIT_BITS = Object.freeze({
  0: 0b1111110, 1: 0b0110000, 2: 0b1101101, 3: 0b1111001, 4: 0b0110011,
  5: 0b1011011, 6: 0b1011111, 7: 0b1110000, 8: 0b1111111, 9: 0b1111011, '-': 0b0000001, ' ': 0,
});
const SEGMENT_SHAPES = Object.freeze([
  'M1.6 0h8.8L8 2.8H4Z',
  'M12 1.3v8.1L10.6 10.6 9.2 9.4V3.8Z',
  'M12 20.7v-8.1L10.6 11.4 9.2 12.6v5.6Z',
  'M1.6 22h8.8L8 19.2H4Z',
  'M0 20.7v-8.1l1.4-1.2 1.4 1.2v5.6Z',
  'M0 1.3v8.1l1.4 1.2 1.4-1.2V3.8Z',
  'M3.1 9.6h5.8L10.3 11l-1.4 1.4H3.1L1.7 11Z',
]);

// ghosts: also draw the unlit segments, on a fixed grid.
export function renderSegments(text, { ghosts = false } = {}) {
  let x = 1;
  let out = '';
  for (const ch of String(text)) {
    if (ch === ',') {
      out += `<path class="on" d="M${x - 1.5} 19.4h2.8L${x - 0.6} 24.5h-1.8Z"/>`;
      x += 3.5;
    } else if (ch === '\u00a5') {
      out += `<path class="yen" d="M${x + 1} 5l4.5 6.5L${x + 10} 5M${x + 5.5} 11.5V21M${x + 1.5} 13h8M${x + 1.5} 17h8"/>`;
      x += 15;
    } else {
      const bits = DIGIT_BITS[ch] ?? 0;
      const narrow = !ghosts && ch === '1';
      out += `<g transform="translate(${narrow ? x - 9 : x} 0)">${SEGMENT_SHAPES
        .map((d, i) => {
          const on = (bits >> (6 - i)) & 1;
          return on || ghosts ? `<path class="${on ? 'on' : 'off'}" d="${d}"/>` : '';
        })
        .join('')}</g>`;
      x += narrow ? 6.5 : 15.5;
    }
  }
  const width = Math.ceil(x);
  return `<svg viewBox="0 0 ${width} 25" width="${width}" height="25">${out}</svg>`;
}

function formatYen(amount) {
  const safe = Number.isFinite(Number(amount)) ? Math.max(0, Math.round(Number(amount))) : 0;
  return `¥${safe.toLocaleString('en-US')}`;
}

function setVisible(el, visible) {
  if (!el) return;
  el.hidden = !visible;
  el.classList.toggle('hidden', !visible);
  el.setAttribute('aria-hidden', visible ? 'false' : 'true');
}

// Fires on pointerup, so a second finger works while the first one holds a play button.
// The browser only makes click events for the first finger.
function bindTap(btn, onTap) {
  if (!btn) return;
  let pointer = null;
  btn.addEventListener('pointerdown', (e) => {
    if (typeof e.button === 'number' && e.button > 0) return;
    pointer = e.pointerId ?? 1;
  });
  btn.addEventListener('pointercancel', () => {
    pointer = null;
  });
  btn.addEventListener('pointerup', (e) => {
    if (pointer === null || (e.pointerId ?? 1) !== pointer) return;
    pointer = null;
    // a finger that slid off has changed its mind
    const r = btn.getBoundingClientRect?.();
    if (r && r.width > 0 && Number.isFinite(e.clientX)
      && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)) return;
    if (!btn.disabled) onTap();
  });
  // keyboard and assistive technology: a click with no pointer behind it
  btn.addEventListener('click', (e) => {
    if (!(e?.detail > 0) && !btn.disabled) onTap();
  });
}

function applyButtonMode(btn, mode) {
  if (!btn) return;
  const isReady = mode === 'ready';
  const isActive = mode === 'active';
  const isLocked = mode === 'locked';

  // Keep button enabled during active hold so pointerup/pointercancel always fire.
  btn.disabled = isLocked;
  btn.setAttribute('aria-disabled', isLocked ? 'true' : 'false');
  btn.classList.toggle('is-ready', isReady);
  btn.classList.toggle('is-active', isActive);
  btn.classList.toggle('is-locked', isLocked);
  if (isLocked) {
    btn.classList.remove('is-held');
  }
}

/**
 * Wires press-and-hold pointer interaction with pointer capture so dragging slightly
 * off the button never leaves the control stuck.
 */
function bindHoldButton(btn, onDown, onUp) {
  if (!btn) return { clearHold: () => {} };

  let activePointerId = null;
  let captured = false;

  function releaseHold() {
    if (activePointerId === null) return;
    const pid = activePointerId;
    activePointerId = null;
    if (captured && typeof btn.releasePointerCapture === 'function') {
      try {
        if (typeof btn.hasPointerCapture !== 'function' || btn.hasPointerCapture(pid)) {
          btn.releasePointerCapture(pid);
        }
      } catch {
        // Ignore if capture was already released
      }
    }
    captured = false;
    btn.classList.remove('is-held');
    onUp?.();
  }

  btn.addEventListener('pointerdown', (e) => {
    if (btn.disabled) return;
    if (typeof e.button === 'number' && e.button > 0) return;
    e.preventDefault?.();

    if (activePointerId !== null) return;
    activePointerId = e.pointerId ?? 1;
    captured = false;

    if (typeof btn.setPointerCapture === 'function') {
      try {
        btn.setPointerCapture(activePointerId);
        captured = true;
      } catch {
        captured = false;
      }
    }

    btn.classList.add('is-held');
    onDown?.();
  });

  btn.addEventListener('pointerup', (e) => {
    if (activePointerId === null) return;
    if (e.pointerId !== undefined && e.pointerId !== activePointerId) return;
    releaseHold();
  });

  btn.addEventListener('pointercancel', () => {
    releaseHold();
  });

  btn.addEventListener('lostpointercapture', () => {
    releaseHold();
  });

  btn.addEventListener('pointerleave', (e) => {
    if (activePointerId === null) return;
    const pid = e.pointerId ?? activePointerId;
    const stillCaptured =
      captured &&
      typeof btn.hasPointerCapture === 'function' &&
      btn.hasPointerCapture(pid);
    if (!stillCaptured) {
      releaseHold();
    }
  });

  return {
    clearHold() {
      activePointerId = null;
      captured = false;
      btn.classList.remove('is-held');
    },
  };
}

/**
 * Creates the claw game HUD, controls, modals, and Operator drawer controller.
 * @param {object} [callbacks]
 * @param {object} [options]
 */
export function createUI(callbacks = {}, options = {}) {
  const doc = options.document ?? globalThis.document;
  const winBannerDurationMs = options.winBannerDurationMs ?? 12000;
  const toastDurationMs = options.toastDurationMs ?? 2400;

  const statusPill = doc.getElementById('status-pill');
  const hudYenSegments = doc.getElementById('hud-yen-segments');
  const hudTime = doc.getElementById('hud-time');
  const hudTimeSegments = doc.getElementById('hud-time-segments');
  const controlDeck = doc.getElementById('control-deck');
  const viewBar = doc.getElementById('view-bar');
  const viewButtons = ['btn-view-front', 'btn-view-side', 'btn-replay-view-front', 'btn-replay-view-side']
    .map((id) => doc.getElementById(id))
    .filter(Boolean);
  const btnZoomReset = doc.getElementById('btn-zoom-reset');
  const machineTitle = doc.getElementById('machine-title');
  const hudYen = doc.getElementById('hud-yen');
  const hudSpent = doc.getElementById('hud-spent');
  const hudWins = doc.getElementById('hud-wins');

  const btnInsertCoin = doc.getElementById('btn-insert-coin');
  const btnStaffReset = doc.getElementById('btn-staff-reset');
  const btnTrophyShelf = doc.getElementById('btn-trophy-shelf');
  const trophyBadge = doc.getElementById('trophy-badge');
  const btnMute = doc.getElementById('btn-mute');
  const btnAimMarker = doc.getElementById('btn-aim-marker');
  const btnOperatorToggle = doc.getElementById('btn-operator-toggle');

  const btnZoomIn = doc.getElementById('btn-zoom-in');
  const btnZoomOut = doc.getElementById('btn-zoom-out');
  const btnMoveX = doc.getElementById('btn-move-x');
  const btnMoveZ = doc.getElementById('btn-move-z');
  const btnMoveZTitle = doc.getElementById('btn-move-z-title');
  const btnMoveZHint = doc.getElementById('btn-move-z-hint');

  const winBanner = doc.getElementById('win-banner');
  const winBannerBackdrop = doc.getElementById('win-banner-backdrop');
  const winBannerName = doc.getElementById('win-banner-name');
  const winBannerJp = doc.getElementById('win-banner-jp');
  const winBannerRarity = doc.getElementById('win-banner-rarity');
  const winBannerStars = doc.getElementById('win-banner-stars');
  const winBannerEmblem = doc.getElementById('win-banner-emblem');
  const winBannerStatus = doc.getElementById('win-banner-status');
  const winBannerProgressFill = doc.getElementById('win-banner-progress-fill');
  const winBannerProgressText = doc.getElementById('win-banner-progress-text');
  const btnWinNext = doc.getElementById('btn-win-next');
  const btnWinReplay = doc.getElementById('btn-win-replay');
  const btnWinOpenShelf = doc.getElementById('btn-win-open-shelf');

  const replayBar = doc.getElementById('replay-bar');
  const replayProgressFill = doc.getElementById('replay-progress-fill');
  const btnReplaySpeed = doc.getElementById('btn-replay-speed');
  const btnReplayRestart = doc.getElementById('btn-replay-restart');
  const btnReplayExit = doc.getElementById('btn-replay-exit');

  const arcadeToast = doc.getElementById('arcade-toast');

  const trophyModal = doc.getElementById('trophy-modal');
  const trophyBackdrop = doc.getElementById('trophy-backdrop');
  const btnCloseTrophy = doc.getElementById('btn-close-trophy');
  const trophyProgress = doc.getElementById('trophy-progress');
  const trophyGrid = doc.getElementById('trophy-grid');
  const trophy3dStage = doc.getElementById('trophy-3d-stage');
  const trophyShowcaseCaption = doc.getElementById('trophy-showcase-caption');
  const btnShelfGroupView = doc.getElementById('btn-shelf-group-view');

  const btnMoveXHint = doc.getElementById('btn-move-x-hint');

  const btnMenu = doc.getElementById('btn-menu');
  const menuSheet = doc.getElementById('menu-sheet');
  const menuBackdrop = doc.getElementById('menu-backdrop');
  const btnCloseMenu = doc.getElementById('btn-close-menu');

  const machinePicker = doc.getElementById('machine-picker');
  const btnMachinePrev = doc.getElementById('btn-machine-prev');
  const btnMachineNext = doc.getElementById('btn-machine-next');
  const btnMachineName = doc.getElementById('btn-machine-name');
  const machineName = doc.getElementById('machine-name');
  const machineJp = doc.getElementById('machine-jp');
  const machineRank = doc.getElementById('machine-rank');
  const machineSheet = doc.getElementById('machine-sheet');
  const machineBackdrop = doc.getElementById('machine-backdrop');
  const btnCloseMachines = doc.getElementById('btn-close-machines');
  const machineList = doc.getElementById('machine-list');
  const staffPrompt = doc.getElementById('staff-prompt');
  const hintPrompt = doc.getElementById('hint-prompt');
  const hintText = doc.getElementById('hint-text');
  const btnHint = doc.getElementById('btn-hint');

  const sideInset = doc.getElementById('side-inset');
  const sideInsetWindow = doc.getElementById('side-inset-window');
  const sideInsetLabel = doc.getElementById('side-inset-label');

  const btnPayoutArcade = doc.getElementById('btn-payout-arcade');
  const btnPayoutSkill = doc.getElementById('btn-payout-skill');
  const payoutStatus = doc.getElementById('payout-status');

  const operatorDrawer = doc.getElementById('operator-drawer');
  const btnCloseOperator = doc.getElementById('btn-close-operator');
  const sliderGrip = doc.getElementById('slider-grip');
  const valueGrip = doc.getElementById('value-grip');
  const sliderFriction = doc.getElementById('slider-friction');
  const valueFriction = doc.getElementById('value-friction');
  const sliderLift = doc.getElementById('slider-lift');
  const valueLift = doc.getElementById('value-lift');
  const sliderDepth = doc.getElementById('slider-depth');
  const valueDepth = doc.getElementById('value-depth');
  const teleTorque = doc.getElementById('tele-torque');
  const teleAngles = doc.getElementById('tele-angles');
  const telePos = doc.getElementById('tele-pos');
  const btnProngs2 = doc.getElementById('btn-prongs-2');
  const btnProngs3 = doc.getElementById('btn-prongs-3');
  const presetButtons = [...(doc.querySelectorAll?.('[data-preset]') ?? [])];

  let operatorOpen = false;
  let winBannerTimer = null;
  let bannerOpener = null;
  // Space/Enter presses that began inside the win dialog
  const bannerKeys = new Set();
  let toastTimer = null;
  let lastTotalWins = null;
  let lastCollectedCount = null;
  let lastTotalCatalog = null;
  let lastPrizeCounts = new Map();
  let selectedTrophyId = null;
  let currentState = STATES.IDLE;
  let currentView = CAMERA_VIEWS.FRONT;
  let shownTime;
  let machines = [];
  let currentMachineId = null;
  let machineSwitchEnabled = true;
  // Next machine was pressed while the claw was still on its way home
  let nextMachineDue = false;

  const matchMedia = options.matchMedia ?? globalThis.matchMedia?.bind(globalThis);
  const finePointer = matchMedia?.(FINE_POINTER_QUERY) ?? null;

  const reducedMotion = matchMedia?.(REDUCED_MOTION_QUERY) ?? null;

  const isTurnActive = () => currentState !== STATES.IDLE;

  function updateShelfShowcaseChrome(selectedItem) {
    if (trophyShowcaseCaption) {
      trophyShowcaseCaption.textContent = selectedItem
        ? selectedItem.name
        : 'Pick a prize to look closer';
    }
    setVisible(btnShelfGroupView, Boolean(selectedItem));
    if (trophyGrid && trophyGrid.children) {
      for (const child of Array.from(trophyGrid.children)) {
        const pid = child.getAttribute?.('data-prize-id');
        child.classList?.toggle('is-selected', Boolean(selectedItem && pid === selectedItem.id));
      }
    }
  }

  btnShelfGroupView?.addEventListener('click', () => {
    selectedTrophyId = null;
    updateShelfShowcaseChrome(null);
    callbacks.onSelectTrophy?.(null, trophy3dStage);
  });

  const holdX = bindHoldButton(btnMoveX, callbacks.onButton1Down, callbacks.onButton1Up);
  const holdZ = bindHoldButton(btnMoveZ, callbacks.onButton2Down, callbacks.onButton2Up);

  for (const btn of viewButtons) {
    bindTap(btn, () => callbacks.onSelectView?.(btn.getAttribute?.('data-view')));
  }
  bindTap(btnZoomIn, () => callbacks.onZoomStep?.(1));
  bindTap(btnZoomOut, () => callbacks.onZoomStep?.(-1));
  bindTap(btnZoomReset, () => callbacks.onZoomReset?.());
  bindTap(sideInset, () => callbacks.onToggleCamera?.());
  btnInsertCoin?.addEventListener('click', () => callbacks.onInsertCoin?.());
  btnStaffReset?.addEventListener('click', () => callbacks.onStaffReset?.());
  btnMute?.addEventListener('click', () => callbacks.onToggleMute?.());
  btnAimMarker?.addEventListener('click', () => callbacks.onToggleAimMarker?.());
  btnTrophyShelf?.addEventListener('click', () => openTrophyShelf());
  btnCloseTrophy?.addEventListener('click', () => closeTrophyShelf());
  trophyBackdrop?.addEventListener('click', () => closeTrophyShelf());

  btnOperatorToggle?.addEventListener('click', () => {
    closeSheet(menuSheet, btnMenu, false);
    setOperatorOpen(!operatorOpen);
    if (operatorOpen) btnCloseOperator?.focus?.();
  });
  btnCloseOperator?.addEventListener('click', () => closeOperator());

  btnMenu?.addEventListener('click', () => {
    setOperatorOpen(false);
    openSheet(menuSheet, btnMenu, btnCloseMenu);
  });
  btnCloseMenu?.addEventListener('click', () => closeSheet(menuSheet, btnMenu));
  menuBackdrop?.addEventListener('click', () => closeSheet(menuSheet, btnMenu));
  btnStaffReset?.addEventListener('click', () => closeSheet(menuSheet, btnMenu));

  btnMachinePrev?.addEventListener('click', () => stepMachine(-1));
  btnMachineNext?.addEventListener('click', () => stepMachine(1));
  btnMachineName?.addEventListener('click', () => {
    if (!canSwitchMachine()) return;
    openSheet(machineSheet, btnMachineName, btnCloseMachines);
  });
  btnCloseMachines?.addEventListener('click', () => closeSheet(machineSheet, btnMachineName));
  machineBackdrop?.addEventListener('click', () => closeSheet(machineSheet, btnMachineName));

  btnPayoutArcade?.addEventListener('click', () => choosePayoutMode('arcade'));
  btnPayoutSkill?.addEventListener('click', () => choosePayoutMode('skill'));

  const isOpen = (el) => Boolean(el && !el.hidden);

  // While a panel covers the deck, CSS moves messages to the top edge.
  function syncPanelFlag() {
    const covered = [trophyModal, winBanner, machineSheet, menuSheet].some(isOpen);
    doc.body?.setAttribute('data-panel', covered ? 'open' : operatorOpen ? 'operator' : 'closed');
  }

  function openSheet(sheet, opener, focusTarget) {
    if (!sheet) return;
    setVisible(sheet, true);
    syncPanelFlag();
    opener?.setAttribute('aria-expanded', 'true');
    focusTarget?.focus?.();
  }

  function closeSheet(sheet, opener, returnFocus = true) {
    if (!isOpen(sheet)) return;
    setVisible(sheet, false);
    syncPanelFlag();
    opener?.setAttribute('aria-expanded', 'false');
    if (returnFocus) opener?.focus?.();
  }

  function closeOperator(returnFocus = true) {
    if (!operatorOpen) return;
    setOperatorOpen(false);
    if (returnFocus) btnMenu?.focus?.();
  }

  function openModal() {
    return [trophyModal, winBanner, machineSheet, menuSheet].find(isOpen) ?? null;
  }

  function trapTab(e, container) {
    const list = [...(container.querySelectorAll?.('button, input') ?? [])]
      .filter((el) => !el.disabled && el.getClientRects?.().length);
    if (!list.length) return;
    const first = list[0];
    const last = list[list.length - 1];
    const inside = list.includes(doc.activeElement);
    if (e.shiftKey && (doc.activeElement === first || !inside)) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && (doc.activeElement === last || !inside)) {
      e.preventDefault();
      first.focus();
    }
  }

  // Runs before the window-level game keys, so open dialogs can keep keys to themselves.
  doc.addEventListener?.('keydown', (e) => {
    const modal = openModal();
    if (e.key === 'Escape') {
      if (modal === trophyModal && modal) closeTrophyShelf();
      else if (modal === winBanner && modal) hideWinBanner();
      else if (modal === machineSheet && modal) closeSheet(machineSheet, btnMachineName);
      else if (modal === menuSheet && modal) closeSheet(menuSheet, btnMenu);
      else if (operatorOpen) closeOperator();
      else return;
      e.stopPropagation?.();
      return;
    }
    if (modal === winBanner && modal) {
      if (e.key === 'Tab') {
        trapTab(e, winBanner);
        e.stopPropagation?.();
        return;
      }
      if ((e.key === ' ' || e.key === 'Enter') && winBanner.contains?.(e.target)) {
        // A key still held from play must not press a button here
        if (e.repeat) e.preventDefault();
        else bannerKeys.add(e.key);
        e.stopPropagation?.();
        return;
      }
    }
    // Otherwise game keys still work under the win banner.
    if (modal && modal !== winBanner) {
      if (e.key === 'Tab') trapTab(e, modal);
      e.stopPropagation?.();
      return;
    }
    const target = e.target;
    const inDrawer = operatorOpen && operatorDrawer?.contains?.(target);
    const keyboardFocused = target?.tagName === 'BUTTON' && target.matches?.(':focus-visible');
    if (inDrawer || (e.key === ' ' && keyboardFocused)) {
      e.stopPropagation?.();
    }
  });

  doc.addEventListener?.('keyup', (e) => {
    if (e.key !== ' ' && e.key !== 'Enter') return;
    if (!bannerKeys.delete(e.key) && winBanner?.contains?.(e.target)) e.preventDefault();
  });

  winBannerBackdrop?.addEventListener('click', (e) => {
    e?.stopPropagation?.();
    hideWinBanner();
  });
  winBanner?.addEventListener('click', (e) => {
    if (!e || e.target === winBanner || e.target === winBannerBackdrop) {
      hideWinBanner();
    }
  });
  btnWinNext?.addEventListener('click', (e) => {
    e?.stopPropagation?.();
    hideWinBanner();
    if (canSwitchMachine()) stepMachine(1);
    else nextMachineDue = true;
  });
  btnWinReplay?.addEventListener('click', (e) => {
    e?.stopPropagation?.();
    hideWinBanner();
    callbacks.onWatchReplay?.();
  });
  btnWinOpenShelf?.addEventListener('click', (e) => {
    e?.stopPropagation?.();
    hideWinBanner();
    openTrophyShelf();
  });

  btnReplaySpeed?.addEventListener('click', () => callbacks.onReplayToggleSpeed?.());
  btnReplayRestart?.addEventListener('click', () => callbacks.onReplayRestart?.());
  btnReplayExit?.addEventListener('click', () => callbacks.onReplayExit?.());

  function readSliders() {
    return {
      gripStrength: Number(sliderGrip?.value ?? TUNING_DEFAULTS.gripStrength),
      clawFriction: Number(sliderFriction?.value ?? TUNING_DEFAULTS.clawFriction),
      liftGrip: Number(sliderLift?.value ?? TUNING_DEFAULTS.liftGrip),
      dropDepth: Number(sliderDepth?.value ?? TUNING_DEFAULTS.dropDepth),
    };
  }

  function syncPresetHighlight(tuning) {
    for (const btn of presetButtons) {
      const key = btn.getAttribute?.('data-preset') ?? btn.dataset?.preset;
      const preset = TUNING_PRESETS[key];
      const matches = Boolean(
        preset &&
        Math.abs(tuning.gripStrength - preset.gripStrength) < 0.005 &&
        Math.abs(tuning.clawFriction - preset.clawFriction) < 0.005 &&
        Math.abs(tuning.liftGrip - preset.liftGrip) < 0.05 &&
        Math.abs(tuning.dropDepth - preset.dropDepth) < 0.005,
      );
      btn.classList.toggle('is-active', matches);
    }
  }

  function updateProngCount(count) {
    const resolved = Number(count) === 3 ? 3 : 2;
    btnProngs2?.classList?.toggle('is-active', resolved === 2);
    btnProngs3?.classList?.toggle('is-active', resolved === 3);
    btnProngs2?.setAttribute?.('aria-pressed', resolved === 2 ? 'true' : 'false');
    btnProngs3?.setAttribute?.('aria-pressed', resolved === 3 ? 'true' : 'false');
  }

  btnProngs2?.addEventListener('click', () => {
    updateProngCount(2);
    callbacks.onProngCountChange?.(2);
  });
  btnProngs3?.addEventListener('click', () => {
    updateProngCount(3);
    callbacks.onProngCountChange?.(3);
  });

  function updateTuning(tuning = TUNING_DEFAULTS) {
    const resolved = {
      gripStrength: Number(tuning.gripStrength ?? TUNING_DEFAULTS.gripStrength),
      clawFriction: Number(tuning.clawFriction ?? TUNING_DEFAULTS.clawFriction),
      liftGrip: Number(tuning.liftGrip ?? TUNING_DEFAULTS.liftGrip),
      dropDepth: Number(tuning.dropDepth ?? TUNING_DEFAULTS.dropDepth),
    };

    if (sliderGrip) sliderGrip.value = resolved.gripStrength.toFixed(2);
    if (valueGrip) valueGrip.textContent = resolved.gripStrength.toFixed(2);

    if (sliderFriction) sliderFriction.value = resolved.clawFriction.toFixed(2);
    if (valueFriction) valueFriction.textContent = resolved.clawFriction.toFixed(2);

    if (sliderLift) sliderLift.value = resolved.liftGrip.toFixed(1);
    if (valueLift) valueLift.textContent = resolved.liftGrip.toFixed(1);

    if (sliderDepth) sliderDepth.value = resolved.dropDepth.toFixed(2);
    if (valueDepth) valueDepth.textContent = resolved.dropDepth.toFixed(2);

    if (tuning.prongCount !== undefined) {
      updateProngCount(tuning.prongCount);
    }

    syncPresetHighlight(resolved);
  }

  function handleSliderInput() {
    const current = readSliders();
    updateTuning(current);
    callbacks.onTuningChange?.(current);
  }

  sliderGrip?.addEventListener('input', handleSliderInput);
  sliderFriction?.addEventListener('input', handleSliderInput);
  sliderLift?.addEventListener('input', handleSliderInput);
  sliderDepth?.addEventListener('input', handleSliderInput);

  for (const btn of presetButtons) {
    btn.addEventListener('click', () => {
      const key = btn.getAttribute?.('data-preset') ?? btn.dataset?.preset;
      const preset = TUNING_PRESETS[key];
      if (!preset) return;
      const next = {
        gripStrength: preset.gripStrength,
        clawFriction: preset.clawFriction,
        liftGrip: preset.liftGrip,
        dropDepth: preset.dropDepth,
      };
      updateTuning(next);
      callbacks.onDifficultyChange?.(key);
      callbacks.onTuningChange?.(next);
    });
  }

  function updateZoom(level = 1) {
    const zoomed = level > 1.001;
    doc.body?.setAttribute('data-zoomed', zoomed ? 'true' : 'false');
    const text = `${Number(level.toFixed(1))}×`;
    if (btnZoomReset) {
      btnZoomReset.textContent = text;
      btnZoomReset.setAttribute('aria-label', `Zoom ${Number(level.toFixed(1))} times. Back to full view`);
      btnZoomReset.classList.toggle('is-selected', zoomed);
    }
    if (btnZoomOut) btnZoomOut.disabled = !zoomed;
    if (btnZoomIn) btnZoomIn.disabled = level >= MAX_ZOOM - 0.001;
  }

  function syncView() {
    const side = currentView === CAMERA_VIEWS.SIDE;
    doc.body?.setAttribute('data-view', side ? 'side' : 'front');
    for (const btn of viewButtons) {
      const on = btn.getAttribute?.('data-view') === currentView;
      btn.classList.toggle('is-selected', on);
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    }
    // the monitor always shows the view you are not in
    const other = side ? 'Front view' : 'Side view';
    if (sideInsetLabel) sideInsetLabel.textContent = other;
    sideInset?.setAttribute('aria-label', `${other} monitor. Swap views`);
  }

  function renderPrompts() {
    const keys = Boolean(finePointer?.matches);
    if (statusPill) statusPill.textContent = STATUS_LABELS[currentState] ?? String(currentState);
    const isEarlyStop = currentState === STATES.DROPPING;
    if (btnMoveXHint) btnMoveXHint.textContent = keys ? 'Hold D / →' : 'Hold';
    if (btnMoveZHint) {
      btnMoveZHint.textContent = isEarlyStop
        ? (keys ? 'Tap W / ↑' : 'Tap')
        : (keys ? 'Hold W / ↑' : 'Hold');
    }
  }

  finePointer?.addEventListener?.('change', renderPrompts);

  const isSideInsetShown = () => MONITOR_STATES.has(currentState);

  function getSideInsetRect() {
    if (!isSideInsetShown() || !sideInset || sideInset.hidden) return null;
    const rect = (sideInsetWindow ?? sideInset).getBoundingClientRect?.();
    if (!rect || !(rect.width > 0) || !(rect.height > 0)) return null;
    return { left: rect.left, top: rect.top, width: rect.width, height: rect.height };
  }

  // The part of the screen nothing is standing in front of; zoom keeps the claw and prize inside it.
  function getSafeRect() {
    const width = globalThis.innerWidth ?? 0;
    const deck = controlDeck?.getBoundingClientRect?.();
    if (!width || !deck?.height) return null;
    const safe = { left: 0, top: 0, right: width, bottom: deck.top };
    for (const el of [isSideInsetShown() ? sideInset : null, viewBar]) {
      const r = el?.getBoundingClientRect?.();
      // controls inside the deck are already below the safe area
      if (!r?.width || r.top >= deck.top - 1) continue;
      const centre = r.left + r.width / 2;
      if (centre < width * 0.35) safe.left = Math.max(safe.left, r.right);
      else if (centre > width * 0.65) safe.right = Math.min(safe.right, r.left);
      else safe.top = Math.max(safe.top, r.bottom);
    }
    return safe;
  }

  // Screen row of the highest point of the claw's travel: a monitor at the top stays above it
  function setClawTop(px) {
    if (Number.isFinite(px)) doc.documentElement?.style?.setProperty('--claw-top', `${Math.round(px)}px`);
  }

  function updateMachineState(state, cameraView) {
    currentState = state;
    if (cameraView) currentView = cameraView;
    syncView();
    const active = isTurnActive();

    doc.body?.setAttribute('data-turn', active ? 'active' : 'idle');
    if (active) {
      closeSheet(menuSheet, btnMenu, false);
      closeSheet(machineSheet, btnMachineName, false);
      closeOperator(false);
    }
    for (const btn of [btnInsertCoin, btnMenu]) if (btn) btn.disabled = active;
    syncMachineButtons();
    statusPill?.setAttribute('data-state', String(state));
    // hints are for aiming: not once the claw is on its way down
    if (btnHint) btnHint.disabled = !['IDLE', 'MOVING_X', 'WAIT_Z', 'MOVING_Z'].includes(state);
    renderPrompts();
    setVisible(sideInset, isSideInsetShown());

    const mode1 = state === STATES.IDLE
      ? 'ready'
      : state === STATES.MOVING_X
        ? 'active'
        : 'locked';
    // Button 2 is enabled both in WAIT_Z (move back) and DROPPING (early-grab stop!)
    const isEarlyStop = state === STATES.DROPPING;
    const mode2 = state === STATES.WAIT_Z || isEarlyStop
      ? 'ready'
      : state === STATES.MOVING_Z
        ? 'active'
        : 'locked';

    if (mode1 === 'locked') holdX.clearHold();
    if (mode2 === 'locked') holdZ.clearHold();

    applyButtonMode(btnMoveX, mode1);
    applyButtonMode(btnMoveZ, mode2);
    btnMoveZ?.classList?.toggle('is-early-stop', isEarlyStop);

    if (btnMoveZTitle) {
      btnMoveZTitle.textContent = isEarlyStop ? 'Stop' : 'Back';
    }
  }

  function canSwitchMachine() {
    return machineSwitchEnabled && !isTurnActive() && machines.length > 0;
  }

  function syncMachineButtons() {
    const disabled = !canSwitchMachine();
    for (const btn of [btnMachinePrev, btnMachineNext, btnMachineName]) {
      if (btn) btn.disabled = disabled;
    }
    for (const btn of Array.from(machineList?.children ?? [])) btn.disabled = disabled;
    if (disabled) closeSheet(machineSheet, btnMachineName, false);
  }

  function chooseMachine(id) {
    if (!canSwitchMachine() || id === currentMachineId) return;
    callbacks.onMachineSelect?.(id);
  }

  function stepMachine(delta) {
    const index = machines.findIndex((m) => m.id === currentMachineId);
    const next = machines[(Math.max(0, index) + delta + machines.length) % machines.length];
    if (next) chooseMachine(next.id);
  }

  // The shelf counts prizes, so this says what is on it for this machine.
  function wonText(machine) {
    const ids = (machine.catalog ?? []).map((p) => p.id);
    const counts = ids.map((id) => lastPrizeCounts.get(id) ?? 0);
    if (ids.length > 1) return `${counts.filter((n) => n > 0).length} of ${ids.length} on your shelf`;
    return counts[0] > 0 ? `On your shelf \u00d7${counts[0]}` : 'Not won yet';
  }

  function renderMachineList() {
    machineList?.replaceChildren?.(...machines.map(createMachineOption));
  }

  function createMachineOption(machine) {
    const btn = doc.createElement('button');
    btn.classList.add('machine-option');
    btn.setAttribute('type', 'button');
    btn.setAttribute('data-machine-id', machine.id);
    btn.setAttribute('aria-current', machine.id === currentMachineId ? 'true' : 'false');

    const cabinet = doc.createElement('span');
    cabinet.classList.add('machine-cabinet');
    cabinet.innerHTML = renderCabinetSvg(machine);

    const name = doc.createElement('span');
    name.classList.add('machine-option-name');
    name.textContent = machine.name;

    const info = doc.createElement('span');
    info.classList.add('machine-option-info');
    const rank = rankOf(machine);
    const marks = doc.createElement('span');
    marks.classList.add('machine-rank');
    marks.innerHTML = renderRank(rank);
    const won = doc.createElement('span');
    won.classList.add('machine-option-won');
    won.textContent = wonText(machine);
    info.appendChild(name);
    info.appendChild(marks);
    info.appendChild(won);

    btn.setAttribute('data-stars', String(rank.stars));
    btn.setAttribute('aria-label', `${machine.name}. ${rank.rarity}, ${rank.stars} of 4 stars, ${rank.difficulty}. ${won.textContent}`);
    btn.appendChild(cabinet);
    btn.appendChild(info);
    btn.addEventListener('click', () => {
      closeSheet(machineSheet, btnMachineName);
      chooseMachine(machine.id);
    });
    return btn;
  }

  // One accent for the whole interface: the colour of the machine in front of you.
  function applyAccent(accent) {
    const base = /^#[0-9a-f]{6}$/i.test(accent ?? '') ? accent : DEFAULT_ACCENT;
    const style = doc.documentElement?.style;
    style?.setProperty('--accent', base);
    style?.setProperty('--accent-hi', mixHex(base, '#fffaf0', 0.42));
    style?.setProperty('--accent-lo', mixHex(base, '#2a2724', 0.28));
  }

  // The next title plate comes in from the side you walk towards.
  function slideTitle(fromId, toId) {
    const from = machines.findIndex((m) => m.id === fromId);
    const to = machines.findIndex((m) => m.id === toId);
    if (from < 0 || to < 0 || from === to || reducedMotion?.matches) return;
    const wrap = Math.abs(to - from) === machines.length - 1 && machines.length > 2;
    const dir = (to > from) === !wrap ? 1 : -1;
    machineTitle?.animate?.(
      [{ transform: `translateX(${dir * 60}%)`, opacity: 0 }, { transform: 'none', opacity: 1 }],
      { duration: 280, easing: 'cubic-bezier(0.2, 0.8, 0.3, 1)' },
    );
  }

  function updateMachines(list, currentId) {
    const previousId = currentMachineId;
    machines = Array.isArray(list) ? list : [];
    currentMachineId = currentId ?? machines[0]?.id ?? null;
    const current = machines.find((m) => m.id === currentMachineId) ?? machines[0];
    setVisible(machinePicker, machines.length > 0);
    if (machineName) machineName.textContent = current?.name ?? '';
    if (machineJp) machineJp.textContent = current?.jpName ?? '';
    applyAccent(current?.theme?.accent);
    slideTitle(previousId, currentMachineId);
    const rank = rankOf(current);
    if (machineRank) {
      machineRank.innerHTML = current ? renderRank(rank) : '';
      machineRank.setAttribute('data-stars', String(rank.stars));
    }
    btnMachineName?.setAttribute('aria-label', `Machine: ${current?.name ?? ''}. ${rank.rarity}, ${rank.stars} of 4 stars, ${rank.difficulty}. Show all machines`);
    renderMachineList();
    syncMachineButtons();
  }

  // status: 'off', 'thinking' or 'ready'
  function setHint(status, text = '') {
    setVisible(hintPrompt, status !== 'off');
    hintPrompt?.classList.toggle('is-thinking', status === 'thinking');
    if (hintText) hintText.textContent = status === 'thinking' ? text || 'Trying a few moves...' : text;
  }

  btnHint?.addEventListener('click', () => callbacks.onHint?.());
  doc.getElementById('btn-hint-close')?.addEventListener('click', () => callbacks.onHintClose?.());

  function setStaffPrompt(show) {
    setVisible(staffPrompt, Boolean(show));
  }

  doc.getElementById('btn-staff-move')?.addEventListener('click', () => callbacks.onStaffMove?.());
  doc.getElementById('btn-staff-dismiss')?.addEventListener('click', () => callbacks.onStaffDismiss?.());

  function setMachineSwitchEnabled(enabled) {
    machineSwitchEnabled = Boolean(enabled);
    syncMachineButtons();
    if (nextMachineDue && canSwitchMachine()) {
      nextMachineDue = false;
      stepMachine(1);
    }
  }

  function setPayoutMode(mode) {
    for (const [btn, key] of [[btnPayoutArcade, 'arcade'], [btnPayoutSkill, 'skill']]) {
      btn?.classList?.toggle('is-active', mode === key);
      btn?.setAttribute('aria-pressed', mode === key ? 'true' : 'false');
    }
  }

  function choosePayoutMode(mode) {
    setPayoutMode(mode);
    callbacks.onPayoutModeChange?.(mode);
  }

  // Operator-only readout. Players never see the ceiling.
  function updatePayoutStatus({ mode, playsSinceWin, ceiling, boosted } = {}) {
    if (mode) setPayoutMode(mode);
    if (!payoutStatus) return;
    const plays = Number.isFinite(playsSinceWin) ? playsSinceWin : '--';
    if (mode === 'skill') {
      payoutStatus.textContent = `Skill only. Plays since win: ${plays}`;
      return;
    }
    const at = Number.isFinite(ceiling) ? ceiling : '--';
    payoutStatus.textContent = `Plays since win: ${plays} / ${at}${boosted ? '. Payout play: full power' : ''}`;
  }

  function createTrophyCard(item) {
    const won = Boolean(item.won || (item.count ?? 0) > 0);
    const card = doc.createElement(won ? 'button' : 'div');
    if (won) card.setAttribute('type', 'button');
    card.classList.add('trophy-card', won ? 'is-won' : 'is-locked');
    card.setAttribute('data-prize-id', item.id);
    card.setAttribute('data-rarity', item.rarity ?? 'Common');
    if (won && selectedTrophyId === item.id) {
      card.classList.add('is-selected');
    }

    if (won) {
      card.addEventListener('click', () => {
        const nextItem = selectedTrophyId === item.id ? null : item;
        selectedTrophyId = nextItem ? nextItem.id : null;
        updateShelfShowcaseChrome(nextItem);
        callbacks.onSelectTrophy?.(nextItem, trophy3dStage);
      });
    }

    const emblem = doc.createElement('div');
    emblem.classList.add('trophy-emblem');
    emblem.innerHTML = renderPrizeSvg(item);

    const info = doc.createElement('div');
    info.classList.add('trophy-info');

    const name = doc.createElement('div');
    name.classList.add('trophy-name');
    name.textContent = won ? item.name : (item.rarity ?? 'Common');

    const jp = doc.createElement('div');
    jp.classList.add('trophy-jp');
    jp.textContent = won ? (item.jpName ?? '') : '';

    if (!won) card.setAttribute('aria-label', `Not won yet, ${item.rarity ?? 'Common'}`);

    const tags = doc.createElement('div');
    tags.classList.add('trophy-tags');

    const rarity = doc.createElement('span');
    rarity.classList.add('rarity');
    rarity.textContent = item.rarity ?? 'Common';
    const stars = doc.createElement('span');
    stars.innerHTML = renderStars(rarityStars(item.rarity));
    tags.appendChild(stars);
    if (won) tags.appendChild(rarity);

    if (won && item.count > 0) {
      const countBadge = doc.createElement('span');
      countBadge.classList.add('count-badge');
      countBadge.textContent = `×${item.count}`;
      tags.appendChild(countBadge);
    }

    info.appendChild(name);
    info.appendChild(jp);
    info.appendChild(tags);

    card.appendChild(emblem);
    card.appendChild(info);
    return card;
  }

  function updateEconomy(economyState, trophyShelf) {
    if (economyState) {
      if (hudYen) hudYen.textContent = formatYen(economyState.yen);
      if (hudYenSegments) hudYenSegments.innerHTML = renderSegments(formatYen(economyState.yen));
      // The coin key lights up when the credit does not cover a play.
      btnInsertCoin?.classList?.toggle('is-lit', Number(economyState.yen) < PLAY_PRICE);
      if (hudSpent) hudSpent.textContent = formatYen(economyState.totalSpent);
      if (hudWins) hudWins.textContent = String(economyState.totalWins ?? 0);
      if (Number.isFinite(Number(economyState.totalWins))) {
        lastTotalWins = Number(economyState.totalWins);
      }
    }

    if (Array.isArray(trophyShelf)) {
      const wonCount = trophyShelf.filter((item) => item.won || (item.count ?? 0) > 0).length;
      const total = trophyShelf.length;
      lastCollectedCount = wonCount;
      lastTotalCatalog = total;
      lastPrizeCounts = new Map(
        trophyShelf.map((item) => [item.id, item.count ?? (item.won ? 1 : 0)]),
      );
      renderMachineList();
      syncMachineButtons();

      if (trophyBadge) trophyBadge.textContent = `${wonCount}/${total}`;
      if (trophyProgress) trophyProgress.textContent = `${wonCount} / ${total} collected`;
      if (trophyGrid) {
        const cards = trophyShelf.map(createTrophyCard);
        if (typeof trophyGrid.replaceChildren === 'function') {
          trophyGrid.replaceChildren(...cards);
        } else {
          trophyGrid.innerHTML = '';
          for (const card of cards) trophyGrid.appendChild(card);
        }
      }
    }
  }

  // seconds left to aim, or null outside aiming. Safe to call every frame.
  function updateTimeLeft(seconds) {
    const time = Number.isFinite(seconds) ? Math.max(0, Math.min(99, Math.ceil(seconds))) : null;
    if (time === shownTime) return;
    shownTime = time;
    if (hudTime) hudTime.textContent = time === null ? '' : `${time} seconds`;
    if (!hudTimeSegments) return;
    hudTimeSegments.innerHTML = renderSegments(time === null ? '  ' : String(time).padStart(2, ' '), { ghosts: true });
    hudTimeSegments.classList.toggle('is-low', time !== null && time <= LOW_TIME);
  }

  // The part of the screen the deck covers, so the scene can frame the glass above it.
  function getDeckRect() {
    const rect = controlDeck?.getBoundingClientRect?.();
    return rect ? { left: rect.left, top: rect.top, width: rect.width, height: rect.height } : null;
  }

  function setAimMarker(on) {
    if (!btnAimMarker) return;
    btnAimMarker.textContent = on ? 'Aim marker: On' : 'Aim marker: Off';
    btnAimMarker.setAttribute('aria-pressed', on ? 'true' : 'false');
  }

  function setMuted(muted) {
    if (!btnMute) return;
    const isMuted = Boolean(muted);
    btnMute.textContent = isMuted ? 'Sound: Off' : 'Sound: On';
    btnMute.setAttribute('aria-pressed', isMuted ? 'true' : 'false');
  }

  function hideWinBanner() {
    if (winBannerTimer !== null) {
      clearTimeout(winBannerTimer);
      winBannerTimer = null;
    }
    const hadFocus = isOpen(winBanner) && winBanner.contains?.(doc.activeElement);
    setVisible(winBanner, false);
    syncPanelFlag();
    if (hadFocus) {
      doc.activeElement.blur?.();
      bannerOpener?.focus?.({ preventScroll: true });
      bannerOpener = null;
    }
    callbacks.onWinBannerClose?.();
  }

  function showWinBanner(prize, meta = {}) {
    if (!winBanner || !prize) return;
    if (winBannerTimer !== null) {
      clearTimeout(winBannerTimer);
      winBannerTimer = null;
    }

    const rarity = prize.rarity ?? 'Common';
    winBanner.setAttribute('data-rarity', rarity);

    if (winBannerName) winBannerName.textContent = prize.name ?? 'Mystery Prize';
    if (winBannerJp) winBannerJp.textContent = prize.jpName ?? '';
    if (winBannerRarity) {
      winBannerRarity.textContent = rarity;
    }
    if (winBannerStars) winBannerStars.innerHTML = renderStars(rarityStars(rarity));
    if (winBannerEmblem) {
      winBannerEmblem.innerHTML = renderPrizeSvg(prize);
    }

    const resolvedCount =
      meta.count !== undefined && Number.isFinite(Number(meta.count))
        ? Number(meta.count)
        : (lastPrizeCounts.has(prize.id) ? lastPrizeCounts.get(prize.id) : null);
    const resolvedIsNew =
      meta.isNew !== undefined ? Boolean(meta.isNew) : resolvedCount === 1;
    const resolvedCollected =
      meta.collectedCount !== undefined && Number.isFinite(Number(meta.collectedCount))
        ? Number(meta.collectedCount)
        : lastCollectedCount;
    const resolvedCatalog =
      meta.totalCatalog !== undefined && Number.isFinite(Number(meta.totalCatalog))
        ? Number(meta.totalCatalog)
        : lastTotalCatalog;
    const resolvedWins =
      meta.totalWins !== undefined && Number.isFinite(Number(meta.totalWins))
        ? Number(meta.totalWins)
        : lastTotalWins;

    if (winBannerStatus) {
      if (resolvedIsNew) {
        winBannerStatus.textContent = 'New prize';
        winBannerStatus.setAttribute('data-status', 'new');
      } else if (Number.isFinite(resolvedCount) && resolvedCount >= 1) {
        winBannerStatus.textContent = `×${resolvedCount} on your shelf`;
        winBannerStatus.setAttribute('data-status', 'collected');
      } else {
        winBannerStatus.textContent = 'On your shelf';
        winBannerStatus.setAttribute('data-status', 'collected');
      }
    }

    if (
      Number.isFinite(resolvedCollected) &&
      Number.isFinite(resolvedCatalog) &&
      resolvedCatalog > 0
    ) {
      const pct = Math.max(0, Math.min(100, Math.round((resolvedCollected / resolvedCatalog) * 100)));
      if (winBannerProgressFill) {
        winBannerProgressFill.style.width = `${pct}%`;
        winBannerProgressFill.style.setProperty?.('width', `${pct}%`);
      }
      if (winBannerProgressText) {
        winBannerProgressText.textContent = `${resolvedCollected} / ${resolvedCatalog} collected`;
      }
    } else {
      if (winBannerProgressFill) {
        winBannerProgressFill.style.width = '100%';
        winBannerProgressFill.style.setProperty?.('width', '100%');
      }
      if (winBannerProgressText) {
        winBannerProgressText.textContent = Number.isFinite(resolvedWins)
          ? `${resolvedWins} won in total`
          : 'Added to your shelf';
      }
    }

    setVisible(btnWinReplay, Boolean(meta.hasReplay));
    if (!isOpen(winBanner)) bannerOpener = doc.activeElement ?? null;
    setVisible(winBanner, true);
    syncPanelFlag();
    bannerKeys.clear();
    // Another open dialog keeps its own focus
    if (openModal() === winBanner) btnWinNext?.focus?.({ preventScroll: true });
    winBannerTimer = setTimeout(() => {
      hideWinBanner();
    }, winBannerDurationMs);
  }

  function setReplayBarState({ active = false, progress = 0, speed = 0.65 } = {}) {
    setVisible(replayBar, Boolean(active));
    doc.body?.setAttribute('data-replay', active ? 'true' : 'false');
    if (replayProgressFill) {
      const pct = Math.max(0, Math.min(100, Math.round(progress * 100)));
      replayProgressFill.style.width = `${pct}%`;
      replayProgressFill.style.setProperty?.('width', `${pct}%`);
    }
    if (btnReplaySpeed) {
      btnReplaySpeed.textContent = speed < 0.9 ? `Slow ${speed.toFixed(2)}×` : 'Normal 1×';
    }
  }

  function showToast(message, variant = 'info') {
    if (!arcadeToast) return;
    if (toastTimer !== null) {
      clearTimeout(toastTimer);
      toastTimer = null;
    }

    arcadeToast.textContent = String(message ?? '').replace(/\p{Extended_Pictographic}\uFE0F?\s*/gu, '');
    arcadeToast.setAttribute('data-variant', variant);
    setVisible(arcadeToast, true);

    toastTimer = setTimeout(() => {
      toastTimer = null;
      setVisible(arcadeToast, false);
    }, toastDurationMs);
  }

  function openTrophyShelf() {
    closeSheet(menuSheet, btnMenu, false);
    selectedTrophyId = null;
    updateShelfShowcaseChrome(null);
    setVisible(trophyModal, true);
    syncPanelFlag();
    btnCloseTrophy?.focus?.();
    callbacks.onTrophyShelfOpen?.(trophy3dStage);
  }

  function closeTrophyShelf() {
    const wasOpen = isOpen(trophyModal);
    selectedTrophyId = null;
    setVisible(trophyModal, false);
    syncPanelFlag();
    if (wasOpen) btnMenu?.focus?.();
    callbacks.onTrophyShelfClose?.();
  }

  function setOperatorOpen(open) {
    operatorOpen = Boolean(open);
    if (operatorDrawer) {
      operatorDrawer.classList.toggle('closed', !operatorOpen);
      operatorDrawer.setAttribute('aria-hidden', operatorOpen ? 'false' : 'true');
    }
    syncPanelFlag();
    if (btnOperatorToggle) {
      btnOperatorToggle.classList.toggle('is-open', operatorOpen);
      btnOperatorToggle.setAttribute('aria-expanded', operatorOpen ? 'true' : 'false');
    }
  }

  function isOperatorOpen() {
    return operatorOpen;
  }

  function updateTelemetry({ torqueNm, gripPhase, prongAngles, clawPos } = {}) {
    if (teleTorque && Number.isFinite(Number(torqueNm))) {
      const torqueText = `${Number(torqueNm).toFixed(2)} N·m`;
      const phaseText = typeof gripPhase === 'string' && gripPhase.trim() ? gripPhase.trim() : '';
      teleTorque.textContent = phaseText ? `${torqueText} · ${phaseText}` : torqueText;
    }

    if (teleAngles && prongAngles) {
      const toDeg = (rad) => Math.round((Number(rad) * 180) / Math.PI);
      const list = Array.isArray(prongAngles)
        ? prongAngles
        : Array.isArray(prongAngles.angles)
          ? prongAngles.angles
          : [prongAngles.left, prongAngles.right];
      const valid = list.filter((n) => Number.isFinite(Number(n)));
      if (valid.length >= 2) {
        teleAngles.textContent = valid.map((rad) => `${toDeg(rad)}°`).join(' / ');
      }
    }

    if (
      telePos &&
      clawPos &&
      [clawPos.x, clawPos.y, clawPos.z].every((n) => Number.isFinite(Number(n)))
    ) {
      telePos.textContent = `${Number(clawPos.x).toFixed(2)}, ${Number(clawPos.y).toFixed(2)}, ${Number(clawPos.z).toFixed(2)}`;
    }
  }

  // Initialize closed drawer & default tuning labels cleanly
  setOperatorOpen(false);
  doc.body?.setAttribute('data-turn', 'idle');
  renderPrompts();
  syncView();
  updateZoom(1);
  updateTimeLeft(null);
  updateTuning(TUNING_DEFAULTS);
  updateProngCount(TUNING_DEFAULTS.prongCount ?? 2);

  return {
    updateMachineState,
    updateZoom,
    setClawTop,
    getSafeRect,
    updateEconomy,
    updateTimeLeft,
    updateTuning,
    updateProngCount,
    updateTelemetry,
    setMuted,
    setAimMarker,
    setHint,
    showWinBanner,
    hideWinBanner,
    setReplayBarState,
    showToast,
    openTrophyShelf,
    closeTrophyShelf,
    setOperatorOpen,
    isOperatorOpen,
    updateMachines,
    setMachineSwitchEnabled,
    setStaffPrompt,
    updatePayoutStatus,
    getSideInsetRect,
    getDeckRect,
    isDialogOpen: () => Boolean(openModal()),
  };
}
