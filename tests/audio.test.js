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
      engineBeforeUnlock.dispose();
    });
    assert.equal(instances.length, 0);
  });

  it('unlock() creates and resumes AudioContext and sets up master gain', () => {
    const { MockAudioContext, instances } = createMockAudioContextClass({ initialState: 'suspended' });
    const engine = createAudioEngine({ AudioContextClass: MockAudioContext });

    engine.unlock();
    assert.equal(instances.length, 1);
    const ctx = instances[0];
    assert.equal(ctx.resumeCalls, 1);
    assert.equal(ctx.state, 'running');
    assert.ok(ctx.gains.length >= 1, 'master gain created');
    assert.ok(ctx.gains[0].connections.includes(ctx.destination), 'master gain connects to destination');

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
    const mainOsc = ctx.oscillators.find((o) => o.frequency.value >= 70 && o.frequency.value <= 130);
    assert.ok(mainOsc, 'main motor oscillator should be in ~92Hz range');
    const xFreq = mainOsc.frequency.value;
    assert.ok(xFreq >= 80 && xFreq <= 100, `expected X motor freq ~92Hz, got ${xFreq}`);

    // Switching to Z while running must NOT create/leak oscillators
    engine.startMotor('Z');
    assert.equal(ctx.oscillators.length, oscCountAfterX, 'must not leak oscillators when switching axis');
    const zFreq = mainOsc.frequency.value;
    assert.ok(zFreq > xFreq && zFreq >= 100 && zFreq <= 125, `expected Z motor freq ~108Hz > X (${xFreq}), got ${zFreq}`);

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

  it('playChuteThud(intensity) produces dropping sub-bass sine (130Hz -> 38Hz) and lowpass noise thump', () => {
    const { MockAudioContext, instances } = createMockAudioContextClass({ initialState: 'running' });
    const engine = createAudioEngine({ AudioContextClass: MockAudioContext });
    engine.unlock();
    const ctx = instances[0];

    engine.playChuteThud(1);

    const sineOsc = ctx.oscillators.find((o) => o.type === 'sine');
    assert.ok(sineOsc, 'should include low sine sub-bass');
    const freqs = sineOsc.frequency.events.map((e) => e.value);
    assert.ok(freqs[0] >= 120 && freqs[0] <= 140, `expected start ~130Hz, got ${freqs[0]}`);
    assert.ok(freqs[freqs.length - 1] <= 45, `expected end ~38Hz, got ${freqs[freqs.length - 1]}`);

    const lowpass = ctx.filters.find((f) => f.type === 'lowpass');
    assert.ok(lowpass, 'should include lowpass noise thump');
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

    // 1. Coin insert: metallic clink + B5 -> E6 two-tone chime
    engine.playCoinInsert();
    const afterCoin = ctx.oscillators.length;
    assert.ok(afterCoin >= 3, 'coin insert should include metallic clink + two-tone chime');
    const coinFreqs = ctx.oscillators.map((o) => o.frequency.value);
    assert.ok(coinFreqs.some((f) => Math.abs(f - 987.77) < 5), 'should include B5 (~987.77Hz)');
    assert.ok(coinFreqs.some((f) => Math.abs(f - 1318.51) < 5), 'should include E6 (~1318.51Hz)');

    // 2. Button click: short microswitch click
    engine.playButtonClick();
    assert.ok(ctx.oscillators.length > afterCoin || ctx.bufferSources.length > 0);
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

  it('startMotor("RETURN") uses distinct ~118Hz dual-axis tension hum and switches smoothly without leaking oscillators', () => {
    const { MockAudioContext, instances } = createMockAudioContextClass({ initialState: 'running' });
    const engine = createAudioEngine({ AudioContextClass: MockAudioContext });
    engine.unlock();
    const ctx = instances[0];

    engine.startMotor('Z');
    const oscCountAfterZ = ctx.oscillators.length;
    const mainOsc = ctx.oscillators.find((o) => o.frequency.value >= 95 && o.frequency.value <= 120);
    assert.ok(mainOsc, 'main motor oscillator should be active for Z');
    const zFreq = mainOsc.frequency.value;

    // Switch to RETURN smoothly without creating new oscillators
    engine.startMotor('RETURN');
    assert.equal(ctx.oscillators.length, oscCountAfterZ, 'switching to RETURN must not leak oscillators');
    const returnFreq = mainOsc.frequency.value;
    assert.ok(
      returnFreq > zFreq && returnFreq >= 112 && returnFreq <= 126,
      `expected RETURN motor freq ~118Hz > Z (${zFreq}), got ${returnFreq}`
    );

    // Repeated startMotor('RETURN') is a safe no-op
    engine.startMotor('RETURN');
    assert.equal(ctx.oscillators.length, oscCountAfterZ);

    engine.stopMotor();
    assert.ok(ctx.oscillators.every((o) => o.stoppedAt !== null));
  });

  it('playClawContact() produces a soft short high-mid bandpass ping (~680Hz, ~40ms)', () => {
    const { MockAudioContext, instances } = createMockAudioContextClass({ initialState: 'running' });
    const engine = createAudioEngine({ AudioContextClass: MockAudioContext });
    engine.unlock();
    const ctx = instances[0];

    engine.playClawContact();

    const bandpass = ctx.filters.find((f) => f.type === 'bandpass' && Math.abs(f.frequency.value - 680) < 80);
    assert.ok(bandpass, 'should use a bandpass filter centered near ~680Hz');
    assert.ok(ctx.oscillators.length >= 1, 'should schedule contact ping oscillator');
    const pingOsc = ctx.oscillators[0];
    const startFreq = pingOsc.frequency.events[0]?.value ?? pingOsc.frequency.value;
    assert.ok(startFreq >= 620 && startFreq <= 760, `expected ping near ~680Hz, got ${startFreq}`);
    assert.notEqual(pingOsc.startedAt, null);
    assert.notEqual(pingOsc.stoppedAt, null);
    const dur = pingOsc.stoppedAt - pingOsc.startedAt;
    assert.ok(dur >= 0.03 && dur <= 0.08, `expected short ~40ms ping (+stop tail), got ${dur}`);
  });

  it('playNearMiss() plays two-step descending triangle glide (~440Hz -> 330Hz -> 240Hz, ~260ms)', () => {
    const { MockAudioContext, instances } = createMockAudioContextClass({ initialState: 'running' });
    const engine = createAudioEngine({ AudioContextClass: MockAudioContext });
    engine.unlock();
    const ctx = instances[0];

    engine.playNearMiss();

    const triOscs = ctx.oscillators.filter((o) => o.type === 'triangle');
    assert.ok(triOscs.length >= 2, 'should schedule two-step descending triangle glide');
    const step1 = triOscs[0];
    const step2 = triOscs[1];

    const step1Freqs = step1.frequency.events.map((e) => e.value);
    const step2Freqs = step2.frequency.events.map((e) => e.value);
    assert.ok(step1Freqs[0] >= 420 && step1Freqs[0] <= 460, `step 1 should start ~440Hz, got ${step1Freqs[0]}`);
    assert.ok(step1Freqs[step1Freqs.length - 1] < step1Freqs[0], 'step 1 should descend toward ~330Hz');
    assert.ok(step2Freqs[0] >= 310 && step2Freqs[0] <= 350, `step 2 should start ~330Hz, got ${step2Freqs[0]}`);
    assert.ok(step2Freqs[step2Freqs.length - 1] <= 260, `step 2 should end near ~240Hz, got ${step2Freqs[step2Freqs.length - 1]}`);

    assert.ok(step2.startedAt > step1.startedAt, 'step 2 should follow step 1');
    const totalSpan = step2.stoppedAt - step1.startedAt;
    assert.ok(totalSpan >= 0.22 && totalSpan <= 0.32, `expected total duration ~260ms, got ${totalSpan}`);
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
