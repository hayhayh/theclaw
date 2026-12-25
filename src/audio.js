const DEFAULT_MASTER_VOLUME = 0.7;

const MOTOR_PRESETS = {
  X: {
    mainFreq: 92,
    subFreq: 46,
    filterFreq: 340,
    lfoFreq: 9.5
  },
  Z: {
    mainFreq: 108,
    subFreq: 54,
    filterFreq: 420,
    lfoFreq: 11.5
  },
  RETURN: {
    mainFreq: 118,
    subFreq: 59,
    filterFreq: 490,
    lfoFreq: 13.5
  }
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
 * Creates a procedural Web Audio API sound synthesizer for the claw machine.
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
  let muted = false;
  let activeMotor = null;
  let activeClawTone = null;

  function canPlay() {
    return Boolean(ctx && masterGain && ctx.state !== 'closed' && !muted);
  }

  function unlock() {
    if (!AudioContextClass) return;

    if (!ctx || ctx.state === 'closed') {
      try {
        ctx = new AudioContextClass();
        masterGain = ctx.createGain();
        masterGain.gain.setValueAtTime(muted ? 0 : masterVolume, ctx.currentTime);
        masterGain.connect(ctx.destination);
      } catch {
        ctx = null;
        masterGain = null;
        return;
      }
    }

    if (ctx.state === 'suspended' && typeof ctx.resume === 'function') {
      try {
        Promise.resolve(ctx.resume()).catch(() => {});
      } catch {
        // Ignore synchronous resume errors.
      }
    }
  }

  function setMuted(nextMuted) {
    muted = Boolean(nextMuted);
    if (muted) {
      stopMotor();
      stopClawTone();
    }
    if (ctx && masterGain && ctx.state !== 'closed') {
      masterGain.gain.setValueAtTime(muted ? 0 : masterVolume, ctx.currentTime);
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
      const rampEnd = now + 0.06;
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
    lfoGain.gain.setValueAtTime(5.5, now);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(preset.filterFreq, now);
    filter.Q.setValueAtTime(1.8, now);

    const motorGain = ctx.createGain();
    motorGain.gain.setValueAtTime(0.0001, now);
    motorGain.gain.linearRampToValueAtTime(0.14, now + 0.04);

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
    filter.Q.setValueAtTime(1.4, now);

    if (normalizedMode === 'DROP') {
      mainOsc.type = 'triangle';
      mainOsc.frequency.setValueAtTime(640, now);
      mainOsc.frequency.linearRampToValueAtTime(460, now + 0.35);
      mainOsc.frequency.linearRampToValueAtTime(300, now + 0.75);
      mainOsc.frequency.linearRampToValueAtTime(165, now + 1.35);
      filter.frequency.setValueAtTime(1600, now);
      lfoOsc.type = 'sine';
      lfoOsc.frequency.setValueAtTime(7.5, now);
      lfoGain.gain.setValueAtTime(14, now);
    } else {
      mainOsc.type = 'triangle';
      mainOsc.frequency.setValueAtTime(210, now);
      mainOsc.frequency.linearRampToValueAtTime(310, now + 0.45);
      mainOsc.frequency.linearRampToValueAtTime(430, now + 0.95);
      mainOsc.frequency.linearRampToValueAtTime(580, now + 1.55);
      filter.frequency.setValueAtTime(1900, now);
      lfoOsc.type = 'sine';
      lfoOsc.frequency.setValueAtTime(6.5, now);
      lfoGain.gain.setValueAtTime(9, now);
    }

    toneGain.gain.setValueAtTime(0.0001, now);
    toneGain.gain.linearRampToValueAtTime(0.13, now + 0.04);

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
      duration: 0.04,
      peakGain: 0.28,
      filterType: 'bandpass',
      filterFreq: 2100,
      filterQ: 2.4
    });

    scheduleTone(ctx, masterGain, {
      type: 'triangle',
      freq: 540,
      endFreq: 230,
      startTime: now,
      duration: 0.065,
      attack: 0.002,
      peakGain: 0.26
    });
  }

  function playClawContact() {
    if (!canPlay()) return;
    const now = ctx.currentTime;

    // Soft crisp plastic/metal tap (high-mid bandpass ping ~680Hz, 40ms)
    scheduleTone(ctx, masterGain, {
      type: 'triangle',
      freq: 680,
      endFreq: 540,
      startTime: now,
      duration: 0.04,
      attack: 0.002,
      peakGain: 0.14,
      filterType: 'bandpass',
      filterFreq: 680,
      filterQ: 2.2
    });
  }

  function playNearMiss() {
    if (!canPlay()) return;
    const now = ctx.currentTime;

    // Playful two-step downward arcade "aww / oshii!" sigh (~440Hz -> 330Hz -> 240Hz, 260ms)
    scheduleTone(ctx, masterGain, {
      type: 'triangle',
      freq: 440,
      endFreq: 330,
      startTime: now,
      duration: 0.12,
      attack: 0.008,
      peakGain: 0.15,
      filterType: 'lowpass',
      filterFreq: 1600
    });

    scheduleTone(ctx, masterGain, {
      type: 'triangle',
      freq: 330,
      endFreq: 240,
      startTime: now + 0.12,
      duration: 0.14,
      attack: 0.008,
      peakGain: 0.14,
      filterType: 'lowpass',
      filterFreq: 1300
    });
  }

  function playChuteThud(intensity = 1) {
    if (!canPlay()) return;
    const clamped = Number.isFinite(intensity) ? Math.max(0.2, Math.min(2, intensity)) : 1;
    const now = ctx.currentTime;

    scheduleTone(ctx, masterGain, {
      type: 'sine',
      freq: 130,
      endFreq: 38,
      startTime: now,
      duration: 0.19,
      attack: 0.004,
      peakGain: Math.min(0.6, 0.36 * clamped)
    });

    scheduleNoiseBurst(ctx, masterGain, {
      startTime: now,
      duration: 0.13,
      peakGain: Math.min(0.45, 0.24 * clamped),
      filterType: 'lowpass',
      filterFreq: 280,
      filterQ: 1.0
    });
  }

  function playWinJingle() {
    if (!canPlay()) return;
    const now = ctx.currentTime;

    const melody = [
      { freq: 523.25, offset: 0.00, dur: 0.09 },  // C5
      { freq: 659.25, offset: 0.08, dur: 0.09 },  // E5
      { freq: 783.99, offset: 0.16, dur: 0.09 },  // G5
      { freq: 1046.50, offset: 0.24, dur: 0.14 }, // C6
      { freq: 987.77, offset: 0.38, dur: 0.09 },  // B5
      { freq: 1046.50, offset: 0.47, dur: 0.09 }, // C6
      { freq: 1174.66, offset: 0.56, dur: 0.09 }, // D6
      { freq: 1318.51, offset: 0.65, dur: 0.11 }, // E6
      { freq: 1567.98, offset: 0.77, dur: 0.34 }  // G6
    ];

    for (const note of melody) {
      scheduleTone(ctx, masterGain, {
        type: 'square',
        freq: note.freq,
        startTime: now + note.offset,
        duration: note.dur,
        attack: 0.006,
        peakGain: 0.13,
        filterType: 'lowpass',
        filterFreq: 2900
      });
    }

    const chordStabs = [
      { freqs: [261.63, 329.63, 392.0], offset: 0.24, dur: 0.16 }, // C major
      { freqs: [392.0, 493.88, 587.33], offset: 0.56, dur: 0.14 }, // G major
      { freqs: [523.25, 659.25, 783.99], offset: 0.77, dur: 0.34 } // C major high
    ];

    for (const chord of chordStabs) {
      for (const freq of chord.freqs) {
        scheduleTone(ctx, masterGain, {
          type: 'triangle',
          freq,
          startTime: now + chord.offset,
          duration: chord.dur,
          attack: 0.008,
          peakGain: 0.09
        });
      }
    }
  }

  function playCoinInsert() {
    if (!canPlay()) return;
    const now = ctx.currentTime;

    // Metallic coin clink
    scheduleTone(ctx, masterGain, {
      type: 'triangle',
      freq: 3520,
      endFreq: 3180,
      startTime: now,
      duration: 0.045,
      attack: 0.001,
      peakGain: 0.14
    });

    // Two-tone arcade credit chime: B5 -> E6
    scheduleTone(ctx, masterGain, {
      type: 'square',
      freq: 987.77,
      startTime: now + 0.045,
      duration: 0.09,
      attack: 0.004,
      peakGain: 0.14,
      filterType: 'lowpass',
      filterFreq: 3200
    });

    scheduleTone(ctx, masterGain, {
      type: 'square',
      freq: 1318.51,
      startTime: now + 0.135,
      duration: 0.18,
      attack: 0.004,
      peakGain: 0.16,
      filterType: 'lowpass',
      filterFreq: 3400
    });
  }

  function playButtonClick() {
    if (!canPlay()) return;
    const now = ctx.currentTime;

    scheduleNoiseBurst(ctx, masterGain, {
      startTime: now,
      duration: 0.018,
      peakGain: 0.16,
      filterType: 'bandpass',
      filterFreq: 2600,
      filterQ: 2.0
    });

    scheduleTone(ctx, masterGain, {
      type: 'triangle',
      freq: 1350,
      endFreq: 420,
      startTime: now,
      duration: 0.024,
      attack: 0.001,
      peakGain: 0.15
    });
  }

  function playNoFunds() {
    if (!canPlay()) return;
    const now = ctx.currentTime;

    scheduleTone(ctx, masterGain, {
      type: 'sawtooth',
      freq: 190,
      startTime: now,
      duration: 0.09,
      attack: 0.004,
      peakGain: 0.15,
      filterType: 'lowpass',
      filterFreq: 720
    });

    scheduleTone(ctx, masterGain, {
      type: 'sawtooth',
      freq: 150,
      startTime: now + 0.11,
      duration: 0.12,
      attack: 0.004,
      peakGain: 0.16,
      filterType: 'lowpass',
      filterFreq: 680
    });
  }

  function playStaffReset() {
    if (!canPlay()) return;
    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.50];

    notes.forEach((freq, idx) => {
      scheduleTone(ctx, masterGain, {
        type: 'triangle',
        freq,
        startTime: now + idx * 0.055,
        duration: 0.11,
        attack: 0.004,
        peakGain: 0.16
      });
    });
  }

  function dispose() {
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
  }

  return {
    unlock,
    setMuted,
    isMuted,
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
