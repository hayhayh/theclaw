import { CABINET, CAMERA_VIEWS, STATES } from './config.js';

/**
 * Creates the deterministic crane game turn state machine.
 * Enforces one-way Japanese arcade controls (X -> Z -> drop -> grab -> lift -> return -> release)
 * with no undo and rail-limit auto-locking.
 */
export function createStateMachine(options = {}) {
  const {
    canStartPlay = () => true,
    onStateChange = () => {},
    onStartPlay = () => {},
    onNoFunds = () => {},
    onCameraChange = () => {},
    gantryConfig = CABINET.gantry,
    grabDuration = 0.8,
    releaseDuration = 0.95,
    moveTimeLimit = 30,
  } = options;

  const {
    homeX,
    maxX,
    homeZ,
    startZ = homeZ,
    minZ,
    speedX,
    speedZ,
    returnSpeed,
  } = gantryConfig;

  let state = STATES.IDLE;
  let gantryX = homeX;
  let gantryZ = startZ;
  let cameraView = CAMERA_VIEWS.FRONT;
  let stateTimer = 0;
  // Seconds left to aim; counts down from the first press.
  let timeLeft = moveTimeLimit;

  function isAiming() {
    return state === STATES.MOVING_X || state === STATES.WAIT_Z || state === STATES.MOVING_Z;
  }

  function getTimeLeft() {
    return isAiming() ? timeLeft : null;
  }

  function transition(nextState) {
    if (nextState === state) return;
    const prevState = state;
    state = nextState;
    stateTimer = 0;
    onStateChange(nextState, prevState);
  }

  function getState() {
    return state;
  }

  function getGantryTarget() {
    return { x: gantryX, z: gantryZ };
  }

  function getCameraView() {
    return cameraView;
  }

  function toggleCameraView() {
    cameraView = cameraView === CAMERA_VIEWS.FRONT
      ? CAMERA_VIEWS.SIDE
      : CAMERA_VIEWS.FRONT;
    onCameraChange(cameraView);
    return cameraView;
  }

  function pressButton1() {
    if (state !== STATES.IDLE) return false;
    if (!canStartPlay()) {
      onNoFunds();
      return false;
    }
    onStartPlay();
    timeLeft = moveTimeLimit;
    transition(STATES.MOVING_X);
    return true;
  }

  function releaseButton1() {
    if (state !== STATES.MOVING_X) return false;
    transition(STATES.WAIT_Z);
    return true;
  }

  function pressButton2() {
    if (state === STATES.WAIT_Z) {
      transition(STATES.MOVING_Z);
      return true;
    }
    // Authentic Japanese crane game early-grab stop (kakou teishi / 下降停止):
    // tapping Button 2 a second time while descending stops the claw and grabs immediately!
    if (state === STATES.DROPPING) {
      transition(STATES.GRABBING);
      return true;
    }
    return false;
  }

  function releaseButton2() {
    if (state !== STATES.MOVING_Z) return false;
    transition(STATES.DROPPING);
    return true;
  }

  function advanceFromDropping() {
    if (state !== STATES.DROPPING) return false;
    transition(STATES.GRABBING);
    return true;
  }

  function advanceFromLifting() {
    if (state !== STATES.LIFTING) return false;
    transition(STATES.RETURNING);
    return true;
  }

  function step(dt) {
    if (typeof dt !== 'number' || !Number.isFinite(dt) || dt <= 0) return;

    // The gantry only travels for the part of dt that is still on the clock.
    const aiming = isAiming();
    const moveDt = aiming ? Math.min(dt, timeLeft) : dt;
    if (aiming) {
      timeLeft -= moveDt;
      if (timeLeft < 1e-9) timeLeft = 0;
    }

    // once it has let go, the claw glides forward to where the next play starts
    if (gantryZ < startZ && (state === STATES.IDLE || state === STATES.MOVING_X || state === STATES.WAIT_Z)) {
      gantryZ = Math.min(startZ, gantryZ + returnSpeed * dt);
    }

    switch (state) {
      case STATES.MOVING_X: {
        gantryX = Math.min(maxX, gantryX + speedX * moveDt);
        if (gantryX >= maxX) {
          transition(STATES.WAIT_Z);
        }
        break;
      }
      case STATES.MOVING_Z: {
        gantryZ = Math.max(minZ, gantryZ - speedZ * moveDt);
        if (gantryZ <= minZ) {
          transition(STATES.DROPPING);
        }
        break;
      }
      case STATES.GRABBING: {
        stateTimer += dt;
        if (stateTimer >= grabDuration) {
          transition(STATES.LIFTING);
        }
        break;
      }
      case STATES.RETURNING: {
        stateTimer += dt;
        const dx = homeX - gantryX;
        const dz = homeZ - gantryZ;
        const dist = Math.hypot(dx, dz);
        // Smooth ramp-up & gentle ease-out prevents launch-jerk drops while keeping linear path
        const rampUp = Math.min(1, stateTimer / 0.45);
        const easeOut = dist < 0.22 ? Math.max(0.35, dist / 0.22) : 1;
        const effSpeed = returnSpeed * Math.max(0.22, rampUp) * easeOut;
        const maxStep = effSpeed * dt;
        if (dist <= maxStep || dist <= 1e-4) {
          gantryX = homeX;
          gantryZ = homeZ;
          transition(STATES.RELEASING);
        } else {
          const ratio = maxStep / dist;
          gantryX += dx * ratio;
          gantryZ += dz * ratio;
        }
        break;
      }
      case STATES.RELEASING: {
        stateTimer += dt;
        if (stateTimer >= releaseDuration) {
          transition(STATES.IDLE);
        }
        break;
      }
      default:
        break;
    }

    if (aiming && timeLeft === 0 && isAiming()) {
      transition(STATES.DROPPING);
    }
  }

  function isButton1Enabled() {
    return state === STATES.IDLE;
  }

  function isButton2Enabled() {
    return state === STATES.WAIT_Z || state === STATES.DROPPING;
  }

  function isTurnActive() {
    return state !== STATES.IDLE;
  }

  function getStateTimer() {
    return stateTimer;
  }

  function resetToIdle() {
    gantryX = homeX;
    gantryZ = startZ;
    stateTimer = 0;
    if (state !== STATES.IDLE) {
      transition(STATES.IDLE);
    }
  }

  return {
    getState,
    getGantryTarget,
    getCameraView,
    toggleCameraView,
    pressButton1,
    releaseButton1,
    pressButton2,
    releaseButton2,
    advanceFromDropping,
    advanceFromLifting,
    step,
    isButton1Enabled,
    isButton2Enabled,
    isTurnActive,
    getStateTimer,
    getTimeLeft,
    resetToIdle,
  };
}
