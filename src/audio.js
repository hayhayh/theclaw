const DEFAULT_MASTER_VOLUME = 0.85;

const MOTOR_PRESETS = {
  X: {
    mainFreq: 185,
    subFreq: 370,
    filterFreq: 950,
    lfoFreq: 14,
    gain: 0.22
  },
  Z: {
    mainFreq: 225,
    subFreq: 450,
    filterFreq: 1150,
    lfoFreq: 17,
    gain: 0.22
  },
  RETURN: {
    mainFreq: 260,
    subFreq: 520,
    filterFreq: 1350,
    lfoFreq: 20,
    gain: 0.20
  }
};

const BGM_BPM = 132;
const BGM_STEP_SEC = 60 / BGM_BPM / 2;
const BGM_LOOKAHEAD_SEC = 0.16;
const BGM_SCHEDULER_MS = 50;

// 16-step bright C-major UFO Catcher / Namco Clena synth-pop melody
const BGM_LEAD_NOTES = [
  523.25, 659.25, 783.99, 880.00, 783.99, 659.25, 587.33, 659.25,
  698.46, 880.00, 783.99, 659.25, 587.33, 523.25, 587.33, 783.99
];

// Light marimba bass in audible mid-range (>= 261Hz)
const BGM_BASS_NOTES = [
  261.63, null, 392.00, null, 261.63, null, 329.63, null,
  349.23, null, 261.63, null, 293.66, null, 392.00, null
];

// Sparkle off-beat chime pips on odd steps
const BGM_SPARKLE_NOTES = [
  null, 1046.50, null, 1318.51, null, 1567.98, null, 1760.00,
  null, 1567.98, null, 1318.51, null, 1174.66, null, 1567.98
];

const CLAW_TONE_STEPS = {
  DROP: [
    { freq: 987.77, offset: 0.00 },
    { freq: 880.00, offset: 0.16 },
    { freq: 783.99, offset: 0.32 },
    { freq: 659.25, offset: 0.48 },
    { freq: 587.33, offset: 0.68 },
    { freq: 523.25, offset: 0.88 },
    { freq: 440.00, offset: 1.08 },
    { freq: 392.00, offset: 1.28 }
  ],
  LIFT: [
    { freq: 392.00, offset: 0.00 },
    { freq: 440.00, offset: 0.18 },
    { freq: 523.25, offset: 0.36 },
    { freq: 587.33, offset: 0.56 },
    { freq: 659.25, offset: 0.78 },
    { freq: 783.99, offset: 1.00 },
    { freq: 880.00, offset: 1.24 },
    { freq: 987.77, offset: 1.48 }
  ]
};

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
 * Creates a procedural Web Audio API sound synthesizer for the Japanese arcade claw machine.
 * All methods are safe to call before unlock(), when AudioContext is unavailable,
 * when muted, or after dispose().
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
  let bgmDesired = false;
  let bgmTimer = null;
  let bgmNextNoteTime = 0;
  let bgmStep = 0;

  function ensureResumed() {
    if (ctx && ctx.state === 'suspended' && typeof ctx.resume === 'function') {
      try {
        Promise.resolve(ctx.resume()).catch(() => {});
      } catch {
        // Ignore synchronous resume errors.
      }
    }
  }

  function canPlay() {
    if (!ctx || !masterGain || ctx.state === 'closed') return false;
    if (muted) return false;
    ensureResumed();
    return true;
  }

  function scheduleBgmStep(stepIndex, time) {
    if (!bgmGain || !ctx || ctx.state === 'closed') return;

    const leadFreq = BGM_LEAD_NOTES[stepIndex];
    if (leadFreq) {
      scheduleTone(ctx, bgmGain, {
        type: 'square',
        freq: leadFreq,
        startTime: time,
        duration: 0.16,
        attack: 0.006,
        peakGain: 0.09,
        filterType: 'lowpass',
        filterFreq: 2400
      });
    }

    const bassFreq = BGM_BASS_NOTES[stepIndex];
    if (bassFreq) {
      scheduleTone(ctx, bgmGain, {
        type: 'triangle',
        freq: bassFreq,
        startTime: time,
        duration: 0.15,
        attack: 0.005,
        peakGain: 0.06
      });
    }

    const sparkleFreq = BGM_SPARKLE_NOTES[stepIndex];
    if (sparkleFreq) {
      scheduleTone(ctx, bgmGain, {
        type: 'triangle',
        freq: sparkleFreq,
        startTime: time + BGM_STEP_SEC * 0.5,
        duration: 0.055,
        attack: 0.002,
        peakGain: 0.035
      });
    }
  }

  function scheduleBgmLookahead() {
    if (!bgmDesired || !canPlay()) return;
    if (bgmNextNoteTime < ctx.currentTime - 0.5) {
      bgmNextNoteTime = ctx.currentTime + 0.02;
    }
    while (bgmNextNoteTime < ctx.currentTime + BGM_LOOKAHEAD_SEC) {
      scheduleBgmStep(bgmStep, bgmNextNoteTime);
      bgmNextNoteTime += BGM_STEP_SEC;
      bgmStep = (bgmStep + 1) % BGM_LEAD_NOTES.length;
    }
  }

  function stopBgmScheduler() {
    if (bgmTimer !== null) {
      clearInterval(bgmTimer);
      bgmTimer = null;
    }
    if (bgmGain && ctx && ctx.state !== 'closed') {
      const now = ctx.currentTime;
      try {
        bgmGain.gain.cancelScheduledValues(now);
        bgmGain.gain.setValueAtTime(Math.max(0.0001, bgmGain.gain.value || 0.0001), now);
        bgmGain.gain.linearRampToValueAtTime(0.0001, now + 0.04);
      } catch {
        // Ignore scheduling errors on teardown.
      }
    }
  }

  function startBgmScheduler() {
    if (bgmTimer !== null || !bgmDesired || !canPlay()) return;
    const now = ctx.currentTime;
    if (bgmGain) {
      bgmGain.gain.cancelScheduledValues(now);
      bgmGain.gain.setValueAtTime(1.0, now);
    }
    bgmNextNoteTime = now + 0.02;
    bgmStep = 0;
    scheduleBgmLookahead();
    bgmTimer = setInterval(scheduleBgmLookahead, BGM_SCHEDULER_MS);
  }

  function unlock() {
    if (!AudioContextClass) return;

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

    if (bgmDesired && !muted) {
      startBgmScheduler();
    }
  }

  function setMuted(nextMuted) {
    muted = Boolean(nextMuted);
    if (muted) {
      stopMotor();
      stopClawTone();
      stopBgmScheduler();
    }
    if (ctx && masterGain && ctx.state !== 'closed') {
      masterGain.gain.setValueAtTime(muted ? 0 : masterVolume, ctx.currentTime);
    }
    if (!muted && bgmDesired) {
      startBgmScheduler();
    }
  }

  function isMuted() {
    return muted;
  }

  function startBgm() {
    bgmDesired = true;
    startBgmScheduler();
  }

  function stopBgm() {
    bgmDesired = false;
    stopBgmScheduler();
  }

  function isBgmPlaying() {
    return Boolean(bgmTimer !== null && !muted && ctx && ctx.state !== 'closed');
  }

  function startMotor(axis = 'X') {
    if (!canPlay()) return;
    const normalizedAxis = Object.prototype.hasOwnProperty.call(MOTOR_PRESETS, axis) ? axis : 'X';
    const preset = MOTOR_PRESETS[normalizedAxis];
    const now = ctx.currentTime;

    if (activeMotor) {
      if (activeMotor.axis === normalizedAxis) return;
      const rampEnd = now + 0.06;
      activeMotor.mainOsc.frequency.setValueAtTime(activeMotor.mainOsc.frequency.value, now);
      activeMotor.mainOsc.frequency.linearRampToValueAtTime(preset.mainFreq, rampEnd);
      activeMotor.subOsc.frequency.setValueAtTime(activeMotor.subOsc.frequency.value, now);
      activeMotor.subOsc.frequency.linearRampToValueAtTime(preset.subFreq, rampEnd);
      activeMotor.filter.frequency.setValueAtTime(activeMotor.filter.frequency.value, now);
      activeMotor.filter.frequency.linearRampToValueAtTime(preset.filterFreq, rampEnd);
      activeMotor.lfoOsc.frequency.setValueAtTime(activeMotor.lfoOsc.frequency.value, now);
      activeMotor.lfoOsc.frequency.linearRampToValueAtTime(preset.lfoFreq, rampEnd);
      activeMotor.gain.gain.setValueAtTime(activeMotor.gain.gain.value, now);
      activeMotor.gain.gain.linearRampToValueAtTime(preset.gain, rampEnd);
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
    lfoGain.gain.setValueAtTime(8.5, now);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(preset.filterFreq, now);
    filter.Q.setValueAtTime(2.0, now);

    const motorGain = ctx.createGain();
    motorGain.gain.setValueAtTime(0.0001, now);
    motorGain.gain.linearRampToValueAtTime(preset.gain, now + 0.04);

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
    const steps = CLAW_TONE_STEPS[normalizedMode];
    const mainOsc = ctx.createOscillator();
    const lfoOsc = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    const toneGain = ctx.createGain();

    mainOsc.type = 'square';
    mainOsc.frequency.setValueAtTime(steps[0].freq, now);
    for (let i = 1; i < steps.length; i += 1) {
      mainOsc.frequency.linearRampToValueAtTime(steps[i].freq, now + steps[i].offset);
    }

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(normalizedMode === 'DROP' ? 2300 : 2500, now);
    filter.Q.setValueAtTime(1.5, now);

    lfoOsc.type = 'sine';
    lfoOsc.frequency.setValueAtTime(normalizedMode === 'DROP' ? 14 : 12, now);
    lfoGain.gain.setValueAtTime(normalizedMode === 'DROP' ? 22 : 18, now);

    toneGain.gain.setValueAtTime(0.0001, now);
    toneGain.gain.linearRampToValueAtTime(0.24, now + 0.04);

    lfoOsc.connect(lfoGain);
    lfoGain.connect(mainOsc.frequency);

    mainOsc.connect(filter);
    filter.connect(toneGain);
    toneGain.connect(masterGain);

    mainOsc.start(now);
    lfoOsc.start(now);

    activeClawTone = {
      mode: normalizedMode,
      gain: toneGain,
      oscillators: [mainOsc, lfoOsc]
    };
  }

  function stopClawTone() {
    if (!activeClawTone) return;
    const loopState = activeClawTone;
    activeClawTone = null;
    rampLoopStop(ctx, loopState);
  }

  function playClawClack() {
    if (!canPlay()) return;
    const now = ctx.currentTime;

    scheduleNoiseBurst(ctx, masterGain, {
      startTime: now,
      duration: 0.042,
      peakGain: 0.34,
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
      peakGain: 0.36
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

  function playNearMiss() {
    if (!canPlay()) return;
    const now = ctx.currentTime;
    const steps = [
      { freq: 329.63, endFreq: 311.13, offset: 0.00, dur: 0.10, peakGain: 0.24 }, // E4
      { freq: 293.66, endFreq: 277.18, offset: 0.10, dur: 0.10, peakGain: 0.23 }, // D4
      { freq: 261.63, endFreq: 220.00, offset: 0.20, dur: 0.16, peakGain: 0.22 }  // C4
    ];

    for (const step of steps) {
      scheduleTone(ctx, masterGain, {
        type: 'triangle',
        freq: step.freq,
        endFreq: step.endFreq,
        startTime: now + step.offset,
        duration: step.dur,
        attack: 0.008,
        peakGain: step.peakGain,
        filterType: 'lowpass',
        filterFreq: 1800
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
      peakGain: Math.min(0.55, 0.38 * clamped)
    });

    scheduleNoiseBurst(ctx, masterGain, {
      startTime: now,
      duration: 0.14,
      peakGain: Math.min(0.45, 0.28 * clamped),
      filterType: 'lowpass',
      filterFreq: 420,
      filterQ: 1.2
    });
  }

  function playWinJingle() {
    if (!canPlay()) return;
    const now = ctx.currentTime;

    if (bgmGain) {
      bgmGain.gain.cancelScheduledValues(now);
      bgmGain.gain.setValueAtTime(bgmGain.gain.value || 1.0, now);
      bgmGain.gain.linearRampToValueAtTime(0.18, now + 0.04);
      bgmGain.gain.setValueAtTime(0.18, now + 1.25);
      bgmGain.gain.linearRampToValueAtTime(1.0, now + 1.65);
    }

    const melody = [
      { freq: 523.25, offset: 0.00, dur: 0.09 },  // C5
      { freq: 659.25, offset: 0.08, dur: 0.09 },  // E5
      { freq: 783.99, offset: 0.16, dur: 0.09 },  // G5
      { freq: 1046.50, offset: 0.24, dur: 0.14 }, // C6
      { freq: 987.77, offset: 0.38, dur: 0.09 },  // B5
      { freq: 1046.50, offset: 0.47, dur: 0.09 }, // C6
      { freq: 1174.66, offset: 0.56, dur: 0.09 }, // D6
      { freq: 1318.51, offset: 0.65, dur: 0.11 }, // E6
      { freq: 1567.98, offset: 0.77, dur: 0.38 }  // G6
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
        filterFreq: 2800
      });
    }

    const chordStabs = [
      { freqs: [261.63, 329.63, 392.00], offset: 0.24, dur: 0.16 }, // C major
      { freqs: [392.00, 493.88, 587.33], offset: 0.56, dur: 0.15 }, // G major
      { freqs: [523.25, 659.25, 783.99], offset: 0.77, dur: 0.38 }  // C major high
    ];

    for (const chord of chordStabs) {
      for (const freq of chord.freqs) {
        scheduleTone(ctx, masterGain, {
          type: 'triangle',
          freq,
          startTime: now + chord.offset,
          duration: chord.dur,
          attack: 0.006,
          peakGain: 0.16
        });
      }
    }

    // High sparkle chime accents
    scheduleTone(ctx, masterGain, {
      type: 'triangle',
      freq: 2093.00,
      startTime: now + 0.80,
      duration: 0.22,
      attack: 0.003,
      peakGain: 0.14
    });
    scheduleTone(ctx, masterGain, {
      type: 'triangle',
      freq: 1567.98,
      startTime: now + 0.94,
      duration: 0.24,
      attack: 0.003,
      peakGain: 0.12
    });
  }

  function playCoinInsert() {
    if (!canPlay()) return;
    const now = ctx.currentTime;

    // Crisp metallic 100-yen coin clink
    scheduleTone(ctx, masterGain, {
      type: 'triangle',
      freq: 2637.02,
      endFreq: 2349.32,
      startTime: now,
      duration: 0.04,
      attack: 0.001,
      peakGain: 0.22
    });

    // Bright Japanese arcade credit chime: B5 -> E6 -> B6
    const notes = [
      { freq: 987.77, offset: 0.04, dur: 0.075, peakGain: 0.26 },
      { freq: 1318.51, offset: 0.11, dur: 0.075, peakGain: 0.27 },
      { freq: 1975.53, offset: 0.18, dur: 0.19, peakGain: 0.28 }
    ];

    for (const note of notes) {
      scheduleTone(ctx, masterGain, {
        type: 'square',
        freq: note.freq,
        startTime: now + note.offset,
        duration: note.dur,
        attack: 0.003,
        peakGain: note.peakGain,
        filterType: 'lowpass',
        filterFreq: 2800
      });
    }
  }

  function playButtonClick() {
    if (!canPlay()) return;
    const now = ctx.currentTime;

    scheduleNoiseBurst(ctx, masterGain, {
      startTime: now,
      duration: 0.018,
      peakGain: 0.22,
      filterType: 'bandpass',
      filterFreq: 2600,
      filterQ: 2.0
    });

    scheduleTone(ctx, masterGain, {
      type: 'square',
      freq: 1046.50,
      startTime: now,
      duration: 0.045,
      attack: 0.002,
      peakGain: 0.28,
      filterType: 'lowpass',
      filterFreq: 2800
    });
  }

  function playNoFunds() {
    if (!canPlay()) return;
    const now = ctx.currentTime;

    scheduleTone(ctx, masterGain, {
      type: 'sawtooth',
      freq: 260,
      endFreq: 235,
      startTime: now,
      duration: 0.09,
      attack: 0.003,
      peakGain: 0.28,
      filterType: 'lowpass',
      filterFreq: 1800
    });

    scheduleTone(ctx, masterGain, {
      type: 'sawtooth',
      freq: 195,
      endFreq: 175,
      startTime: now + 0.11,
      duration: 0.13,
      attack: 0.003,
      peakGain: 0.28,
      filterType: 'lowpass',
      filterFreq: 1600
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
        startTime: now + idx * 0.05,
        duration: 0.11,
        attack: 0.003,
        peakGain: 0.24,
        filterType: 'lowpass',
        filterFreq: 2800
      });
    });
  }

  function dispose() {
    bgmDesired = false;
    stopBgmScheduler();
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
    setMuted,
    isMuted,
    startBgm,
    stopBgm,
    isBgmPlaying,
    startMotor,
    stopMotor,
    startClawTone,
    stopClawTone,
    playClawClack,
    playClawContact,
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
