import { STATES, TUNING_DEFAULTS, PRIZE_CATALOG } from './src/config.js';
import { createStateMachine } from './src/stateMachine.js';
import { createEconomy } from './src/economy.js';
import { createPhysicsWorld } from './src/physics.js';
import { createArcadeScene } from './src/scene.js';
import { createAudioEngine } from './src/audio.js';
import { createUI } from './src/ui.js';
import { createReplayRecorder } from './src/replay.js';

const canvas = document.getElementById('game-canvas');
const audio = createAudioEngine();
const economy = createEconomy();
const scene = createArcadeScene(canvas);
const replayRecorder = createReplayRecorder({ sampleHz: 30, maxFrames: 480 });

let activeReplayPlayer = null;
let replayConfettiFired = false;
let lastWinMeta = null;

let ui = null;
let sm = null;
let lastContactSoundAt = 0;
let lastBounceSoundAt = 0;

// Track physical hold state for 3D arcade button caps on cabinet deck
const heldButtons = { btn1: false, btn2: false };

// Track whether any prize was lifted meaningfully during this turn for "SO CLOSE!" near-miss drama
let turnWonPrize = false;
let turnMaxLiftByPrize = new Map();

// Unlock Web Audio API & start cheerful Japanese Namco arcade BGM on the very first valid user gesture!
let bgmStarted = false;
let audioUnlockedAt = 0;
function unlockAndStartAudio() {
  const wasRunning = audio.isRunning?.() ?? false;
  audio.unlock();
  if (!wasRunning && (audio.isRunning?.() ?? false)) {
    audioUnlockedAt = performance.now();
  }
  if (!audio.isMuted() && (!bgmStarted || !audio.isBgmPlaying())) {
    bgmStarted = true;
    audio.startBgm?.();
  }
}
for (const evt of ['pointerdown', 'pointerup', 'mousedown', 'touchstart', 'touchend', 'keydown', 'click']) {
  window.addEventListener(evt, unlockAndStartAudio, { passive: true });
}

const physics = createPhysicsWorld({
  catalog: PRIZE_CATALOG,
  onClawContact: () => {
    const now = performance.now();
    if (now - lastContactSoundAt > 150) {
      lastContactSoundAt = now;
      audio.playClawContact?.();
    }
  },
  onPrizeBounce: (impact) => {
    const now = performance.now();
    if (now - lastBounceSoundAt > 200) {
      lastBounceSoundAt = now;
      audio.playPrizeBounce?.(Math.min(1.4, impact / 2.2));
    }
  },
  onGripLoosen: () => {
    audio.playGripLoosen?.();
  },
  onChuteThud: (impact) => {
    const intensity = Math.min(1.5, Math.max(0.35, impact / 3.5));
    audio.playChuteThud(intensity);
  },
  onPrizeWon: (prize) => {
    turnWonPrize = true;
    // Capture final winning frame & freeze instant 3D replay!
    captureReplaySnapshot(1 / 30);
    replayRecorder.freezeWinReplay(prize);
    replayRecorder.stopRecording();
    const hasReplay = replayRecorder.hasWinReplay();

    const entry = economy.recordWin(prize);
    const eco = economy.getState();
    const shelf = economy.getTrophyShelf();
    const collectedCount = shelf.filter((item) => item.won || item.count > 0).length;
    audio.playWinJingle();
    scene.triggerWinCelebration(5.2);
    lastWinMeta = {
      prize,
      meta: {
        isNew: entry.count === 1,
        count: entry.count,
        collectedCount,
        totalCatalog: shelf.length,
        totalWins: eco.totalWins,
        hasReplay,
      },
    };
    if (ui) {
      ui.showWinBanner(prize, lastWinMeta.meta);
      // Mount live zoomed-in rotating 3D prize turntable inside the GET celebration showcase!
      const emblemEl = document.getElementById('win-banner-emblem');
      if (emblemEl) {
        scene.mountPrizeShowcase(prize, emblemEl);
      }
    }
  },
});

function captureReplaySnapshot(dt) {
  if (!replayRecorder.isRecording()) return;
  const claw = physics.getClawBodies();
  const target = sm ? sm.getGantryTarget() : physics.getGantryTarget();
  replayRecorder.captureFrame(dt, {
    state: sm ? sm.getState() : STATES.IDLE,
    gantry: { x: target.x, z: target.z },
    head: {
      p: [claw.head.position.x, claw.head.position.y, claw.head.position.z],
      q: [claw.head.quaternion.x, claw.head.quaternion.y, claw.head.quaternion.z, claw.head.quaternion.w],
    },
    prongs: claw.prongs.map((b) => ({
      p: [b.position.x, b.position.y, b.position.z],
      q: [b.quaternion.x, b.quaternion.y, b.quaternion.z, b.quaternion.w],
    })),
    prongYaws: claw.prongYaws,
    prizes: physics.getPrizes().map((p) => ({
      spec: p.spec,
      p: [p.body.position.x, p.body.position.y, p.body.position.z],
      q: [p.body.quaternion.x, p.body.quaternion.y, p.body.quaternion.z, p.body.quaternion.w],
    })),
  });
}

function startWinReplay() {
  if (!replayRecorder.hasWinReplay()) return;
  unlockAndStartAudio();
  activeReplayPlayer = replayRecorder.createPlayer({ speed: 0.65 });
  replayConfettiFired = false;
  audio.playCameraSwitch?.();
  ui?.setReplayBarState({ active: true, progress: 0, speed: activeReplayPlayer.getSpeed() });
}

function exitWinReplay() {
  if (!activeReplayPlayer) return;
  activeReplayPlayer = null;
  replayConfettiFired = false;
  scene.clearZoomAndTracking();
  ui?.setReplayBarState({ active: false });
  ui?.updateInspectMode('wide');
}

function syncAudioForState(nextState) {
  audio.stopMotor();
  audio.stopClawTone();

  switch (nextState) {
    case STATES.MOVING_X:
      audio.startMotor('X');
      break;
    case STATES.MOVING_Z:
      audio.startMotor('Z');
      break;
    case STATES.DROPPING:
      audio.startClawTone('DROP');
      break;
    case STATES.GRABBING:
      audio.playClawClack();
      break;
    case STATES.LIFTING:
      audio.startClawTone('LIFT');
      break;
    case STATES.RETURNING:
      audio.startMotor('RETURN');
      break;
    case STATES.RELEASING:
      audio.playClawClack();
      break;
    default:
      break;
  }
}

sm = createStateMachine({
  canStartPlay: () => economy.canAffordPlay(),
  onStartPlay: () => {
    exitWinReplay();
    economy.spendForPlay();
    turnWonPrize = false;
    turnMaxLiftByPrize = new Map(
      physics.getPrizes().map((p) => [p.spec.id, { startY: p.body.position.y, maxY: p.body.position.y }])
    );
    replayRecorder.startRecording();
    captureReplaySnapshot(1 / 30);
  },
  onNoFunds: () => {
    audio.playNoFunds();
    if (ui) {
      ui.showToast('INSERT COIN! (¥100 / play)', 'warn');
    }
  },
  onStateChange: (nextState, prevState) => {
    physics.setClawState(nextState);
    syncAudioForState(nextState);

    // Authentic Japanese arcade lock & rail-limit chimes!
    if (prevState === STATES.MOVING_X && nextState === STATES.WAIT_Z) {
      if (heldButtons.btn1) {
        audio.playRailLimit?.(); // auto-locked at maxX rail stop!
      } else {
        audio.playAxisLock?.('X');
      }
    } else if (prevState === STATES.MOVING_Z && nextState === STATES.DROPPING) {
      if (heldButtons.btn2) {
        audio.playRailLimit?.(); // auto-locked at minZ rail stop!
      } else {
        audio.playAxisLock?.('Z');
      }
    }

    if (nextState !== STATES.MOVING_X) heldButtons.btn1 = false;
    if (nextState !== STATES.MOVING_Z) heldButtons.btn2 = false;
    if (nextState === STATES.IDLE && prevState === STATES.RELEASING && !turnWonPrize) {
      replayRecorder.stopRecording();
      // Check if a prize was lifted meaningfully and slipped/dropped near the chute lip!
      let wasClose = false;
      for (const p of physics.getPrizes()) {
        const rec = turnMaxLiftByPrize.get(p.spec.id);
        if (rec && rec.maxY - rec.startY > 0.14) {
          wasClose = true;
          break;
        }
      }
      if (wasClose && ui) {
        audio.playNearMiss?.();
        ui.showToast('SO CLOSE! おしい！ — Try nudging it in!', 'info');
      } else {
        audio.playTurnEnd?.();
      }
    }
    if (ui) {
      ui.updateMachineState(nextState, sm.getCameraView());
    }
  },
  onCameraChange: (view) => {
    scene.setCameraView(view);
    audio.playCameraSwitch?.();
    if (ui) {
      ui.updateMachineState(sm.getState(), view);
    }
  },
});

function handleButton1Down() {
  unlockAndStartAudio();
  if (sm.getState() === STATES.IDLE) {
    const started = sm.pressButton1();
    if (started) {
      heldButtons.btn1 = true;
      audio.playButtonClick();
    }
  }
}

function handleButton1Up() {
  heldButtons.btn1 = false;
  if (sm.getState() === STATES.MOVING_X) {
    sm.releaseButton1();
  }
}

function handleButton2Down() {
  unlockAndStartAudio();
  const state = sm.getState();
  if (state === STATES.WAIT_Z) {
    const started = sm.pressButton2();
    if (started) {
      heldButtons.btn2 = true;
      audio.playButtonClick();
    }
  } else if (state === STATES.DROPPING) {
    // Authentic Japanese arcade early-grab stop (kakou teishi / 下降停止)!
    const stopped = sm.pressButton2();
    if (stopped) {
      audio.playAxisLock?.('Z');
    }
  }
}

function handleButton2Up() {
  heldButtons.btn2 = false;
  if (sm.getState() === STATES.MOVING_Z) {
    sm.releaseButton2();
  }
}

function handleToggleCamera() {
  unlockAndStartAudio();
  sm.toggleCameraView();
}

function handleInsertCoin() {
  unlockAndStartAudio();
  economy.insertCoins();
  audio.playCoinInsert();
  ui.showToast('+¥500 INSERTED!', 'success');
}

function handleStaffReset() {
  unlockAndStartAudio();
  physics.resetPrizes();
  audio.playStaffReset();
  ui.showToast('STAFF RESET — PRIZES RESTOCKED!', 'info');
}

function handleToggleMute() {
  const wasRunning = audio.isRunning?.() ?? false;
  const justUnlockedByThisClick = audioUnlockedAt > 0 && performance.now() - audioUnlockedAt < 450;
  audio.unlock();
  // If this click was the gesture that just unlocked browser audio, keep sound ON and play a bright chime!
  if ((!wasRunning || justUnlockedByThisClick) && !audio.isMuted()) {
    audioUnlockedAt = 0;
    bgmStarted = true;
    audio.startBgm?.();
    audio.playCoinInsert();
    ui.setMuted(false);
    ui.showToast('🔊 ARCADE SOUND ON!', 'success');
    return;
  }
  const nextMuted = !audio.isMuted();
  audio.setMuted(nextMuted);
  if (!nextMuted) {
    bgmStarted = true;
    audio.startBgm?.();
    audio.playButtonClick();
    ui.showToast('🔊 SOUND ON', 'info');
  } else {
    ui.showToast('🔇 SOUND MUTED', 'info');
  }
  ui.setMuted(nextMuted);
}

function handleTuningChange(nextTuning) {
  physics.setTuning(nextTuning);
  ui.updateTuning(physics.getTuning());
}

function handleProngCountChange(count) {
  unlockAndStartAudio();
  const resolved = physics.setProngCount(count);
  ui.updateProngCount(resolved);
  audio.playButtonClick();
  ui.showToast(`${resolved}-PRONG CLAW ACTIVE`, 'info');
}

function handleInspectModeChange(mode) {
  unlockAndStartAudio();
  if (sm.getState() !== STATES.IDLE) return;
  const resolved = scene.setInspectMode(mode);
  ui.updateInspectMode(resolved);
  audio.playCameraSwitch?.();
}

function handleZoomStep(delta) {
  unlockAndStartAudio();
  if (sm.getState() !== STATES.IDLE) return;
  scene.adjustZoom(delta);
  ui.updateInspectMode(scene.getInspectMode());
}

ui = createUI({
  onButton1Down: handleButton1Down,
  onButton1Up: handleButton1Up,
  onButton2Down: handleButton2Down,
  onButton2Up: handleButton2Up,
  onToggleCamera: handleToggleCamera,
  onInspectModeChange: handleInspectModeChange,
  onZoomStep: handleZoomStep,
  onInsertCoin: handleInsertCoin,
  onStaffReset: handleStaffReset,
  onToggleMute: handleToggleMute,
  onTuningChange: handleTuningChange,
  onProngCountChange: handleProngCountChange,
  onWatchReplay: startWinReplay,
  onReplayToggleSpeed: () => {
    if (!activeReplayPlayer) return;
    const nextSpeed = activeReplayPlayer.getSpeed() < 0.9 ? 1.0 : 0.65;
    activeReplayPlayer.setSpeed(nextSpeed);
    audio.playButtonClick();
    ui.setReplayBarState({ active: true, progress: activeReplayPlayer.getProgress(), speed: nextSpeed });
  },
  onReplayRestart: () => {
    if (!activeReplayPlayer) return;
    activeReplayPlayer.restart();
    replayConfettiFired = false;
    audio.playButtonClick();
  },
  onReplayExit: exitWinReplay,
  onWinBannerClose: () => scene.unmountPrizeShowcase(),
  onTrophyShelfOpen: (stageEl) => {
    audio.playButtonClick();
    if (stageEl) {
      scene.mountShelfShowcase(economy.getTrophyShelf(), stageEl, null);
    }
  },
  onTrophyShelfClose: () => {
    scene.unmountShelfShowcase();
  },
  onSelectTrophy: (prize, stageEl) => {
    audio.playCameraSwitch?.();
    if (stageEl) {
      scene.mountShelfShowcase(economy.getTrophyShelf(), stageEl, prize ? prize.id : null);
    }
  },
});

// Subscribe UI to economy updates
economy.subscribe((ecoState) => {
  ui.updateEconomy(ecoState, economy.getTrophyShelf());
});

// Initial UI sync
ui.updateEconomy(economy.getState(), economy.getTrophyShelf());
ui.updateMachineState(sm.getState(), sm.getCameraView());
ui.updateTuning(physics.getTuning());
ui.updateProngCount(physics.getProngCount());
ui.setMuted(audio.isMuted());

// Prevent accidental iOS Safari double-tap & multi-touch pinch-to-zoom (which can get stuck zoomed on iOS!)
for (const evt of ['gesturestart', 'gesturechange', 'gestureend']) {
  document.addEventListener(evt, (e) => e.preventDefault(), { passive: false });
}
document.addEventListener('touchstart', (e) => {
  if (e.touches && e.touches.length > 1) {
    e.preventDefault();
  }
}, { passive: false });
let lastTouchEndAt = 0;
document.addEventListener('touchend', (e) => {
  const now = performance.now();
  // Buttons & inputs already disable double-tap zoom via CSS `touch-action: manipulation`
  // without suppressing rapid click events; guard canvas/non-button double-taps here.
  if (now - lastTouchEndAt <= 320 && !e.target?.closest?.('button, input, .trophy-grid, .operator-drawer')) {
    e.preventDefault();
  }
  lastTouchEndAt = now;
}, { passive: false });

// Mouse wheel zoom & click-a-plushie to inspect up close while observing in IDLE!
canvas.addEventListener('wheel', (e) => {
  if (sm.getState() !== STATES.IDLE) return;
  e.preventDefault();
  handleZoomStep(e.deltaY < 0 ? 1 : -1);
}, { passive: false });

canvas.addEventListener('click', (e) => {
  if (sm.getState() !== STATES.IDLE || activeReplayPlayer) return;
  unlockAndStartAudio();
  const picked = scene.pickPrizeAtClientPoint(e.clientX, e.clientY, physics);
  ui.updateInspectMode(scene.getInspectMode());
  if (picked) {
    audio.playCameraSwitch?.();
    ui.showToast(`INSPECTING: ${picked.name}`, 'info');
  }
});

// Keyboard controls
window.addEventListener('keydown', (e) => {
  if (e.repeat) return;
  const tag = e.target?.tagName;
  const isRangeInput = tag === 'INPUT' && e.target.type === 'range';

  if (e.code === 'Escape') {
    if (activeReplayPlayer) {
      exitWinReplay();
      return;
    }
    ui.closeTrophyShelf();
    if (sm.getState() === STATES.IDLE && scene.getInspectMode() !== 'wide') {
      handleInspectModeChange('wide');
    }
    return;
  }

  if (e.code === 'Space' || e.code === 'KeyV') {
    if (tag !== 'INPUT') {
      e.preventDefault();
      handleToggleCamera();
    }
    return;
  }

  if (isRangeInput) return;

  if (sm.getState() === STATES.IDLE) {
    if (e.code === 'Equal' || e.code === 'NumpadAdd') {
      handleZoomStep(1);
      return;
    }
    if (e.code === 'Minus' || e.code === 'NumpadSubtract') {
      handleZoomStep(-1);
      return;
    }
  }

  if (e.code === 'KeyD' || e.code === 'ArrowRight') {
    e.preventDefault();
    handleButton1Down();
  } else if (e.code === 'KeyW' || e.code === 'ArrowUp') {
    e.preventDefault();
    handleButton2Down();
  }
});

window.addEventListener('keyup', (e) => {
  if (e.code === 'KeyD' || e.code === 'ArrowRight') {
    handleButton1Up();
  } else if (e.code === 'KeyW' || e.code === 'ArrowUp') {
    handleButton2Up();
  }
});

window.addEventListener('blur', () => {
  if (heldButtons.btn1) handleButton1Up();
  if (heldButtons.btn2) handleButton2Up();
});

// Fixed-timestep physics + smooth render loop
const FIXED_DT = 1 / 120;
let accumulator = 0;
let lastTime = performance.now();

function tick(now) {
  requestAnimationFrame(tick);

  const frameDt = Math.min((now - lastTime) / 1000, 0.05);
  lastTime = now;

  // Live 3D Win Replay playback mode (pauses live physics & replays recorded grab in full 3D!)
  if (activeReplayPlayer) {
    const frame = activeReplayPlayer.step(frameDt);
    const progress = activeReplayPlayer.getProgress();
    if (progress >= 0.92 && !replayConfettiFired) {
      replayConfettiFired = true;
      scene.triggerWinCelebration(2.4);
    }
    scene.renderReplayFrame(frameDt, frame, activeReplayPlayer.wonPrize?.id);
    ui.setReplayBarState({ active: true, progress, speed: activeReplayPlayer.getSpeed() });
    return;
  }

  accumulator += frameDt;

  // Step state machine & sync gantry target into physics
  sm.step(frameDt);
  const target = sm.getGantryTarget();
  physics.setGantryTarget(target.x, target.z);

  // Fixed substeps for rock-solid cannon-es contact stability
  while (accumulator >= FIXED_DT) {
    const res = physics.step(FIXED_DT);
    if (res.dropComplete && sm.getState() === STATES.DROPPING) {
      sm.advanceFromDropping();
    }
    if (res.liftComplete && sm.getState() === STATES.LIFTING) {
      sm.advanceFromLifting();
    }
    accumulator -= FIXED_DT;
  }

  captureReplaySnapshot(frameDt);

  // Track lift progress for near-miss detection & update live operator telemetry
  const st = sm.getState();
  if (st === STATES.LIFTING || st === STATES.RETURNING) {
    for (const p of physics.getPrizes()) {
      const rec = turnMaxLiftByPrize.get(p.spec.id);
      if (rec && p.body.position.y > rec.maxY) {
        rec.maxY = p.body.position.y;
      }
    }
  }
  if (ui.isOperatorOpen()) {
    const headPos = physics.getClawBodies().head.position;
    ui.updateTelemetry?.({
      torqueNm: physics.getActiveTorqueNm(),
      gripPhase: physics.getGripPhase(),
      prongAngles: physics.getProngAngles(),
      clawPos: { x: headPos.x, y: headPos.y, z: headPos.z },
    });
  }

  // Update 3D arcade console buttons & render scene (passes state for grab/lift/return close-up tracking camera!)
  scene.setButtonVisualState({
    btn1Pressed: heldButtons.btn1,
    btn2Pressed: heldButtons.btn2,
    btn1Enabled: sm.isButton1Enabled(),
    btn2Enabled: sm.isButton2Enabled(),
  });
  scene.update(frameDt, physics, st);
}

requestAnimationFrame(tick);

// Clean read/inspection bridge for automated playtest harness
window.__GAME__ = {
  getState: () => sm.getState(),
  getCameraView: () => sm.getCameraView(),
  getGantryTarget: () => sm.getGantryTarget(),
  getEconomy: () => economy.getState(),
  getTrophyShelf: () => economy.getTrophyShelf(),
  getTuning: () => physics.getTuning(),
  setTuning: (t) => handleTuningChange(t),
  getProngCount: () => physics.getProngCount(),
  setProngCount: (n) => handleProngCountChange(n),
  setInspectMode: (m) => handleInspectModeChange(m),
  getCameraFocusState: () => scene.getCameraFocusState(),
  hasWinReplay: () => replayRecorder.hasWinReplay(),
  startWinReplay,
  exitWinReplay,
  getClawPos: () => {
    const p = physics.getClawBodies().head.position;
    return { x: p.x, y: p.y, z: p.z };
  },
  getProngAngles: () => physics.getProngAngles(),
  getPrizes: () =>
    physics.getPrizes().map((p) => ({
      id: p.spec.id,
      name: p.spec.name,
      type: p.spec.type,
      x: p.body.position.x,
      y: p.body.position.y,
      z: p.body.position.z,
    })),
  isCelebrating: () => scene.isCelebrating(),
  getAudioState: () => ({ muted: audio.isMuted(), bgmPlaying: audio.isBgmPlaying() }),
  dropPrizeIntoChute: (id) => {
    const p = physics.getPrizes().find((x) => (id ? x.spec.id === id : true));
    if (p) {
      p.body.position.set(-0.825, 0.35, 0.525);
      p.body.velocity.set(0, -1.5, 0);
      p.body.wakeUp();
    }
  },
  defaults: TUNING_DEFAULTS,
};
