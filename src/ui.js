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
  [STATES.DROPPING]: 'DROPPING!',
  [STATES.GRABBING]: 'GRABBING!',
  [STATES.LIFTING]: 'LIFTING!',
  [STATES.RETURNING]: 'RETURNING',
  [STATES.RELEASING]: 'RELEASING',
});

const TYPE_GLYPHS = Object.freeze({
  box: '◈',
  plushie: '♥',
  capsule: '●',
  golden: '★',
});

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
      return `<svg viewBox="0 0 28 28" width="28" height="28" fill="none" aria-hidden="true">
        <circle cx="8.5" cy="8.5" r="3.2" fill="${fillAccent}" stroke="${stroke}" stroke-width="1.7"${dash}/>
        <circle cx="19.5" cy="8.5" r="3.2" fill="${fillAccent}" stroke="${stroke}" stroke-width="1.7"${dash}/>
        <ellipse cx="14" cy="15.5" rx="8.2" ry="7.2" fill="${fillSoft}" stroke="${stroke}" stroke-width="1.8"${dash}/>
        ${won ? `<circle cx="11.2" cy="14.5" r="1.15" fill="#ffffff"/><circle cx="16.8" cy="14.5" r="1.15" fill="#ffffff"/><ellipse cx="14" cy="17.2" rx="2.6" ry="1.8" fill="${accent}"/><path d="M12.8 17c.7.9 1.7.9 2.4 0" stroke="#1e293b" stroke-width="1.2" stroke-linecap="round"/>` : `<path d="M11 15h1.5m3 0H17" stroke="${stroke}" stroke-width="1.5" stroke-linecap="round"/>`}
      </svg>`;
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
  const winBannerDurationMs = options.winBannerDurationMs ?? 3600;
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
  const btnMoveX = doc.getElementById('btn-move-x');
  const btnMoveZ = doc.getElementById('btn-move-z');

  const winBanner = doc.getElementById('win-banner');
  const winBannerName = doc.getElementById('win-banner-name');
  const winBannerJp = doc.getElementById('win-banner-jp');
  const winBannerRarity = doc.getElementById('win-banner-rarity');
  const winBannerEmblem = doc.getElementById('win-banner-emblem');

  const arcadeToast = doc.getElementById('arcade-toast');

  const trophyModal = doc.getElementById('trophy-modal');
  const trophyBackdrop = doc.getElementById('trophy-backdrop');
  const btnCloseTrophy = doc.getElementById('btn-close-trophy');
  const trophyProgress = doc.getElementById('trophy-progress');
  const trophyGrid = doc.getElementById('trophy-grid');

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
  const presetButtons = [...(doc.querySelectorAll?.('[data-preset]') ?? [])];

  let operatorOpen = false;
  let winBannerTimer = null;
  let toastTimer = null;

  const holdX = bindHoldButton(btnMoveX, callbacks.onButton1Down, callbacks.onButton1Up);
  const holdZ = bindHoldButton(btnMoveZ, callbacks.onButton2Down, callbacks.onButton2Up);

  btnCameraToggle?.addEventListener('click', () => callbacks.onToggleCamera?.());
  btnInsertCoin?.addEventListener('click', () => callbacks.onInsertCoin?.());
  btnStaffReset?.addEventListener('click', () => callbacks.onStaffReset?.());
  btnMute?.addEventListener('click', () => callbacks.onToggleMute?.());
  btnTrophyShelf?.addEventListener('click', () => openTrophyShelf());
  btnCloseTrophy?.addEventListener('click', () => closeTrophyShelf());
  trophyBackdrop?.addEventListener('click', () => closeTrophyShelf());

  btnOperatorToggle?.addEventListener('click', () => setOperatorOpen(!operatorOpen));
  btnCloseOperator?.addEventListener('click', () => setOperatorOpen(false));

  doc.addEventListener?.('keydown', (e) => {
    if (e.key === 'Escape' && trophyModal && !trophyModal.hidden) {
      closeTrophyShelf();
    }
  });

  winBanner?.addEventListener('click', () => hideWinBanner());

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

  function updateMachineState(state, cameraView) {
    if (statusPill) {
      statusPill.textContent = STATUS_LABELS[state] ?? String(state);
      statusPill.setAttribute('data-state', String(state));
    }

    const mode1 = state === STATES.IDLE
      ? 'ready'
      : state === STATES.MOVING_X
        ? 'active'
        : 'locked';
    const mode2 = state === STATES.WAIT_Z
      ? 'ready'
      : state === STATES.MOVING_Z
        ? 'active'
        : 'locked';

    if (mode1 === 'locked') holdX.clearHold();
    if (mode2 === 'locked') holdZ.clearHold();

    applyButtonMode(btnMoveX, mode1);
    applyButtonMode(btnMoveZ, mode2);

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

    const emblem = doc.createElement('div');
    emblem.classList.add('trophy-emblem');
    if (won) {
      emblem.style.setProperty('--prize-color', item.color ?? '#ff3b9a');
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
    }

    if (Array.isArray(trophyShelf)) {
      const wonCount = trophyShelf.filter((item) => item.won || (item.count ?? 0) > 0).length;
      const total = trophyShelf.length;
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
  }

  function showWinBanner(prize) {
    if (!winBanner || !prize) return;
    if (winBannerTimer !== null) {
      clearTimeout(winBannerTimer);
      winBannerTimer = null;
    }

    if (winBannerName) winBannerName.textContent = prize.name ?? 'Mystery Prize';
    if (winBannerJp) winBannerJp.textContent = prize.jpName ?? '';
    if (winBannerRarity) {
      const rarity = prize.rarity ?? 'Common';
      winBannerRarity.textContent = rarity;
      winBannerRarity.setAttribute('data-rarity', rarity);
    }
    if (winBannerEmblem) {
      winBannerEmblem.style.setProperty('--emblem-color', prize.color ?? '#ff3b9a');
      winBannerEmblem.textContent = TYPE_GLYPHS[prize.type] ?? '★';
    }

    setVisible(winBanner, true);
    winBannerTimer = setTimeout(() => {
      winBannerTimer = null;
      setVisible(winBanner, false);
    }, winBannerDurationMs);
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
    setVisible(trophyModal, true);
  }

  function closeTrophyShelf() {
    setVisible(trophyModal, false);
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

  function updateTelemetry({ torqueNm, prongAngles, clawPos } = {}) {
    if (teleTorque && Number.isFinite(Number(torqueNm))) {
      teleTorque.textContent = `${Number(torqueNm).toFixed(2)} N·m`;
    }

    if (teleAngles && prongAngles) {
      const leftRad = Array.isArray(prongAngles) ? prongAngles[0] : prongAngles.left;
      const rightRad = Array.isArray(prongAngles) ? prongAngles[1] : prongAngles.right;
      if (Number.isFinite(Number(leftRad)) && Number.isFinite(Number(rightRad))) {
        const toDeg = (rad) => Math.round((Number(rad) * 180) / Math.PI);
        teleAngles.textContent = `${toDeg(leftRad)}° / ${toDeg(rightRad)}°`;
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

  return {
    updateMachineState,
    updateEconomy,
    updateTuning,
    updateTelemetry,
    setMuted,
    showWinBanner,
    showToast,
    openTrophyShelf,
    closeTrophyShelf,
    setOperatorOpen,
    isOperatorOpen,
  };
}
