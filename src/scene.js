import * as THREE from 'three';
import { CABINET, CAMERA_VIEWS, CLAW_GEOM, STATES } from './config.js';
import { getMachine, DEFAULT_MACHINE_ID, MACHINES } from './machines.js';
import { getPlushShape } from './plushShapes.js';
import { canvasTexture, createBatch, merge, xform } from './scene/util.js';
import { buildPlush, displayPlush, isPlush, prebuildSteps, releaseGpu } from './scene/plush.js';
import { clawTips } from './scene/plushMaterial.js';
import { createCabinet, createMaterials, WARM_WHITE } from './scene/cabinet.js';
import { createClaw } from './scene/claw.js';
import { createBallBed } from './scene/balls.js';
import { createHall } from './scene/hall.js';

function makeFigureBoxTexture(spec) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');

  // box gradient
  const g = ctx.createLinearGradient(0, 0, 256, 256);
  g.addColorStop(0, spec.color);
  g.addColorStop(1, spec.accent);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);

  // White packaging window frame
  ctx.fillStyle = 'rgba(255,255,255,0.94)';
  ctx.fillRect(16, 16, 224, 154);

  // holographic sheen and confetti behind the figure
  const holo = ctx.createLinearGradient(16, 16, 240, 170);
  ['#ffd6e8', '#fff6c9', '#d6fff1', '#dbe6ff', '#f4dbff'].forEach((col, i) => holo.addColorStop(i / 4, col));
  ctx.fillStyle = holo;
  ctx.fillRect(22, 22, 212, 142);
  const dot = (x, y, rx, ry, color) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  };
  const sparkle = (x, y, k, color) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x, y - k);
    [[k, 0], [0, k], [-k, 0], [0, -k]].forEach(([dx, dy]) => ctx.quadraticCurveTo(x, y, x + dx, y + dy));
    ctx.fill();
  };
  [[42, 44, 11], [210, 60, 8], [50, 132, 7], [204, 140, 12], [176, 34, 5]].forEach(([x, y, k]) => sparkle(x, y, k, '#ffffff'));
  const eye = (x, y, color) => {
    dot(x, y, 7, 9, color);
    dot(x + 2.5, y - 3.5, 3, 3, '#ffffff');
    dot(x - 2.5, y + 4, 1.5, 1.5, '#ffffff');
  };

  // a little chibi figure in the window
  ctx.save();
  ctx.translate(128, 84);
  if (spec.id === 'box-mecha') {
    dot(0, 62, 34, 22, '#2b4fb4');
    dot(0, 58, 11, 9, '#ffd34f');
    ctx.fillStyle = '#ffd34f';
    ctx.beginPath();
    [[0, -34], [-46, -58], [-22, -30], [22, -30], [46, -58]].forEach(([x, y], i) => ctx[i ? 'lineTo' : 'moveTo'](x, y));
    ctx.fill();
    for (const s of [-1, 1]) dot(s * 52, 6, 11, 17, '#3b6fe0');
    dot(0, 4, 52, 43, '#3b6fe0');
    dot(0, -26, 18, 8, '#7fa8ff');
    dot(0, 12, 40, 27, '#15244f');
    for (const s of [-1, 1]) {
      eye(s * 17, 10, '#38d9ff');
      dot(s * 29, 23, 7, 4, '#ff86ad');
    }
  } else if (spec.id === 'box-sakura') {
    dot(0, 62, 30, 24, '#ff7fb6');
    dot(0, 52, 16, 9, '#ffffff');
    for (const s of [-1, 1]) dot(s * 48, -8, 19, 25, '#c2559a');
    dot(0, 2, 50, 46, '#d9639f');
    dot(0, 14, 39, 31, '#ffe3d3');
    dot(0, -18, 37, 14, '#d9639f');
    for (const s of [-1, 1]) {
      eye(s * 16, 14, '#6b2150');
      dot(s * 28, 27, 8, 5, '#ff9db0');
    }
    ctx.strokeStyle = '#8c2f55';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 26, 6, 0.2, Math.PI - 0.2);
    ctx.stroke();
    for (let i = 0; i < 5; i++) {
      const a = (i * Math.PI * 2) / 5 - Math.PI / 2;
      dot(30 + Math.cos(a) * 11, -30 + Math.sin(a) * 11, 9, 9, '#ffc4dc');
    }
    dot(30, -30, 6, 6, '#ffd34f');
  } else {
    // Cyber Kitsune fox mask with neon pink markings
    ctx.fillStyle = '#312e81';
    ctx.beginPath();
    ctx.moveTo(-40, -12);
    ctx.lineTo(-34, -52);
    ctx.lineTo(-8, -22);
    ctx.lineTo(8, -22);
    ctx.lineTo(34, -52);
    ctx.lineTo(40, -12);
    ctx.lineTo(0, 44);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#f472b6';
    ctx.beginPath();
    ctx.moveTo(-26, -6);
    ctx.lineTo(-8, 2);
    ctx.lineTo(-22, 8);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(26, -6);
    ctx.lineTo(8, 2);
    ctx.lineTo(22, 8);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // border
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 6;
  ctx.strokeRect(10, 10, 236, 236);

  // Prize title strip at bottom
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(16, 178, 224, 62);
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.fillText(spec.name.toUpperCase(), 128, 200);
  ctx.fillStyle = '#fde047';
  ctx.font = 'bold 16px system-ui, sans-serif';
  ctx.fillText(spec.jpName || 'FIGURE', 128, 224);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}


function makeStudioEnvTexture(renderer) {
  // neutral softboxes, enough for chrome and satin to read
  const eq = canvasTexture(256, 128, (c) => {
    const g = c.createLinearGradient(0, 0, 0, 128);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(0.45, '#e9e5de');
    g.addColorStop(0.62, '#7d7772');
    g.addColorStop(1, '#4a4644');
    c.fillStyle = g;
    c.fillRect(0, 0, 256, 128);
    c.fillStyle = '#ffffff';
    c.fillRect(24, 10, 92, 22);
    c.fillRect(150, 10, 80, 22);
    c.fillRect(6, 44, 26, 22);
    c.fillRect(222, 44, 26, 22);
  });
  eq.mapping = THREE.EquirectangularReflectionMapping;
  const pmrem = new THREE.PMREMGenerator(renderer);
  const rt = pmrem.fromEquirectangular(eq);
  eq.dispose();
  pmrem.dispose();
  return rt;
}

// A tiny mascot inside each capsule, coloured per vertex so it costs one draw call.
function makeCapsuleToy(r, color) {
  const geos = [], colors = [];
  const ball = (x, y, z, sx, sy, sz, tint, seg = 8) => {
    const geo = new THREE.SphereGeometry(1, seg, Math.ceil(seg * 0.7));
    geos.push(xform(geo, [x * r, y * r + r * 0.16, z * r], [0, 0, 0], [sx * r, sy * r, sz * r]));
    colors.push(tint);
  };
  const body = color === '#06b6d4' ? '#ffe27a' : '#ffffff';
  ball(0, 0.02, 0, 0.5, 0.44, 0.44, body, 14);
  ball(0, -0.42, 0, 0.3, 0.24, 0.28, body, 10);
  for (const s of [-1, 1]) {
    ball(s * 0.29, 0.42, 0, 0.15, 0.2, 0.11, body);
    ball(s * 0.29, 0.43, 0.08, 0.08, 0.11, 0.05, '#ff9db5');
    ball(s * 0.19, 0.03, 0.41, 0.065, 0.085, 0.045, '#2a1a22');
    ball(s * 0.17, 0.06, 0.453, 0.025, 0.025, 0.012, '#ffffff', 6);
    ball(s * 0.32, -0.11, 0.35, 0.09, 0.055, 0.04, '#ff8fab');
  }
  ball(0, -0.09, 0.44, 0.075, 0.045, 0.045, '#ff9a3d');
  return merge(geos, colors);
}

// Boxes and capsules keep one set of geometry and materials per prize id.
const otherPrizes = new Map();

function otherPrize(spec) {
  let asset = otherPrizes.get(spec.id);
  if (asset) return asset;
  const parts = [];
  if (spec.type === 'box') {
    const [w, h, d] = spec.dims;
    const [ox, oy, oz] = spec.comOffset || [0.05, -0.02, 0];
    const mat = new THREE.MeshStandardMaterial({ map: makeFigureBoxTexture(spec), roughness: 0.32, metalness: 0.08 });
    // match the collider offset used in physics.js
    parts.push({ geo: new THREE.BoxGeometry(w, h, d).translate(-ox, -oy, -oz), mat });
  } else {
    const r = spec.radius || 0.145;
    const batch = createBatch();
    const top = new THREE.MeshStandardMaterial({ color: spec.accent, roughness: 0.08, transparent: true, opacity: 0.62 });
    const base = new THREE.MeshStandardMaterial({ color: spec.color, roughness: 0.14 });
    const toy = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55 });
    const band = new THREE.MeshStandardMaterial({ color: '#f5f1e9', roughness: 0.3 });
    batch.add(base, new THREE.SphereGeometry(r, 24, 12, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2));
    batch.add(band, new THREE.TorusGeometry(r * 0.99, 0.011, 8, 28), [0, 0, 0], [Math.PI / 2, 0, 0]);
    batch.add(top, new THREE.SphereGeometry(r, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2));
    const holder = new THREE.Group();
    for (const [mat, m] of batch.build(holder)) parts.push({ geo: m.geometry, mat });
    parts.unshift({ geo: makeCapsuleToy(r, spec.color), mat: toy });
  }
  asset = { parts };
  otherPrizes.set(spec.id, asset);
  return asset;
}

function releasePrizeGpu() {
  releaseGpu();
  for (const { parts } of otherPrizes.values()) {
    for (const { geo, mat } of parts) {
      geo.dispose();
      mat.map?.dispose();
    }
  }
}

// { root, parts: [{ key, group, rest }] } with one group per floppy limb
function buildPrize(spec, opts) {
  if (isPlush(spec)) return buildPlush(spec, opts);
  const root = new THREE.Group();
  for (const { geo, mat } of otherPrize(spec).parts) {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    root.add(mesh);
  }
  return { root, parts: [] };
}

/** A single group with limbs at rest, for showcases and galleries. */
export function buildPrizeMesh(spec, opts = {}) {
  const { root, parts } = buildPrize(spec, opts);
  for (const part of parts) {
    part.group.position.copy(part.rest);
    root.add(part.group);
  }
  return root;
}

// rows at the top of an upright screen that the smallest monitor covers (style.css: 80px window and its frame)
const MONITOR_ROOM = 96;

export function createArcadeScene(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  const smallScreen = window.matchMedia?.('(pointer: coarse)').matches || Math.min(window.innerWidth, window.innerHeight) < 600;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.0;

  const scene = new THREE.Scene();
  let envTarget = makeStudioEnvTexture(renderer);
  scene.environment = envTarget.texture;
  scene.environmentIntensity = 0.55;

  const camera = new THREE.PerspectiveCamera(42, window.innerWidth / window.innerHeight, 0.1, 45);
  let deckInset = 0;
  let activeView = CAMERA_VIEWS.FRONT;

  // Locked camera presets (no free orbit).
  const cameraPresets = {
    [CAMERA_VIEWS.FRONT]: { pos: new THREE.Vector3(0.0, 1.8, 5.55), lookAt: new THREE.Vector3(0.0, 0.9, 0.0) },
    [CAMERA_VIEWS.SIDE]: { pos: new THREE.Vector3(6.0, 1.72, 0.0), lookAt: new THREE.Vector3(0.0, 0.92, 0.0) },
  };

  // Framing above the 2D control deck. A higher camera shows more of the floor; the zoom is
  // then solved so the glass opening and the chute fit between the screen edge and the deck.
  const deckPresets = {
    [CAMERA_VIEWS.FRONT]: { pos: new THREE.Vector3(0.0, CABINET.height + 0.65, 5.35), lookAt: new THREE.Vector3(0.0, CABINET.height * 0.43, 0.0) },
    [CAMERA_VIEWS.SIDE]: { pos: new THREE.Vector3(5.6, CABINET.height + 0.5, 0.0), lookAt: new THREE.Vector3(0.0, CABINET.height * 0.43, 0.0) },
  };
  const presetFor = (view) => (deckInset > 0 ? deckPresets : cameraPresets)[view];

  // frames are { s: pixels per unit tangent, cy: screen row of the optical axis,
  //   claw: highest row the claw reaches, top: highest row of the cabinet }
  let wideFrames = {};
  const frameNow = { s: 1, cy: 0 };

  // claw head at the top of its travel, at the corners of the gantry's range
  const clawTravel = () => {
    const { homeX, maxX, startZ, minZ, topHeadY } = CABINET.gantry;
    return [homeX, maxX].flatMap((x) => [startZ, minZ].map((z) => [x, topHeadY + 0.12, z]));
  };

  function solveFrame(view, w, visible, maxClawRow = 0) {
    const probe = new THREE.PerspectiveCamera();
    probe.position.copy(deckPresets[view].pos);
    probe.lookAt(deckPresets[view].lookAt);
    probe.updateMatrixWorld();
    const v = new THREE.Vector3();
    const side = view === CAMERA_VIEWS.SIDE;
    let tx = 0, low = Infinity, high = -Infinity;
    // [across, height, depth] of the things that must stay on screen
    const { halfW, halfD, height } = CABINET;
    const rim = halfW + 0.09, front = halfD + 0.09;
    const must = [[rim, -0.12, front], [rim, -0.12, -halfD], [rim, height, halfD + 0.12], [halfW + 0.05, height - 0.12, -halfD]];
    const title = [[rim, height + 0.42, halfD + 0.15]];
    [must, title].forEach((points, i) => {
      for (const [x, y, z] of points) {
        for (const sign of [-1, 1]) {
          // from the side the cabinet's depth runs across the screen
          if (side) v.set(z > 0 ? rim : -halfW, y, sign * (z > 0 ? halfD + 0.1 : halfD + 0.05));
          else v.set(sign * x, y, z);
          v.applyMatrix4(probe.matrixWorldInverse);
          const ty = v.y / -v.z;
          tx = Math.max(tx, Math.abs(v.x / v.z));
          if (i === 0) low = Math.min(low, ty);
          high = Math.max(high, ty);
        }
      }
    });
    let reach = -Infinity;
    for (const [x, y, z] of clawTravel()) {
      v.set(x, y, z).applyMatrix4(probe.matrixWorldInverse);
      reach = Math.max(reach, v.y / -v.z);
    }
    const floor = visible - 4;
    let s = Math.min(w / 2 / tx, (floor - 4) / (high - low));
    // on a phone held upright the monitor hangs from the top edge: the claw must travel below it
    if (window.innerHeight > w) s = Math.min(s, (floor - MONITOR_ROOM) / (reach - low));
    // the side view is no taller than the front one, so the monitor has the same room above
    if (maxClawRow > 0) s = Math.min(s, (floor - maxClawRow) / (reach - low));
    // the chute sits on the deck; spare height goes above, where the monitor appears
    const cy = floor + s * low;
    return { s, cy, claw: cy - s * reach, top: cy - s * high };
  }

  // --- topper: on tall screens the machine wears a taller sign, not bare ceiling ---
  const topper = [CAMERA_VIEWS.FRONT, CAMERA_VIEWS.SIDE].map((view) => {
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.MeshBasicMaterial({ transparent: true, toneMapped: false, depthWrite: false })
    );
    mesh.visible = false;
    scene.add(mesh);
    if (view === CAMERA_VIEWS.SIDE) mesh.rotation.y = Math.PI / 2;
    return { view, mesh, drawn: '' };
  });
  let topperAccent = '#e28185';

  function topperTexture(width, height, accent) {
    return canvasTexture(768, Math.max(96, Math.round((768 * height) / width)), (c, w, h) => {
      const arch = (inset) => {
        const r = Math.min(h * 0.55, w * 0.22);
        c.beginPath();
        c.moveTo(inset, h);
        c.lineTo(inset, r);
        c.quadraticCurveTo(inset, inset, r, inset);
        c.lineTo(w - r, inset);
        c.quadraticCurveTo(w - inset, inset, w - inset, r);
        c.lineTo(w - inset, h);
        c.closePath();
      };
      arch(2);
      c.fillStyle = '#efebe3';
      c.fill();
      arch(28);
      c.fillStyle = accent;
      c.fill();
      c.lineWidth = 4;
      c.strokeStyle = '#f5f1e9';
      arch(40);
      c.stroke();
      // bulbs round the frame
      c.fillStyle = '#ffedcf';
      const r = Math.min(h * 0.55, w * 0.22);
      for (let x = r; x <= w - r + 1; x += (w - 2 * r) / 9) {
        c.beginPath();
        c.arc(x, 15, 8, 0, Math.PI * 2);
        c.fill();
      }
      for (let y = r + 24; y < h - 10; y += 52) {
        for (const x of [15, w - 15]) {
          c.beginPath();
          c.arc(x, y, 8, 0, Math.PI * 2);
          c.fill();
        }
      }
      c.fillStyle = '#f5f1e9';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      // a low sign has room for one line only
      const two = h > 210;
      const big = Math.min(120, h * (two ? 0.34 : 0.44));
      c.font = `900 ${big}px system-ui, sans-serif`;
      c.fillText('BIG PRIZE', w / 2, h * (two ? 0.45 : 0.58), w - 120);
      if (!two) return;
      c.font = `700 ${Math.max(26, big * 0.36)}px system-ui, sans-serif`;
      c.fillText('1 PLAY ¥100', w / 2, h * 0.45 + big * 0.82, w - 120);
    });
  }

  function fitTopper() {
    const w = window.innerWidth;
    for (const sign of topper) {
      const frame = wideFrames[sign.view];
      sign.mesh.visible = false;
      if (deckInset <= 0 || !frame || window.innerHeight <= w) continue;
      // height of the world point that lands a little below the top edge, above the cabinet front
      const { pos, lookAt } = deckPresets[sign.view];
      const front = sign.view === CAMERA_VIEWS.SIDE ? CABINET.halfW + 0.1 : CABINET.halfD + 0.1;
      const ray = new THREE.Vector3(0, (frame.cy - 14) / frame.s, -1);
      aimProbe(sign.view);
      ray.applyQuaternion(probeCamera.quaternion);
      const axis = sign.view === CAMERA_VIEWS.SIDE ? 'x' : 'z';
      const top = pos.y + ray.y * ((front - pos[axis]) / ray[axis]);
      const base = CABINET.height + 0.52;
      const height = Math.min(1.1, top - base);
      // too little room to read: leave the ceiling
      if (height < 0.34 || lookAt.y > top) continue;
      const width = sign.view === CAMERA_VIEWS.SIDE ? CABINET.depth + 0.16 : CABINET.width + 0.08;
      const key = `${topperAccent} ${height.toFixed(2)}`;
      if (sign.drawn !== key) {
        sign.mesh.material.map?.dispose();
        sign.mesh.material.map = topperTexture(width, height, topperAccent);
        sign.mesh.material.needsUpdate = true;
        sign.drawn = key;
      }
      sign.mesh.scale.set(width, height, 1);
      sign.mesh.position.set(0, base + height / 2, 0);
      sign.mesh.position[axis] = front - 0.02;
      sign.mesh.visible = true;
    }
  }

  function applyFrame() {
    const w = window.innerWidth;
    const h = Math.max(1, window.innerHeight);
    const { z, x, y } = zoomNow;
    camera.aspect = w / h;
    camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(h / 2 / (frameNow.s * z)));
    camera.setViewOffset(w, h, w / 2 - (z * w / 2 + x), h / 2 - (z * frameNow.cy + y), w, h);
    camera.updateProjectionMatrix();
  }

  // --- zoom: the wide picture enlarged, so the camera and its angle stay put ---
  const MAX_ZOOM = 2.4;
  const AUTO_CLOSE_UP = 1.7; // the camera moves in while the claw drops, grabs and lifts
  const ZOOM_STEP = 1.35;
  // what the player asked for, kept for each view through every turn
  const zoomWanted = { [CAMERA_VIEWS.FRONT]: 1, [CAMERA_VIEWS.SIDE]: 1 };
  // what is on screen: screen = z * wide + (x, y)
  const zoomNow = { z: 1, x: 0, y: 0 };
  let safeRect = null;
  let focusedPrizeId = null;
  const prizeBox = new THREE.Box3();
  const probeCamera = new THREE.PerspectiveCamera();
  const probePoint = new THREE.Vector3();

  const getZoomLevel = () => zoomWanted[activeView];

  function setZoom(level) {
    let next = THREE.MathUtils.clamp(Number(level) || 1, 1, MAX_ZOOM);
    if (next < 1.08) next = 1;
    zoomWanted[activeView] = next;
    if (next === 1) focusedPrizeId = null;
    return next;
  }

  const stepZoom = (delta) => setZoom(delta > 0 ? getZoomLevel() * ZOOM_STEP : getZoomLevel() / ZOOM_STEP);
  const resetZoom = () => setZoom(1);

  // The zoomed frame may not slide under the monitor or the view keys
  function setSafeRect(rect) {
    safeRect = rect && rect.right - rect.left > 40 && rect.bottom - rect.top > 40 ? rect : null;
  }

  function aimProbe(view) {
    probeCamera.position.copy(deckPresets[view].pos);
    probeCamera.lookAt(deckPresets[view].lookAt);
    probeCamera.updateMatrixWorld();
  }

  // world point to the unzoomed screen of the view last given to aimProbe
  function widePoint(view, x, y, z, box) {
    const wide = wideFrames[view];
    probePoint.set(x, y, z).applyMatrix4(probeCamera.matrixWorldInverse);
    const sx = window.innerWidth / 2 + wide.s * (probePoint.x / -probePoint.z);
    const sy = wide.cy - wide.s * (probePoint.y / -probePoint.z);
    box.left = Math.min(box.left, sx);
    box.right = Math.max(box.right, sx);
    box.top = Math.min(box.top, sy);
    box.bottom = Math.max(box.bottom, sy);
    return box;
  }

  const emptyBox = () => ({ left: Infinity, right: -Infinity, top: Infinity, bottom: -Infinity });

  function clawBox(view, head) {
    const box = emptyBox();
    const { x, y, z } = head;
    // the prongs spread across both floor axes
    for (const [dx, dz] of [[-0.3, 0], [0.3, 0], [0, -0.3], [0, 0.3]]) {
      widePoint(view, x + dx, y + 0.12, z + dz, box);
      widePoint(view, x + dx, y - 0.4, z + dz, box);
    }
    return box;
  }

  // The prize being played for: the one nearest the claw, or the one that was tapped
  function targetPrize(prizesList, head, busyTurn) {
    const tapped = !busyTurn && prizesList.find((p) => p.spec.id === focusedPrizeId);
    if (tapped) return tapped;
    const from = busyTurn ? head : { x: 0.35, z: 0.2 };
    let best = null;
    let bestDist = Infinity;
    for (const p of prizesList) {
      const d = Math.hypot(p.body.position.x - from.x, p.body.position.z - from.z);
      if (d < bestDist) {
        best = p;
        bestDist = d;
      }
    }
    return best;
  }

  function screenBoxOfPrize(view, prize) {
    const entry = prize && prizeMeshes.get(prize.spec.id);
    if (!entry) return null;
    prizeBox.setFromObject(entry.root);
    for (const part of entry.parts) prizeBox.expandByObject(part.group);
    const box = emptyBox();
    const { min, max } = prizeBox;
    // a prize on its way down the chute only counts as far as the floor
    for (const x of [min.x, max.x]) {
      for (const y of [Math.max(min.y, -0.1), Math.max(max.y, 0)]) {
        for (const z of [min.z, max.z]) widePoint(view, x, y, z, box);
      }
    }
    return box;
  }

  function zoomTarget(head, prizesList, busyTurn, atLeast = 1, headroom = 0) {
    const view = activeView;
    // never less than the player's own zoom; the fit below keeps claw and prize on screen
    const wanted = Math.max(zoomWanted[view], atLeast);
    if (wanted <= 1 || deckInset <= 0 || !wideFrames[view]) return { z: 1, x: 0, y: 0 };
    const w = window.innerWidth;
    const visible = Math.max(window.innerHeight * 0.4, window.innerHeight - deckInset);
    const safe = safeRect ?? { left: 0, top: 0, right: w, bottom: visible };
    const cx = (safe.left + safe.right) / 2;
    const cy = (safe.top + safe.bottom) / 2;

    aimProbe(view);
    const prizeAt = screenBoxOfPrize(view, targetPrize(prizesList, head, busyTurn));
    // before a play the parked claw does not matter
    const claw = busyTurn || !prizeAt ? clawBox(view, head) : null;
    if (claw) claw.top -= headroom; // the camera trails a rising claw a little
    if (prizeAt) {
      // and a prize that swings as it is lifted
      prizeAt.left -= headroom / 3;
      prizeAt.right += headroom / 3;
    }
    const boxes = [claw, prizeAt].filter(Boolean);
    const box = {
      left: Math.min(...boxes.map((b) => b.left)),
      right: Math.max(...boxes.map((b) => b.right)),
      top: Math.min(...boxes.map((b) => b.top)),
      bottom: Math.max(...boxes.map((b) => b.bottom)),
    };
    const fit = Math.min(
      (safe.right - safe.left - 12) / (box.right - box.left),
      (safe.bottom - safe.top - 8) / (box.bottom - box.top)
    );
    const z = THREE.MathUtils.clamp(Math.min(wanted, fit), 1, MAX_ZOOM);

    // lean towards the claw, but never push either of the two off the safe area
    const lead = claw ?? box;
    const within = (value, lo, hi) => (lo > hi ? (lo + hi) / 2 : THREE.MathUtils.clamp(value, lo, hi));
    let fx = (box.left + box.right + lead.left + lead.right) / 4;
    let fy = (box.top + box.bottom + lead.top + lead.bottom) / 4;
    fx = within(fx, box.right - (safe.right - cx) / z, box.left + (cx - safe.left) / z);
    fy = within(fy, box.bottom - (safe.bottom - cy) / z, box.top + (cy - safe.top) / z);
    // nor wander off the machine; nothing moves at all at 1x
    const k = 1 - 1 / z;
    fx = THREE.MathUtils.clamp(fx, cx - cx * k, cx + (w - cx) * k);
    fy = THREE.MathUtils.clamp(fy, cy - (cy + safe.top) * k, cy + Math.max(0, visible - cy) * k);
    return { z, x: cx - z * fx, y: cy - z * fy };
  }

  function easeZoom(target, k) {
    const dz = target.z - zoomNow.z, dx = target.x - zoomNow.x, dy = target.y - zoomNow.y;
    if (Math.abs(dz) < 0.001 && Math.abs(dx) < 0.3 && Math.abs(dy) < 0.3) {
      if (!dz && !dx && !dy) return false;
      Object.assign(zoomNow, target);
      return true;
    }
    zoomNow.z += dz * k;
    zoomNow.x += dx * k;
    zoomNow.y += dy * k;
    return true;
  }

  // Highest screen row the claw reaches in the view on screen, with no zoom
  const getClawTopPx = () => (deckInset > 0 ? wideFrames[activeView]?.claw ?? NaN : NaN);

  // Where the claw and the target prize are on screen right now (used by the tests)
  function getScreenBoxes(physics) {
    const head = physics.getClawBodies().head.position;
    const prize = targetPrize(physics.getPrizes(), head, busy);
    if (deckInset <= 0 || !wideFrames[activeView]) return null;
    aimProbe(activeView);
    const onScreen = (b) => b && ({
      left: b.left * zoomNow.z + zoomNow.x,
      right: b.right * zoomNow.z + zoomNow.x,
      top: b.top * zoomNow.z + zoomNow.y,
      bottom: b.bottom * zoomNow.z + zoomNow.y,
    });
    return { claw: onScreen(clawBox(activeView, head)), prize: onScreen(screenBoxOfPrize(activeView, prize)) };
  }

  // ease the framing towards the wide frame of the view and the wanted zoom
  function easeFrame(zoom, k) {
    if (deckInset <= 0 || !wideFrames[activeView]) return;
    const wide = wideFrames[activeView];
    const moving = Math.abs(wide.s - frameNow.s) >= 0.05 || Math.abs(wide.cy - frameNow.cy) >= 0.05;
    if (moving) {
      frameNow.s += (wide.s - frameNow.s) * k;
      frameNow.cy += (wide.cy - frameNow.cy) * k;
    }
    const zoomed = easeZoom(zoom, k);
    if (moving || zoomed) applyFrame();
  }

  function applyResponsiveFov() {
    const w = window.innerWidth;
    const h = Math.max(1, window.innerHeight);
    if (deckInset > 0) {
      const visible = Math.max(h * 0.4, h - deckInset);
      wideFrames[CAMERA_VIEWS.FRONT] = solveFrame(CAMERA_VIEWS.FRONT, w, visible);
      wideFrames[CAMERA_VIEWS.SIDE] = solveFrame(CAMERA_VIEWS.SIDE, w, visible, wideFrames[CAMERA_VIEWS.FRONT].claw);
      fitTopper();
      Object.assign(frameNow, wideFrames[activeView]);
      Object.assign(zoomNow, { z: 1, x: 0, y: 0 });
      applyFrame();
    } else {
      const aspect = w / h;
      camera.aspect = aspect;
      // widen on portrait phones so the whole cabinet and claw stay in frame
      camera.fov = aspect < 0.85 ? THREE.MathUtils.clamp(42 + (0.85 - aspect) * 44, 42, 57) : 42;
      camera.clearViewOffset();
      camera.updateProjectionMatrix();
    }
  }

  applyResponsiveFov();
  const currentCamPos = cameraPresets[CAMERA_VIEWS.FRONT].pos.clone();
  const currentLookAt = cameraPresets[CAMERA_VIEWS.FRONT].lookAt.clone();
  camera.position.copy(currentCamPos);
  camera.lookAt(currentLookAt);

  // --- lights: bright flat arcade fill plus one shadow casting key ---------
  scene.add(new THREE.HemisphereLight('#fffaf2', '#a79c94', 1.15));
  const key = new THREE.DirectionalLight('#fff6ea', 1.55);
  key.position.set(0.7, 3.4, 1.9);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  Object.assign(key.shadow.camera, { near: 0.6, far: 7, left: -1.45, right: 1.45, top: 1.7, bottom: -1.5 });
  key.shadow.bias = -0.0006;
  key.shadow.normalBias = 0.02;
  scene.add(key);
  const ledLights = [-0.82, 0.82].map((x) => {
    const light = new THREE.PointLight(WARM_WHITE, 0.55, 4.6, 1.8);
    light.position.set(x, CABINET.height - 0.1, 0.3);
    scene.add(light);
    return light;
  });

  const hall = createHall(scene);
  const mats = createMaterials();
  const cabinet = createCabinet(scene, mats);
  const claw = createClaw(scene, mats);
  const balls = createBallBed(cabinet.group, { sparse: smallScreen });
  const { chute } = CABINET;
  const railY = CABINET.gantry.railY;

  // drop-target ring under the claw
  const markerMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.6, depthWrite: false, depthTest: false });
  const marker = new THREE.Group();
  let aimMarkerOn = false; // off unless the player turns it on in the menu
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.085, 0.108, 28), markerMat);
  const dot = new THREE.Mesh(new THREE.CircleGeometry(0.022, 14), markerMat);
  marker.add(ring, dot);
  marker.children.forEach((m) => {
    m.rotation.x = -Math.PI / 2;
    m.renderOrder = 2;
  });
  marker.position.set(CABINET.gantry.homeX, 0.11, CABINET.gantry.startZ);
  scene.add(marker);
  // where the hint says to put the claw: seen through the plush, with a beam to line up against
  const hintMat = new THREE.MeshBasicMaterial({ color: '#ff3d8b', transparent: true, opacity: 0.9, depthWrite: false, depthTest: false });
  const beamMat = hintMat.clone();
  beamMat.opacity = 0.45;
  const hintMark = new THREE.Group();
  const hintRing = new THREE.Mesh(new THREE.RingGeometry(0.115, 0.15, 32), hintMat);
  hintRing.rotation.x = -Math.PI / 2;
  const hintBeam = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 1, 8), beamMat);
  hintBeam.position.y = 0.5;
  hintMark.add(hintRing, hintBeam);
  hintMark.children.forEach((m) => (m.renderOrder = 3));
  hintMark.visible = false;
  scene.add(hintMark);
  function setHint(point) {
    hintMark.visible = Boolean(point);
    if (point) hintMark.position.set(point.x, 0.11, point.z);
  }
  // plumb line, only drawn in the side inset
  const plumb = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 1, 6), markerMat);
  plumb.visible = false;
  scene.add(plumb);

  // confetti for wins
  const confettiGeo = new THREE.PlaneGeometry(0.065, 0.04);
  const confettiMats = [0, 1, 2].map(() => new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
  const confettiPool = [];
  // the last 32 only fly for Super and Ultra Rare wins
  for (let i = 0; i < 84; i++) {
    const mesh = new THREE.Mesh(confettiGeo, confettiMats[i % 3]);
    mesh.visible = false;
    scene.add(mesh);
    confettiPool.push({ mesh, vel: new THREE.Vector3(), rot: new THREE.Vector3(), life: 0 });
  }

  // --- rarity trim on the marquee: stars one side, the word the other, metal for the rarer ---
  const TRIM_METAL = [null, '#e3e7ee', '#f0c75e', '#f0c75e'];
  const calm = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const trimPlane = (texture) => {
    const faces = [
      [CABINET.width + 0.04, 0.36, 0, CABINET.halfD + 0.148, 0],
      ...[1, -1].map((s) => [CABINET.depth + 0.04, 0.36 * ((CABINET.depth + 0.04) / (CABINET.width + 0.04)), s * (CABINET.halfW + 0.158), 0, s * Math.PI / 2]),
    ];
    const material = new THREE.MeshBasicMaterial({ map: texture, transparent: true, toneMapped: false, depthWrite: false });
    for (const [w, h, x, z, ry] of faces) {
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), material);
      mesh.position.set(x, CABINET.height + 0.3, z);
      mesh.rotation.y = ry;
      mesh.visible = false;
      scene.add(mesh);
      (material.userData.meshes ??= []).push(mesh);
    }
    return material;
  };
  const showTrim = (material, on) => material.userData.meshes.forEach((m) => { m.visible = on; });
  const trim = trimPlane(null);
  // a soft light that runs along the gold on the top machine
  const shimmerMap = canvasTexture(256, 32, (c, w, h) => {
    const g = c.createLinearGradient(w * 0.35, 0, w * 0.65, h);
    g.addColorStop(0, 'rgba(255,255,255,0)');
    g.addColorStop(0.5, 'rgba(255,250,225,0.55)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
  });
  shimmerMap.wrapS = THREE.RepeatWrapping;
  const shimmer = trimPlane(shimmerMap);
  let trimStars = 0;

  function starPath(c, x, y, r) {
    c.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
      const d = i % 2 ? r * 0.48 : r;
      c.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d);
    }
    c.closePath();
  }

  function trimTexture({ rarity, stars }) {
    return canvasTexture(1024, 150, (c, w, h) => {
      const metal = TRIM_METAL[stars - 1];
      if (metal) {
        c.strokeStyle = metal;
        c.lineWidth = 10;
        c.strokeRect(5, 5, w - 10, h - 20);
        if (stars > 2) {
          c.lineWidth = 3;
          c.strokeRect(21, 19, w - 42, h - 48);
        }
      }
      c.fillStyle = c.strokeStyle = '#fffaf0';
      c.lineWidth = 3;
      c.lineJoin = 'round';
      for (let i = 0; i < 4; i++) {
        starPath(c, 52 + i * 40, 68, 20);
        if (i < stars) c.fill();
        else c.stroke();
      }
      const words = rarity.toUpperCase().split(' ');
      c.font = `900 ${words.length > 1 ? 34 : 36}px system-ui, sans-serif`;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      words.forEach((word, i) => c.fillText(word, w - 112, 68 + (i - (words.length - 1) / 2) * 36, 156));
    });
  }

  function setTrim(rank) {
    trimStars = rank?.stars ?? 0;
    trim.map?.dispose();
    trim.map = rank ? trimTexture(rank) : null;
    trim.needsUpdate = true;
    showTrim(trim, Boolean(rank));
    showTrim(shimmer, trimStars === 4 && !calm);
  }

  const accentColor = new THREE.Color();
  const warm = new THREE.Color(WARM_WHITE);

  // --- prizes -------------------------------------------------------------
  const prizeLayer = new THREE.Group();
  scene.add(prizeLayer);
  const prizeMeshes = new Map();

  // coarser skin where several plush share the screen, or the screen is small
  const skinCell = (featured) => (featured && !smallScreen ? 0.082 : 0.095);

  function prizeOptions(featured) {
    // shell fur is for the star of the machine; the mixed pile gets little or none
    const fur = featured ? (smallScreen ? 4 : 6) : smallScreen ? 0 : 2;
    return { fur, squash: true, cell: skinCell(featured) };
  }

  // Mesh the other machines' plush while the player is idle, so switching does not hitch.
  let busy = false;
  const idle = window.requestIdleCallback
    ? (fn) => window.requestIdleCallback(fn, { timeout: 4000 })
    : (fn) => setTimeout(fn, 200);
  const jobs = [];

  function runJob() {
    if (!busy) jobs.shift()?.();
    if (jobs.length) setTimeout(() => idle(runJob), busy ? 1500 : 60);
  }

  function queuePrebuild() {
    const seen = new Set();
    for (const m of MACHINES) {
      const featured = Boolean(m.featuredPrizeId);
      for (const spec of m.catalog) {
        const key = `${spec.id}|${featured}`;
        if (!isPlush(spec) || seen.has(key)) continue;
        seen.add(key);
        jobs.push(...prebuildSteps(spec, skinCell(featured)));
      }
    }
    setTimeout(() => idle(runJob), 1200);
  }

  function removePrize(id) {
    const entry = prizeMeshes.get(id);
    if (!entry) return;
    prizeLayer.remove(entry.root, ...entry.parts.map((p) => p.group));
    for (const g of [entry.root, ...entry.parts.map((p) => p.group)]) {
      g.traverse((o) => o.isInstancedMesh && o.dispose());
    }
    prizeMeshes.delete(id);
  }

  const restPos = new THREE.Vector3();

  function syncPrizeMeshes(prizes) {
    const activeIds = new Set(prizes.map((p) => p.spec.id));
    for (const id of [...prizeMeshes.keys()]) if (!activeIds.has(id)) removePrize(id);
    const featured = prizes.filter((p) => isPlush(p.spec)).length <= 1;
    for (const p of prizes) {
      let entry = prizeMeshes.get(p.spec.id);
      if (!entry) {
        entry = buildPrize(p.spec, prizeOptions(featured));
        for (const g of [entry.root, ...entry.parts.map((part) => part.group)]) {
          g.userData.prizeId = p.spec.id;
          prizeLayer.add(g);
        }
        prizeMeshes.set(p.spec.id, entry);
      }
      const { position: pos, quaternion: q } = p.body;
      entry.root.position.set(pos.x, pos.y, pos.z);
      entry.root.quaternion.set(q.x, q.y, q.z, q.w);
      for (const part of entry.parts) {
        const live = p.parts?.find((x) => x.key === part.key)?.body;
        if (live) {
          part.group.position.set(live.position.x, live.position.y, live.position.z);
          part.group.quaternion.set(live.quaternion.x, live.quaternion.y, live.quaternion.z, live.quaternion.w);
        } else {
          restPos.copy(part.rest).applyQuaternion(entry.root.quaternion);
          part.group.position.copy(entry.root.position).add(restPos);
          part.group.quaternion.copy(entry.root.quaternion);
        }
      }
    }
  }

  // spheres that press into the ball bed, as flat [x, y, z, r]
  const press = [];
  const pv = new THREE.Vector3();
  const pq = new THREE.Quaternion();

  function pushSphere(body, x, y, z, r) {
    pv.set(x, y, z).applyQuaternion(pq.set(body.quaternion.x, body.quaternion.y, body.quaternion.z, body.quaternion.w));
    press.push(pv.x + body.position.x, pv.y + body.position.y, pv.z + body.position.z, r);
  }

  const shapes = new WeakMap();
  const shapeOf = (spec) => {
    if (!shapes.has(spec)) shapes.set(spec, getPlushShape(spec));
    return shapes.get(spec);
  };

  function updateBalls(dt, prizes) {
    press.length = 0;
    for (const p of prizes) {
      const shape = shapeOf(p.spec);
      const r = p.spec.radius || 0.15;
      if (shape) {
        const [cx, cy, cz] = shape.com;
        for (const s of [...shape.core, ...shape.support]) pushSphere(p.body, s.p[0] - cx, s.p[1] - cy, s.p[2] - cz, s.r);
        for (const part of shape.parts) {
          const live = p.parts?.find((x) => x.key === part.key)?.body;
          for (const s of part.spheres) {
            if (live) pushSphere(live, s.p[0], s.p[1], s.p[2], s.r);
            else pushSphere(p.body, part.pivot[0] - cx + s.p[0], part.pivot[1] - cy + s.p[1], part.pivot[2] - cz + s.p[2], s.r);
          }
        }
      } else if (p.spec.type === 'box') {
        const [w, h, d] = p.spec.dims;
        for (const s of [-1, 0, 1]) pushSphere(p.body, (s * w) / 3, 0, 0, Math.min(h, d) * 0.52);
      } else {
        pushSphere(p.body, 0, 0, 0, r);
        if (p.spec.type === 'golden') pushSphere(p.body, 0, r * 1.05, 0, r * 0.76);
      }
    }
    for (const tip of clawTips.value) if (tip.y > -5) press.push(tip.x, tip.y, tip.z, 0.25 * CLAW_GEOM.headRadius);
    balls.update(press, dt);
  }

  // --- theming ------------------------------------------------------------
  function setMachine(machine, rank = null) {
    if (!machine) return;
    setTrim(rank);
    for (const id of [...prizeMeshes.keys()]) removePrize(id);
    releasePrizeGpu();
    accentColor.set(machine.theme.accent);
    cabinet.setTheme(machine);
    topperAccent = machine.theme.accent;
    fitTopper();
    balls.setColors(machine.theme.ballColors);
    markerMat.color.copy(accentColor);
    confettiMats[0].color.copy(accentColor);
    confettiMats[1].color.copy(accentColor).lerp(new THREE.Color('#ffffff'), 0.55);
    confettiMats[2].color.set('#fff6e4');
  }
  setMachine(getMachine(DEFAULT_MACHINE_ID));
  queuePrebuild();

  // --- celebration ----------------------------------------------------------
  let celebrationTimer = 0;
  let elapsed = 0;

  function triggerWinCelebration(duration = 4.2, stars = 1) {
    celebrationTimer = duration;
    for (const c of confettiPool.slice(0, stars >= 3 ? confettiPool.length : 52)) {
      c.mesh.visible = true;
      c.mesh.position.set(chute.centerX + (Math.random() - 0.5) * 0.45, 0.15 + Math.random() * 0.2, chute.centerZ + (Math.random() - 0.5) * 0.45);
      c.vel.set((Math.random() - 0.5) * 2.4, 2.6 + Math.random() * 2.1, (Math.random() - 0.5) * 2.2);
      c.rot.set((Math.random() - 0.5) * 12, (Math.random() - 0.5) * 12, (Math.random() - 0.5) * 12);
      c.life = 2.6 + Math.random() * 1.1;
    }
  }

  function updateEffects(dt) {
    if (trimStars === 4) shimmerMap.offset.x = 1 - ((elapsed * 0.22) % 1);
    for (const c of confettiPool) {
      if (c.life <= 0) continue;
      c.life -= dt;
      if (c.life <= 0) {
        c.mesh.visible = false;
        continue;
      }
      c.vel.y -= 5.2 * dt;
      c.mesh.position.addScaledVector(c.vel, dt);
      c.mesh.rotation.x += c.rot.x * dt;
      c.mesh.rotation.y += c.rot.y * dt;
      c.mesh.rotation.z += c.rot.z * dt;
    }
    celebrationTimer = Math.max(0, celebrationTimer - dt);
    const party = celebrationTimer > 0;
    const flash = party && Math.sin(elapsed * 14) > 0;
    // warm white at rest; a win flashes the machine accent
    for (const light of ledLights) {
      light.color.copy(flash ? accentColor : warm);
      light.intensity = party ? 1.5 : 0.55;
    }
    mats.led.emissive.copy(flash ? accentColor : warm);
    cabinet.sensorMat.emissive.copy(party ? accentColor : warm);
    cabinet.sensor.visible = party;
    cabinet.bulbMats.forEach((m, i) => {
      const on = party ? (Math.sin(elapsed * 14 + i * Math.PI) > 0 ? 1 : 0) : 0.5 + 0.5 * Math.sin(elapsed * 3 + i * Math.PI);
      m.emissive.copy(party && on ? accentColor : warm);
      m.emissiveIntensity = 0.25 + on * 0.9;
    });
  }

  function setCameraView(view) {
    if (cameraPresets[view]) activeView = view;
  }

  function setButtonVisualState({ btn1Pressed, btn2Pressed, btn1Enabled, btn2Enabled }) {
    [[btn1Pressed, btn1Enabled], [btn2Pressed, btn2Enabled]].forEach(([pressed, enabled], i) => {
      const cap = cabinet.buttons[i];
      cap.position.y = pressed ? 0.106 : 0.122;
      cap.material.emissiveIntensity = pressed ? 0.9 : enabled ? 0.35 : 0.04;
    });
  }

  const desiredCamPos = new THREE.Vector3();
  const desiredLookAt = new THREE.Vector3();

  // plushie fall tracking
  let trackedPrizeId = null;
  let trackedPrizeDropped = false;
  let postDropHoldTimer = 0;
  let trackedDropTotalTimer = 0;
  let lastMachineState = STATES.IDLE;

  const raycaster = new THREE.Raycaster();
  const pointerNdc = new THREE.Vector2();

  function clearTracking() {
    focusedPrizeId = null;
    trackedPrizeId = null;
    trackedPrizeDropped = false;
    postDropHoldTimer = 0;
    trackedDropTotalTimer = 0;
  }

  function pickPrizeAtClientPoint(clientX, clientY, physics) {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointerNdc, camera);

    const targets = [];
    for (const entry of prizeMeshes.values()) targets.push(entry.root, ...entry.parts.map((p) => p.group));
    const hits = raycaster.intersectObjects(targets, true);
    if (hits.length > 0) {
      let obj = hits[0].object;
      while (obj && !obj.userData?.prizeId) obj = obj.parent;
      if (obj?.userData?.prizeId) {
        setZoom(Math.max(getZoomLevel(), ZOOM_STEP * ZOOM_STEP));
        focusedPrizeId = obj.userData.prizeId;
        return physics.getPrizes().find((p) => p.spec.id === focusedPrizeId)?.spec ?? null;
      }
    }
    // tapping empty space zooms back out
    resetZoom();
    return null;
  }

  // The unit is rigid: carriage, rod and head always share one vertical line.
  function syncRig(headPos, headQuat, prongPoses, yaws) {
    const { x: gx, z: gz } = headPos;
    cabinet.bridge.position.z = gz;
    cabinet.carriage.position.set(gx, railY - 0.02, gz);
    claw.sync(gx, gz, headPos, headQuat, prongPoses, yaws, clawTips.value);
    marker.visible = aimMarkerOn && !(headPos.x < chute.maxX && headPos.z > chute.minZ);
    marker.position.set(headPos.x, 0.11, headPos.z);
    const top = Math.max(0.12, headPos.y - 2 * CLAW_GEOM.headHeight);
    plumb.scale.y = top - 0.1;
    plumb.position.set(headPos.x, (top + 0.1) / 2, headPos.z);
  }

  function render() {
    hall.neighbours.visible = camera.position.x < 1.5;
    renderer.render(scene, camera);
    renderInset();
  }

  // --- monitor: a live picture of the other view ------------------------------
  let insetRect = null;
  const insetCamera = new THREE.PerspectiveCamera(30, 1, 0.1, 30);
  const insetSize = new THREE.Vector2();

  // Ring under the claw centre, and its plumb line in the side monitor
  function setAimMarker(on) {
    aimMarkerOn = Boolean(on);
  }

  function setInsetRect(rect) {
    insetRect = rect && rect.width > 4 && rect.height > 4 ? { left: rect.left, top: rect.top, width: rect.width, height: rect.height } : null;
  }

  function renderInset() {
    if (!insetRect) return;
    const bounds = canvas.getBoundingClientRect();
    renderer.getSize(insetSize);
    const { width, height } = insetRect;
    const x = insetRect.left - bounds.left;
    const y = insetSize.y - (insetRect.top - bounds.top) - height;
    const aspect = width / height;
    const side = activeView === CAMERA_VIEWS.FRONT;
    // frame the playfield across and the claw travel height
    const lowest = -0.1, highest = railY + 0.1;
    const mid = (lowest + highest) / 2;
    const halfH = (highest - lowest) / 2;
    const across = side ? CABINET.halfD + 0.14 : CABINET.halfW + 0.14;
    const near = side ? 0.7 : 0.6;
    const dist = 5.4;
    insetCamera.aspect = aspect;
    insetCamera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.max(halfH, across / aspect) / (dist - near)));
    insetCamera.position.set(side ? dist : 0, mid + 0.45, side ? 0 : dist);
    insetCamera.lookAt(0, mid, 0);
    insetCamera.updateProjectionMatrix();

    hall.neighbours.visible = false;
    cabinet.rightGlass.visible = !side;
    plumb.visible = marker.visible;
    renderer.setViewport(x, y, width, height);
    renderer.setScissor(x, y, width, height);
    renderer.setScissorTest(true);
    renderer.shadowMap.autoUpdate = false;
    renderer.render(scene, insetCamera);
    renderer.shadowMap.autoUpdate = true;
    renderer.setScissorTest(false);
    renderer.setViewport(0, 0, insetSize.x, insetSize.y);
    cabinet.rightGlass.visible = true;
    plumb.visible = false;
  }

  function setDeckInset(px) {
    const next = Math.max(0, Number(px) || 0);
    if (next === deckInset) return;
    const jump = next > 0 !== deckInset > 0;
    deckInset = next;
    if (jump) {
      // no camera swoop when the deck first appears
      const preset = presetFor(activeView);
      currentCamPos.copy(preset.pos);
      currentLookAt.copy(preset.lookAt);
      camera.position.copy(currentCamPos);
      camera.lookAt(currentLookAt);
    }
    // the 2D deck carries the buttons, credit and time
    cabinet.consoleDeck.visible = next <= 0;
    applyResponsiveFov();
  }

  function setCabinetDisplay({ yen = null, timeLeft = null } = {}) {
    cabinet.readout.draw(yen, timeLeft);
  }

  function update(dt, physics, machineState = STATES.IDLE) {
    elapsed += dt;

    const { head, prongs: prongBodies, prongYaws } = physics.getClawBodies();
    const prizesList = physics.getPrizes();

    busy = machineState !== STATES.IDLE;

    // state changes drive grab tracking and reset the pre-play inspect
    if (machineState !== lastMachineState) {
      if (machineState === STATES.MOVING_X) {
        focusedPrizeId = null;
        trackedPrizeId = null;
        trackedPrizeDropped = false;
        postDropHoldTimer = 0;
      } else if (machineState === STATES.GRABBING) {
        // follow the prize nearest the claw tips, even if it falls
        const tipX = head.position.x;
        const tipY = head.position.y - 0.28;
        const tipZ = head.position.z;
        let bestId = null;
        let bestDist = 0.56;
        for (const p of prizesList) {
          const d = Math.hypot(
            p.body.position.x - tipX,
            p.body.position.y - tipY,
            p.body.position.z - tipZ
          );
          if (d < bestDist) {
            bestDist = d;
            bestId = p.spec.id;
          }
        }
        trackedPrizeId = bestId;
        trackedPrizeDropped = false;
        postDropHoldTimer = 0;
      } else if (machineState === STATES.IDLE && !trackedPrizeDropped) {
        trackedPrizeId = null;
      }
      lastMachineState = machineState;
    }

    // did the grabbed prize slip out on the way?
    const trackedPrize = trackedPrizeId
      ? prizesList.find((p) => p.spec.id === trackedPrizeId) ?? null
      : null;

    if (
      trackedPrize &&
      (machineState === STATES.LIFTING || machineState === STATES.RETURNING || machineState === STATES.RELEASING)
    ) {
      const tipX = head.position.x;
      const tipY = head.position.y - 0.30;
      const tipZ = head.position.z;
      const distFromTips = Math.hypot(
        trackedPrize.body.position.x - tipX,
        trackedPrize.body.position.y - tipY,
        trackedPrize.body.position.z - tipZ
      );
      const fellBelowClaw = trackedPrize.body.position.y < tipY - 0.34 && trackedPrize.body.velocity.y < -0.22;
      if (!trackedPrizeDropped && (distFromTips > 0.56 || fellBelowClaw || machineState === STATES.RELEASING)) {
        trackedPrizeDropped = true;
        postDropHoldTimer = 1.45;
        trackedDropTotalTimer = 0;
      }
    }

    if (trackedPrizeDropped) {
      trackedDropTotalTimer += dt;
      // hard cap so a jittering prize cannot hold the camera
      if (!trackedPrize || trackedDropTotalTimer >= 3.0) {
        trackedPrizeDropped = false;
        trackedPrizeId = null;
        postDropHoldTimer = 0;
        trackedDropTotalTimer = 0;
      } else {
        const speed = Math.hypot(
          trackedPrize.body.velocity.x,
          trackedPrize.body.velocity.y,
          trackedPrize.body.velocity.z
        );
        if (speed < 0.18) {
          postDropHoldTimer = Math.max(0, postDropHoldTimer - dt);
        } else {
          postDropHoldTimer = Math.max(postDropHoldTimer, 0.9);
        }
        if (postDropHoldTimer <= 0 && machineState === STATES.IDLE) {
          trackedPrizeDropped = false;
          trackedPrizeId = null;
          trackedDropTotalTimer = 0;
        }
      }
    }

    // Determine locked Front/Side camera framing:
    // 1) Falling/tumbled plushie tracking (STAY ON PLUSHIE if it falls off!)
    // 2) Active grab/lift/return close-up tracking
    const isActionPhase =
      machineState === STATES.GRABBING ||
      machineState === STATES.LIFTING ||
      machineState === STATES.RETURNING;

    let camSpeed = 7.2;
    let close = false;

    const framed = deckInset > 0;

    if (!framed && trackedPrizeDropped && trackedPrize) {
      // stay on the falling prize
      const px = THREE.MathUtils.clamp(trackedPrize.body.position.x, -0.95, 0.95);
      const py = THREE.MathUtils.clamp(trackedPrize.body.position.y, 0.18, 1.30);
      const pz = THREE.MathUtils.clamp(trackedPrize.body.position.z, -0.72, 0.72);
      desiredLookAt.set(px, py, pz);
      if (activeView === CAMERA_VIEWS.SIDE) {
        desiredCamPos.set(px + 2.65, py + 0.56, pz * 0.72);
      } else {
        desiredCamPos.set(px * 0.72, py + 0.58, pz + 2.55);
      }
      camSpeed = 5.4;
      close = true;
    } else if (!framed && isActionPhase) {
      // close-up on claw tips and grabbed prize
      const fx = trackedPrize
        ? THREE.MathUtils.clamp((head.position.x + trackedPrize.body.position.x) * 0.5, -0.90, 0.90)
        : THREE.MathUtils.clamp(head.position.x, -0.90, 0.90);
      const fy = trackedPrize
        ? THREE.MathUtils.clamp((head.position.y - 0.18 + trackedPrize.body.position.y) * 0.5, 0.28, 1.38)
        : THREE.MathUtils.clamp(head.position.y - 0.18, 0.28, 1.38);
      const fz = trackedPrize
        ? THREE.MathUtils.clamp((head.position.z + trackedPrize.body.position.z) * 0.5, -0.68, 0.68)
        : THREE.MathUtils.clamp(head.position.z, -0.68, 0.68);
      desiredLookAt.set(fx, fy, fz);
      if (activeView === CAMERA_VIEWS.SIDE) {
        desiredCamPos.set(fx + 2.75, fy + 0.44, fz * 0.72);
      } else {
        desiredCamPos.set(fx * 0.74, fy + 0.48, fz + 2.60);
      }
      camSpeed = 5.5;
      close = true;
    } else {
      const targetPreset = presetFor(activeView);
      desiredCamPos.copy(targetPreset.pos);
      desiredLookAt.copy(targetPreset.lookAt);
    }

    const camLerp = 1 - Math.exp(-camSpeed * dt);
    currentCamPos.lerp(desiredCamPos, camLerp);
    currentLookAt.lerp(desiredLookAt, camLerp);
    camera.position.copy(currentCamPos);
    camera.lookAt(currentLookAt);
    syncRig(head.position, head.quaternion, prongBodies, prongYaws);
    syncPrizeMeshes(prizesList);
    // the zoom follows gently; the player's own changes settle a little faster
    const closeUp = machineState === STATES.DROPPING || machineState === STATES.GRABBING || machineState === STATES.LIFTING;
    const headroom = machineState === STATES.LIFTING ? 24 : 0;
    const target = zoomTarget(head.position, prizesList, busy, closeUp ? AUTO_CLOSE_UP : 1, headroom);
    // move in gently, but follow a rising claw at full speed so it stays on screen
    const gentle = closeUp && target.z > zoomNow.z + 0.05;
    easeFrame(target, 1 - Math.exp(-(gentle ? 2.6 : 5.5) * dt));
    balls.setFine(close || zoomNow.z > 1.3);
    updateBalls(dt, prizesList);
    updateEffects(dt);
    updateShowcases(dt);
    render();
  }

  // --- prize turntable on the win screen ----------------------------------
  const showcaseState = {
    active: false,
    renderer: null,
    scene: null,
    camera: null,
    prizeGroup: null,
    canvas: null,
  };

  function mountPrizeShowcase(prizeSpec, hostElement) {
    if (!prizeSpec || !hostElement) return false;
    try {
      if (!showcaseState.renderer) {
        const scCanvas = document.createElement('canvas');
        scCanvas.width = 180;
        scCanvas.height = 180;
        scCanvas.className = 'win-3d-canvas';

        const scRenderer = new THREE.WebGLRenderer({
          canvas: scCanvas,
          alpha: true,
          antialias: true,
        });
        scRenderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        scRenderer.setSize(180, 180, false);
        scRenderer.toneMapping = THREE.NeutralToneMapping;

        const scScene = new THREE.Scene();
        const scCam = new THREE.PerspectiveCamera(34, 1, 0.1, 10);
        scCam.position.set(0, 0.22, 1.12);
        scCam.lookAt(0, 0.04, 0);

        scScene.add(new THREE.HemisphereLight('#fffaf2', '#8a807c', 1.3));
        const key = new THREE.DirectionalLight('#fff6ea', 1.6);
        key.position.set(1.2, 2.2, 1.8);
        scScene.add(key);
        const rim = new THREE.DirectionalLight('#ffe6c8', 0.7);
        rim.position.set(-1.4, 0.8, -1.2);
        scScene.add(rim);

        showcaseState.renderer = scRenderer;
        showcaseState.scene = scScene;
        showcaseState.camera = scCam;
        showcaseState.canvas = scCanvas;
      }

      if (showcaseState.prizeGroup) {
        showcaseState.scene.remove(showcaseState.prizeGroup);
        showcaseState.prizeGroup = null;
      }

      const prizeGroup = new THREE.Group();
      const mesh = buildPrizeMesh(prizeSpec, { fur: 6, cell: skinCell(true) });
      const box = new THREE.Box3().setFromObject(mesh);
      const center = box.getCenter(new THREE.Vector3());
      const size = box.getSize(new THREE.Vector3());
      const maxDim = Math.max(size.x, size.y, size.z, 0.25);
      const scale = 0.52 / maxDim;
      mesh.position.sub(center);
      const innerPivot = new THREE.Group();
      innerPivot.add(mesh);
      innerPivot.scale.setScalar(scale);
      // the long bolster's face is at one end: turn it to the player
      if (prizeSpec.shapeVariant === 'pillow') innerPivot.rotation.y = -0.87;
      // sit a little high: the banner text overlaps the bottom edge of the canvas
      innerPivot.position.y = 0.075;
      prizeGroup.add(innerPivot);
      showcaseState.scene.add(prizeGroup);

      hostElement.replaceChildren(showcaseState.canvas);
      showcaseState.prizeGroup = prizeGroup;
      showcaseState.active = true;
      showcaseState.renderer.render(showcaseState.scene, showcaseState.camera);
      return true;
    } catch {
      return false;
    }
  }

  function unmountPrizeShowcase() {
    showcaseState.active = false;
    if (showcaseState.scene && showcaseState.prizeGroup) {
      showcaseState.scene.remove(showcaseState.prizeGroup);
      showcaseState.prizeGroup = null;
    }
  }

  // --- trophy shelf: group photo or one prize up close ----------------------
  const shelfState = {
    active: false,
    mode: 'group',
    renderer: null,
    scene: null,
    camera: null,
    canvas: null,
    groupRoot: null,
    focusGroup: null,
  };

  // unwon prizes: flat shapes in a pale wash of the prize's own colour
  const silhouettes = new Map();

  function makeSilhouettePrizeMesh(spec) {
    let mat = silhouettes.get(spec.id);
    if (!mat) {
      const color = new THREE.Color(spec.color || '#c9b8a8').lerp(new THREE.Color('#c4b6a4'), 0.72);
      mat = new THREE.MeshBasicMaterial({ color, toneMapped: false });
      silhouettes.set(spec.id, mat);
    }
    // the flat shape only needs the coarse display copy, which is prebuilt
    const mesh = isPlush(spec) ? new THREE.Group().add(new THREE.Mesh(displayPlush(spec).geometry)) : buildPrizeMesh(spec);
    mesh.traverse((child) => {
      if (child.isMesh) child.material = mat;
    });
    return mesh;
  }

  let woodTex = null;

  function shelfUnit() {
    woodTex ??= canvasTexture(256, 64, (c, w, h) => {
      c.fillStyle = '#dcc19a';
      c.fillRect(0, 0, w, h);
      for (let i = 0; i < 26; i++) {
        const y = (i * 37) % h;
        c.strokeStyle = i % 3 ? 'rgba(150,112,70,0.22)' : 'rgba(255,240,214,0.35)';
        c.lineWidth = 1 + (i % 3);
        c.beginPath();
        c.moveTo(0, y);
        c.bezierCurveTo(w * 0.3, y + ((i % 5) - 2) * 2, w * 0.7, y - ((i % 4) - 1) * 2, w, y);
        c.stroke();
      }
    });
    const group = new THREE.Group();
    const wood = new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.6 });
    const shell = new THREE.MeshStandardMaterial({ color: '#efebe3', roughness: 0.4 });
    const wall = new THREE.MeshBasicMaterial({ color: '#ece4d6', toneMapped: false });
    const add = (mat, w, h, d, x, y, z) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      m.position.set(x, y, z);
      m.userData.owned = true;
      group.add(m);
    };
    add(wall, 6, 3, 0.02, 0, 0.2, -0.66);
    for (const [y, z] of [[-0.24, 0.25], [0.15, -0.3]]) {
      add(wood, 2.72, 0.055, 0.58, 0, y, z);
      add(shell, 2.72, 0.02, 0.016, 0, y + 0.02, z + 0.295);
    }
    for (const x of [-1.4, 1.4]) add(shell, 0.09, 1.5, 0.12, x, 0.2, -0.3);
    return group;
  }

  function mountShelfShowcase(trophyShelf, hostElement, focusPrizeId = null) {
    if (!Array.isArray(trophyShelf) || !hostElement) return false;
    try {
      if (!shelfState.renderer) {
        const shCanvas = document.createElement('canvas');
        shCanvas.width = 780;
        shCanvas.height = 275;
        shCanvas.className = 'shelf-3d-canvas';

        const shRenderer = new THREE.WebGLRenderer({
          canvas: shCanvas,
          alpha: true,
          antialias: true,
        });
        shRenderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        shRenderer.setSize(780, 275, false);
        shRenderer.toneMapping = THREE.NeutralToneMapping;
        shRenderer.toneMappingExposure = 1.0;

        const shScene = new THREE.Scene();
        shScene.environment = scene.environment;

        const shCam = new THREE.PerspectiveCamera(26, 780 / 275, 0.1, 20);
        shScene.add(new THREE.HemisphereLight('#fffaf2', '#8a807c', 1.3));
        const key = new THREE.DirectionalLight('#fff6ea', 1.7);
        key.position.set(1.6, 3.0, 2.8);
        shScene.add(key);
        const rim = new THREE.DirectionalLight('#dfe6ee', 0.7);
        rim.position.set(-2.0, 1.4, -1.6);
        shScene.add(rim);

        shelfState.renderer = shRenderer;
        shelfState.scene = shScene;
        shelfState.camera = shCam;
        shelfState.canvas = shCanvas;
      }

      unmountShelfShowcase();

      const focusItem = focusPrizeId
        ? trophyShelf.find((item) => item.id === focusPrizeId && (item.won || (item.count ?? 0) > 0))
        : null;

      if (focusItem) {
        // close-up turntable of one won prize
        shelfState.mode = 'single';
        shelfState.camera.fov = 30;
        shelfState.camera.position.set(0, 0.14, 1.34);
        shelfState.camera.lookAt(0, -0.04, 0);
        shelfState.camera.updateProjectionMatrix();

        const focusGroup = new THREE.Group();
        const mesh = buildPrizeMesh(focusItem, { fur: 7, cell: skinCell(true) });
        const box = new THREE.Box3().setFromObject(mesh);
        const center = box.getCenter(new THREE.Vector3());
        const size = box.getSize(new THREE.Vector3());
        const maxDim = Math.max(size.x, size.y, size.z, 0.25);
        // fit tall and wide prizes without clipping
        const scale = Math.min(0.46 / Math.max(size.y, 0.25), 0.72 / maxDim);
        mesh.position.sub(center);
        const inner = new THREE.Group();
        inner.add(mesh);
        inner.scale.setScalar(scale);
        inner.position.y = 0.04;
        focusGroup.add(inner);

        // pedestal
        const disc = new THREE.Mesh(
          new THREE.CylinderGeometry(0.32, 0.36, 0.045, 32),
          new THREE.MeshStandardMaterial({ color: '#efebe3', roughness: 0.4 })
        );
        disc.position.y = -0.23;
        disc.userData.owned = true;
        focusGroup.add(disc);
        const discRing = new THREE.Mesh(
          new THREE.TorusGeometry(0.33, 0.009, 8, 36),
          new THREE.MeshBasicMaterial({ color: focusItem.rarity === 'Ultra Rare' ? '#d9a441' : '#c9ab82' })
        );
        discRing.rotation.x = Math.PI / 2;
        discRing.position.y = -0.208;
        discRing.userData.owned = true;
        focusGroup.add(discRing);

        shelfState.scene.add(focusGroup);
        shelfState.focusGroup = focusGroup;
      } else {
        // group photo of the whole shelf
        shelfState.mode = 'group';
        shelfState.camera.fov = 26;
        shelfState.camera.position.set(0, 0.55, 2.82);
        shelfState.camera.lookAt(0, 0.17, 0);
        shelfState.camera.updateProjectionMatrix();

        // two tiers
        const groupRoot = shelfUnit();

        // five in front, five behind
        const halfCount = Math.ceil(trophyShelf.length / 2);
        trophyShelf.forEach((item, idx) => {
          const isBack = idx >= halfCount;
          const rowIdx = isBack ? idx - halfCount : idx;
          const rowTotal = isBack ? trophyShelf.length - halfCount : halfCount;
          const spanX = 2.02;
          const x = rowTotal > 1 ? -spanX / 2 + (rowIdx / (rowTotal - 1)) * spanX : 0;
          const baseY = isBack ? 0.18 : -0.21;
          const z = isBack ? -0.28 : 0.25;

          const won = Boolean(item.won || (item.count ?? 0) > 0);
          const mesh = won ? buildPrizeMesh(item, { cell: skinCell(true) }) : makeSilhouettePrizeMesh(item);
          const box = new THREE.Box3().setFromObject(mesh);
          const size = box.getSize(new THREE.Vector3());
          const maxDim = Math.max(size.x, size.y, size.z, 0.25);
          const scale = 0.58 / maxDim;
          mesh.scale.setScalar(scale);

          // rest each prize on its plank
          const scaledBox = new THREE.Box3().setFromObject(mesh);
          const center = scaledBox.getCenter(new THREE.Vector3());
          mesh.position.set(x - center.x, baseY - scaledBox.min.y, z - center.z);
          mesh.rotation.y = (idx % 2 === 0 ? 0.16 : -0.16);
          groupRoot.add(mesh);
        });

        shelfState.scene.add(groupRoot);
        shelfState.groupRoot = groupRoot;
      }

      hostElement.replaceChildren(shelfState.canvas);
      shelfState.active = true;
      shelfState.renderer.render(shelfState.scene, shelfState.camera);
      return true;
    } catch {
      return false;
    }
  }

  function disposeOwned(group) {
    group.traverse((o) => {
      if (o.userData.owned) {
        o.geometry.dispose();
        o.material.dispose();
      }
    });
  }

  function unmountShelfShowcase() {
    shelfState.active = false;
    for (const k of ['groupRoot', 'focusGroup']) {
      if (!shelfState.scene || !shelfState[k]) continue;
      shelfState.scene.remove(shelfState[k]);
      disposeOwned(shelfState[k]);
      shelfState[k] = null;
    }
  }

  function updateShowcases(dt) {
    if (showcaseState.active && showcaseState.renderer && showcaseState.prizeGroup) {
      showcaseState.prizeGroup.rotation.y += dt * 1.45;
      showcaseState.prizeGroup.position.y = Math.sin(elapsed * 3.4) * 0.035;
      showcaseState.renderer.render(showcaseState.scene, showcaseState.camera);
    }
    if (shelfState.active && shelfState.renderer) {
      if (shelfState.mode === 'single' && shelfState.focusGroup) {
        shelfState.focusGroup.rotation.y += dt * 1.15;
        shelfState.focusGroup.position.y = Math.sin(elapsed * 2.8) * 0.028;
      } else if (shelfState.mode === 'group' && shelfState.groupRoot) {
        shelfState.groupRoot.rotation.y = Math.sin(elapsed * 0.65) * 0.07;
      }
      shelfState.renderer.render(shelfState.scene, shelfState.camera);
    }
  }

  function resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    renderer.setSize(w, h, false);
    applyResponsiveFov();
  }

  window.addEventListener('resize', resize);
  // render target contents do not survive a lost context; the renderer's own handler has run by now
  canvas.addEventListener('webglcontextrestored', () => {
    // no dispose: the old target's GPU objects went with the old context
    envTarget = makeStudioEnvTexture(renderer);
    scene.environment = envTarget.texture;
    if (shelfState.scene) shelfState.scene.environment = envTarget.texture;
  });

  function renderReplayFrame(dt, frame, wonPrizeId = null) {
    if (!frame) return;
    elapsed += dt;

    const [hx, hy, hz] = frame.head.p;
    const pose = (p, q) => ({
      position: { x: p[0], y: p[1], z: p[2] },
      quaternion: { x: q[0], y: q[1], z: q[2], w: q[3] },
    });
    const head = pose(frame.head.p, frame.head.q);
    syncRig(
      head.position,
      head.quaternion,
      frame.prongs.map((pr) => pose(pr.p, pr.q)),
      frame.prongYaws
    );

    // recorded prizes, including the winner falling down the chute
    const replayPrizes = frame.prizes.map((pr) => ({
      spec: pr.spec,
      body: pose(pr.p, pr.q),
      parts: pr.parts?.map((part) => ({ key: part.key, body: pose(part.p, part.q) })),
    }));
    syncPrizeMeshes(replayPrizes);
    updateBalls(dt, replayPrizes);

    // replay camera follows the winning prize and claw
    const wonPr = wonPrizeId ? frame.prizes.find((p) => p.spec.id === wonPrizeId) : null;
    const fx = wonPr
      ? THREE.MathUtils.clamp((hx * 0.35 + wonPr.p[0] * 0.65), -0.95, 0.95)
      : THREE.MathUtils.clamp(hx, -0.90, 0.90);
    const fy = wonPr
      ? THREE.MathUtils.clamp((hy - 0.16) * 0.35 + wonPr.p[1] * 0.65, 0.15, 1.35)
      : THREE.MathUtils.clamp(hy - 0.18, 0.25, 1.35);
    const fz = wonPr
      ? THREE.MathUtils.clamp((hz * 0.35 + wonPr.p[2] * 0.65), -0.72, 0.72)
      : THREE.MathUtils.clamp(hz, -0.68, 0.68);
    const framed = deckInset > 0;
    if (framed) {
      desiredLookAt.copy(deckPresets[activeView].lookAt);
      desiredCamPos.copy(deckPresets[activeView].pos);
    } else if (activeView === CAMERA_VIEWS.SIDE) {
      desiredLookAt.set(fx, fy, fz);
      desiredCamPos.set(fx + 2.75, fy + 0.48, fz * 0.72);
    } else {
      desiredLookAt.set(fx, fy, fz);
      desiredCamPos.set(fx * 0.72, fy + 0.50, fz + 2.65);
    }
    const camLerp = 1 - Math.exp(-6.0 * dt);
    currentCamPos.lerp(desiredCamPos, camLerp);
    currentLookAt.lerp(desiredLookAt, camLerp);
    camera.position.copy(currentCamPos);
    camera.lookAt(currentLookAt);
    // a replay is always shown whole
    easeFrame({ z: 1, x: 0, y: 0 }, camLerp);
    balls.setFine(!framed);

    updateEffects(dt);
    render();
  }

  return {
    scene,
    camera,
    renderer,
    update,
    renderReplayFrame,
    resize,
    setCameraView,
    getCameraView: () => activeView,
    stepZoom,
    setZoom,
    resetZoom,
    getZoomLevel,
    setSafeRect,
    getClawTopPx,
    getScreenBoxes,
    clearTracking,
    pickPrizeAtClientPoint,
    getCameraFocusState: () => ({
      zoom: zoomWanted[activeView],
      shownZoom: zoomNow.z,
      focusedPrizeId,
      trackedPrizeId,
      trackedPrizeDropped,
    }),
    triggerWinCelebration,
    setButtonVisualState,
    setMachine,
    setCabinetDisplay,
    setInsetRect,
    setAimMarker,
    setHint,
    setDeckInset,
    mountPrizeShowcase,
    unmountPrizeShowcase,
    mountShelfShowcase,
    unmountShelfShowcase,
    isCelebrating: () => celebrationTimer > 0,
  };
}
