import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createAudioEngine } from '../src/audio.js';

function createMockAudioParam(initialValue = 0) {
  const events = [];
  let current = initialValue;
  return {
    get value() {
      return current;
    },
    set value(v) {
      current = v;
      events.push({ type: 'set', value: v });
    },
    events,
    setValueAtTime(value, startTime) {
      current = value;
      events.push({ type: 'setValueAtTime', value, startTime });
    },
    linearRampToValueAtTime(value, endTime) {
      current = value;
      events.push({ type: 'linearRampToValueAtTime', value, endTime });
    },
    exponentialRampToValueAtTime(value, endTime) {
      assert.ok(value > 0, `exponentialRampToValueAtTime requires positive value, got ${value}`);
      current = value;
      events.push({ type: 'exponentialRampToValueAtTime', value, endTime });
    },
    setTargetAtTime(target, startTime, timeConstant) {
      current = target;
      events.push({ type: 'setTargetAtTime', target, startTime, timeConstant });
    },
    cancelScheduledValues(cancelTime) {
      events.push({ type: 'cancelScheduledValues', cancelTime });
    }
  };
}

function createMockAudioContextClass({ initialState = 'suspended' } = {}) {
  const instances = [];

  class MockAudioContext {
    constructor() {
      this.state = initialState;
      this.currentTime = 1.0;
      this.sampleRate = 44100;
      this.destination = { kind: 'destination' };
      this.resumeCalls = 0;
      this.closeCalls = 0;
      this.gains = [];
      this.oscillators = [];
      this.filters = [];
      this.bufferSources = [];
      this.buffers = [];
      instances.push(this);
    }

    resume() {
      this.resumeCalls += 1;
      this.state = 'running';
      return Promise.resolve();
    }

    close() {
      this.closeCalls += 1;
      this.state = 'closed';
      return Promise.resolve();
    }

    createGain() {
      const node = {
        kind: 'gain',
        gain: createMockAudioParam(1),
        connections: [],
        disconnected: false,
        connect(target) {
          this.connections.push(target);
          return target;
        },
        disconnect() {
          this.disconnected = true;
        }
      };
      this.gains.push(node);
      return node;
    }

    createOscillator() {
      const node = {
        kind: 'oscillator',
        type: 'sine',
        frequency: createMockAudioParam(440),
        detune: createMockAudioParam(0),
        connections: [],
        startedAt: null,
        stoppedAt: null,
        disconnected: false,
        connect(target) {
          this.connections.push(target);
          return target;
        },
        disconnect() {
          this.disconnected = true;
        },
        start(when = 0) {
          assert.equal(this.startedAt, null, 'oscillator started more than once');
          this.startedAt = when;
        },
        stop(when = 0) {
          this.stoppedAt = when;
        }
      };
      this.oscillators.push(node);
      return node;
    }

    createBiquadFilter() {
      const node = {
        kind: 'biquadFilter',
        type: 'lowpass',
        frequency: createMockAudioParam(350),
        Q: createMockAudioParam(1),
        gain: createMockAudioParam(0),
        connections: [],
        disconnected: false,
        connect(target) {
          this.connections.push(target);
          return target;
        },
        disconnect() {
          this.disconnected = true;
        }
      };
      this.filters.push(node);
      return node;
    }

    createBuffer(numChannels, length, sampleRate) {
      const channels = Array.from({ length: numChannels }, () => new Float32Array(length));
      const buffer = {
        numberOfChannels: numChannels,
        length,
        sampleRate,
        getChannelData(idx) {
          return channels[idx];
        }
      };
      this.buffers.push(buffer);
      return buffer;
    }

    createBufferSource() {
      const node = {
        kind: 'bufferSource',
        buffer: null,
        loop: false,
        connections: [],
        startedAt: null,
        stoppedAt: null,
        disconnected: false,
        connect(target) {
          this.connections.push(target);
          return target;
        },
        disconnect() {
          this.disconnected = true;
        },
        start(when = 0) {
          this.startedAt = when;
        },
        stop(when = 0) {
          this.stoppedAt = when;
        }
      };
      this.bufferSources.push(node);
      return node;
    }
  }

  return { MockAudioContext, instances };
}

describe('audio engine', () => {
  it('is completely safe when called before unlock() or when AudioContext is unavailable', () => {
    const engineNoCtx = createAudioEngine({ AudioContextClass: null });
    assert.equal(engineNoCtx.isMuted(), false);

    assert.doesNotThrow(() => {
      engineNoCtx.unlock();
      engineNoCtx.startMotor('X');
      engineNoCtx.startMotor('Z');
      engineNoCtx.startMotor('RETURN');
      engineNoCtx.stopMotor();
      engineNoCtx.startClawTone('DROP');
      engineNoCtx.startClawTone('LIFT');
      engineNoCtx.stopClawTone();
      engineNoCtx.playClawClack();
      engineNoCtx.playClawContact();
      engineNoCtx.playNearMiss();
      engineNoCtx.playChuteThud();
      engineNoCtx.playChuteThud(1.5);
      engineNoCtx.playWinJingle();
      engineNoCtx.playCoinInsert();
      engineNoCtx.playButtonClick();
      engineNoCtx.playNoFunds();
      engineNoCtx.playStaffReset();
      engineNoCtx.startBgm();
      assert.equal(engineNoCtx.isBgmPlaying(), false);
      engineNoCtx.stopBgm();
      engineNoCtx.setMuted(true);
      assert.equal(engineNoCtx.isMuted(), true);
      engineNoCtx.setMuted(false);
      assert.equal(engineNoCtx.isMuted(), false);
      engineNoCtx.dispose();
    });

    const { MockAudioContext, instances } = createMockAudioContextClass();
    const engineBeforeUnlock = createAudioEngine({ AudioContextClass: MockAudioContext });
    assert.doesNotThrow(() => {
      engineBeforeUnlock.startMotor('X');
      engineBeforeUnlock.stopMotor();
      engineBeforeUnlock.startClawTone('DROP');
      engineBeforeUnlock.stopClawTone();
      engineBeforeUnlock.playClawClack();
      engineBeforeUnlock.playClawContact();
      engineBeforeUnlock.playNearMiss();
      engineBeforeUnlock.playChuteThud();
      engineBeforeUnlock.playWinJingle();
      engineBeforeUnlock.playCoinInsert();
      engineBeforeUnlock.playButtonClick();
      engineBeforeUnlock.playNoFunds();
      engineBeforeUnlock.playStaffReset();
      engineBeforeUnlock.stopBgm();
      assert.equal(engineBeforeUnlock.isBgmPlaying(), false);
      engineBeforeUnlock.dispose();
    });
    assert.equal(instances.length, 0);
  });

  it('unlock() creates and resumes AudioContext, sets default masterVolume 0.85, and auto-resumes suspended context on sound calls', () => {
    const { MockAudioContext, instances } = createMockAudioContextClass({ initialState: 'suspended' });
    const engine = createAudioEngine({ AudioContextClass: MockAudioContext });

    engine.unlock();
    assert.equal(instances.length, 1);
    const ctx = instances[0];
    assert.equal(ctx.resumeCalls, 1);
    assert.equal(ctx.state, 'running');
    assert.ok(ctx.gains.length >= 1, 'master gain created');
    assert.ok(ctx.gains[0].connections.includes(ctx.destination), 'master gain connects to destination');
    assert.ok(Math.abs(ctx.gains[0].gain.value - 0.85) < 0.001, `expected default masterVolume 0.85, got ${ctx.gains[0].gain.value}`);

    // If browser suspends the context again later, calling a sound method auto-resumes it
    ctx.state = 'suspended';
    engine.playButtonClick();
    assert.equal(ctx.resumeCalls, 2, 'sound call should resume suspended AudioContext');
    assert.equal(ctx.state, 'running');

    // Calling unlock() again reuses existing context
    engine.unlock();
    assert.equal(instances.length, 1);
  });

  it('setMuted() / isMuted() mutes master gain and stops active loops', () => {
    const { MockAudioContext, instances } = createMockAudioContextClass({ initialState: 'running' });
    const engine = createAudioEngine({ AudioContextClass: MockAudioContext });
    engine.unlock();
    const ctx = instances[0];
    const masterGain = ctx.gains[0];

    engine.startMotor('X');
    engine.startClawTone('DROP');
    const oscCountBeforeMute = ctx.oscillators.length;
    assert.ok(oscCountBeforeMute >= 2);

    engine.setMuted(true);
    assert.equal(engine.isMuted(), true);
    assert.equal(masterGain.gain.value, 0);

    // Active loop oscillators should have been stopped when muted
    assert.ok(ctx.oscillators.every((osc) => osc.stoppedAt !== null));

    // Starting loops or playing sounds while muted should be safe no-ops without spawning new oscillators
    engine.startMotor('Z');
    engine.startClawTone('LIFT');
    engine.playWinJingle();
    engine.playClawClack();
    assert.equal(ctx.oscillators.length, oscCountBeforeMute);

    engine.setMuted(false);
    assert.equal(engine.isMuted(), false);
    assert.ok(masterGain.gain.value > 0);
    engine.dispose(); // unmuting brought the loops back
  });

  it('preserves mute state across unlock() and handles AudioContext errors safely', () => {
    const { MockAudioContext, instances } = createMockAudioContextClass({ initialState: 'suspended' });
    const preMutedEngine = createAudioEngine({ AudioContextClass: MockAudioContext });
    preMutedEngine.setMuted(true);
    preMutedEngine.unlock();
    assert.equal(instances[0].gains[0].gain.value, 0);
    assert.equal(preMutedEngine.isMuted(), true);

    class ThrowingAudioContext {
      constructor() {
        throw new Error('Audio blocked');
      }
    }
    const failingEngine = createAudioEngine({ AudioContextClass: ThrowingAudioContext });
    assert.doesNotThrow(() => {
      failingEngine.unlock();
      failingEngine.playButtonClick();
      failingEngine.dispose();
    });
  });

  it('startMotor(axis) uses distinct X/Z pitches, switches smoothly without leaking oscillators, and stopMotor() stops cleanly', () => {
    const { MockAudioContext, instances } = createMockAudioContextClass({ initialState: 'running' });
    const engine = createAudioEngine({ AudioContextClass: MockAudioContext });
    engine.unlock();
    const ctx = instances[0];

    engine.startMotor('X');
    assert.ok(ctx.oscillators.length >= 2, 'motor should use main oscillator + LFO');
    assert.ok(ctx.filters.length >= 1, 'motor should pass through a lowpass filter');
    const lowpass = ctx.filters.find((f) => f.type === 'lowpass');
    assert.ok(lowpass, 'motor filter should be lowpass');

    const oscCountAfterX = ctx.oscillators.length;
    const mainOsc = ctx.oscillators.find((o) => o.type === 'sawtooth' && o.frequency.value >= 160 && o.frequency.value <= 210);
    assert.ok(mainOsc, 'main motor oscillator should be in ~185Hz range');
    const xFreq = mainOsc.frequency.value;
    assert.ok(xFreq >= 175 && xFreq <= 195, `expected X motor freq ~185Hz, got ${xFreq}`);

    // Switching to Z while running must NOT create/leak oscillators
    engine.startMotor('Z');
    assert.equal(ctx.oscillators.length, oscCountAfterX, 'must not leak oscillators when switching axis');
    const zFreq = mainOsc.frequency.value;
    assert.ok(zFreq > xFreq && zFreq >= 215 && zFreq <= 235, `expected Z motor freq ~225Hz > X (${xFreq}), got ${zFreq}`);

    // Calling startMotor('Z') repeatedly does not leak
    engine.startMotor('Z');
    assert.equal(ctx.oscillators.length, oscCountAfterX);

    // Stopping motor ramps down and stops oscillators
    engine.stopMotor();
    assert.ok(ctx.oscillators.every((o) => o.stoppedAt !== null));

    // Stopping again is safe no-op
    assert.doesNotThrow(() => engine.stopMotor());
  });

  it('startClawTone(mode) handles DROP and LIFT modes distinctly and stopClawTone() stops cleanly', () => {
    const { MockAudioContext, instances } = createMockAudioContextClass({ initialState: 'running' });
    const engine = createAudioEngine({ AudioContextClass: MockAudioContext });
    engine.unlock();
    const ctx = instances[0];

    engine.startClawTone('DROP');
    const dropCount = ctx.oscillators.length;
    assert.ok(dropCount >= 1);
    const dropOsc = ctx.oscillators[0];
    const dropFreqEvents = dropOsc.frequency.events;
    assert.ok(dropFreqEvents.length >= 2, 'DROP tone should schedule descending pitch glide/arpeggio');
    const firstDropFreq = dropFreqEvents[0].value;
    const lastDropFreq = dropFreqEvents[dropFreqEvents.length - 1].value;
    assert.ok(firstDropFreq >= 350 && firstDropFreq <= 1100, `DROP should start in bright 350-1100Hz range, got ${firstDropFreq}`);
    assert.ok(lastDropFreq >= 350 && lastDropFreq <= 1100, `DROP should stay in bright 350-1100Hz range, got ${lastDropFreq}`);
    assert.ok(lastDropFreq < firstDropFreq, `DROP should descend (${firstDropFreq} -> ${lastDropFreq})`);

    engine.stopClawTone();
    assert.ok(ctx.oscillators.every((o) => o.stoppedAt !== null));

    engine.startClawTone('LIFT');
    assert.ok(ctx.oscillators.length > dropCount);
    const liftOsc = ctx.oscillators[dropCount];
    const liftFreqEvents = liftOsc.frequency.events;
    assert.ok(liftFreqEvents.length >= 2, 'LIFT tone should schedule rising pitch');
    const firstLiftFreq = liftFreqEvents[0].value;
    const lastLiftFreq = liftFreqEvents[liftFreqEvents.length - 1].value;
    assert.ok(firstLiftFreq >= 350 && firstLiftFreq <= 1100, `LIFT should start in bright 350-1100Hz range, got ${firstLiftFreq}`);
    assert.ok(lastLiftFreq >= 350 && lastLiftFreq <= 1100, `LIFT should stay in bright 350-1100Hz range, got ${lastLiftFreq}`);
    assert.ok(lastLiftFreq > firstLiftFreq, `LIFT should rise (${firstLiftFreq} -> ${lastLiftFreq})`);

    // Switching mode while active stops previous oscillators without leaking
    const countBeforeSwitch = ctx.oscillators.length;
    engine.startClawTone('DROP');
    for (let i = 0; i < countBeforeSwitch; i += 1) {
      assert.notEqual(ctx.oscillators[i].stoppedAt, null);
    }

    engine.stopClawTone();
    assert.ok(ctx.oscillators.every((o) => o.stoppedAt !== null));
  });

  it('playClawClack() produces bandpass-filtered noise snap and triangle ping', () => {
    const { MockAudioContext, instances } = createMockAudioContextClass({ initialState: 'running' });
    const engine = createAudioEngine({ AudioContextClass: MockAudioContext });
    engine.unlock();
    const ctx = instances[0];

    engine.playClawClack();

    assert.ok(ctx.bufferSources.length >= 1, 'should play white noise buffer');
    assert.ok(ctx.buffers.length >= 1, 'should generate noise buffer');
    const bandpass = ctx.filters.find((f) => f.type === 'bandpass');
    assert.ok(bandpass, 'should use a bandpass filter for noise snap');
    const triOsc = ctx.oscillators.find((o) => o.type === 'triangle');
    assert.ok(triOsc, 'should include woody resonant triangle ping');
    assert.notEqual(triOsc.startedAt, null);
    assert.notEqual(triOsc.stoppedAt, null);
  });

  it('playChuteThud(intensity) produces punchy sub-bass sine (165Hz -> 42Hz) and 420Hz lowpass rattle', () => {
    const { MockAudioContext, instances } = createMockAudioContextClass({ initialState: 'running' });
    const engine = createAudioEngine({ AudioContextClass: MockAudioContext });
    engine.unlock();
    const ctx = instances[0];

    engine.playChuteThud(1);

    const sineOsc = ctx.oscillators.find((o) => o.type === 'sine');
    assert.ok(sineOsc, 'should include low sine sub-bass');
    const freqs = sineOsc.frequency.events.map((e) => e.value);
    assert.ok(freqs[0] >= 155 && freqs[0] <= 175, `expected start ~165Hz, got ${freqs[0]}`);
    assert.ok(freqs[freqs.length - 1] >= 35 && freqs[freqs.length - 1] <= 50, `expected end ~42Hz, got ${freqs[freqs.length - 1]}`);

    const lowpass = ctx.filters.find((f) => f.type === 'lowpass' && f.frequency.value >= 380);
    assert.ok(lowpass, 'should include ~420Hz lowpass noise rattle');
    assert.ok(ctx.bufferSources.length >= 1);

    // Works cleanly with custom intensity values
    assert.doesNotThrow(() => {
      engine.playChuteThud(0.3);
      engine.playChuteThud(2.0);
    });
  });

  it('playWinJingle() plays upbeat multi-note melody and harmony chord stabs', () => {
    const { MockAudioContext, instances } = createMockAudioContextClass({ initialState: 'running' });
    const engine = createAudioEngine({ AudioContextClass: MockAudioContext });
    engine.unlock();
    const ctx = instances[0];

    engine.playWinJingle();

    // Multi-note melody (at least 8 notes) + harmony chord voices
    assert.ok(ctx.oscillators.length >= 10, `expected rich fanfare oscillators, got ${ctx.oscillators.length}`);
    const types = new Set(ctx.oscillators.map((o) => o.type));
    assert.ok(types.has('square') || types.has('triangle'), 'should use bright square/triangle voices');

    // Notes should be scheduled progressively over time
    const startTimes = ctx.oscillators.map((o) => o.startedAt);
    assert.ok(Math.max(...startTimes) > Math.min(...startTimes), 'fanfare notes should sequence over time');
    assert.ok(ctx.oscillators.every((o) => o.stoppedAt !== null && o.stoppedAt > o.startedAt));
  });

  it('playCoinInsert(), playButtonClick(), playNoFunds(), and playStaffReset() generate distinct procedural sounds', () => {
    const { MockAudioContext, instances } = createMockAudioContextClass({ initialState: 'running' });
    const engine = createAudioEngine({ AudioContextClass: MockAudioContext });
    engine.unlock();
    const ctx = instances[0];

    // 1. Coin insert: metallic clink + B5 -> E6 -> B6 bright arcade chime
    engine.playCoinInsert();
    const afterCoin = ctx.oscillators.length;
    assert.ok(afterCoin >= 4, 'coin insert should include metallic clink + B5 -> E6 -> B6 chime');
    const coinFreqs = ctx.oscillators.map((o) => o.frequency.value);
    assert.ok(coinFreqs.some((f) => Math.abs(f - 987.77) < 5), 'should include B5 (~987.77Hz)');
    assert.ok(coinFreqs.some((f) => Math.abs(f - 1318.51) < 5), 'should include E6 (~1318.51Hz)');
    assert.ok(coinFreqs.some((f) => Math.abs(f - 1975.53) < 10), 'should include B6 (~1975.53Hz)');

    // 2. Button click: microswitch click + ~1046Hz confirmation pip
    engine.playButtonClick();
    const clickOscs = ctx.oscillators.slice(afterCoin);
    assert.ok(clickOscs.length >= 1 && ctx.bufferSources.length > 0);
    assert.ok(clickOscs.some((o) => Math.abs(o.frequency.value - 1046.5) < 20), 'button click should include ~1046Hz confirmation pip');
    const afterClickOsc = ctx.oscillators.length;

    // 3. No funds: low double-beep
    engine.playNoFunds();
    const noFundsOscs = ctx.oscillators.slice(afterClickOsc);
    assert.ok(noFundsOscs.length >= 2, 'no funds should play a double-beep');
    assert.ok(noFundsOscs.every((o) => o.frequency.value < 300), 'no funds should use low buzz pitches');
    const afterNoFundsOsc = ctx.oscillators.length;

    // 4. Staff reset: bright ascending arpeggio
    engine.playStaffReset();
    const resetOscs = ctx.oscillators.slice(afterNoFundsOsc);
    assert.ok(resetOscs.length >= 3, 'staff reset should play a multi-note arpeggio');
    const resetFreqs = resetOscs.map((o) => o.frequency.value);
    assert.ok(resetFreqs[resetFreqs.length - 1] > resetFreqs[0], 'staff reset arpeggio should ascend');
  });

  it('startMotor("RETURN") uses distinct ~260Hz servo pitch and switches smoothly without leaking oscillators', () => {
    const { MockAudioContext, instances } = createMockAudioContextClass({ initialState: 'running' });
    const engine = createAudioEngine({ AudioContextClass: MockAudioContext });
    engine.unlock();
    const ctx = instances[0];

    engine.startMotor('Z');
    const oscCountAfterZ = ctx.oscillators.length;
    const mainOsc = ctx.oscillators.find((o) => o.type === 'sawtooth' && o.frequency.value >= 215 && o.frequency.value <= 235);
    assert.ok(mainOsc, 'main motor oscillator should be active for Z (~225Hz)');
    const zFreq = mainOsc.frequency.value;

    // Switch to RETURN smoothly without creating new oscillators
    engine.startMotor('RETURN');
    assert.equal(ctx.oscillators.length, oscCountAfterZ, 'switching to RETURN must not leak oscillators');
    const returnFreq = mainOsc.frequency.value;
    assert.ok(
      returnFreq > zFreq && returnFreq >= 250 && returnFreq <= 270,
      `expected RETURN motor freq ~260Hz > Z (${zFreq}), got ${returnFreq}`
    );

    // Repeated startMotor('RETURN') is a safe no-op
    engine.startMotor('RETURN');
    assert.equal(ctx.oscillators.length, oscCountAfterZ);

    engine.stopMotor();
    assert.ok(ctx.oscillators.every((o) => o.stoppedAt !== null));
  });

  it('playClawContact() produces a crisp high-mid bandpass tap (~780Hz, ~45ms)', () => {
    const { MockAudioContext, instances } = createMockAudioContextClass({ initialState: 'running' });
    const engine = createAudioEngine({ AudioContextClass: MockAudioContext });
    engine.unlock();
    const ctx = instances[0];

    engine.playClawContact();

    const bandpass = ctx.filters.find((f) => f.type === 'bandpass' && Math.abs(f.frequency.value - 780) < 80);
    assert.ok(bandpass, 'should use a bandpass filter centered near ~780Hz');
    assert.ok(ctx.oscillators.length >= 1, 'should schedule contact ping oscillator');
    const pingOsc = ctx.oscillators[0];
    const startFreq = pingOsc.frequency.events[0]?.value ?? pingOsc.frequency.value;
    assert.ok(startFreq >= 720 && startFreq <= 840, `expected ping near ~780Hz, got ${startFreq}`);
    assert.notEqual(pingOsc.startedAt, null);
    assert.notEqual(pingOsc.stoppedAt, null);
    const dur = pingOsc.stoppedAt - pingOsc.startedAt;
    assert.ok(dur >= 0.03 && dur <= 0.08, `expected short ~45ms ping (+stop tail), got ${dur}`);
  });

  it('playNearMiss() plays 3-note descending E4 -> D4 -> C4 glide', () => {
    const { MockAudioContext, instances } = createMockAudioContextClass({ initialState: 'running' });
    const engine = createAudioEngine({ AudioContextClass: MockAudioContext });
    engine.unlock();
    const ctx = instances[0];

    engine.playNearMiss();

    const triOscs = ctx.oscillators.filter((o) => o.type === 'triangle');
    assert.ok(triOscs.length >= 3, 'should schedule 3-note descending triangle glide');
    const [step1, step2, step3] = triOscs;

    const step1Freqs = step1.frequency.events.map((e) => e.value);
    const step2Freqs = step2.frequency.events.map((e) => e.value);
    const step3Freqs = step3.frequency.events.map((e) => e.value);
    assert.ok(step1Freqs[0] >= 320 && step1Freqs[0] <= 340, `step 1 should start ~E4 (329.63Hz), got ${step1Freqs[0]}`);
    assert.ok(step2Freqs[0] >= 285 && step2Freqs[0] <= 305, `step 2 should start ~D4 (293.66Hz), got ${step2Freqs[0]}`);
    assert.ok(step3Freqs[0] >= 250 && step3Freqs[0] <= 272, `step 3 should start ~C4 (261.63Hz), got ${step3Freqs[0]}`);
    assert.ok(step3Freqs[step3Freqs.length - 1] < step3Freqs[0], 'step 3 should glide downward');

    assert.ok(step2.startedAt > step1.startedAt, 'step 2 should follow step 1');
    assert.ok(step3.startedAt > step2.startedAt, 'step 3 should follow step 2');
  });

  it('startBgm() / stopBgm() / isBgmPlaying() schedules C-major melody, ducks on win, resumes on unmute, and clears timers on dispose()', () => {
    const { MockAudioContext, instances } = createMockAudioContextClass({ initialState: 'running' });
    const engine = createAudioEngine({ AudioContextClass: MockAudioContext });

    // Starting before unlock remembers desired state without spawning AudioContext or timers
    engine.startBgm();
    assert.equal(engine.isBgmPlaying(), false);
    assert.equal(instances.length, 0);

    // Unlock starts BGM automatically since startBgm() was requested
    engine.unlock();
    const ctx = instances[0];
    assert.equal(engine.isBgmPlaying(), true);
    assert.ok(ctx.oscillators.length >= 2, 'BGM should schedule melody + bass voices immediately');

    // Verify bright C-major melody pitches (>= 220Hz)
    assert.ok(ctx.oscillators.some((o) => Math.abs(o.frequency.value - 523.25) < 5), 'BGM should start on C5');

    // playWinJingle() should duck the BGM gain bus
    const bgmGain = ctx.gains.find((g) => g !== ctx.gains[0] && g.connections.includes(ctx.gains[0]));
    assert.ok(bgmGain, 'BGM should route through dedicated ducking gain node');
    engine.playWinJingle();
    assert.ok(
      bgmGain.gain.events.some((e) => e.type === 'linearRampToValueAtTime' && e.value < 0.5),
      'playWinJingle should duck BGM gain'
    );

    // Mute stops BGM; unmute resumes it because startBgm() was active
    engine.setMuted(true);
    assert.equal(engine.isBgmPlaying(), false);

    engine.setMuted(false);
    assert.equal(engine.isBgmPlaying(), true);

    // stopBgm() stops playback and disables auto-resume on unmute
    engine.stopBgm();
    assert.equal(engine.isBgmPlaying(), false);
    engine.setMuted(true);
    engine.setMuted(false);
    assert.equal(engine.isBgmPlaying(), false);

    // Restart BGM and dispose() to verify clean timer & context teardown
    engine.startBgm();
    assert.equal(engine.isBgmPlaying(), true);
    engine.dispose();
    assert.equal(engine.isBgmPlaying(), false);
  });

  it('plays authentic Japanese arcade SFX: playAxisLock, playRailLimit, playGripLoosen, playPrizeBounce, playCameraSwitch, and playTurnEnd', () => {
    const { MockAudioContext, instances } = createMockAudioContextClass({ initialState: 'running' });
    const engine = createAudioEngine({ AudioContextClass: MockAudioContext });
    engine.unlock();
    const ctx = instances[0];

    let count = ctx.oscillators.length;
    engine.playAxisLock('X');
    assert.ok(ctx.oscillators.length > count, 'playAxisLock(X) should emit lock chime');
    count = ctx.oscillators.length;

    engine.playAxisLock('Z');
    assert.ok(ctx.oscillators.length > count, 'playAxisLock(Z) should emit urgent double pip');
    count = ctx.oscillators.length;

    engine.playRailLimit();
    assert.ok(ctx.oscillators.length > count, 'playRailLimit() should emit end-stop bump');
    count = ctx.oscillators.length;

    engine.playGripLoosen();
    assert.ok(ctx.oscillators.length > count, 'playGripLoosen() should emit solenoid voltage-drop relay click');
    count = ctx.oscillators.length;

    engine.playPrizeBounce(1.0);
    assert.ok(ctx.oscillators.length >= count + 3, 'playPrizeBounce() should emit plush thump + pearl ball rattle');
    count = ctx.oscillators.length;

    engine.playCameraSwitch();
    assert.ok(ctx.oscillators.length > count, 'playCameraSwitch() should emit view-toggle blip');
    count = ctx.oscillators.length;

    engine.playTurnEnd();
    assert.ok(ctx.oscillators.length >= count + 3, 'playTurnEnd() should emit polite home chime');

    engine.dispose();
  });

  it('dispose() stops all active loops, closes AudioContext, and leaves engine safe to call', () => {
    const { MockAudioContext, instances } = createMockAudioContextClass({ initialState: 'running' });
    const engine = createAudioEngine({ AudioContextClass: MockAudioContext });
    engine.unlock();
    const ctx = instances[0];

    engine.startMotor('X');
    engine.startClawTone('LIFT');

    engine.dispose();
    assert.equal(ctx.closeCalls, 1);
    assert.equal(ctx.state, 'closed');
    assert.ok(ctx.oscillators.every((o) => o.stoppedAt !== null));

    // Safe to call methods after dispose()
    assert.doesNotThrow(() => {
      engine.stopMotor();
      engine.stopClawTone();
      engine.playButtonClick();
      engine.setMuted(true);
      engine.dispose();
    });
  });
});

// --- Lifecycle: the ways a phone browser stops audio ---

const tick = () => new Promise((resolve) => setImmediate(resolve));

function createEventTarget() {
  const handlers = new Map();
  return {
    addEventListener(type, fn) { handlers.set(type, [...(handlers.get(type) ?? []), fn]); },
    removeEventListener(type, fn) { handlers.set(type, (handlers.get(type) ?? []).filter((f) => f !== fn)); },
    emit(type) { for (const fn of handlers.get(type) ?? []) fn(); },
    count: () => [...handlers.values()].reduce((n, list) => n + list.length, 0)
  };
}

// allow: whether resume() is permitted right now, as it is only inside an activation on iOS
function rig({ initialState = 'suspended', navigator = {}, element = null } = {}) {
  const { MockAudioContext, instances } = createMockAudioContextClass({ initialState });
  const env = { allow: true, time: 0 };
  MockAudioContext.prototype.resume = function resume() {
    this.resumeCalls += 1;
    if (!env.allow) return Promise.reject(new Error('NotAllowedError'));
    if (this.state !== 'closed') this.state = 'running';
    return Promise.resolve();
  };
  const document = Object.assign(createEventTarget(), {
    visibilityState: 'visible',
    createElement: () => element
  });
  const window = createEventTarget();
  const engine = createAudioEngine({
    AudioContextClass: MockAudioContext, document, window, navigator, now: () => env.time
  });
  const setState = (ctx, state) => { ctx.state = state; ctx.onstatechange?.(); };
  const show = (state) => { document.visibilityState = state; document.emit('visibilitychange'); };
  return { engine, instances, env, document, window, setState, show };
}

const sawtooths = (ctx) => ctx.oscillators.filter((o) => o.type === 'sawtooth');
const playing = (osc) => osc.stoppedAt === null;

describe('audio engine lifecycle', () => {
  it("resumes from Safari's 'interrupted' state, not only 'suspended'", async () => {
    const { engine, instances, env, setState } = rig();
    engine.unlock();
    const [ctx] = instances;
    env.allow = false;
    setState(ctx, 'interrupted');
    await tick();
    env.allow = true;
    engine.unlock();
    assert.equal(ctx.state, 'running');
    assert.equal(instances.length, 1);
    engine.dispose();
  });

  it('drops one-shots that could only play late, and keeps fresh ones', async () => {
    const { engine, instances, env } = rig();
    env.allow = false;
    engine.unlock();
    const [ctx] = instances;
    engine.playButtonClick();
    assert.equal(ctx.oscillators.length, 0, 'nothing is scheduled on a stopped clock');
    env.time = 2000; // a long press
    env.allow = true;
    engine.unlock();
    await tick();
    assert.equal(ctx.oscillators.length, 0, 'the stale click does not burst out');

    env.allow = false;
    ctx.state = 'suspended';
    engine.playAxisLock('X');
    env.time += 100;
    env.allow = true;
    engine.unlock();
    await tick();
    assert.equal(ctx.oscillators.length, 2, 'the fresh lock chime plays once');
    engine.dispose();
  });

  it('starts loops and music once running, if still wanted', async () => {
    const { engine, instances, env } = rig();
    env.allow = false;
    engine.unlock();
    engine.startBgm();
    engine.startMotor('Z');
    const [ctx] = instances;
    assert.equal(ctx.oscillators.length, 0);
    assert.equal(engine.isBgmPlaying(), false);
    await tick();
    env.allow = true;
    engine.unlock();
    await tick();
    assert.equal(sawtooths(ctx).filter(playing).length, 1);
    assert.equal(engine.isBgmPlaying(), true);
    engine.dispose();

    const second = rig();
    second.env.allow = false;
    second.engine.unlock();
    second.engine.startMotor('X');
    second.engine.stopMotor(); // released before the browser allowed any sound
    second.env.allow = true;
    second.engine.unlock();
    await tick();
    assert.equal(second.instances[0].oscillators.length, 0);
    second.engine.dispose();
  });

  it('never creates a context or plays before a gesture', () => {
    const { engine, instances, show, window } = rig();
    engine.startBgm();
    engine.startMotor('X');
    engine.playWinJingle();
    show('hidden');
    show('visible');
    window.emit('pageshow');
    engine.setMuted(false);
    assert.equal(instances.length, 0);
    engine.dispose();
  });

  it('replaces a context whose clock has frozen, loops included', () => {
    const { engine, instances, env } = rig({ initialState: 'running' });
    engine.unlock();
    engine.startBgm();
    engine.startMotor('X');
    const [first] = instances;
    env.time = 100;
    engine.unlock();
    assert.equal(instances.length, 1, 'a short gap is not a freeze');
    env.time = 700;
    engine.unlock();
    assert.equal(instances.length, 2);
    assert.equal(first.closeCalls, 1);
    assert.equal(sawtooths(instances[1]).filter(playing).length, 1, 'motor rebuilt');
    assert.equal(engine.isBgmPlaying(), true);

    instances[1].currentTime += 1;
    env.time = 2000;
    engine.unlock();
    assert.equal(instances.length, 2, 'a moving clock is left alone');
    engine.dispose();
  });

  it('replaces a context that ignores resume(), and one that was closed', async () => {
    const { engine, instances, env, setState } = rig();
    engine.unlock();
    await tick();
    const [first] = instances;
    first.resume = () => Promise.reject(new Error('stuck'));
    setState(first, 'interrupted');
    engine.unlock();
    assert.equal(instances.length, 1);
    env.time = 1200;
    engine.unlock();
    assert.equal(instances.length, 2);
    assert.equal(instances[1].state, 'running');

    engine.startMotor('X');
    setState(instances[1], 'closed');
    engine.unlock();
    assert.equal(instances.length, 3);
    await tick();
    assert.equal(sawtooths(instances[2]).filter(playing).length, 1);
    engine.dispose();
  });

  it('goes quiet when hidden and restores loops and music on return, respecting mute', async () => {
    const { engine, instances, env, show } = rig();
    engine.unlock();
    engine.startBgm();
    engine.startMotor('X');
    await tick();
    const [ctx] = instances;
    show('hidden');
    assert.equal(engine.isBgmPlaying(), false);
    assert.equal(sawtooths(ctx).filter(playing).length, 0);
    engine.playButtonClick();
    ctx.state = 'interrupted';
    env.allow = true;
    show('visible');
    await tick();
    assert.equal(ctx.state, 'running');
    assert.equal(engine.isBgmPlaying(), true);
    assert.equal(sawtooths(ctx).filter(playing).length, 1);

    engine.setMuted(true);
    const before = ctx.oscillators.length;
    show('hidden');
    show('visible');
    await tick();
    assert.equal(engine.isBgmPlaying(), false);
    assert.equal(ctx.oscillators.length, before);
    engine.dispose();
  });

  it('asks for the playback audio session, and hands it back when muted', () => {
    const navigator = { audioSession: { type: 'auto' }, userAgent: 'iPhone' };
    const { engine } = rig({ navigator });
    engine.unlock();
    assert.equal(navigator.audioSession.type, 'playback');
    engine.setMuted(true);
    assert.equal(navigator.audioSession.type, 'auto');
    engine.unlock();
    assert.equal(navigator.audioSession.type, 'auto');
    engine.setMuted(false);
    assert.equal(navigator.audioSession.type, 'playback');
    engine.dispose();
  });

  it('older iOS: retries the silent element until play() succeeds, and only there', async () => {
    let attempts = 0;
    let refuse = true;
    const element = {
      paused: true,
      setAttribute() {},
      play() {
        attempts += 1;
        if (refuse) return Promise.reject(new Error('NotAllowedError'));
        this.paused = false;
        return Promise.resolve();
      },
      pause() { this.paused = true; }
    };
    const { engine, show } = rig({ navigator: { userAgent: 'iPhone OS 15' }, element });
    engine.unlock(); // pointerdown: refused
    await tick();
    refuse = false;
    engine.unlock(); // touchend
    assert.equal(attempts, 2);
    engine.unlock();
    assert.equal(attempts, 2, 'left alone once playing');
    assert.equal(element.loop, true);
    const wav = Buffer.from(element.src.split(',')[1], 'base64');
    assert.equal(wav.toString('ascii', 0, 4), 'RIFF');
    assert.equal(wav.readUInt32LE(4), wav.length - 8);
    assert.equal(wav.readUInt32LE(40), wav.length - 44);
    assert.equal((wav.length - 44) / wav.readUInt32LE(28), 0.5);
    show('hidden');
    assert.equal(element.paused, true);
    engine.setMuted(true);
    show('visible');
    assert.equal(element.paused, true);
    engine.dispose();

    attempts = 0;
    const android = rig({ navigator: { userAgent: 'Android' }, element });
    android.engine.unlock();
    assert.equal(attempts, 0);
    android.engine.dispose();
  });

  it('ducks the music on the audio clock, so muting mid-fanfare cannot leave it quiet', () => {
    const { engine, instances } = rig({ initialState: 'running' });
    engine.unlock();
    engine.startBgm();
    engine.playWinJingle();
    const bgm = instances[0].gains[1].gain;
    assert.equal(bgm.events.at(-1).value, 1.0, 'the recovery ramp is already scheduled');
    engine.dispose();
  });

  it('dispose() removes its page listeners', () => {
    const { engine, document, window } = rig();
    assert.ok(document.count() + window.count() > 0);
    engine.dispose();
    assert.equal(document.count() + window.count(), 0);
  });
});
