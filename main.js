import { CABINET, CAMERA_VIEWS, STATES, TUNING_DEFAULTS, TUNING_PRESETS, PRIZE_CATALOG } from './src/config.js';
import { MACHINES, getMachine } from './src/machines.js';
import { createPayout } from './src/payout.js';
import { createStateMachine } from './src/stateMachine.js';
import { createEconomy } from './src/economy.js';
import { createPhysicsWorld, COLLISION_GROUPS } from './src/physics.js';
import { createArcadeScene } from './src/scene.js';
import { createAudioEngine } from './src/audio.js';
import { createUI, rankOf, rarityStars } from './src/ui.js';
import { createReplayRecorder } from './src/replay.js';
import { createHintSearch } from './src/hint.js';
import { createReplayVideo } from './src/replayVideo.js';

const canvas = document.getElementById('game-canvas');
const audio = createAudioEngine();
const economy = createEconomy();
const scene = createArcadeScene(canvas);
const replayRecorder = createReplayRecorder({ sampleHz: 30, maxFrames: 480 });

const payout = createPayout();
const MACHINE_KEY = 'claw_machine_v1';

function loadMachineId() {
  try {
    return localStorage.getItem(MACHINE_KEY);
  } catch {
    return null;
  }
}

function saveMachineId(id) {
  try {
    localStorage.setItem(MACHINE_KEY, id);
  } catch {
    // private mode or storage disabled: just do not remember
  }
}

let machine = getMachine(loadMachineId());

// Where each machine's prizes lie, so a reload does not undo the progress made on them
const PRIZES_KEY = 'claw_prizes_v1';

function loadSavedPrizes() {
  try {
    const data = JSON.parse(localStorage.getItem(PRIZES_KEY));
    return data && typeof data === 'object' ? data : {};
  } catch {
    return {};
  }
}

const savedPrizes = loadSavedPrizes();
let savedPrizesText = JSON.stringify(savedPrizes);

function savePrizes() {
  const poses = physics.exportPoses();
  // An empty machine has nothing to keep: it comes back restocked
  if (poses) savedPrizes[machine.id] = poses;
  else delete savedPrizes[machine.id];
  const text = JSON.stringify(savedPrizes);
  if (text === savedPrizesText) return;
  savedPrizesText = text;
  try {
    localStorage.setItem(PRIZES_KEY, text);
  } catch {
    // private mode or storage disabled: positions last for this visit only
  }
}

let activeReplayPlayer = null;
let replayConfettiFired = false;
let replayThemeSwapped = false;
let lastWinMeta = null;

const replayVideo = createReplayVideo({
  source: canvas,
  getReplay: () => activeReplayPlayer && {
    prizeName: activeReplayPlayer.wonPrize?.name ?? 'Prize',
    accent: getMachine(activeReplayPlayer.machineId ?? machine.id).theme.accent,
    speed: activeReplayPlayer.getSpeed(),
  },
  restart: () => {
    activeReplayPlayer.restart();
    replayConfettiFired = false;
  },
  watch: () => {
    ui.hideWinBanner();
    startWinReplay();
  },
});

let ui = null;
let sm = null;
let lastContactSoundAt = 0;
let lastBounceSoundAt = 0;

function playContactSound() {
  const now = performance.now();
  if (now - lastContactSoundAt > 150) {
    lastContactSoundAt = now;
    audio.playClawContact?.();
  }
}

// The fingers meeting a prize, once per play. The head, which physics reports, often never touches.
let prongTouched = false;
const listenedProngs = new WeakSet();
function listenForProngContact() {
  prongTouched = false;
  for (const prong of physics.getClawBodies().prongs) {
    if (listenedProngs.has(prong)) continue;
    listenedProngs.add(prong);
    prong.addEventListener('collide', (ev) => {
      if (prongTouched || ev.body?.collisionFilterGroup !== COLLISION_GROUPS.PRIZE) return;
      if (sm.getState() !== STATES.DROPPING && sm.getState() !== STATES.GRABBING) return;
      prongTouched = true;
      playContactSound();
    });
  }
}

// Track physical hold state for 3D arcade button caps on cabinet deck
const heldButtons = { btn1: false, btn2: false };

// Per turn: where every prize stood at the start, for the near-miss message
let turnWonPrize = false;
let turnReplayFrozen = false;
// The won prize whose fall the replay is still recording
let replayTail = null;
// The win card waits for that fall, so it does not cover it
let winCardDue = false;

// Freeze the replay again, now that it holds the whole fall out of sight
function finishReplayTail() {
  if (!replayTail) return;
  replayRecorder.freezeWinReplay(replayTail.prize, { machineId: replayTail.machineId });
  replayRecorder.stopRecording();
  replayTail = null;
  showDueWinCard();
}

function showDueWinCard() {
  if (!winCardDue || !ui) return;
  winCardDue = false;
  ui.showWinBanner(lastWinMeta.prize, lastWinMeta.meta);
  replayVideo.setWinAvailable(lastWinMeta.meta.hasReplay);
  // Mount the rotating prize turntable inside the win banner
  const emblemEl = document.getElementById('win-banner-emblem');
  if (emblemEl) scene.mountPrizeShowcase(lastWinMeta.prize, emblemEl);
}
let turnStartPoses = new Map();
// Seconds the turn has been settling since the claw came home; null when nothing is pending
let settleTime = null;
const SETTLE_SECONDS = 1.5;

let restockPending = false;

// Staff help: offer to put back a prize that is stuck out of reach. Never done unasked.
const STUCK_PLAYS = 2; // payout plays in a row that lifted nothing
const LIFTED_RISE = 0.15;
const dismissedSpots = new Map(); // "machine:prize" -> where it lay when the offer was turned down
const boostMisses = new Map(); // machine id -> { count, prizeId }
let turnBoosted = false;
let turnScored = true;
let turnLifted = false;
let turnAim = null;
let staffPrizeId = null;
let staffCheckAt = 0;

let forcedBoost = false;
// Sim clock, and when the aiming timer last ran out
let simTime = 0;
let expiredAt = -Infinity;
const EXPIRY_GUARD_SECONDS = 0.3;
let idleSince = -Infinity;

// Unlock Web Audio and start the music on the first user gesture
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
  machine,
  catalog: PRIZE_CATALOG,
  onClawContact: playContactSound,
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
  onPrizeWon: (prize) => {
    const secondThisTurn = turnWonPrize && sm.getState() !== STATES.IDLE;
    turnWonPrize = true;
    settleTime = null;
    // Freeze the replay on the first win of a turn. A prize that slides in long
    // after the turn has no recording left.
    if (replayRecorder.isRecording()) {
      turnReplayFrozen = Boolean(replayRecorder.freezeWinReplay(prize, { machineId: machine.id }));
      replayTail = { prize, machineId: machine.id };
    }

    payout.recordWin(machine.id);
    clearHint();
    boostMisses.delete(machine.id);
    turnScored = true;
    updatePayoutStatus();
    physics.setPayoutBoost(false);
    // A featured machine is empty now; the mixed pile only when nothing is left
    if (machine.featuredPrizeId || prizesInPlay().length === 0) restockPending = true;

    const entry = economy.recordWin(prize);
    const eco = economy.getState();
    const shelf = economy.getTrophyShelf();
    const collectedCount = shelf.filter((item) => item.won || item.count > 0).length;
    // The sensor takes the prize before it reaches the pit floor, so the landing is timed from here
    audio.playChuteThud(1, 0.25);
    audio.playWinJingle();
    // The rarer prizes get a longer, fuller shower
    const stars = rarityStars(prize.rarity);
    scene.triggerWinCelebration(5.2 + Math.max(0, stars - 2) * 0.9, stars);
    lastWinMeta = {
      prize,
      meta: {
        isNew: entry.count === 1,
        count: entry.count,
        collectedCount,
        totalCatalog: shelf.length,
        totalWins: eco.totalWins,
        hasReplay: turnReplayFrozen,
      },
    };
    winCardDue = true;
    // With no recording there is no fall to wait for
    if (!replayTail) showDueWinCard();
    if (ui) {
      if (secondThisTurn) ui.showToast('Two prizes in one go.', 'success');
    }
  },
});

function captureReplaySnapshot(dt) {
  // Gone from the machine: stop before a frame without it, so the camera stays where it fell
  if (replayTail && !physics.getPrizes().some((p) => p.spec.id === replayTail.prize.id)) finishReplayTail();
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
      ...posed(p.body),
      parts: p.parts.map((part) => ({ key: part.key, ...posed(part.body) })),
    })),
  });
}

function posed(body) {
  const { position: p, quaternion: q } = body;
  return { p: [p.x, p.y, p.z], q: [q.x, q.y, q.z, q.w] };
}

function startWinReplay() {
  finishReplayTail();
  clearHint();
  if (!replayRecorder.hasWinReplay()) return;
  unlockAndStartAudio();
  replayVideo.reset();
  // Show the replay in the cabinet it was recorded in
  const recordedOn = replayRecorder.getWinReplay().machineId;
  if (recordedOn && recordedOn !== machine.id) {
    scene.setMachine(getMachine(recordedOn), rankOf(getMachine(recordedOn)));
    replayThemeSwapped = true;
  }
  activeReplayPlayer = replayRecorder.createPlayer({ speed: 0.65 });
  syncStaffPrompt();
  replayConfettiFired = false;
  syncLoopSound(sm.getState());
  audio.playCameraSwitch?.();
  scene.setInsetRect(null);
  ui?.setReplayBarState({ active: true, progress: 0, speed: activeReplayPlayer.getSpeed() });
  syncMachineSwitch();
}

function exitWinReplay() {
  if (!activeReplayPlayer) return;
  replayVideo.reset();
  activeReplayPlayer = null;
  replayConfettiFired = false;
  syncLoopSound(sm.getState());
  if (replayThemeSwapped) {
    scene.setMachine(machine, rankOf(machine));
    replayThemeSwapped = false;
  }
  scene.clearTracking();
  ui?.setReplayBarState({ active: false });
  syncMachineSwitch();
}

function syncMachineSwitch() {
  ui?.setMachineSwitchEnabled(sm.getState() === STATES.IDLE && !activeReplayPlayer);
}

function updatePayoutStatus() {
  ui?.updatePayoutStatus(payout.getStatus(machine.id));
}

// Fresh prizes, dropping anything still tied to the old ones
function restock() {
  clearHint();
  restockPending = false;
  settleTime = null;
  finishReplayTail();
  replayRecorder.stopRecording();
  physics.resetPrizes();
  boostMisses.delete(machine.id);
  for (const key of dismissedSpots.keys()) if (key.startsWith(`${machine.id}:`)) dismissedSpots.delete(key);
  syncStaffPrompt();
}

function selectMachine(id) {
  const next = MACHINES.find((m) => m.id === id);
  if (!next || next.id === machine.id || sm.getState() !== STATES.IDLE || activeReplayPlayer) return false;
  savePrizes();
  settleTime = null;
  finishReplayTail();
  replayRecorder.stopRecording();
  // An emptied machine restocks while the player is away
  restockPending = false;
  machine = next;
  physics.loadMachine(machine);
  clearHint();
  // Changes nothing if there is no record, or a broken one
  physics.importPoses(savedPrizes[machine.id]);
  physics.setPayoutBoost(false);
  scene.setMachine(machine, rankOf(machine));
  scene.clearTracking();
  saveMachineId(machine.id);
  ui.updateMachines(MACHINES, machine.id);
  updatePayoutStatus();
  syncStaffPrompt();
  return true;
}

// Distance on the floor from a point to the chute opening
function chuteDistance(x, z) {
  const { minX, maxX, minZ, maxZ } = CABINET.chute;
  return Math.hypot(Math.max(minX - x, 0, x - maxX), Math.max(minZ - z, 0, z - maxZ));
}

// Prizes still in the cabinet: a won one is listed until it has fallen out of sight
function prizesInPlay() {
  return physics.getPrizes().filter((p) => !p.won);
}

// Most plays lift and slip, so only speak up when a prize ended by the lip or clearly gained ground
function findNearMiss() {
  let result = null;
  for (const p of prizesInPlay()) {
    const start = turnStartPoses.get(p.spec.id);
    if (!start) continue;
    const { x, z } = p.body.position;
    const moved = Math.hypot(x - start.x, z - start.z);
    const before = chuteDistance(start.x, start.z);
    const after = chuteDistance(x, z);
    if (moved > 0.05 && after < 0.12) return 'edge';
    if (before - after > 0.18) result = 'closer';
  }
  return result;
}

// Run once per turn that did not end in a win
function scoreTurn() {
  if (turnScored) return;
  turnScored = true;
  if (!turnBoosted || turnLifted || !turnAim) {
    boostMisses.delete(machine.id);
    return;
  }
  const away = (p) => Math.hypot(p.body.position.x - turnAim.x, p.body.position.z - turnAim.z);
  const aimed = prizesInPlay().sort((a, b) => away(a) - away(b))[0];
  if (aimed) boostMisses.set(machine.id, { count: (boostMisses.get(machine.id)?.count ?? 0) + 1, prizeId: aimed.spec.id });
}

function watchLift() {
  if (!turnBoosted || turnLifted || turnScored) return;
  turnLifted = prizesInPlay().some((p) => p.body.position.y - (turnStartPoses.get(p.spec.id)?.y ?? Infinity) > LIFTED_RISE);
}

// A dismissed offer stays quiet until that prize moves
function isDismissed(prize) {
  const key = `${machine.id}:${prize.spec.id}`;
  const spot = dismissedSpots.get(key);
  if (!spot) return false;
  const { x, y, z } = prize.body.position;
  if (Math.hypot(x - spot.x, y - spot.y, z - spot.z) < 0.05) return true;
  dismissedSpots.delete(key);
  return false;
}

function stuckPrize() {
  if (sm.getState() !== STATES.IDLE || activeReplayPlayer || settleTime !== null || restockPending || isBannerOpen()) return null;
  const candidates = physics.getStrandedPrizes().filter((p) => !p.won);
  const miss = boostMisses.get(machine.id);
  if (miss?.count >= STUCK_PLAYS) candidates.push(...prizesInPlay().filter((p) => p.spec.id === miss.prizeId));
  return candidates.find((p) => !isDismissed(p)) ?? null;
}

function syncStaffPrompt() {
  staffPrizeId = stuckPrize()?.spec.id ?? null;
  ui?.setStaffPrompt(staffPrizeId !== null);
}

// The hint searches in small slices, so the page keeps moving while it thinks
const AIMING = [STATES.IDLE, STATES.MOVING_X, STATES.WAIT_Z, STATES.MOVING_Z];
let hintSearch = null;
let hintTimer = 0;
let hint = null; // { status, x, z, text }

function clearHint() {
  clearTimeout(hintTimer);
  hintSearch = null;
  hint = null;
  ui?.setHint('off');
  scene.setHint(null);
}

let hintPaused = 0; // when the last slice ended

function pumpHint() {
  // Where drawing a frame is slow, take longer slices, or the search hardly gets a turn
  // While the claw is at rest nothing needs to move smoothly, so the search may take more of each frame
  const least = sm.getState() === STATES.IDLE ? 30 : 14;
  const found = hintSearch.run(Math.min(90, Math.max(least, performance.now() - hintPaused)));
  if (found === undefined) {
    if (hintSearch.deep) ui.setHint('thinking', 'Looking two moves ahead...');
    hintPaused = performance.now();
    hintTimer = setTimeout(pumpHint, 0);
    return;
  }
  hintSearch = null;
  if (!found) return clearHint();
  hint = { status: 'ready', ...found };
  ui.setHint('ready', found.text);
  scene.setHint(found);
}

function requestHint() {
  unlockAndStartAudio();
  if (activeReplayPlayer || !AIMING.includes(sm.getState()) || hintSearch) return;
  clearHint();
  if (restockPending) return;
  hintSearch = createHintSearch({ machine, poses: physics.exportPoses(), tuning: physics.getTuning() });
  hint = { status: 'thinking' };
  ui.setHint('thinking');
  // let the card appear before the first slice of work
  hintPaused = performance.now() + 50;
  hintTimer = setTimeout(pumpHint, 50);
}

// Charges nothing and leaves the payout count alone
function handleStaffMove() {
  unlockAndStartAudio();
  syncStaffPrompt();
  if (staffPrizeId === null) return;
  finishReplayTail();
  replayRecorder.stopRecording();
  physics.respawnPrize(staffPrizeId);
  clearHint();
  boostMisses.delete(machine.id);
  audio.playStaffReset();
  ui.showToast('Staff moved it back.', 'info');
  syncStaffPrompt();
}

function handleStaffDismiss() {
  const prize = prizesInPlay().find((p) => p.spec.id === staffPrizeId);
  if (prize) {
    const { x, y, z } = prize.body.position;
    dismissedSpots.set(`${machine.id}:${staffPrizeId}`, { x, y, z });
  }
  syncStaffPrompt();
}

function finishTurn() {
  settleTime = null;
  scoreTurn();
  finishReplayTail();
  replayRecorder.stopRecording();
  const near = findNearMiss();
  if (near) {
    audio.playNearMiss?.();
    ui.showToast(near === 'edge' ? 'So close. It is right by the edge.' : 'Nearer the chute now.', 'info');
  } else {
    audio.playTurnEnd?.();
  }
}

// Motor and claw tones only. Silent while a replay plays.
function syncLoopSound(state) {
  audio.stopMotor();
  audio.stopClawTone();
  if (activeReplayPlayer) return;

  switch (state) {
    case STATES.MOVING_X:
      audio.startMotor('X');
      break;
    case STATES.MOVING_Z:
      audio.startMotor('Z');
      break;
    case STATES.DROPPING:
      audio.startClawTone('DROP');
      break;
    case STATES.LIFTING:
      audio.startClawTone('LIFT');
      break;
    case STATES.RETURNING:
      audio.startMotor('RETURN');
      break;
    default:
      break;
  }
}

function syncAudioForState(nextState) {
  syncLoopSound(nextState);
  if (activeReplayPlayer) return;
  if (nextState === STATES.GRABBING || nextState === STATES.RELEASING) audio.playClawClack();
}

sm = createStateMachine({
  canStartPlay: () => economy.canAffordPlay(),
  onStartPlay: () => {
    exitWinReplay();
    // Starting the next play passes over a card that has not come up yet
    winCardDue = false;
    ui?.hideWinBanner();
    economy.spendForPlay();
    if (restockPending || prizesInPlay().length === 0) restock();
    scoreTurn(); // the last one, if this play began before it settled
    const { boosted } = payout.beginPlay(machine.id);
    turnBoosted = boosted || forcedBoost;
    turnScored = false;
    turnLifted = false;
    turnAim = null;
    physics.setPayoutBoost(boosted || forcedBoost);
    forcedBoost = false;
    listenForProngContact();
    updatePayoutStatus();
    turnWonPrize = false;
    turnReplayFrozen = false;
    settleTime = null;
    turnStartPoses = new Map(
      prizesInPlay().map((p) => [p.spec.id, { x: p.body.position.x, y: p.body.position.y, z: p.body.position.z }])
    );
    finishReplayTail();
    replayRecorder.startRecording();
    captureReplaySnapshot(1 / 30);
  },
  onNoFunds: () => {
    audio.playNoFunds();
    if (ui) {
      ui.showToast('Not enough credit. Add ¥500 to play.', 'warn');
    }
  },
  onStateChange: (nextState, prevState) => {
    if (nextState === STATES.IDLE) idleSince = simTime;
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

    if (nextState === STATES.DROPPING) {
      turnAim = { ...sm.getGantryTarget() };
      // watch the grab from the front, whichever view the aiming ended in
      if (sm.getCameraView() !== CAMERA_VIEWS.FRONT) sm.toggleCameraView();
    }
    if (nextState !== STATES.IDLE) syncStaffPrompt();
    if (!AIMING.includes(nextState)) clearHint();

    if (nextState !== STATES.MOVING_X) heldButtons.btn1 = false;
    if (nextState !== STATES.MOVING_Z) heldButtons.btn2 = false;
    // Keep recording a moment longer: a prize may still be on its way in
    if (nextState === STATES.IDLE && prevState === STATES.RELEASING && !turnWonPrize) settleTime = 0;
    if (ui) {
      ui.updateMachineState(nextState, sm.getCameraView());
      ui.setMachineSwitchEnabled(nextState === STATES.IDLE && !activeReplayPlayer);
    }
  },
  onCameraChange: (view) => {
    scene.setCameraView(view);
    audio.playCameraSwitch?.();
    if (ui) {
      ui.updateMachineState(sm.getState(), view);
      // zoom is remembered per view
      ui.updateZoom(scene.getZoomLevel());
      ui.setClawTop(scene.getClawTopPx());
    }
  },
});

function handleButton1Down() {
  unlockAndStartAudio();
  if (sm.getState() === STATES.IDLE) {
    // A win can land just after the claw is done: do not sell a play until it has.
    // The time limit means a prize that only rocks in the opening cannot lock the machine.
    if (simTime - idleSince < 3 && physics.isPrizeFalling()) {
      ui.showToast('Wait, the prize is still falling.', 'info');
      return;
    }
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
    // A press that was meant for the timer that just ran out must not grab in mid-air
    if (simTime - expiredAt < EXPIRY_GUARD_SECONDS) return;
    // Early-grab stop (下降停止)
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
  ui.showToast('¥500 added.', 'success');
}

function handleStaffReset() {
  unlockAndStartAudio();
  if (sm.getState() !== STATES.IDLE) return;
  exitWinReplay();
  restock();
  audio.playStaffReset();
  ui.showToast('Prizes restocked.', 'info');
}

const AIM_MARKER_KEY = 'plush_catcher_aim_marker';
let aimMarkerOn = false;
try {
  aimMarkerOn = localStorage.getItem(AIM_MARKER_KEY) === 'on';
} catch { /* storage blocked: stays off */ }

function applyAimMarker(on) {
  aimMarkerOn = on;
  scene.setAimMarker(on);
  ui.setAimMarker(on);
}

function handleToggleAimMarker() {
  applyAimMarker(!aimMarkerOn);
  try {
    localStorage.setItem(AIM_MARKER_KEY, aimMarkerOn ? 'on' : 'off');
  } catch { /* storage blocked: lasts for this visit */ }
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
    ui.showToast('Sound on.', 'success');
    return;
  }
  const nextMuted = !audio.isMuted();
  audio.setMuted(nextMuted);
  if (!nextMuted) {
    bgmStarted = true;
    audio.startBgm?.();
    audio.playButtonClick();
    ui.showToast('Sound on.', 'info');
  } else {
    ui.showToast('Sound off.', 'info');
  }
  ui.setMuted(nextMuted);
}

function handleTuningChange(nextTuning) {
  clearHint();
  physics.setTuning(nextTuning);
  ui.updateTuning(physics.getTuning());
}

function handleProngCountChange(count) {
  unlockAndStartAudio();
  const resolved = physics.setProngCount(count);
  ui.updateProngCount(resolved);
  audio.playButtonClick();
  ui.showToast(`${resolved}-prong claw selected.`, 'info');
}

// View and zoom work at any point of a turn; neither touches the buttons being held
function handleSelectView(view) {
  if (view && view !== sm.getCameraView()) handleToggleCamera();
}

function handleZoomStep(delta) {
  unlockAndStartAudio();
  ui.updateZoom(scene.stepZoom(delta));
}

function handleZoomReset() {
  unlockAndStartAudio();
  ui.updateZoom(scene.resetZoom());
}

ui = createUI({
  onButton1Down: handleButton1Down,
  onButton1Up: handleButton1Up,
  onButton2Down: handleButton2Down,
  onButton2Up: handleButton2Up,
  onToggleCamera: handleToggleCamera,
  onSelectView: handleSelectView,
  onZoomStep: handleZoomStep,
  onZoomReset: handleZoomReset,
  onInsertCoin: handleInsertCoin,
  onStaffReset: handleStaffReset,
  onStaffMove: handleStaffMove,
  onStaffDismiss: handleStaffDismiss,
  onHint: requestHint,
  onHintClose: clearHint,
  onToggleMute: handleToggleMute,
  onToggleAimMarker: handleToggleAimMarker,
  onTuningChange: handleTuningChange,
  onMachineSelect: (id) => {
    unlockAndStartAudio();
    if (selectMachine(id)) audio.playCameraSwitch?.();
  },
  onPayoutModeChange: (mode) => {
    payout.setMode(mode);
    if (sm.getState() === STATES.IDLE) physics.setPayoutBoost(false);
    updatePayoutStatus();
  },
  onDifficultyChange: (key) => {
    payout.setDifficulty(key);
    updatePayoutStatus();
  },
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
// Come back on the difficulty the player left, so the claw and the payout ceiling still match
physics.setTuning(TUNING_PRESETS[payout.getDifficulty()]);
ui.updateTuning(physics.getTuning());
physics.importPoses(savedPrizes[machine.id]);
ui.updateProngCount(physics.getProngCount());
ui.setMuted(audio.isMuted());
applyAimMarker(aimMarkerOn);
ui.updateMachines(MACHINES, machine.id);
ui.setMachineSwitchEnabled(true);
updatePayoutStatus();
scene.setMachine(machine, rankOf(machine));

// Keep the playfield above the control deck at any size
function applyDeckInset() {
  const rect = ui.getDeckRect();
  // The deck is hidden during a replay; keep the last framing then
  if (rect && rect.height > 0) scene.setDeckInset(window.innerHeight - rect.top);
  ui.setClawTop(scene.getClawTopPx());
}
applyDeckInset();
window.addEventListener('resize', applyDeckInset);
window.addEventListener('orientationchange', () => requestAnimationFrame(applyDeckInset));
const deckEl = document.getElementById('control-deck');
if (deckEl && window.ResizeObserver) new ResizeObserver(applyDeckInset).observe(deckEl);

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

// Mouse wheel zoom, two-finger pinch, and tap a plushie to look closer before a play
let lastWheelAt = 0;
canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  // one notch of a wheel, or one flick of a trackpad, is one step
  if (activeReplayPlayer || !e.deltaY || e.timeStamp - lastWheelAt < 120) return;
  lastWheelAt = e.timeStamp;
  handleZoomStep(e.deltaY < 0 ? 1 : -1);
}, { passive: false });

// Only fingers on the canvas count, so one holding a play button is never part of a pinch
const canvasTouches = new Map();
let pinch = null;
let pinched = false;
const fingerSpread = () => {
  const [a, b] = [...canvasTouches.values()];
  return Math.hypot(a.x - b.x, a.y - b.y);
};

canvas.addEventListener('pointerdown', (e) => {
  if (e.pointerType !== 'touch') return;
  // a first finger means nothing else is down, whatever was missed
  if (e.isPrimary) canvasTouches.clear();
  if (canvasTouches.size === 0) pinched = false;
  canvasTouches.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (canvasTouches.size === 2 && !activeReplayPlayer) {
    pinch = { spread: Math.max(20, fingerSpread()), level: scene.getZoomLevel() };
    pinched = true;
  }
});
canvas.addEventListener('pointermove', (e) => {
  const touch = canvasTouches.get(e.pointerId);
  if (!touch) return;
  touch.x = e.clientX;
  touch.y = e.clientY;
  if (pinch && canvasTouches.size === 2) ui.updateZoom(scene.setZoom(pinch.level * (fingerSpread() / pinch.spread)));
});
for (const evt of ['pointerup', 'pointercancel']) {
  canvas.addEventListener(evt, (e) => {
    canvasTouches.delete(e.pointerId);
    if (canvasTouches.size < 2) pinch = null;
  });
}

canvas.addEventListener('click', (e) => {
  if (pinched || sm.getState() !== STATES.IDLE || activeReplayPlayer) return;
  unlockAndStartAudio();
  const picked = scene.pickPrizeAtClientPoint(e.clientX, e.clientY, physics);
  ui.updateZoom(scene.getZoomLevel());
  if (picked) {
    audio.playCameraSwitch?.();
    ui.showToast(`Looking at ${picked.name}.`, 'info');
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
    if (scene.getZoomLevel() > 1) handleZoomReset();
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

  if (!activeReplayPlayer) {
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

window.addEventListener('pagehide', () => {
  if (sm.getState() === STATES.IDLE) savePrizes();
});

// Fixed-timestep physics + smooth render loop
const FIXED_DT = 1 / 120;
let accumulator = 0;
let lastTime = performance.now();
// Tests drive time themselves through __GAME__.advance
let manualClock = false;

// Everything that moves with game time, without drawing
function simulate(frameDt) {
  simTime += frameDt;
  accumulator += frameDt;

  // Step state machine & sync gantry target into physics
  const timeBefore = sm.getTimeLeft();
  sm.step(frameDt);
  if (timeBefore !== null && timeBefore <= frameDt + 1e-9 && sm.getState() === STATES.DROPPING) {
    expiredAt = simTime;
    ui.showToast("Time's up.", 'warn');
  }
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
  watchLift();

  if (settleTime !== null && sm.getState() === STATES.IDLE) {
    settleTime += frameDt;
    if (settleTime >= SETTLE_SECONDS) finishTurn();
  }

  if (restockPending && sm.getState() === STATES.IDLE && !replayTail && !isBannerOpen()) restock();
  // A prize can come to rest, or roll out of a corner, at any time between turns
  if (simTime >= staffCheckAt) {
    staffCheckAt = simTime + 0.5;
    syncStaffPrompt();
    // Only between turns: a reload mid-play goes back to where the play began
    if (sm.getState() === STATES.IDLE && settleTime === null) savePrizes();
  }
}

function isBannerOpen() {
  return document.getElementById('win-banner')?.hidden === false;
}

function stepReplay(dt) {
  const frame = activeReplayPlayer.step(dt);
  const progress = activeReplayPlayer.getProgress();
  if (progress >= 0.92 && !replayConfettiFired) {
    replayConfettiFired = true;
    scene.triggerWinCelebration(2.4);
  }
  return { frame, progress };
}

function renderReplay(dt, { frame, progress }) {
  scene.setInsetRect(null);
  scene.renderReplayFrame(dt, frame, activeReplayPlayer.wonPrize?.id);
  replayVideo.frame(progress); // in the same task as the render
  ui.setReplayBarState({ active: true, progress, speed: activeReplayPlayer.getSpeed() });
}

function render(frameDt) {
  const st = sm.getState();
  if (ui.isOperatorOpen()) {
    const headPos = physics.getClawBodies().head.position;
    ui.updateTelemetry?.({
      torqueNm: physics.getActiveTorqueNm(),
      gripPhase: physics.getGripPhase(),
      prongAngles: physics.getProngAngles(),
      clawPos: { x: headPos.x, y: headPos.y, z: headPos.z },
    });
  }

  const timeLeft = sm.getTimeLeft();
  ui.updateTimeLeft(timeLeft);
  scene.setCabinetDisplay({ yen: economy.getState().yen, timeLeft });
  scene.setInsetRect(ui.getSideInsetRect());
  scene.setSafeRect(ui.getSafeRect());

  // Update 3D arcade console buttons & render scene (passes state for grab/lift/return close-up tracking camera!)
  scene.setButtonVisualState({
    btn1Pressed: heldButtons.btn1,
    btn2Pressed: heldButtons.btn2,
    btn1Enabled: sm.isButton1Enabled(),
    btn2Enabled: sm.isButton2Enabled(),
  });
  scene.update(frameDt, physics, st);
}

function tick(now) {
  requestAnimationFrame(tick);

  // a video must run at real speed even when frames are slow
  const frameDt = Math.min((now - lastTime) / 1000, replayVideo.isRecording() ? 1 : 0.05);
  lastTime = now;
  if (manualClock) return;

  // Replay pauses live physics and plays back the recorded turn
  if (activeReplayPlayer) {
    renderReplay(frameDt, stepReplay(frameDt));
    return;
  }

  simulate(frameDt);
  render(frameDt);
}

// Run game time quickly, drawing on state changes and, unless told not to, once at the end
function advance(seconds, draw = true) {
  const step = 1 / 60;
  let undrawn = 0;
  let replayStep = null;
  for (let t = 0; t < seconds - 1e-9; t += step) {
    undrawn += step;
    if (activeReplayPlayer) {
      replayStep = stepReplay(step);
      continue;
    }
    const before = sm.getState();
    simulate(step);
    if (sm.getState() !== before) {
      render(Math.min(undrawn, 0.1));
      undrawn = 0;
    }
  }
  if (draw && activeReplayPlayer && replayStep) renderReplay(Math.min(undrawn, 0.25), replayStep);
  else if (draw && !activeReplayPlayer) render(Math.min(Math.max(undrawn, step), 0.25));
  return sm.getState();
}

requestAnimationFrame(tick);

// Clean read/inspection bridge for automated playtest harness
window.__GAME__ = {
  requestHint,
  getHint: () => hint,
  getState: () => sm.getState(),
  getMachineId: () => machine.id,
  selectMachine,
  getPayoutStatus: () => payout.getStatus(machine.id),
  // Full holding power for the running play, or else the next one
  forceBoost: (on = true) => {
    forcedBoost = Boolean(on) && sm.getState() === STATES.IDLE;
    if (sm.getState() !== STATES.IDLE) physics.setPayoutBoost(on);
  },
  setManualClock: (on) => {
    manualClock = Boolean(on);
  },
  advance,
  getTimeLeft: () => sm.getTimeLeft(),
  getReplayMachineId: () => replayRecorder.getWinReplay()?.machineId ?? null,
  getCameraView: () => sm.getCameraView(),
  getGantryTarget: () => sm.getGantryTarget(),
  getEconomy: () => economy.getState(),
  getTrophyShelf: () => economy.getTrophyShelf(),
  getTuning: () => physics.getTuning(),
  setTuning: (t) => handleTuningChange(t),
  getProngCount: () => physics.getProngCount(),
  setProngCount: (n) => handleProngCountChange(n),
  getZoomLevel: () => scene.getZoomLevel(),
  getScreenBoxes: () => scene.getScreenBoxes(physics),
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
    prizesInPlay().map((p) => ({
      id: p.spec.id,
      name: p.spec.name,
      type: p.spec.type,
      x: p.body.position.x,
      y: p.body.position.y,
      z: p.body.position.z,
    })),
  isCelebrating: () => scene.isCelebrating(),
  getAudioState: () => ({ muted: audio.isMuted(), bgmPlaying: audio.isBgmPlaying() }),
  // Force the first prize into a pose, for the playtest. The staff check runs before it can roll.
  placePrize: (x, y, z) => {
    const p = prizesInPlay()[0];
    if (!p) return null;
    const from = p.body.position.clone();
    for (const body of [p.body, ...p.parts.map((part) => part.body)]) {
      body.position.set(body.position.x + x - from.x, body.position.y + y - from.y, body.position.z + z - from.z);
      body.velocity.set(0, 0, 0);
      body.angularVelocity.set(0, 0, 0);
      body.wakeUp();
    }
    syncStaffPrompt();
    return p.spec.id;
  },
  dropPrizeIntoChute: (id) => {
    const p = prizesInPlay().find((x) => (id ? x.spec.id === id : true));
    if (p) {
      const dx = -0.825 - p.body.position.x;
      const dy = 0.35 - p.body.position.y;
      const dz = 0.525 - p.body.position.z;
      for (const body of [p.body, ...p.parts.map((part) => part.body)]) {
        body.position.set(body.position.x + dx, body.position.y + dy, body.position.z + dz);
        body.velocity.set(0, -1.5, 0);
        body.wakeUp();
      }
    }
  },
  defaults: TUNING_DEFAULTS,
};
