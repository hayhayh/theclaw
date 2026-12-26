import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { CABINET, CAMERA_VIEWS, STATES } from '../src/config.js';
import { createStateMachine } from '../src/stateMachine.js';

describe('createStateMachine', () => {
  it('initializes in IDLE at home gantry position with FRONT camera view', () => {
    const sm = createStateMachine();

    assert.equal(sm.getState(), STATES.IDLE);
    assert.deepEqual(sm.getGantryTarget(), {
      x: CABINET.gantry.homeX,
      z: CABINET.gantry.startZ,
    });
    assert.equal(sm.getCameraView(), CAMERA_VIEWS.FRONT);
    assert.equal(sm.isButton1Enabled(), true);
    assert.equal(sm.isButton2Enabled(), false);
    assert.equal(sm.isTurnActive(), false);
    assert.equal(sm.getStateTimer(), 0);

    // getGantryTarget returns a cloned object
    const target = sm.getGantryTarget();
    target.x = 999;
    target.z = -999;
    assert.deepEqual(sm.getGantryTarget(), {
      x: CABINET.gantry.homeX,
      z: CABINET.gantry.startZ,
    });
  });

  it('completes the full happy path IDLE -> MOVING_X -> WAIT_Z -> MOVING_Z -> DROPPING -> GRABBING -> LIFTING -> RETURNING -> RELEASING -> IDLE', () => {
    const transitions = [];
    let startPlayCount = 0;
    const grabDuration = 0.8;
    const releaseDuration = 0.95;

    const sm = createStateMachine({
      grabDuration,
      releaseDuration,
      onStartPlay: () => {
        startPlayCount += 1;
      },
      onStateChange: (newState, prevState) => {
        transitions.push([prevState, newState]);
      },
    });

    // IDLE -> MOVING_X
    assert.equal(sm.pressButton1(), true);
    assert.equal(startPlayCount, 1);
    assert.equal(sm.getState(), STATES.MOVING_X);
    assert.equal(sm.isButton1Enabled(), false);
    assert.equal(sm.isButton2Enabled(), false);
    assert.equal(sm.isTurnActive(), true);

    sm.step(0.5);
    const afterX = sm.getGantryTarget();
    assert.ok(Math.abs(afterX.x - (CABINET.gantry.homeX + CABINET.gantry.speedX * 0.5)) < 1e-9);
    assert.equal(afterX.z, CABINET.gantry.startZ);

    // MOVING_X -> WAIT_Z
    assert.equal(sm.releaseButton1(), true);
    assert.equal(sm.getState(), STATES.WAIT_Z);
    assert.equal(sm.isButton1Enabled(), false);
    assert.equal(sm.isButton2Enabled(), true);
    assert.equal(sm.isTurnActive(), true);

    // WAIT_Z -> MOVING_Z
    assert.equal(sm.pressButton2(), true);
    assert.equal(sm.getState(), STATES.MOVING_Z);
    assert.equal(sm.isButton2Enabled(), false);

    sm.step(0.4);
    const afterZ = sm.getGantryTarget();
    assert.ok(Math.abs(afterZ.x - afterX.x) < 1e-9);
    assert.ok(Math.abs(afterZ.z - (CABINET.gantry.startZ - CABINET.gantry.speedZ * 0.4)) < 1e-9);

    // MOVING_Z -> DROPPING
    assert.equal(sm.releaseButton2(), true);
    assert.equal(sm.getState(), STATES.DROPPING);

    // DROPPING -> GRABBING
    assert.equal(sm.advanceFromDropping(), true);
    assert.equal(sm.getState(), STATES.GRABBING);
    assert.equal(sm.getStateTimer(), 0);

    // GRABBING timer progresses, then -> LIFTING
    sm.step(0.5);
    assert.equal(sm.getState(), STATES.GRABBING);
    assert.ok(Math.abs(sm.getStateTimer() - 0.5) < 1e-9);
    sm.step(0.3);
    assert.equal(sm.getState(), STATES.LIFTING);
    assert.equal(sm.getStateTimer(), 0);

    // LIFTING -> RETURNING
    assert.equal(sm.advanceFromLifting(), true);
    assert.equal(sm.getState(), STATES.RETURNING);

    // RETURNING moves smoothly home -> RELEASING
    for (let i = 0; i < 100 && sm.getState() === STATES.RETURNING; i += 1) {
      sm.step(0.05);
    }
    assert.equal(sm.getState(), STATES.RELEASING);
    assert.deepEqual(sm.getGantryTarget(), {
      x: CABINET.gantry.homeX,
      z: CABINET.gantry.homeZ,
    });

    // RELEASING timer progresses, then -> IDLE
    sm.step(0.5);
    assert.equal(sm.getState(), STATES.RELEASING);
    assert.ok(Math.abs(sm.getStateTimer() - 0.5) < 1e-9);
    sm.step(0.45);
    assert.equal(sm.getState(), STATES.IDLE);
    assert.equal(sm.getStateTimer(), 0);
    assert.equal(sm.isButton1Enabled(), true);
    assert.equal(sm.isButton2Enabled(), false);
    assert.equal(sm.isTurnActive(), false);

    assert.deepEqual(transitions, [
      [STATES.IDLE, STATES.MOVING_X],
      [STATES.MOVING_X, STATES.WAIT_Z],
      [STATES.WAIT_Z, STATES.MOVING_Z],
      [STATES.MOVING_Z, STATES.DROPPING],
      [STATES.DROPPING, STATES.GRABBING],
      [STATES.GRABBING, STATES.LIFTING],
      [STATES.LIFTING, STATES.RETURNING],
      [STATES.RETURNING, STATES.RELEASING],
      [STATES.RELEASING, STATES.IDLE],
    ]);
  });

  it('ignores Button 2 before Button 1 (IDLE ignores pressButton2 and releaseButton2)', () => {
    const sm = createStateMachine();

    assert.equal(sm.pressButton2(), false);
    assert.equal(sm.getState(), STATES.IDLE);
    assert.equal(sm.releaseButton2(), false);
    assert.equal(sm.getState(), STATES.IDLE);
  });

  it('prevents pressing Button 1 or Button 2 again in invalid states (no undo)', () => {
    let startCalls = 0;
    let noFundsCalls = 0;
    const sm = createStateMachine({
      canStartPlay: () => true,
      onStartPlay: () => {
        startCalls += 1;
      },
      onNoFunds: () => {
        noFundsCalls += 1;
      },
    });

    // Start turn
    assert.equal(sm.pressButton1(), true);
    assert.equal(startCalls, 1);

    // MOVING_X: cannot pressButton1, cannot pressButton2, cannot releaseButton2, cannot advance*
    assert.equal(sm.pressButton1(), false);
    assert.equal(sm.pressButton2(), false);
    assert.equal(sm.releaseButton2(), false);
    assert.equal(sm.advanceFromDropping(), false);
    assert.equal(sm.advanceFromLifting(), false);
    assert.equal(sm.getState(), STATES.MOVING_X);

    sm.step(0.2);
    const lockedX = sm.getGantryTarget().x;
    assert.equal(sm.releaseButton1(), true);
    assert.equal(sm.getState(), STATES.WAIT_Z);

    // WAIT_Z: cannot pressButton1 again, cannot releaseButton1, cannot releaseButton2
    assert.equal(sm.pressButton1(), false);
    assert.equal(sm.releaseButton1(), false);
    assert.equal(sm.releaseButton2(), false);
    assert.equal(sm.getState(), STATES.WAIT_Z);
    assert.equal(sm.getGantryTarget().x, lockedX);

    // MOVING_Z: cannot pressButton1 or pressButton2
    assert.equal(sm.pressButton2(), true);
    assert.equal(sm.pressButton1(), false);
    assert.equal(sm.pressButton2(), false);
    assert.equal(sm.releaseButton1(), false);
    assert.equal(sm.getState(), STATES.MOVING_Z);

    sm.step(0.2);
    assert.equal(sm.releaseButton2(), true);
    assert.equal(sm.getState(), STATES.DROPPING);

    // DROPPING: cannot pressButton1 or releaseButton2, CAN pressButton2 for early-grab stop!
    assert.equal(sm.pressButton1(), false);
    assert.equal(sm.releaseButton2(), false);
    assert.equal(sm.advanceFromLifting(), false);
    assert.equal(sm.isButton2Enabled(), true);
    assert.equal(sm.getState(), STATES.DROPPING);

    // GRABBING, LIFTING, RETURNING, RELEASING: Button 1 and Button 2 remain disabled
    assert.equal(sm.advanceFromDropping(), true);
    assert.equal(sm.getState(), STATES.GRABBING);
    assert.equal(sm.pressButton1(), false);
    assert.equal(sm.pressButton2(), false);

    sm.step(1.0);
    assert.equal(sm.getState(), STATES.LIFTING);
    assert.equal(sm.pressButton1(), false);
    assert.equal(sm.pressButton2(), false);

    assert.equal(sm.advanceFromLifting(), true);
    assert.equal(sm.getState(), STATES.RETURNING);
    assert.equal(sm.pressButton1(), false);
    assert.equal(sm.pressButton2(), false);

    sm.step(10);
    assert.equal(sm.getState(), STATES.RELEASING);
    assert.equal(sm.pressButton1(), false);
    assert.equal(sm.pressButton2(), false);

    assert.equal(startCalls, 1);
    assert.equal(noFundsCalls, 0);
  });

  it('auto-locks X at maxX and auto-locks Z at minZ when holding past rail limits', () => {
    const sm = createStateMachine();

    assert.equal(sm.pressButton1(), true);
    // Step far past maxX
    sm.step(10);
    assert.equal(sm.getState(), STATES.WAIT_Z);
    assert.equal(sm.getGantryTarget().x, CABINET.gantry.maxX);
    assert.equal(sm.getGantryTarget().z, CABINET.gantry.startZ);

    assert.equal(sm.pressButton2(), true);
    // Step far past minZ
    sm.step(10);
    assert.equal(sm.getState(), STATES.DROPPING);
    assert.equal(sm.getGantryTarget().x, CABINET.gantry.maxX);
    assert.equal(sm.getGantryTarget().z, CABINET.gantry.minZ);
  });

  it('blocks IDLE -> MOVING_X when canStartPlay returns false and calls onNoFunds without onStartPlay', () => {
    let canPlay = false;
    let noFundsCount = 0;
    let startPlayCount = 0;
    let stateChangeCount = 0;

    const sm = createStateMachine({
      canStartPlay: () => canPlay,
      onNoFunds: () => {
        noFundsCount += 1;
      },
      onStartPlay: () => {
        startPlayCount += 1;
      },
      onStateChange: () => {
        stateChangeCount += 1;
      },
    });

    assert.equal(sm.pressButton1(), false);
    assert.equal(noFundsCount, 1);
    assert.equal(startPlayCount, 0);
    assert.equal(stateChangeCount, 0);
    assert.equal(sm.getState(), STATES.IDLE);

    canPlay = true;
    assert.equal(sm.pressButton1(), true);
    assert.equal(noFundsCount, 1);
    assert.equal(startPlayCount, 1);
    assert.equal(stateChangeCount, 1);
    assert.equal(sm.getState(), STATES.MOVING_X);
  });

  it('toggles camera view cleanly between FRONT and SIDE in any state', () => {
    const cameraEvents = [];
    const sm = createStateMachine({
      onCameraChange: (view) => cameraEvents.push(view),
    });

    assert.equal(sm.getCameraView(), CAMERA_VIEWS.FRONT);
    assert.equal(sm.toggleCameraView(), CAMERA_VIEWS.SIDE);
    assert.equal(sm.getCameraView(), CAMERA_VIEWS.SIDE);

    sm.pressButton1();
    assert.equal(sm.toggleCameraView(), CAMERA_VIEWS.FRONT);
    assert.equal(sm.getCameraView(), CAMERA_VIEWS.FRONT);

    sm.releaseButton1();
    sm.pressButton2();
    sm.releaseButton2();
    assert.equal(sm.getState(), STATES.DROPPING);
    assert.equal(sm.toggleCameraView(), CAMERA_VIEWS.SIDE);
    assert.equal(sm.getCameraView(), CAMERA_VIEWS.SIDE);

    assert.deepEqual(cameraEvents, [
      CAMERA_VIEWS.SIDE,
      CAMERA_VIEWS.FRONT,
      CAMERA_VIEWS.SIDE,
    ]);
  });

  it('lets go over the chute, then glides forward to where the next play starts', () => {
    const gantry = { homeX: -0.6, maxX: 0.6, homeZ: 0.3, startZ: 0.48, minZ: -0.3, speedX: 0.5, speedZ: 0.5, returnSpeed: 0.6 };
    const sm = createStateMachine({ gantryConfig: gantry });
    assert.equal(sm.getGantryTarget().z, gantry.startZ);
    sm.pressButton1();
    sm.releaseButton1();
    sm.pressButton2();
    sm.step(0.2);
    sm.releaseButton2();
    while (sm.getState() !== STATES.RELEASING) {
      sm.step(1 / 60);
      if (sm.getState() === STATES.DROPPING) sm.advanceFromDropping();
      if (sm.getState() === STATES.LIFTING) sm.advanceFromLifting();
    }
    assert.equal(sm.getGantryTarget().z, gantry.homeZ, 'the prize is released at the release point');
    while (sm.getState() !== STATES.IDLE) sm.step(1 / 60);
    for (let i = 0; i < 60; i++) sm.step(1 / 60);
    assert.equal(sm.getGantryTarget().z, gantry.startZ);
  });

  it('RETURNING moves linearly along direction vector to exact (homeX, homeZ) and transitions RELEASING -> IDLE', () => {
    const customGantry = {
      homeX: -0.8,
      maxX: 1.2,
      homeZ: 0.6,
      minZ: -0.9,
      speedX: 1.0,
      speedZ: 1.0,
      returnSpeed: 1.0,
    };

    const sm = createStateMachine({
      gantryConfig: customGantry,
      grabDuration: 0.5,
      releaseDuration: 0.4,
    });

    // Move +1.5 in X and -1.0 in Z -> distance = hypot(1.5, -1.0) = sqrt(3.25)
    sm.pressButton1();
    sm.step(1.5);
    sm.releaseButton1();
    sm.pressButton2();
    sm.step(1.0);
    sm.releaseButton2();
    sm.advanceFromDropping();
    sm.step(0.5); // -> LIFTING
    sm.advanceFromLifting();
    assert.equal(sm.getState(), STATES.RETURNING);

    const startTarget = sm.getGantryTarget();
    assert.ok(Math.abs(startTarget.x - 0.7) < 1e-9);
    assert.ok(Math.abs(startTarget.z - -0.4) < 1e-9);

    // Step 0.5s at returnSpeed=1.0 -> moves 0.5 along unit vector (-1.5, 1.0)/sqrt(3.25)
    sm.step(0.5);
    assert.equal(sm.getState(), STATES.RETURNING);
    const mid = sm.getGantryTarget();
    const distTotal = Math.hypot(customGantry.homeX - startTarget.x, customGantry.homeZ - startTarget.z);
    const expectedMidX = startTarget.x + ((customGantry.homeX - startTarget.x) / distTotal) * 0.5;
    const expectedMidZ = startTarget.z + ((customGantry.homeZ - startTarget.z) / distTotal) * 0.5;
    assert.ok(Math.abs(mid.x - expectedMidX) < 1e-9);
    assert.ok(Math.abs(mid.z - expectedMidZ) < 1e-9);

    // Remaining distance is distTotal - 0.5 (~1.3027756). Step 1.31s -> snaps to home and enters RELEASING
    sm.step(1.31);
    assert.equal(sm.getState(), STATES.RELEASING);
    assert.deepEqual(sm.getGantryTarget(), {
      x: customGantry.homeX,
      z: customGantry.homeZ,
    });

    sm.step(0.4);
    assert.equal(sm.getState(), STATES.IDLE);
  });

  it('resetToIdle snaps gantry to home, resets timer, and transitions to IDLE only if not already IDLE', () => {
    const transitions = [];
    const sm = createStateMachine({
      onStateChange: (next, prev) => transitions.push([prev, next]),
    });

    // Already IDLE -> no transition callback
    sm.resetToIdle();
    assert.equal(sm.getState(), STATES.IDLE);
    assert.equal(transitions.length, 0);

    // Active state -> snaps home, resets timer, transitions to IDLE
    sm.pressButton1();
    sm.step(0.4);
    sm.releaseButton1();
    sm.pressButton2();
    sm.step(0.3);
    sm.releaseButton2();
    sm.advanceFromDropping();
    sm.step(0.25);
    assert.equal(sm.getState(), STATES.GRABBING);
    assert.ok(sm.getStateTimer() > 0);

    sm.resetToIdle();
    assert.equal(sm.getState(), STATES.IDLE);
    assert.equal(sm.getStateTimer(), 0);
    assert.deepEqual(sm.getGantryTarget(), {
      x: CABINET.gantry.homeX,
      z: CABINET.gantry.startZ,
    });
    assert.deepEqual(transitions.at(-1), [STATES.GRABBING, STATES.IDLE]);
  });

  it('supports early-grab stop (kakou teishi): pressing Button 2 during DROPPING immediately enters GRABBING', () => {
    const transitions = [];
    const sm = createStateMachine({
      onStateChange: (next, prev) => transitions.push([prev, next]),
    });

    sm.pressButton1();
    sm.step(0.3);
    sm.releaseButton1();
    sm.pressButton2();
    sm.step(0.2);
    sm.releaseButton2();

    assert.equal(sm.getState(), STATES.DROPPING);
    assert.equal(sm.isButton1Enabled(), false);
    assert.equal(sm.isButton2Enabled(), true);

    // Second tap on Button 2 triggers immediate early grab!
    assert.equal(sm.pressButton2(), true);
    assert.equal(sm.getState(), STATES.GRABBING);
    assert.equal(sm.isButton2Enabled(), false);
    assert.deepEqual(transitions.at(-1), [STATES.DROPPING, STATES.GRABBING]);

    // Subsequent Button 2 press during GRABBING is ignored
    assert.equal(sm.pressButton2(), false);
    assert.equal(sm.getState(), STATES.GRABBING);
  });

  it('has a 30 s move limit by default, started by the first press', () => {
    const sm = createStateMachine();
    assert.equal(sm.getTimeLeft(), null);
    sm.step(5);
    sm.pressButton1();
    assert.equal(sm.getTimeLeft(), 30);
    sm.step(0.5);
    sm.releaseButton1();
    sm.step(9.5);
    assert.equal(sm.getTimeLeft(), 20);
  });

  it('drops from wherever the claw is when time expires in any aiming state', () => {
    for (const phase of [STATES.MOVING_X, STATES.WAIT_Z, STATES.MOVING_Z]) {
      const sm = createStateMachine({ moveTimeLimit: 0.6 });
      sm.pressButton1();
      sm.step(0.2);
      if (phase !== STATES.MOVING_X) sm.releaseButton1();
      if (phase === STATES.MOVING_Z) sm.pressButton2();
      assert.equal(sm.getState(), phase);
      const before = sm.getGantryTarget();
      sm.step(5);
      assert.equal(sm.getState(), STATES.DROPPING);
      assert.equal(sm.getTimeLeft(), null);

      // Travel stops at the deadline, not at the end of the long step
      const after = sm.getGantryTarget();
      const { speedX, speedZ } = CABINET.gantry;
      const movedX = phase === STATES.MOVING_X ? speedX * 0.4 : 0;
      const movedZ = phase === STATES.MOVING_Z ? speedZ * 0.4 : 0;
      assert.ok(Math.abs(after.x - (before.x + movedX)) < 1e-9);
      assert.ok(Math.abs(after.z - (before.z - movedZ)) < 1e-9);

      // Letting go of a held button afterwards does nothing
      assert.equal(sm.releaseButton1(), false);
      assert.equal(sm.releaseButton2(), false);
      assert.equal(sm.getState(), STATES.DROPPING);
    }
  });

  it('gives each turn a fresh clock', () => {
    const sm = createStateMachine({ moveTimeLimit: 1 });
    sm.pressButton1();
    sm.step(2);
    sm.resetToIdle();
    sm.pressButton1();
    assert.equal(sm.getTimeLeft(), 1);
  });
});
