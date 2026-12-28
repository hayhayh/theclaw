import test from 'node:test';
import assert from 'node:assert/strict';
import { createReplayRecorder } from '../src/replay.js';
import { STATES } from '../src/config.js';

function makeSnapshot(x, y, state = STATES.LIFTING) {
  return {
    state,
    gantry: { x, z: 0.2 },
    head: { p: [x, y, 0.2], q: [0, 0, 0, 1] },
    prongs: [{ p: [x, y - 0.2, 0.2], q: [0, 0, 0, 1] }],
    prongYaws: [0],
    prizes: [{ spec: { id: 'plush-shiba', type: 'plushie' }, p: [x, y - 0.3, 0.2], q: [0, 0, 0, 1] }],
  };
}

test('createReplayRecorder samples frames at target Hz, freezes win replay, and plays back smoothly', () => {
  const rec = createReplayRecorder({ sampleHz: 20, maxFrames: 200 });
  assert.equal(rec.hasWinReplay(), false);

  rec.startRecording();
  // Simulate 1.5s of turn action at 60fps
  for (let i = 0; i < 90; i++) {
    const t = i / 60;
    const st = t < 0.4 ? STATES.MOVING_X : t < 0.7 ? STATES.DROPPING : STATES.LIFTING;
    rec.captureFrame(1 / 60, makeSnapshot(-0.5 + t * 0.4, 1.5 - t * 0.5, st));
  }

  const frozen = rec.freezeWinReplay({ id: 'plush-shiba', name: 'BIG Mochi Shiba' });
  assert.ok(frozen, 'freezeWinReplay should return recorded replay data');
  assert.equal(rec.hasWinReplay(), true);
  assert.ok(frozen.frames.length >= 20, `Expected >= 20 sampled frames, got ${frozen.frames.length}`);
  assert.equal(frozen.wonPrize.id, 'plush-shiba');

  // Playback at 0.5x slow-mo
  const player = rec.createPlayer({ speed: 0.5 });
  assert.ok(player, 'createPlayer returns active player');
  assert.equal(player.isFinished(), false);
  assert.equal(player.getSpeed(), 0.5);

  const f0 = player.getCurrentFrame();
  assert.ok(f0 && f0.head && f0.prizes.length === 1);

  player.step(0.5);
  assert.ok(player.getProgress() > 0 && player.getProgress() < 1);

  player.setSpeed(1.0);
  assert.equal(player.getSpeed(), 1.0);

  // Advance to end
  for (let i = 0; i < 60; i++) player.step(0.1);
  assert.equal(player.isFinished(), true);
  assert.equal(player.getProgress(), 1);

  // Restart works cleanly
  player.restart();
  assert.equal(player.isFinished(), false);
  assert.equal(player.getProgress(), 0);
});

test('createReplayRecorder trims long pre-drop idle lead-in while preserving full grab-to-win action', () => {
  const rec = createReplayRecorder({ sampleHz: 20, maxFrames: 400 });
  rec.startRecording();

  // 4 seconds of MOVING_X, then 2 seconds of DROPPING -> LIFTING -> RELEASING
  for (let i = 0; i < 240; i++) {
    rec.captureFrame(1 / 60, makeSnapshot(-0.7 + i * 0.002, 1.58, STATES.MOVING_X));
  }
  for (let i = 0; i < 120; i++) {
    const st = i < 40 ? STATES.DROPPING : i < 80 ? STATES.GRABBING : STATES.LIFTING;
    rec.captureFrame(1 / 60, makeSnapshot(0.1, 1.58 - i * 0.005, st));
  }

  const frozen = rec.freezeWinReplay({ id: 'plush-frog', name: 'BIG Matcha Kaeru' });
  // Should trim early MOVING_X lead-in to ~0.6s before DROPPING starts!
  assert.ok(frozen.frames.length < 75, `Should trim long lead-in before drop, got ${frozen.frames.length} frames`);
  assert.ok(frozen.frames.some((f) => f.state === STATES.DROPPING));
  assert.ok(frozen.frames.some((f) => f.state === STATES.LIFTING));
});

test('replay keeps floppy limb poses and the machine it was recorded on', () => {
  const rec = createReplayRecorder({ sampleHz: 10 });
  const limb = (y) => [{ key: 'armL', p: [0, y, 0], q: [0, 0, 0, 1] }];
  rec.startRecording();
  for (const y of [0, 1]) {
    const snap = makeSnapshot(0, 1);
    snap.prizes[0].parts = limb(y);
    rec.captureFrame(0.1, snap);
    snap.prizes[0].parts[0].p[1] = 99; // the recorder must hold its own copy
  }
  const frozen = rec.freezeWinReplay({ id: 'plush-shiba' }, { machineId: 'shiba' });
  assert.equal(frozen.machineId, 'shiba');
  assert.equal(frozen.frames[1].prizes[0].parts[0].p[1], 1);

  const player = rec.createPlayer({ speed: 1 });
  assert.equal(player.machineId, 'shiba');
  const half = player.step(frozen.duration / 2).prizes[0].parts[0];
  assert.equal(half.key, 'armL');
  assert.ok(Math.abs(half.p[1] - 0.5) < 1e-6, `expected the limb halfway, got ${half.p[1]}`);
});

test('the lead-in kept before the drop can be longer, to show a swing being built', () => {
  const frames = (leadIn) => {
    const rec = createReplayRecorder({ sampleHz: 30, ...(leadIn && { leadIn }) });
    rec.startRecording();
    for (let i = 0; i < 180; i++) rec.captureFrame(1 / 30, { state: i < 150 ? STATES.MOVING_X : STATES.DROPPING, gantry: { x: 0, z: 0 }, head: { p: [0, 1, 0], q: [0, 0, 0, 1] }, prongs: [], prongYaws: [], prizes: [] });
    return rec.freezeWinReplay({ id: 'x' }, {}).frames.filter((f) => f.state === STATES.MOVING_X).length;
  };
  assert.ok(Math.abs(frames(3) - 90) <= 2, `${frames(3)}`);
  assert.ok(frames() <= 18, `${frames()}`);
});
