const DEFAULT_MASTER_VOLUME = 0.85;

// Japanese Namco/SEGA UFO Catcher servo presets (bright laptop-audible harmonics + rhythmic gear pulse)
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

// Upbeat 132 BPM C-major Japanese UFO Catcher / Namco Clena synth-pop BGM loop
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

// Iconic Japanese UFO Catcher stepped synth patterns for DROP & LIFT
const DROP_ARPEGGIO = [880.0, 783.99, 698.46, 659.25, 587.33, 523.25, 440.0, 392.0];
const LIFT_ARPEGGIO = [392.0, 440.0, 493.88, 523.25, 587.33, 659.25, 783.99, 880.0];

function resolveAudioContextClass(options) {
  if (options && Object.prototype.hasOwnProperty.call(options, 'AudioContextClass')) {
    return options.AudioContextClass || null;
  }
  return globalThis.AudioContext || globalThis.webkitAudioContext || null;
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

  if (filterType) {
    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(filterFreq, startTime);
    filter.Q.setValueAtTime(filterQ, startTime);
    osc.connect(filter);
    filter.connect(gain);
  } else {
    osc.connect(gain);
  }

  gain.connect(dest);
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
 * Authentic procedural Japanese Namco / SEGA UFO Catcher Web Audio API synthesizer.
 * Zero external audio files; safe before unlock(), when headless, muted, or after dispose().
 */
export function createAudioEngine(options = {}) {
  const AudioContextClass = resolveAudioContextClass(options);
  const masterVolume = Number.isFinite(options.masterVolume)
    ? Math.max(0, Math.min(1, options.masterVolume))
    : DEFAULT_MASTER_VOLUME;

  let ctx = null;
  let masterGain = null;
  let bgmGain = null;
  let muted = false;
  let activeMotor = null;
  let activeClawTone = null;
  let bgmTimer = null;
  let bgmStep = 0;
  let bgmWanted = false;
  let bgmDuckTimer = null;
  let iosUnlocked = false;

  // Tiny 44-byte silent WAV data URI — tricks iOS Safari into routing Web Audio via Media channel
  // even when the physical hardware silent/ringer switch is flipped on!
  const SILENT_WAV_DATA_URI =
    'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';

  function unlockIosMediaSession() {
    if (iosUnlocked) return;
    if (typeof globalThis.document === 'undefined') return;
    try {
      const el = globalThis.document.createElement('audio');
      if (el && typeof el.play === 'function') {
        el.setAttribute('playsinline', '');
        el.src = SILENT_WAV_DATA_URI;
        el.volume = 0.01;
        Promise.resolve(el.play()).catch(() => {});
        iosUnlocked = true;
      }
    } catch {
      // Ignore in non-browser / mock environments.
    }
  }

  function ensureResumed() {
    if (ctx && ctx.state === 'suspended' && typeof ctx.resume === 'function') {
      try {
        Promise.resolve(ctx.resume())
          .then(() => {
            if (bgmWanted && !muted && bgmTimer === null && ctx && ctx.state === 'running') {
              startBgmLoop();
            }
          })
          .catch(() => {});
      } catch {
        // Ignore synchronous resume errors.
      }
    }
  }

  function isRunning() {
    return Boolean(ctx && ctx.state === 'running');
  }

  function canPlay() {
    if (!ctx || !masterGain || ctx.state === 'closed' || muted) {
      return false;
    }
    ensureResumed();
    return true;
  }

  function unlock() {
    if (!AudioContextClass) return;

    unlockIosMediaSession();

    if (!ctx || ctx.state === 'closed') {
      try {
        ctx = new AudioContextClass();
        masterGain = ctx.createGain();
        masterGain.gain.setValueAtTime(muted ? 0 : masterVolume, ctx.currentTime);
        masterGain.connect(ctx.destination);

        bgmGain = ctx.createGain();
        bgmGain.gain.setValueAtTime(1.0, ctx.currentTime);
        bgmGain.connect(masterGain);
      } catch {
        ctx = null;
        masterGain = null;
        bgmGain = null;
        return;
      }
    }

    ensureResumed();

    // Safari / WebKit 1-sample silent buffer kick inside the user gesture to wake hardware output
    try {
      if (typeof ctx.createBuffer === 'function' && typeof ctx.createBufferSource === 'function') {
        const silentBuf = ctx.createBuffer(1, 1, ctx.sampleRate || 44100);
        const kick = ctx.createBufferSource();
        kick.buffer = silentBuf;
        kick.connect(ctx.destination);
        kick.start(0);
      }
    } catch {
      // Ignore silent buffer kick errors in mock environments.
    }

    if (bgmWanted && !muted && bgmTimer === null) {
      startBgmLoop();
    }
  }

  function scheduleBgmTick() {
    if (!canPlay() || !bgmGain) return;
    if (ctx.state === 'suspended') return; // Wait until resume() resolves instead of piling notes at t=0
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
    if (bgmTimer !== null || !canPlay() || !bgmGain) return;
    scheduleBgmTick();
    bgmTimer = setInterval(scheduleBgmTick, BGM_STEP_MS);
  }

  function stopBgmLoop() {
    if (bgmTimer !== null) {
      clearInterval(bgmTimer);
      bgmTimer = null;
    }
    if (bgmDuckTimer !== null) {
      clearTimeout(bgmDuckTimer);
      bgmDuckTimer = null;
    }
  }

  function startBgm() {
    bgmWanted = true;
    if (!canPlay()) return;
    startBgmLoop();
  }

  function stopBgm() {
    bgmWanted = false;
    stopBgmLoop();
  }

  function isBgmPlaying() {
    return bgmTimer !== null;
  }

  function duckBgm(durationMs = 1500) {
    if (!ctx || !bgmGain || ctx.state === 'closed') return;
    const now = ctx.currentTime;
    try {
      bgmGain.gain.cancelScheduledValues(now);
      bgmGain.gain.setValueAtTime(bgmGain.gain.value || 1.0, now);
      bgmGain.gain.linearRampToValueAtTime(0.16, now + 0.05);
    } catch {
      // Ignore ramp errors
    }
    if (bgmDuckTimer !== null) {
      clearTimeout(bgmDuckTimer);
    }
    bgmDuckTimer = setTimeout(() => {
      bgmDuckTimer = null;
      if (!ctx || !bgmGain || ctx.state === 'closed') return;
      const t = ctx.currentTime;
      try {
        bgmGain.gain.setValueAtTime(bgmGain.gain.value || 0.16, t);
        bgmGain.gain.linearRampToValueAtTime(1.0, t + 0.25);
      } catch {
        // Ignore ramp errors
      }
    }, durationMs);
  }

  function setMuted(nextMuted) {
    muted = Boolean(nextMuted);
    if (muted) {
      stopMotor();
      stopClawTone();
      stopBgmLoop();
    }
    if (ctx && masterGain && ctx.state !== 'closed') {
      masterGain.gain.setValueAtTime(muted ? 0 : masterVolume, ctx.currentTime);
    }
    if (!muted && bgmWanted && canPlay()) {
      startBgmLoop();
    }
  }

  function isMuted() {
    return muted;
  }

  function startMotor(axis = 'X') {
    if (!canPlay()) return;
    const normalizedAxis = Object.prototype.hasOwnProperty.call(MOTOR_PRESETS, axis) ? axis : 'X';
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
    if (!activeMotor) return;
    const loopState = activeMotor;
    activeMotor = null;
    rampLoopStop(ctx, loopState);
  }

  function startClawTone(mode = 'DROP') {
    if (!canPlay()) return;
    const normalizedMode = mode === 'LIFT' ? 'LIFT' : 'DROP';
    if (activeClawTone) {
      if (activeClawTone.mode === normalizedMode) return;
      stopClawTone();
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
      // Iconic Japanese UFO Catcher stepped descending melody + crisp synth glide!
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

    mainOsc.start(now);
    lfoOsc.start(now);

    // Extra playful sparkling Japanese arcade blip-chirp pulse layered over the crane glide
    const seq = normalizedMode === 'DROP' ? DROP_ARPEGGIO : LIFT_ARPEGGIO;
    let stepIdx = 0;
    const playStepPip = () => {
      if (!canPlay()) return;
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
    if (!activeClawTone) return;
    const loopState = activeClawTone;
    activeClawTone = null;
    rampLoopStop(ctx, loopState);
  }

  function playAxisLock(axis = 'X') {
    // Iconic Japanese UFO Catcher sharp confirmation beep when releasing Button 1 or Button 2!
    if (!canPlay()) return;
    const now = ctx.currentTime;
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
  }

  function playRailLimit() {
    // Mechanical gantry rail end-stop bump + arcade limit pip
    if (!canPlay()) return;
    const now = ctx.currentTime;
    scheduleNoiseBurst(ctx, masterGain, {
      startTime: now,
      duration: 0.045,
      peakGain: 0.24,
      filterType: 'lowpass',
      filterFreq: 680,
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
  }

  function playGripLoosen() {
    // Subtle authentic Namco Clena solenoid voltage-drop relay click mid-lift!
    if (!canPlay()) return;
    const now = ctx.currentTime;
    scheduleNoiseBurst(ctx, masterGain, {
      startTime: now,
      duration: 0.028,
      peakGain: 0.22,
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
      peakGain: 0.16
    });
  }

  function playClawClack() {
    if (!canPlay()) return;
    const now = ctx.currentTime;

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
  }

  function playClawContact() {
    if (!canPlay()) return;
    const now = ctx.currentTime;

    scheduleTone(ctx, masterGain, {
      type: 'triangle',
      freq: 780,
      endFreq: 560,
      startTime: now,
      duration: 0.045,
      attack: 0.002,
      peakGain: 0.20,
      filterType: 'bandpass',
      filterFreq: 780,
      filterQ: 2.0
    });
  }

  function playPrizeBounce(intensity = 0.7) {
    // Soft plushie thump + subtle plastic pearl-ball clatter when a prize drops/tumbles onto the ball bed!
    if (!canPlay()) return;
    const c = Number.isFinite(intensity) ? Math.max(0.2, Math.min(1.5, intensity)) : 0.7;
    const now = ctx.currentTime;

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

    // Subtle 2-tap pearl plastic ball scatter rattle
    for (let i = 0; i < 2; i += 1) {
      scheduleTone(ctx, masterGain, {
        type: 'triangle',
        freq: 1850 + i * 380,
        endFreq: 1420 + i * 260,
        startTime: now + 0.015 + i * 0.032,
        duration: 0.028,
        attack: 0.001,
        peakGain: Math.min(0.14, 0.09 * c),
        filterType: 'bandpass',
        filterFreq: 2100,
        filterQ: 3.0
      });
    }
  }

  function playCameraSwitch() {
    // Crisp arcade view-toggle whoosh-blip
    if (!canPlay()) return;
    const now = ctx.currentTime;
    scheduleTone(ctx, masterGain, {
      type: 'triangle',
      freq: 660,
      endFreq: 990,
      startTime: now,
      duration: 0.065,
      attack: 0.003,
      peakGain: 0.18
    });
  }

  function playTurnEnd() {
    // Polite Japanese arcade claw-home chime when a non-winning turn completes
    if (!canPlay()) return;
    const now = ctx.currentTime;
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
  }

  function playNearMiss() {
    if (!canPlay()) return;
    const now = ctx.currentTime;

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
  }

  function playChuteThud(intensity = 1) {
    if (!canPlay()) return;
    const clamped = Number.isFinite(intensity) ? Math.max(0.2, Math.min(2, intensity)) : 1;
    const now = ctx.currentTime;

    scheduleTone(ctx, masterGain, {
      type: 'sine',
      freq: 165,
      endFreq: 42,
      startTime: now,
      duration: 0.20,
      attack: 0.004,
      peakGain: Math.min(0.62, 0.44 * clamped)
    });

    scheduleNoiseBurst(ctx, masterGain, {
      startTime: now,
      duration: 0.15,
      peakGain: Math.min(0.55, 0.34 * clamped),
      filterType: 'lowpass',
      filterFreq: 420,
      filterQ: 1.0
    });
  }

  function playWinJingle() {
    if (!canPlay()) return;
    duckBgm(2100);
    const now = ctx.currentTime;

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

    // Celebratory Namco / SEGA "CONGRATULATIONS! PRIZE GET!!" brassy fanfare + sparkle bells!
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
  }

  function playCoinInsert() {
    if (!canPlay()) return;
    const now = ctx.currentTime;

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
  }

  function playButtonClick() {
    if (!canPlay()) return;
    const now = ctx.currentTime;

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
  }

  function playNoFunds() {
    if (!canPlay()) return;
    const now = ctx.currentTime;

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
  }

  function playStaffReset() {
    if (!canPlay()) return;
    const now = ctx.currentTime;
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
  }

  function dispose() {
    bgmWanted = false;
    stopBgmLoop();
    stopMotor();
    stopClawTone();
    if (ctx && ctx.state !== 'closed' && typeof ctx.close === 'function') {
      try {
        Promise.resolve(ctx.close()).catch(() => {});
      } catch {
        // Ignore synchronous close errors.
      }
    }
    ctx = null;
    masterGain = null;
    bgmGain = null;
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
