const DEFAULT_MASTER_VOLUME = 0.85;
// A one-shot asked for while the context is not running is played only if it can start this soon
const STALE_ONE_SHOT_MS = 350;
const MAX_PENDING_ONE_SHOTS = 4;
// A 'running' context whose clock has not moved for this long is dead (seen on iOS)
const FROZEN_AFTER_MS = 500;
// A context that has run before and ignores resume() for this long gets replaced
const STUCK_AFTER_MS = 1000;

// Japanese crane game servo presets (bright laptop-audible harmonics + rhythmic gear pulse)
const MOTOR_PRESETS = {
  X: {
    mainFreq: 185,
    subFreq: 370,
    filterFreq: 950,
    lfoFreq: 14.0
  },
  Z: {
    mainFreq: 225,
    subFreq: 450,
    filterFreq: 1150,
    lfoFreq: 17.0
  },
  RETURN: {
    mainFreq: 260,
    subFreq: 520,
    filterFreq: 1350,
    lfoFreq: 20.0
  }
};

// Upbeat 132 BPM C-major arcade synth-pop BGM loop
const BGM_STEP_MS = Math.round((60 / 132 / 2) * 1000); // ~227ms eighth notes
const BGM_MELODY = [
  523.25, // C5
  659.25, // E5
  783.99, // G5
  880.00, // A5
  783.99, // G5
  659.25, // E5
  587.33, // D5
  659.25, // E5
  698.46, // F5
  880.00, // A5
  783.99, // G5
  659.25, // E5
  587.33, // D5
  523.25, // C5
  587.33, // D5
  783.99  // G5
];
const BGM_BASS = [
  261.63, null, 392.00, null, // C4 / G4
  261.63, null, 329.63, null, // C4 / E4
  349.23, null, 261.63, null, // F4 / C4
  293.66, null, 392.00, null  // D4 / G4
];
const BGM_SPARKLE = [
  null, 1046.50, null, 1318.51,
  null, 1046.50, null, 1174.66,
  null, 1396.91, null, 1318.51,
  null, 1174.66, null, 1567.98
];

// Arcade style stepped synth patterns for DROP & LIFT
const DROP_ARPEGGIO = [880.0, 783.99, 698.46, 659.25, 587.33, 523.25, 440.0, 392.0];
const LIFT_ARPEGGIO = [392.0, 440.0, 493.88, 523.25, 587.33, 659.25, 783.99, 880.0];

function resolveAudioContextClass(options) {
  if (options && Object.prototype.hasOwnProperty.call(options, 'AudioContextClass')) {
    return options.AudioContextClass || null;
  }
  return globalThis.AudioContext || globalThis.webkitAudioContext || null;
}

// Half a second of 8-bit silence, looped on iOS older than 16.4
function silentWavDataUri(seconds = 0.5, rate = 8000) {
  const samples = Math.round(seconds * rate);
  const bytes = new Uint8Array(44 + samples).fill(128);
  const view = new DataView(bytes.buffer);
  const text = (at, str) => { for (let i = 0; i < str.length; i += 1) bytes[at + i] = str.charCodeAt(i); };
  text(0, 'RIFF');
  view.setUint32(4, 36 + samples, true);
  text(8, 'WAVEfmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, rate, true);
  view.setUint32(28, rate, true);
  view.setUint16(32, 1, true);
  view.setUint16(34, 8, true);
  text(36, 'data');
  view.setUint32(40, samples, true);
  return `data:audio/wav;base64,${btoa(String.fromCharCode(...bytes))}`;
}

function isAppleTouchDevice(nav) {
  if (!nav) return false;
  return /iP(hone|ad|od)/.test(nav.userAgent || '')
    || (/Macintosh/.test(nav.userAgent || '') && nav.maxTouchPoints > 1);
}

// Let finished voices go at once (older Safari keeps them connected)
function disconnectWhenDone(source, ...nodes) {
  source.onended = () => {
    for (const node of [source, ...nodes]) node?.disconnect?.();
  };
}

function createNoiseBuffer(ctx, durationSeconds) {
  const sampleRate = ctx.sampleRate || 44100;
  const frameCount = Math.max(1, Math.floor(sampleRate * durationSeconds));
  const buffer = ctx.createBuffer(1, frameCount, sampleRate);
  const channel = buffer.getChannelData(0);
  for (let i = 0; i < frameCount; i += 1) {
    channel[i] = Math.random() * 2 - 1;
  }
  return buffer;
}

function scheduleTone(ctx, dest, {
  type = 'triangle',
  freq,
  endFreq = null,
  startTime = ctx.currentTime,
  duration = 0.1,
  attack = 0.005,
  peakGain = 0.2,
  filterType = null,
  filterFreq = 2000,
  filterQ = 1
}) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(freq, startTime);
  if (endFreq !== null && endFreq !== freq) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(1, endFreq), startTime + duration);
  }

  const attackEnd = startTime + Math.min(attack, duration * 0.4);
  gain.gain.setValueAtTime(0.0001, startTime);
  gain.gain.linearRampToValueAtTime(peakGain, attackEnd);
  gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

  let filter = null;
  if (filterType) {
    filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(filterFreq, startTime);
    filter.Q.setValueAtTime(filterQ, startTime);
    osc.connect(filter);
    filter.connect(gain);
  } else {
    osc.connect(gain);
  }

  gain.connect(dest);
  disconnectWhenDone(osc, filter, gain);
  osc.start(startTime);
  osc.stop(startTime + duration + 0.01);
  return osc;
}

function scheduleNoiseBurst(ctx, dest, {
  startTime = ctx.currentTime,
  duration = 0.05,
  peakGain = 0.2,
  filterType = 'bandpass',
  filterFreq = 1800,
  filterQ = 1.5
}) {
  const source = ctx.createBufferSource();
  source.buffer = createNoiseBuffer(ctx, duration + 0.02);

  const filter = ctx.createBiquadFilter();
  filter.type = filterType;
  filter.frequency.setValueAtTime(filterFreq, startTime);
  filter.Q.setValueAtTime(filterQ, startTime);

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(peakGain, startTime);
  gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

  source.connect(filter);
  filter.connect(gain);
  gain.connect(dest);
  disconnectWhenDone(source, filter, gain);

  source.start(startTime);
  source.stop(startTime + duration + 0.01);
  return source;
}

function rampLoopStop(ctx, loopState) {
  if (!loopState) return;
  if (loopState.timerId !== undefined && loopState.timerId !== null) {
    clearInterval(loopState.timerId);
    loopState.timerId = null;
  }
  const now = ctx && ctx.state !== 'closed' ? ctx.currentTime : 0;
  try {
    loopState.gain.gain.cancelScheduledValues(now);
    loopState.gain.gain.setValueAtTime(Math.max(0.0001, loopState.gain.gain.value || 0.0001), now);
    loopState.gain.gain.linearRampToValueAtTime(0.0001, now + 0.04);
  } catch {
    // Ignore scheduling errors on teardown.
  }
  for (const osc of loopState.oscillators) {
    try {
      osc.stop(now + 0.05);
    } catch {
      // Oscillator may already be stopped.
    }
  }
}

/**
 * Procedural arcade Web Audio API synthesizer.
 * Zero external audio files; safe before unlock(), when headless, muted, or after dispose().
 */
export function createAudioEngine(options = {}) {
  const AudioContextClass = resolveAudioContextClass(options);
  const masterVolume = Number.isFinite(options.masterVolume)
    ? Math.max(0, Math.min(1, options.masterVolume))
    : DEFAULT_MASTER_VOLUME;

  const doc = 'document' in options ? options.document : globalThis.document;
  const win = 'window' in options ? options.window : globalThis.window;
  const nav = 'navigator' in options ? options.navigator : globalThis.navigator;
  const now = options.now ?? (() => globalThis.performance?.now?.() ?? Date.now());

  let ctx = null;
  let masterGain = null;
  let bgmGain = null;
  let muted = false;
  let hidden = false;
  // What should be sounding, and what is: loops are rebuilt from the first whenever the context can play
  let wantedMotor = null;
  let wantedClawTone = null;
  let bgmWanted = false;
  let activeMotor = null;
  let activeClawTone = null;
  let bgmTimer = null;
  let bgmStep = 0;
  let pending = []; // one-shots waiting for the context to run
  let clockSample = null; // last time the context clock was seen to move
  let hasRun = false;
  let blockedSince = null;
  let mediaElement = null;

  /*
   * iOS plays Web Audio in the 'ambient' category, which the ring/silent switch mutes.
   * From 16.4 the page can ask for 'playback'. Older versions need a media element playing,
   * which only starts from a real activation (touchend, click), so every gesture tries again.
   */
  function claimMediaChannel() {
    if (muted) return;
    try {
      if (nav?.audioSession) {
        if (nav.audioSession.type !== 'playback') nav.audioSession.type = 'playback';
        return;
      }
      if (!doc || !isAppleTouchDevice(nav)) return;
      if (!mediaElement) {
        const el = doc.createElement('audio');
        if (!el || typeof el.play !== 'function') return;
        el.setAttribute('playsinline', '');
        el.setAttribute('x-webkit-airplay', 'deny');
        el.loop = true;
        el.src = silentWavDataUri();
        mediaElement = el;
      }
      if (mediaElement.paused !== false) {
        Promise.resolve(mediaElement.play()).catch(() => {});
      }
    } catch {
      // Audio still works with the ringer on.
    }
  }

  // Muted or in the background: give the channel back, so other apps' music is left alone
  function releaseMediaChannel({ keepSessionType = false } = {}) {
    try {
      mediaElement?.pause?.();
      if (!keepSessionType && nav?.audioSession) nav.audioSession.type = 'auto';
    } catch {
      // Nothing to release.
    }
  }

  function isRunning() {
    return Boolean(ctx && ctx.state === 'running');
  }

  // Whether sound is wanted at all right now; the context may still need to resume
  function canPlay() {
    return Boolean(ctx && masterGain && ctx.state !== 'closed' && !muted && !hidden);
  }

  // Covers 'suspended' and Safari's 'interrupted' (call, lock screen, app switch)
  function ensureResumed() {
    if (!ctx || ctx.state === 'running' || ctx.state === 'closed' || typeof ctx.resume !== 'function') return;
    try {
      Promise.resolve(ctx.resume()).then(onRunning).catch(() => {});
    } catch {
      // Ignore synchronous resume errors; the next gesture tries again.
    }
  }

  // True when a 'running' context's clock has stopped
  function isFrozen() {
    if (!isRunning()) {
      clockSample = null;
      return false;
    }
    const time = ctx.currentTime;
    const wall = now();
    if (!clockSample || time !== clockSample.time) {
      clockSample = { time, wall };
      return false;
    }
    return wall - clockSample.wall >= FROZEN_AFTER_MS;
  }

  function onRunning() {
    if (!isRunning()) return;
    hasRun = true;
    blockedSince = null;
    syncLoops();
    flushPending();
  }

  // Start whatever should be sounding and is not
  function syncLoops() {
    if (!canPlay() || !isRunning()) return;
    if (wantedMotor) buildMotor(wantedMotor);
    if (wantedClawTone) buildClawTone(wantedClawTone);
    if (bgmWanted) startBgmLoop();
  }

  function oneShot(name, play) {
    if (!canPlay()) return;
    ensureResumed();
    if (isRunning()) {
      play(ctx.currentTime);
      return;
    }
    pending = pending.filter((item) => item.name !== name).slice(1 - MAX_PENDING_ONE_SHOTS);
    pending.push({ name, play, at: now() });
  }

  function flushPending() {
    const queued = pending;
    pending = [];
    if (!canPlay() || !isRunning()) return;
    for (const item of queued) {
      if (now() - item.at <= STALE_ONE_SHOT_MS) item.play(ctx.currentTime);
    }
  }

  function createContext() {
    try {
      const next = new AudioContextClass();
      const master = next.createGain();
      master.gain.setValueAtTime(muted ? 0 : masterVolume, next.currentTime);
      master.connect(next.destination);
      const bgm = next.createGain();
      bgm.gain.setValueAtTime(1.0, next.currentTime);
      bgm.connect(master);
      next.onstatechange = () => {
        if (ctx !== next) return;
        if (next.state === 'running') {
          onRunning();
        } else {
          clockSample = null;
          if (!hidden) ensureResumed();
        }
      };
      ctx = next;
      masterGain = master;
      bgmGain = bgm;
    } catch {
      ctx = null;
      masterGain = null;
      bgmGain = null;
    }
  }

  // Loop nodes belong to one context; wanted loops come back on the next one
  function dropContext() {
    stopBgmLoop();
    teardownMotor();
    teardownClawTone();
    const old = ctx;
    ctx = null;
    masterGain = null;
    bgmGain = null;
    clockSample = null;
    blockedSince = null;
    hasRun = false;
    if (old && old.state !== 'closed' && typeof old.close === 'function') {
      old.onstatechange = null;
      try {
        Promise.resolve(old.close()).catch(() => {});
      } catch {
        // Already unusable.
      }
    }
  }

  // Call from every user gesture: iOS only starts or restarts audio inside one
  function unlock() {
    if (!AudioContextClass) return;
    hidden = false;
    claimMediaChannel();

    const stuck = hasRun && !isRunning() && blockedSince !== null && now() - blockedSince >= STUCK_AFTER_MS;
    if (ctx && (ctx.state === 'closed' || stuck || isFrozen())) dropContext();
    if (!ctx) createContext();
    if (!ctx) return;

    if (!isRunning()) {
      blockedSince ??= now();
      // Older WebKit also wants a source started inside the gesture
      try {
        const kick = ctx.createBufferSource();
        kick.buffer = ctx.createBuffer(1, 1, ctx.sampleRate || 44100);
        kick.connect(ctx.destination);
        kick.start(0);
      } catch {
        // Ignore silent buffer kick errors in mock environments.
      }
      ensureResumed();
    }

    if (isRunning()) {
      isFrozen(); // take a clock sample for the next check
      onRunning();
    }
  }

  function handleHidden() {
    hidden = true;
    pending = [];
    stopBgmLoop();
    teardownMotor();
    teardownClawTone();
    releaseMediaChannel({ keepSessionType: true });
  }

  // Not a gesture, so iOS may refuse the resume until the next tap
  function handleVisible() {
    if (!hidden) return;
    hidden = false;
    clockSample = null;
    if (!ctx) return;
    claimMediaChannel();
    ensureResumed();
    isFrozen();
    syncLoops();
  }

  const listeners = [
    [doc, 'visibilitychange', () => (doc.visibilityState === 'hidden' ? handleHidden() : handleVisible())],
    [win, 'pagehide', handleHidden],
    [win, 'pageshow', handleVisible],
    [win, 'focus', handleVisible]
  ];
  for (const [target, type, fn] of listeners) target?.addEventListener?.(type, fn);

  function scheduleBgmTick() {
    if (!canPlay() || !bgmGain) return;
    isFrozen(); // keeps the clock sample fresh, so the next tap can tell
    if (!isRunning()) {
      ensureResumed(); // notes scheduled on a stopped clock would burst out together later
      return;
    }
    const now = ctx.currentTime;
    const idx = bgmStep % BGM_MELODY.length;
    bgmStep += 1;

    const leadFreq = BGM_MELODY[idx];
    if (leadFreq) {
      scheduleTone(ctx, bgmGain, {
        type: 'square',
        freq: leadFreq,
        startTime: now,
        duration: 0.17,
        attack: 0.008,
        peakGain: 0.085,
        filterType: 'lowpass',
        filterFreq: 2100
      });
    }

    const bassFreq = BGM_BASS[idx];
    if (bassFreq) {
      scheduleTone(ctx, bgmGain, {
        type: 'triangle',
        freq: bassFreq,
        startTime: now,
        duration: 0.21,
        attack: 0.006,
        peakGain: 0.06
      });
    }

    const sparkleFreq = BGM_SPARKLE[idx];
    if (sparkleFreq) {
      scheduleTone(ctx, bgmGain, {
        type: 'triangle',
        freq: sparkleFreq,
        startTime: now + 0.03,
        duration: 0.09,
        attack: 0.004,
        peakGain: 0.032,
        filterType: 'bandpass',
        filterFreq: 2400,
        filterQ: 1.5
      });
    }
  }

  function startBgmLoop() {
    if (bgmTimer !== null || !canPlay() || !isRunning() || !bgmGain) return;
    scheduleBgmTick();
    bgmTimer = setInterval(scheduleBgmTick, BGM_STEP_MS);
  }

  function stopBgmLoop() {
    if (bgmTimer !== null) {
      clearInterval(bgmTimer);
      bgmTimer = null;
    }
  }

  function startBgm() {
    bgmWanted = true;
    if (!canPlay()) return;
    ensureResumed();
    startBgmLoop();
  }

  function stopBgm() {
    bgmWanted = false;
    stopBgmLoop();
  }

  function isBgmPlaying() {
    return bgmTimer !== null;
  }

  // Scheduled wholly on the audio clock, so muting or hiding mid-fanfare cannot leave the music ducked
  function duckBgm(startTime, seconds) {
    try {
      bgmGain.gain.cancelScheduledValues(startTime);
      bgmGain.gain.setValueAtTime(bgmGain.gain.value || 1.0, startTime);
      bgmGain.gain.linearRampToValueAtTime(0.16, startTime + 0.05);
      bgmGain.gain.setValueAtTime(0.16, startTime + seconds);
      bgmGain.gain.linearRampToValueAtTime(1.0, startTime + seconds + 0.25);
    } catch {
      // Ignore ramp errors
    }
  }

  function setMuted(nextMuted) {
    muted = Boolean(nextMuted);
    if (muted) {
      pending = [];
      teardownMotor();
      teardownClawTone();
      stopBgmLoop();
      releaseMediaChannel();
    }
    if (ctx && masterGain && ctx.state !== 'closed') {
      masterGain.gain.setValueAtTime(muted ? 0 : masterVolume, ctx.currentTime);
    }
    if (!muted && ctx) {
      claimMediaChannel();
      ensureResumed();
      syncLoops();
    }
  }

  function isMuted() {
    return muted;
  }

  function startMotor(axis = 'X') {
    wantedMotor = Object.prototype.hasOwnProperty.call(MOTOR_PRESETS, axis) ? axis : 'X';
    if (!canPlay()) return;
    ensureResumed();
    if (isRunning()) buildMotor(wantedMotor);
  }

  function buildMotor(normalizedAxis) {
    const preset = MOTOR_PRESETS[normalizedAxis];
    const now = ctx.currentTime;

    if (activeMotor) {
      if (activeMotor.axis === normalizedAxis) return;
      const rampEnd = now + 0.05;
      activeMotor.mainOsc.frequency.setValueAtTime(activeMotor.mainOsc.frequency.value, now);
      activeMotor.mainOsc.frequency.linearRampToValueAtTime(preset.mainFreq, rampEnd);
      activeMotor.subOsc.frequency.setValueAtTime(activeMotor.subOsc.frequency.value, now);
      activeMotor.subOsc.frequency.linearRampToValueAtTime(preset.subFreq, rampEnd);
      activeMotor.filter.frequency.setValueAtTime(activeMotor.filter.frequency.value, now);
      activeMotor.filter.frequency.linearRampToValueAtTime(preset.filterFreq, rampEnd);
      activeMotor.lfoOsc.frequency.setValueAtTime(activeMotor.lfoOsc.frequency.value, now);
      activeMotor.lfoOsc.frequency.linearRampToValueAtTime(preset.lfoFreq, rampEnd);
      activeMotor.axis = normalizedAxis;
      return;
    }

    const mainOsc = ctx.createOscillator();
    mainOsc.type = 'sawtooth';
    mainOsc.frequency.setValueAtTime(preset.mainFreq, now);

    const subOsc = ctx.createOscillator();
    subOsc.type = 'triangle';
    subOsc.frequency.setValueAtTime(preset.subFreq, now);

    const lfoOsc = ctx.createOscillator();
    lfoOsc.type = 'sine';
    lfoOsc.frequency.setValueAtTime(preset.lfoFreq, now);

    const lfoGain = ctx.createGain();
    lfoGain.gain.setValueAtTime(9.0, now);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(preset.filterFreq, now);
    filter.Q.setValueAtTime(2.0, now);

    const motorGain = ctx.createGain();
    motorGain.gain.setValueAtTime(0.0001, now);
    motorGain.gain.linearRampToValueAtTime(0.22, now + 0.035);

    lfoOsc.connect(lfoGain);
    lfoGain.connect(mainOsc.frequency);

    mainOsc.connect(filter);
    subOsc.connect(filter);
    filter.connect(motorGain);
    motorGain.connect(masterGain);

    disconnectWhenDone(mainOsc, filter, motorGain, lfoGain, subOsc, lfoOsc);
    mainOsc.start(now);
    subOsc.start(now);
    lfoOsc.start(now);

    activeMotor = {
      axis: normalizedAxis,
      mainOsc,
      subOsc,
      lfoOsc,
      filter,
      gain: motorGain,
      oscillators: [mainOsc, subOsc, lfoOsc]
    };
  }

  function stopMotor() {
    wantedMotor = null;
    teardownMotor();
  }

  function teardownMotor() {
    if (!activeMotor) return;
    const loopState = activeMotor;
    activeMotor = null;
    rampLoopStop(ctx, loopState);
  }

  function startClawTone(mode = 'DROP') {
    wantedClawTone = mode === 'LIFT' ? 'LIFT' : 'DROP';
    if (!canPlay()) return;
    ensureResumed();
    if (isRunning()) buildClawTone(wantedClawTone);
  }

  function buildClawTone(normalizedMode) {
    if (activeClawTone) {
      if (activeClawTone.mode === normalizedMode) return;
      teardownClawTone();
    }

    const now = ctx.currentTime;
    const mainOsc = ctx.createOscillator();
    const lfoOsc = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    const toneGain = ctx.createGain();

    filter.type = 'lowpass';
    filter.Q.setValueAtTime(1.6, now);

    if (normalizedMode === 'DROP') {
      // Arcade style stepped descending melody + crisp synth glide!
      mainOsc.type = 'square';
      mainOsc.frequency.setValueAtTime(987.77, now);
      mainOsc.frequency.setValueAtTime(880.0, now + 0.14);
      mainOsc.frequency.setValueAtTime(783.99, now + 0.28);
      mainOsc.frequency.setValueAtTime(659.25, now + 0.42);
      mainOsc.frequency.setValueAtTime(587.33, now + 0.56);
      mainOsc.frequency.setValueAtTime(493.88, now + 0.70);
      mainOsc.frequency.linearRampToValueAtTime(392.0, now + 1.20);
      filter.frequency.setValueAtTime(2200, now);
      lfoOsc.type = 'sine';
      lfoOsc.frequency.setValueAtTime(11.0, now);
      lfoGain.gain.setValueAtTime(16, now);
    } else {
      // Rising suspenseful Japanese arcade crane-lift synth arpeggio!
      mainOsc.type = 'square';
      mainOsc.frequency.setValueAtTime(392.0, now);
      mainOsc.frequency.setValueAtTime(440.0, now + 0.18);
      mainOsc.frequency.setValueAtTime(523.25, now + 0.36);
      mainOsc.frequency.setValueAtTime(587.33, now + 0.54);
      mainOsc.frequency.setValueAtTime(659.25, now + 0.72);
      mainOsc.frequency.setValueAtTime(783.99, now + 0.90);
      mainOsc.frequency.linearRampToValueAtTime(987.77, now + 1.45);
      filter.frequency.setValueAtTime(2400, now);
      lfoOsc.type = 'sine';
      lfoOsc.frequency.setValueAtTime(9.5, now);
      lfoGain.gain.setValueAtTime(12, now);
    }

    toneGain.gain.setValueAtTime(0.0001, now);
    toneGain.gain.linearRampToValueAtTime(0.20, now + 0.035);

    lfoOsc.connect(lfoGain);
    lfoGain.connect(mainOsc.frequency);

    mainOsc.connect(filter);
    filter.connect(toneGain);
    toneGain.connect(masterGain);

    disconnectWhenDone(mainOsc, filter, toneGain, lfoGain, lfoOsc);
    mainOsc.start(now);
    lfoOsc.start(now);

    // Extra playful sparkling Japanese arcade blip-chirp pulse layered over the crane glide
    const seq = normalizedMode === 'DROP' ? DROP_ARPEGGIO : LIFT_ARPEGGIO;
    let stepIdx = 0;
    const playStepPip = () => {
      if (!canPlay() || !isRunning()) return;
      const freq = seq[stepIdx % seq.length];
      stepIdx += 1;
      scheduleTone(ctx, masterGain, {
        type: 'triangle',
        freq: freq * 1.5,
        startTime: ctx.currentTime,
        duration: 0.075,
        attack: 0.004,
        peakGain: 0.11,
        filterType: 'lowpass',
        filterFreq: 2800
      });
    };
    playStepPip();
    const timerId = setInterval(playStepPip, 135);

    activeClawTone = {
      mode: normalizedMode,
      gain: toneGain,
      oscillators: [mainOsc, lfoOsc],
      timerId
    };
  }

  function stopClawTone() {
    wantedClawTone = null;
    teardownClawTone();
  }

  function teardownClawTone() {
    if (!activeClawTone) return;
    const loopState = activeClawTone;
    activeClawTone = null;
    rampLoopStop(ctx, loopState);
  }

  function playAxisLock(axis = 'X') {
    // Arcade style sharp confirmation beep when releasing Button 1 or Button 2!
    oneShot('playAxisLock', (now) => {
      if (axis === 'Z') {
        // Double urgent pip (ピポッ!) as claw begins dropping
        scheduleTone(ctx, masterGain, {
          type: 'square',
          freq: 1046.5,
          startTime: now,
          duration: 0.055,
          attack: 0.002,
          peakGain: 0.22,
          filterType: 'lowpass',
          filterFreq: 3200
        });
        scheduleTone(ctx, masterGain, {
          type: 'square',
          freq: 1567.98,
          startTime: now + 0.06,
          duration: 0.085,
          attack: 0.002,
          peakGain: 0.24,
          filterType: 'lowpass',
          filterFreq: 3400
        });
      } else {
        // Crisp single lock chime (ピコン♪) when X locks
        scheduleTone(ctx, masterGain, {
          type: 'square',
          freq: 880.0,
          startTime: now,
          duration: 0.05,
          attack: 0.002,
          peakGain: 0.20,
          filterType: 'lowpass',
          filterFreq: 3000
        });
        scheduleTone(ctx, masterGain, {
          type: 'triangle',
          freq: 1318.51,
          startTime: now + 0.05,
          duration: 0.09,
          attack: 0.002,
          peakGain: 0.22
        });
      }
    });
  }

  function playRailLimit() {
    // Mechanical gantry rail end-stop bump + arcade limit pip
    oneShot('playRailLimit', (now) => {
      scheduleNoiseBurst(ctx, masterGain, {
        startTime: now,
        duration: 0.045,
        peakGain: 0.34,
        filterType: 'lowpass',
        filterFreq: 1200,
        filterQ: 1.4
      });
      scheduleTone(ctx, masterGain, {
        type: 'triangle',
        freq: 280,
        endFreq: 140,
        startTime: now,
        duration: 0.07,
        attack: 0.002,
        peakGain: 0.22
      });
    });
  }

  function playGripLoosen() {
    // Subtle solenoid voltage-drop relay click mid-lift!
    oneShot('playGripLoosen', (now) => {
      scheduleNoiseBurst(ctx, masterGain, {
        startTime: now,
        duration: 0.028,
        peakGain: 0.34,
        filterType: 'bandpass',
        filterFreq: 1900,
        filterQ: 2.8
      });
      scheduleTone(ctx, masterGain, {
        type: 'triangle',
        freq: 520,
        endFreq: 310,
        startTime: now,
        duration: 0.075,
        attack: 0.002,
        peakGain: 0.24
      });
    });
  }

  function playClawClack() {
    oneShot('playClawClack', (now) => {
      scheduleNoiseBurst(ctx, masterGain, {
        startTime: now,
        duration: 0.048,
        peakGain: 0.36,
        filterType: 'bandpass',
        filterFreq: 2400,
        filterQ: 2.4
      });

      scheduleTone(ctx, masterGain, {
        type: 'triangle',
        freq: 620,
        endFreq: 240,
        startTime: now,
        duration: 0.07,
        attack: 0.002,
        peakGain: 0.34
      });
    });
  }

  function playClawContact() {
    oneShot('playClawContact', (now) => {
      scheduleTone(ctx, masterGain, {
        type: 'triangle',
        freq: 780,
        endFreq: 560,
        startTime: now,
        duration: 0.045,
        attack: 0.002,
        peakGain: 0.34,
        filterType: 'bandpass',
        filterFreq: 780,
        filterQ: 2.0
      });
    });
  }

  function playPrizeBounce(intensity = 0.7) {
    // Soft plushie thump + subtle plastic pearl-ball clatter when a prize drops/tumbles onto the ball bed!
    oneShot('playPrizeBounce', (now) => {
      const c = Number.isFinite(intensity) ? Math.max(0.2, Math.min(1.5, intensity)) : 0.7;

      // Soft padded plushie landing thump
      scheduleTone(ctx, masterGain, {
        type: 'sine',
        freq: 145,
        endFreq: 68,
        startTime: now,
        duration: 0.11,
        attack: 0.003,
        peakGain: Math.min(0.32, 0.20 * c)
      });

      // The part of the thump a phone speaker can reproduce
      scheduleTone(ctx, masterGain, {
        type: 'triangle',
        freq: 520,
        endFreq: 340,
        startTime: now,
        duration: 0.11,
        attack: 0.003,
        peakGain: Math.min(0.34, 0.26 * c)
      });

      // Subtle 2-tap pearl plastic ball scatter rattle
      for (let i = 0; i < 2; i += 1) {
        scheduleTone(ctx, masterGain, {
          type: 'triangle',
          freq: 1850 + i * 380,
          endFreq: 1420 + i * 260,
          startTime: now + 0.015 + i * 0.032,
          duration: 0.028,
          attack: 0.001,
          peakGain: Math.min(0.24, 0.17 * c),
          filterType: 'bandpass',
          filterFreq: 2100,
          filterQ: 3.0
        });
      }
    });
  }

  function playCameraSwitch() {
    // Crisp arcade view-toggle whoosh-blip
    oneShot('playCameraSwitch', (now) => {
      scheduleTone(ctx, masterGain, {
        type: 'triangle',
        freq: 660,
        endFreq: 990,
        startTime: now,
        duration: 0.065,
        attack: 0.003,
        peakGain: 0.18
      });
    });
  }

  function playTurnEnd() {
    // Polite Japanese arcade claw-home chime when a non-winning turn completes
    oneShot('playTurnEnd', (now) => {
      const notes = [659.25, 587.33, 523.25];
      notes.forEach((freq, idx) => {
        scheduleTone(ctx, masterGain, {
          type: 'triangle',
          freq,
          startTime: now + idx * 0.06,
          duration: 0.09,
          attack: 0.004,
          peakGain: 0.13
        });
      });
    });
  }

  function playNearMiss() {
    oneShot('playNearMiss', (now) => {
      // Playful Japanese game-show "zannen / oshii!" 3-note descending glide (E4 -> D4 -> C4)
      const steps = [
        { freq: 329.63, endFreq: 311.13, offset: 0.00, dur: 0.11 },
        { freq: 293.66, endFreq: 277.18, offset: 0.11, dur: 0.11 },
        { freq: 261.63, endFreq: 220.00, offset: 0.22, dur: 0.20 }
      ];
      for (const s of steps) {
        scheduleTone(ctx, masterGain, {
          type: 'triangle',
          freq: s.freq,
          endFreq: s.endFreq,
          startTime: now + s.offset,
          duration: s.dur,
          attack: 0.008,
          peakGain: 0.24,
          filterType: 'lowpass',
          filterFreq: 1600
        });
      }
    });
  }

  function playChuteThud(intensity = 1, delaySeconds = 0) {
    oneShot('playChuteThud', (now) => {
      const clamped = Number.isFinite(intensity) ? Math.max(0.2, Math.min(2, intensity)) : 1;

      scheduleTone(ctx, masterGain, {
        type: 'sine',
        freq: 165,
        endFreq: 42,
        startTime: now + delaySeconds,
        duration: 0.20,
        attack: 0.004,
        peakGain: Math.min(0.62, 0.44 * clamped)
      });

      scheduleNoiseBurst(ctx, masterGain, {
        startTime: now + delaySeconds,
        duration: 0.15,
        peakGain: Math.min(0.55, 0.34 * clamped),
        filterType: 'lowpass',
        filterFreq: 420,
        filterQ: 1.0
      });

      // Phone speakers give little below about 350 Hz, so the impact also needs a mid knock
      scheduleTone(ctx, masterGain, {
        type: 'triangle',
        freq: 560,
        endFreq: 330,
        startTime: now + delaySeconds,
        duration: 0.14,
        attack: 0.003,
        peakGain: Math.min(0.42, 0.34 * clamped)
      });
      scheduleNoiseBurst(ctx, masterGain, {
        startTime: now + delaySeconds,
        duration: 0.11,
        peakGain: Math.min(0.5, 0.4 * clamped),
        filterType: 'bandpass',
        filterFreq: 900,
        filterQ: 0.8
      });
    });
  }

  function playWinJingle() {
    oneShot('playWinJingle', (now) => {
      duckBgm(now, 2.1);
      // IR chute sensor break double-beep right before the fanfare explodes!
      scheduleTone(ctx, masterGain, {
        type: 'square',
        freq: 1760,
        startTime: now,
        duration: 0.05,
        attack: 0.002,
        peakGain: 0.20,
        filterType: 'lowpass',
        filterFreq: 3600
      });
      scheduleTone(ctx, masterGain, {
        type: 'square',
        freq: 2093,
        startTime: now + 0.055,
        duration: 0.06,
        attack: 0.002,
        peakGain: 0.22,
        filterType: 'lowpass',
        filterFreq: 3800
      });

      // Celebratory brassy fanfare + sparkle bells!
      const melody = [
        { freq: 523.25, offset: 0.10, dur: 0.09 },  // C5
        { freq: 659.25, offset: 0.18, dur: 0.09 },  // E5
        { freq: 783.99, offset: 0.26, dur: 0.09 },  // G5
        { freq: 1046.50, offset: 0.34, dur: 0.15 }, // C6
        { freq: 987.77, offset: 0.49, dur: 0.09 },  // B5
        { freq: 1046.50, offset: 0.58, dur: 0.09 }, // C6
        { freq: 1174.66, offset: 0.67, dur: 0.09 }, // D6
        { freq: 1318.51, offset: 0.76, dur: 0.12 }, // E6
        { freq: 1567.98, offset: 0.88, dur: 0.42 }  // G6!
      ];

      for (const note of melody) {
        scheduleTone(ctx, masterGain, {
          type: 'square',
          freq: note.freq,
          startTime: now + note.offset,
          duration: note.dur,
          attack: 0.005,
          peakGain: 0.24,
          filterType: 'lowpass',
          filterFreq: 3400
        });
      }

      const chordStabs = [
        { freqs: [261.63, 329.63, 392.0], offset: 0.34, dur: 0.18 }, // C major
        { freqs: [392.0, 493.88, 587.33], offset: 0.67, dur: 0.16 }, // G major
        { freqs: [523.25, 659.25, 783.99], offset: 0.88, dur: 0.44 } // C major high
      ];

      for (const chord of chordStabs) {
        for (const freq of chord.freqs) {
          scheduleTone(ctx, masterGain, {
            type: 'triangle',
            freq,
            startTime: now + chord.offset,
            duration: chord.dur,
            attack: 0.008,
            peakGain: 0.16
          });
        }
      }

      // Sparkling Japanese arcade celebratory bell cascade!
      [1567.98, 2093.0, 2637.02].forEach((freq, i) => {
        scheduleTone(ctx, masterGain, {
          type: 'triangle',
          freq,
          startTime: now + 0.94 + i * 0.07,
          duration: 0.22,
          attack: 0.003,
          peakGain: 0.14
        });
      });
    });
  }

  function playCoinInsert() {
    oneShot('playCoinInsert', (now) => {
      // Metallic 100-yen coin drop clink-tink!
      scheduleTone(ctx, masterGain, {
        type: 'triangle',
        freq: 3650,
        endFreq: 3200,
        startTime: now,
        duration: 0.04,
        attack: 0.001,
        peakGain: 0.22
      });
      scheduleTone(ctx, masterGain, {
        type: 'triangle',
        freq: 4120,
        endFreq: 3580,
        startTime: now + 0.038,
        duration: 0.04,
        attack: 0.001,
        peakGain: 0.18
      });

      // Bright Japanese arcade credit chime (ピロリン♪ B5 -> E6 -> B6)
      const chime = [
        { freq: 987.77, offset: 0.075, dur: 0.09 },
        { freq: 1318.51, offset: 0.16, dur: 0.10 },
        { freq: 1975.53, offset: 0.255, dur: 0.24 }
      ];
      for (const n of chime) {
        scheduleTone(ctx, masterGain, {
          type: 'square',
          freq: n.freq,
          startTime: now + n.offset,
          duration: n.dur,
          attack: 0.003,
          peakGain: 0.26,
          filterType: 'lowpass',
          filterFreq: 3800
        });
      }
    });
  }

  function playButtonClick() {
    oneShot('playButtonClick', (now) => {
      // Crisp Sanwa arcade microswitch click
      scheduleNoiseBurst(ctx, masterGain, {
        startTime: now,
        duration: 0.02,
        peakGain: 0.24,
        filterType: 'bandpass',
        filterFreq: 2600,
        filterQ: 2.0
      });

      // Bright Japanese arcade confirmation pip (ピッ!)
      scheduleTone(ctx, masterGain, {
        type: 'square',
        freq: 1046.5,
        startTime: now,
        duration: 0.045,
        attack: 0.002,
        peakGain: 0.24,
        filterType: 'lowpass',
        filterFreq: 3200
      });
    });
  }

  function playNoFunds() {
    oneShot('playNoFunds', (now) => {
      scheduleTone(ctx, masterGain, {
        type: 'sawtooth',
        freq: 240,
        startTime: now,
        duration: 0.10,
        attack: 0.004,
        peakGain: 0.24,
        filterType: 'lowpass',
        filterFreq: 950
      });

      scheduleTone(ctx, masterGain, {
        type: 'sawtooth',
        freq: 190,
        startTime: now + 0.115,
        duration: 0.14,
        attack: 0.004,
        peakGain: 0.26,
        filterType: 'lowpass',
        filterFreq: 900
      });
    });
  }

  function playStaffReset() {
    oneShot('playStaffReset', (now) => {
      const notes = [523.25, 659.25, 783.99, 1046.50, 1318.51];

      notes.forEach((freq, idx) => {
        scheduleTone(ctx, masterGain, {
          type: 'square',
          freq,
          startTime: now + idx * 0.055,
          duration: 0.11,
          attack: 0.004,
          peakGain: 0.20,
          filterType: 'lowpass',
          filterFreq: 3000
        });
      });
    });
  }

  function dispose() {
    bgmWanted = false;
    wantedMotor = null;
    wantedClawTone = null;
    pending = [];
    dropContext();
    releaseMediaChannel();
    for (const [target, type, fn] of listeners) target?.removeEventListener?.(type, fn);
  }

  return {
    unlock,
    isRunning,
    setMuted,
    isMuted,
    startBgm,
    stopBgm,
    isBgmPlaying,
    startMotor,
    stopMotor,
    startClawTone,
    stopClawTone,
    playAxisLock,
    playRailLimit,
    playGripLoosen,
    playClawClack,
    playClawContact,
    playPrizeBounce,
    playCameraSwitch,
    playTurnEnd,
    playNearMiss,
    playChuteThud,
    playWinJingle,
    playCoinInsert,
    playButtonClick,
    playNoFunds,
    playStaffReset,
    dispose
  };
}
