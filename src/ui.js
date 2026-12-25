import {
  CAMERA_VIEWS,
  STATES,
  TUNING_DEFAULTS,
  TUNING_PRESETS,
} from './config.js';

const STATUS_LABELS = Object.freeze({
  [STATES.IDLE]: 'READY · HOLD ① (D/→)',
  [STATES.MOVING_X]: 'MOVING X → (RELEASE TO LOCK)',
  [STATES.WAIT_Z]: 'LOCKED X · HOLD ② (W/↑)',
  [STATES.MOVING_Z]: 'MOVING Z ↑ (RELEASE TO DROP)',
  [STATES.DROPPING]: 'DROPPING · TAP ② TO STOP!',
  [STATES.GRABBING]: 'GRABBING!',
  [STATES.LIFTING]: 'LIFTING!',
  [STATES.RETURNING]: 'RETURNING',
  [STATES.RELEASING]: 'RELEASING',
});

function renderPlushieSvg(item, won, accent, stroke, fillSoft, fillAccent, dash) {
  const species = item.species ?? 'bear';
  const mouth = won
    ? `<ellipse cx="14" cy="17.2" rx="2.7" ry="1.9" fill="${accent}"/><circle cx="11.2" cy="14.4" r="1.15" fill="#ffffff"/><circle cx="16.8" cy="14.4" r="1.15" fill="#ffffff"/><path d="M12.7 17.1c.7.9 1.9.9 2.6 0" stroke="#1e293b" stroke-width="1.2" stroke-linecap="round"/>`
    : `<path d="M11 15h1.5m3 0H17" stroke="${stroke}" stroke-width="1.5" stroke-linecap="round"/>`;

  switch (species) {
    case 'shiba':
      return `<svg viewBox="0 0 28 28" width="28" height="28" fill="none" aria-hidden="true">
        <path d="M6.8 11.4L8.1 5.1l4.4 3.4M21.2 11.4l-1.3-6.3-4.4 3.4" fill="${fillAccent}" stroke="${stroke}" stroke-width="1.7" stroke-linejoin="round"${dash}/>
        <ellipse cx="14" cy="15.8" rx="8.4" ry="7.1" fill="${fillSoft}" stroke="${stroke}" stroke-width="1.8"${dash}/>
        ${won ? `<path d="M6.4 16.4c2.4-1.2 5-.4 7.6 1 2.6-1.4 5.2-2.2 7.6-1-.5 3.6-3.7 6.3-7.6 6.3s-7.1-2.7-7.6-6.3Z" fill="${accent}" opacity="0.9"/><circle cx="11" cy="14" r="1.15" fill="#ffffff"/><circle cx="17" cy="14" r="1.15" fill="#ffffff"/><circle cx="14" cy="16.3" r="1.1" fill="#1e293b"/><path d="M12.6 18c.7.7 2.1.7 2.8 0" stroke="#1e293b" stroke-width="1.2" stroke-linecap="round"/>` : `<path d="M11 15h1.5m3 0H17" stroke="${stroke}" stroke-width="1.5" stroke-linecap="round"/>`}
      </svg>`;
    case 'bunny':
      return `<svg viewBox="0 0 28 28" width="28" height="28" fill="none" aria-hidden="true">
        <ellipse cx="10.2" cy="7.2" rx="2.3" ry="4.9" transform="rotate(-10 10.2 7.2)" fill="${fillAccent}" stroke="${stroke}" stroke-width="1.6"${dash}/>
        <ellipse cx="17.8" cy="7.2" rx="2.3" ry="4.9" transform="rotate(10 17.8 7.2)" fill="${fillAccent}" stroke="${stroke}" stroke-width="1.6"${dash}/>
        <ellipse cx="14" cy="16.8" rx="7.9" ry="6.6" fill="${fillSoft}" stroke="${stroke}" stroke-width="1.8"${dash}/>
        ${mouth}
      </svg>`;
    case 'frog':
      return `<svg viewBox="0 0 28 28" width="28" height="28" fill="none" aria-hidden="true">
        <circle cx="9.2" cy="9.6" r="3.1" fill="${fillAccent}" stroke="${stroke}" stroke-width="1.7"${dash}/>
        <circle cx="18.8" cy="9.6" r="3.1" fill="${fillAccent}" stroke="${stroke}" stroke-width="1.7"${dash}/>
        <ellipse cx="14" cy="16.2" rx="8.6" ry="6.6" fill="${fillSoft}" stroke="${stroke}" stroke-width="1.8"${dash}/>
        ${won ? `<circle cx="9.2" cy="9.6" r="1.25" fill="#1e293b"/><circle cx="18.8" cy="9.6" r="1.25" fill="#1e293b"/><ellipse cx="14" cy="18.2" rx="4.8" ry="2.6" fill="${accent}" opacity="0.88"/><path d="M10.2 15.8c2.2 1.8 5.4 1.8 7.6 0" stroke="#ffffff" stroke-width="1.4" stroke-linecap="round"/>` : `<path d="M10.8 16.4h6.4" stroke="${stroke}" stroke-width="1.5" stroke-linecap="round"/>`}
      </svg>`;
    case 'penguin':
      return `<svg viewBox="0 0 28 28" width="28" height="28" fill="none" aria-hidden="true">
        <ellipse cx="14" cy="14.5" rx="8.4" ry="8.8" fill="${fillSoft}" stroke="${stroke}" stroke-width="1.8"${dash}/>
        ${won ? `<ellipse cx="14" cy="16.6" rx="5.8" ry="5.6" fill="${accent}" opacity="0.92"/><circle cx="10.8" cy="12.2" r="1.15" fill="#ffffff"/><circle cx="17.2" cy="12.2" r="1.15" fill="#ffffff"/><path d="M12.2 13.8h3.6L14 16.2l-1.8-2.4Z" fill="#fbbf24" stroke="#ffffff" stroke-width="0.9" stroke-linejoin="round"/>` : `<path d="M11 13.5h1.5m3 0H17" stroke="${stroke}" stroke-width="1.5" stroke-linecap="round"/>`}
      </svg>`;
    case 'bear':
    default:
      return `<svg viewBox="0 0 28 28" width="28" height="28" fill="none" aria-hidden="true">
        <circle cx="8.5" cy="8.5" r="3.2" fill="${fillAccent}" stroke="${stroke}" stroke-width="1.7"${dash}/>
        <circle cx="19.5" cy="8.5" r="3.2" fill="${fillAccent}" stroke="${stroke}" stroke-width="1.7"${dash}/>
        <ellipse cx="14" cy="15.5" rx="8.2" ry="7.2" fill="${fillSoft}" stroke="${stroke}" stroke-width="1.8"${dash}/>
        ${mouth}
      </svg>`;
  }
}

function renderPrizeSvg(item, won) {
  const accent = won ? (item.accent ?? '#ffffff') : 'currentColor';
  const stroke = won ? '#ffffff' : 'currentColor';
  const fillSoft = won ? 'rgba(255, 255, 255, 0.22)' : 'none';
  const fillAccent = won ? accent : 'none';
  const dash = won ? '' : ' stroke-dasharray="2.4 2"';

  switch (item.type) {
    case 'box':
      return `<svg viewBox="0 0 28 28" width="28" height="28" fill="none" aria-hidden="true">
        <rect x="5" y="6" width="18" height="16" rx="2.5" fill="${fillSoft}" stroke="${stroke}" stroke-width="1.8"${dash}/>
        <path d="M5 11.5h18M14 6v16" stroke="${stroke}" stroke-width="1.6"/>
        <rect x="9.5" y="13.5" width="9" height="5.5" rx="1" fill="${fillAccent}" opacity="${won ? '0.9' : '0.45'}" stroke="${stroke}" stroke-width="1.2"/>
        <path d="M11 6l3-2.5L17 6" stroke="${stroke}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>
      </svg>`;
    case 'plushie':
      return renderPlushieSvg(item, won, accent, stroke, fillSoft, fillAccent, dash);
    case 'capsule':
      return `<svg viewBox="0 0 28 28" width="28" height="28" fill="none" aria-hidden="true">
        <circle cx="14" cy="14" r="9.2" fill="${fillSoft}" stroke="${stroke}" stroke-width="1.8"${dash}/>
        ${won ? `<path d="M5 14a9 9 0 0 0 18 0H5Z" fill="${accent}" opacity="0.88"/>` : ''}
        <line x1="4.8" y1="14" x2="23.2" y2="14" stroke="${stroke}" stroke-width="1.7"/>
        <circle cx="14" cy="14" r="2.7" fill="${won ? '#ffffff' : 'none'}" stroke="${stroke}" stroke-width="1.6"/>
        ${won ? `<path d="M9.5 8.5a5.5 5.5 0 0 1 4.2-1.8" stroke="#ffffff" stroke-width="1.5" stroke-linecap="round" opacity="0.85"/>` : ''}
      </svg>`;
    case 'golden':
    default:
      return `<svg viewBox="0 0 28 28" width="28" height="28" fill="none" aria-hidden="true">
        <path d="M7 10.5L8.2 5.2l4.1 3.1a8 8 0 0 1 3.4 0l4.1-3.1L21 10.5c1.2 1.4 1.8 3.2 1.8 5 0 4.4-3.9 7.8-8.8 7.8S5.2 19.9 5.2 15.5c0-1.8.6-3.6 1.8-5Z" fill="${fillSoft}" stroke="${stroke}" stroke-width="1.8" stroke-linejoin="round"${dash}/>
        ${won ? `<ellipse cx="14" cy="18.2" rx="3" ry="2.2" fill="${accent}" stroke="#ffffff" stroke-width="1.2"/><circle cx="11.2" cy="13.5" r="1.1" fill="#ffffff"/><circle cx="16.8" cy="13.5" r="1.1" fill="#ffffff"/><path d="M14 14.8l-.8 1h1.6l-.8-1Z" fill="#ffffff"/>` : `<path d="M11 18.2h6" stroke="${stroke}" stroke-width="1.5" stroke-linecap="round"/>`}
      </svg>`;
  }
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
 * Creates the Japanese UFO Catcher HUD, controls, modals, and Operator drawer controller.
 * @param {object} [callbacks]
 * @param {object} [options]
 */
export function createUI(callbacks = {}, options = {}) {
  const doc = options.document ?? globalThis.document;
  const winBannerDurationMs = options.winBannerDurationMs ?? 12000;
  const toastDurationMs = options.toastDurationMs ?? 2400;

  const statusPill = doc.getElementById('status-pill');
  const hudYen = doc.getElementById('hud-yen');
  const hudSpent = doc.getElementById('hud-spent');
  const hudWins = doc.getElementById('hud-wins');

  const btnInsertCoin = doc.getElementById('btn-insert-coin');
  const btnStaffReset = doc.getElementById('btn-staff-reset');
  const btnTrophyShelf = doc.getElementById('btn-trophy-shelf');
  const trophyBadge = doc.getElementById('trophy-badge');
  const btnMute = doc.getElementById('btn-mute');
  const btnOperatorToggle = doc.getElementById('btn-operator-toggle');

  const btnCameraToggle = doc.getElementById('btn-camera-toggle');
  const cameraViewLabel = doc.getElementById('camera-view-label');
  const btnInspectWide = doc.getElementById('btn-inspect-wide');
  const btnInspectPrizes = doc.getElementById('btn-inspect-prizes');
  const btnInspectClaw = doc.getElementById('btn-inspect-claw');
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
  const winBannerEmblem = doc.getElementById('win-banner-emblem');
  const winBannerStatus = doc.getElementById('win-banner-status');
  const winBannerProgressFill = doc.getElementById('win-banner-progress-fill');
  const winBannerProgressText = doc.getElementById('win-banner-progress-text');
  const btnWinPlayAgain = doc.getElementById('btn-win-play-again');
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

  const operatorDrawer = doc.getElementById('operator-drawer');
  const btnCloseOperator = doc.getElementById('btn-close-operator');
  const sliderGrip = doc.getElementById('slider-grip');
  const valueGrip = doc.getElementById('value-grip');
  const sliderFriction = doc.getElementById('slider-friction');
  const valueFriction = doc.getElementById('value-friction');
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
  let toastTimer = null;
  let lastTotalWins = null;
  let lastCollectedCount = null;
  let lastTotalCatalog = null;
  let lastPrizeCounts = new Map();
  let selectedTrophyId = null;

  function updateShelfShowcaseChrome(selectedItem) {
    if (trophyShowcaseCaption) {
      trophyShowcaseCaption.textContent = selectedItem
        ? `★ Large 3D View: ${selectedItem.name} (${selectedItem.jpName || selectedItem.rarity})`
        : '★ Full 3D Shelf View — Click any won prize below to zoom in large!';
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

  btnCameraToggle?.addEventListener('click', () => callbacks.onToggleCamera?.());
  btnInspectWide?.addEventListener('click', () => callbacks.onInspectModeChange?.('wide'));
  btnInspectPrizes?.addEventListener('click', () => callbacks.onInspectModeChange?.('prizes'));
  btnInspectClaw?.addEventListener('click', () => callbacks.onInspectModeChange?.('claw'));
  btnZoomIn?.addEventListener('click', () => callbacks.onZoomStep?.(1));
  btnZoomOut?.addEventListener('click', () => callbacks.onZoomStep?.(-1));
  btnInsertCoin?.addEventListener('click', () => callbacks.onInsertCoin?.());
  btnStaffReset?.addEventListener('click', () => callbacks.onStaffReset?.());
  btnMute?.addEventListener('click', () => callbacks.onToggleMute?.());
  btnTrophyShelf?.addEventListener('click', () => openTrophyShelf());
  btnCloseTrophy?.addEventListener('click', () => closeTrophyShelf());
  trophyBackdrop?.addEventListener('click', () => closeTrophyShelf());

  btnOperatorToggle?.addEventListener('click', () => setOperatorOpen(!operatorOpen));
  btnCloseOperator?.addEventListener('click', () => setOperatorOpen(false));

  doc.addEventListener?.('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (trophyModal && !trophyModal.hidden) {
      closeTrophyShelf();
    } else if (winBanner && !winBanner.hidden) {
      hideWinBanner();
    }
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
  btnWinPlayAgain?.addEventListener('click', (e) => {
    e?.stopPropagation?.();
    hideWinBanner();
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
      dropDepth: Number(tuning.dropDepth ?? TUNING_DEFAULTS.dropDepth),
    };

    if (sliderGrip) sliderGrip.value = resolved.gripStrength.toFixed(2);
    if (valueGrip) valueGrip.textContent = resolved.gripStrength.toFixed(2);

    if (sliderFriction) sliderFriction.value = resolved.clawFriction.toFixed(2);
    if (valueFriction) valueFriction.textContent = resolved.clawFriction.toFixed(2);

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
  sliderDepth?.addEventListener('input', handleSliderInput);

  for (const btn of presetButtons) {
    btn.addEventListener('click', () => {
      const key = btn.getAttribute?.('data-preset') ?? btn.dataset?.preset;
      const preset = TUNING_PRESETS[key];
      if (!preset) return;
      const next = {
        gripStrength: preset.gripStrength,
        clawFriction: preset.clawFriction,
        dropDepth: preset.dropDepth,
      };
      updateTuning(next);
      callbacks.onTuningChange?.(next);
    });
  }

  function updateInspectMode(mode = 'wide') {
    const map = [
      [btnInspectWide, mode === 'wide'],
      [btnInspectPrizes, mode === 'prizes'],
      [btnInspectClaw, mode === 'claw'],
    ];
    for (const [btn, active] of map) {
      btn?.classList?.toggle('is-active', active);
      btn?.setAttribute?.('aria-pressed', active ? 'true' : 'false');
    }
  }

  function updateMachineState(state, cameraView) {
    if (statusPill) {
      statusPill.textContent = STATUS_LABELS[state] ?? String(state);
      statusPill.setAttribute('data-state', String(state));
    }

    const canInspect = state === STATES.IDLE;
    for (const btn of [btnInspectWide, btnInspectPrizes, btnInspectClaw, btnZoomIn, btnZoomOut]) {
      if (btn) btn.disabled = !canInspect;
    }
    if (!canInspect) {
      updateInspectMode('wide');
    }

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
      btnMoveZTitle.textContent = isEarlyStop ? 'STOP & GRAB!' : 'MOVE BACK ↑';
    }
    if (btnMoveZHint) {
      btnMoveZHint.textContent = isEarlyStop ? 'Tap W / ↑' : 'Hold W / ↑';
    }

    if (cameraView && cameraViewLabel) {
      cameraViewLabel.textContent = cameraView === CAMERA_VIEWS.SIDE
        ? 'SIDE VIEW'
        : 'FRONT VIEW';
    }
  }

  function createTrophyCard(item) {
    const won = Boolean(item.won || (item.count ?? 0) > 0);
    const card = doc.createElement('div');
    card.classList.add('trophy-card', won ? 'is-won' : 'is-locked');
    card.setAttribute('data-prize-id', item.id);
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
    if (won) {
      emblem.style.setProperty('--prize-color', item.color ?? '#dc2626');
    }
    emblem.innerHTML = renderPrizeSvg(item, won);

    const info = doc.createElement('div');
    info.classList.add('trophy-info');

    const name = doc.createElement('div');
    name.classList.add('trophy-name');
    name.textContent = won ? item.name : '???';

    const jp = doc.createElement('div');
    jp.classList.add('trophy-jp');
    jp.textContent = won ? (item.jpName ?? '') : 'Unclaimed Prize';

    const tags = doc.createElement('div');
    tags.classList.add('trophy-tags');

    const rarity = doc.createElement('span');
    rarity.classList.add('rarity-badge');
    rarity.setAttribute('data-rarity', item.rarity ?? 'Common');
    rarity.textContent = item.rarity ?? 'Common';
    tags.appendChild(rarity);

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

      if (trophyBadge) trophyBadge.textContent = `${wonCount}/${total}`;
      if (trophyProgress) trophyProgress.textContent = `${wonCount} / ${total} Collected`;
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

  function setMuted(muted) {
    if (!btnMute) return;
    const isMuted = Boolean(muted);
    btnMute.textContent = isMuted ? '🔇' : '🔊';
    btnMute.setAttribute('aria-pressed', isMuted ? 'true' : 'false');
  }

  function hideWinBanner() {
    if (winBannerTimer !== null) {
      clearTimeout(winBannerTimer);
      winBannerTimer = null;
    }
    setVisible(winBanner, false);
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
      winBannerRarity.setAttribute('data-rarity', rarity);
    }
    if (winBannerEmblem) {
      winBannerEmblem.style.setProperty('--emblem-color', prize.color ?? '#dc2626');
      winBannerEmblem.innerHTML = renderPrizeSvg(prize, true);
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
        winBannerStatus.textContent = '★ NEW PRIZE! ★';
        winBannerStatus.setAttribute('data-status', 'new');
      } else if (Number.isFinite(resolvedCount) && resolvedCount >= 1) {
        winBannerStatus.textContent = `×${resolvedCount} IN COLLECTION!`;
        winBannerStatus.setAttribute('data-status', 'collected');
      } else {
        winBannerStatus.textContent = '★ PRIZE GET! ★';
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
        const winsSuffix = Number.isFinite(resolvedWins) ? ` · Total Wins: ${resolvedWins}` : '';
        winBannerProgressText.textContent = `Collection: ${resolvedCollected} / ${resolvedCatalog} (${pct}%)${winsSuffix}`;
      }
    } else {
      if (winBannerProgressFill) {
        winBannerProgressFill.style.width = '100%';
        winBannerProgressFill.style.setProperty?.('width', '100%');
      }
      if (winBannerProgressText) {
        winBannerProgressText.textContent = Number.isFinite(resolvedWins)
          ? `Total Wins: ${resolvedWins}`
          : 'Added to Trophy Shelf!';
      }
    }

    setVisible(btnWinReplay, Boolean(meta.hasReplay));
    setVisible(winBanner, true);
    winBannerTimer = setTimeout(() => {
      hideWinBanner();
    }, winBannerDurationMs);
  }

  function setReplayBarState({ active = false, progress = 0, speed = 0.65 } = {}) {
    setVisible(replayBar, Boolean(active));
    if (replayProgressFill) {
      const pct = Math.max(0, Math.min(100, Math.round(progress * 100)));
      replayProgressFill.style.width = `${pct}%`;
      replayProgressFill.style.setProperty?.('width', `${pct}%`);
    }
    if (btnReplaySpeed) {
      btnReplaySpeed.textContent = speed < 0.9 ? `${speed.toFixed(2)}× Slow` : '1.0× Normal';
    }
  }

  function showToast(message, variant = 'info') {
    if (!arcadeToast) return;
    if (toastTimer !== null) {
      clearTimeout(toastTimer);
      toastTimer = null;
    }

    arcadeToast.textContent = String(message ?? '');
    arcadeToast.setAttribute('data-variant', variant);
    setVisible(arcadeToast, true);

    toastTimer = setTimeout(() => {
      toastTimer = null;
      setVisible(arcadeToast, false);
    }, toastDurationMs);
  }

  function openTrophyShelf() {
    selectedTrophyId = null;
    updateShelfShowcaseChrome(null);
    setVisible(trophyModal, true);
    callbacks.onTrophyShelfOpen?.(trophy3dStage);
  }

  function closeTrophyShelf() {
    selectedTrophyId = null;
    setVisible(trophyModal, false);
    callbacks.onTrophyShelfClose?.();
  }

  function setOperatorOpen(open) {
    operatorOpen = Boolean(open);
    if (operatorDrawer) {
      operatorDrawer.classList.toggle('closed', !operatorOpen);
      operatorDrawer.setAttribute('aria-hidden', operatorOpen ? 'false' : 'true');
    }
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
  updateTuning(TUNING_DEFAULTS);
  updateProngCount(TUNING_DEFAULTS.prongCount ?? 2);

  return {
    updateMachineState,
    updateInspectMode,
    updateEconomy,
    updateTuning,
    updateProngCount,
    updateTelemetry,
    setMuted,
    showWinBanner,
    setReplayBarState,
    showToast,
    openTrophyShelf,
    closeTrophyShelf,
    setOperatorOpen,
    isOperatorOpen,
  };
}
