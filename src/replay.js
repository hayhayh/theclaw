import { STATES } from './config.js';

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function lerpVec3(a, b, t) {
  return [
    lerp(a[0], b[0], t),
    lerp(a[1], b[1], t),
    lerp(a[2], b[2], t),
  ];
}

function nlerpQuat(a, b, t) {
  // Shortest-path normalized linear quaternion interpolation (smooth & dependency-free)
  let bx = b[0], by = b[1], bz = b[2], bw = b[3];
  const dot = a[0] * bx + a[1] * by + a[2] * bz + a[3] * bw;
  if (dot < 0) {
    bx = -bx; by = -by; bz = -bz; bw = -bw;
  }
  const x = lerp(a[0], bx, t);
  const y = lerp(a[1], by, t);
  const z = lerp(a[2], bz, t);
  const w = lerp(a[3], bw, t);
  const len = Math.hypot(x, y, z, w) || 1;
  return [x / len, y / len, z / len, w / len];
}

// Floppy limbs, matched by key
function interpolateParts(parts0, parts1, t) {
  return parts0.map((a) => {
    const b = parts1?.find((x) => x.key === a.key);
    if (!b) return a;
    return { key: a.key, p: lerpVec3(a.p, b.p, t), q: nlerpQuat(a.q, b.q, t) };
  });
}

function interpolateFrames(f0, f1, t) {
  if (!f1 || t <= 0) return f0;
  if (t >= 1) return f1;

  const prongs = f0.prongs.map((p0, i) => {
    const p1 = f1.prongs[i] ?? p0;
    return {
      p: lerpVec3(p0.p, p1.p, t),
      q: nlerpQuat(p0.q, p1.q, t),
    };
  });

  const prizeMap1 = new Map(f1.prizes.map((pr) => [pr.spec.id, pr]));
  const prizes = f0.prizes.map((pr0) => {
    const pr1 = prizeMap1.get(pr0.spec.id);
    if (!pr1) return pr0;
    return {
      spec: pr0.spec,
      p: lerpVec3(pr0.p, pr1.p, t),
      q: nlerpQuat(pr0.q, pr1.q, t),
      ...(pr0.parts && { parts: interpolateParts(pr0.parts, pr1.parts, t) }),
    };
  });

  return {
    t: lerp(f0.t, f1.t, t),
    state: t < 0.5 ? f0.state : f1.state,
    gantry: {
      x: lerp(f0.gantry.x, f1.gantry.x, t),
      z: lerp(f0.gantry.z, f1.gantry.z, t),
    },
    head: {
      p: lerpVec3(f0.head.p, f1.head.p, t),
      q: nlerpQuat(f0.head.q, f1.head.q, t),
    },
    prongs,
    prongYaws: f0.prongYaws,
    prizes,
  };
}

/**
 * Lightweight 3D physics snapshot recorder & smooth slow-mo replay player.
 * Captures claw + all prize transforms at 30 Hz (works identically on iOS Safari & desktop).
 */
export function createReplayRecorder(options = {}) {
  const sampleHz = options.sampleHz ?? 30;
  const sampleInterval = 1 / sampleHz;
  const maxFrames = options.maxFrames ?? 480; // up to 16s at 30 Hz
  const leadIn = options.leadIn ?? 0.55; // seconds kept from before the drop

  let recording = false;
  let elapsed = 0;
  let accum = 0;
  let buffer = [];
  let winReplay = null;

  function startRecording() {
    recording = true;
    elapsed = 0;
    accum = sampleInterval; // capture very first frame immediately
    buffer = [];
  }

  function stopRecording() {
    recording = false;
  }

  function captureFrame(dt, snapshot) {
    if (!recording || !snapshot || !Number.isFinite(dt) || dt <= 0) return;
    elapsed += dt;
    accum += dt;
    if (accum < sampleInterval) return;
    accum %= sampleInterval;

    const frame = {
      t: elapsed,
      state: snapshot.state,
      gantry: { x: snapshot.gantry.x, z: snapshot.gantry.z },
      head: { p: [...snapshot.head.p], q: [...snapshot.head.q] },
      prongs: snapshot.prongs.map((pr) => ({ p: [...pr.p], q: [...pr.q] })),
      prongYaws: [...snapshot.prongYaws],
      prizes: snapshot.prizes.map((pr) => ({
        spec: pr.spec,
        p: [...pr.p],
        q: [...pr.q],
        ...(pr.parts && {
          parts: pr.parts.map((part) => ({ key: part.key, p: [...part.p], q: [...part.q] })),
        }),
      })),
    };

    buffer.push(frame);
    if (buffer.length > maxFrames) {
      buffer.shift();
    }
  }

  function freezeWinReplay(wonPrize, { machineId = null } = {}) {
    if (buffer.length < 2) return null;

    // Trim long pre-drop X/Z alignment lead-in so replay starts `leadIn` seconds before DROPPING!
    const dropIdx = buffer.findIndex((f) => f.state === STATES.DROPPING || f.state === STATES.GRABBING);
    let startIdx = 0;
    if (dropIdx > 0) {
      const leadFrames = Math.round(leadIn * sampleHz);
      startIdx = Math.max(0, dropIdx - leadFrames);
    }

    const sliced = buffer.slice(startIdx);
    const t0 = sliced[0].t;
    const frames = sliced.map((f) => ({
      ...f,
      t: f.t - t0,
    }));
    const duration = Math.max(0.1, frames[frames.length - 1].t);

    winReplay = {
      wonPrize,
      machineId,
      frames,
      duration,
      sampleHz,
    };
    return winReplay;
  }

  function hasWinReplay() {
    return Boolean(winReplay && winReplay.frames.length >= 2);
  }

  function getWinReplay() {
    return winReplay;
  }

  function createPlayer({ speed = 0.65 } = {}) {
    if (!hasWinReplay()) return null;
    const data = winReplay;
    let playhead = 0;
    let currentSpeed = speed;

    function getCurrentFrame() {
      const { frames } = data;
      if (playhead <= 0) return frames[0];
      if (playhead >= data.duration) return frames[frames.length - 1];

      // Binary search for surrounding frames
      let lo = 0;
      let hi = frames.length - 1;
      while (lo + 1 < hi) {
        const mid = (lo + hi) >> 1;
        if (frames[mid].t <= playhead) lo = mid;
        else hi = mid;
      }
      const f0 = frames[lo];
      const f1 = frames[hi];
      const span = Math.max(1e-5, f1.t - f0.t);
      const frac = Math.max(0, Math.min(1, (playhead - f0.t) / span));
      return interpolateFrames(f0, f1, frac);
    }

    function step(dt) {
      if (!Number.isFinite(dt) || dt <= 0) return getCurrentFrame();
      playhead = Math.min(data.duration, playhead + dt * currentSpeed);
      return getCurrentFrame();
    }

    function getProgress() {
      return Math.max(0, Math.min(1, playhead / data.duration));
    }

    function isFinished() {
      return playhead >= data.duration;
    }

    function setSpeed(nextSpeed) {
      currentSpeed = Math.max(0.25, Math.min(2.0, Number(nextSpeed) || 1.0));
      return currentSpeed;
    }

    function getSpeed() {
      return currentSpeed;
    }

    function restart() {
      playhead = 0;
    }

    return {
      wonPrize: data.wonPrize,
      machineId: data.machineId,
      duration: data.duration,
      step,
      getCurrentFrame,
      getProgress,
      isFinished,
      setSpeed,
      getSpeed,
      restart,
    };
  }

  return {
    startRecording,
    stopRecording,
    isRecording: () => recording,
    captureFrame,
    freezeWinReplay,
    hasWinReplay,
    getWinReplay,
    createPlayer,
  };
}
