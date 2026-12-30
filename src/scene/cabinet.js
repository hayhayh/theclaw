// Our cabinet: off-white moulded shell, ink and metal neutrals, one accent from the machine theme.
import * as THREE from 'three';
import { CABINET } from '../config.js';
import { VERSION } from '../version.js';
import { canvasTexture, createBatch, merge } from './util.js';
import { displayPlush, isPlush } from './plush.js';

export const WARM_WHITE = '#ffedcf';
const INK = '#262830';
const CREAM = '#f5f1e9';

function roundedBox(w, h, d, r = 0.04, seg = 3) {
  const g = new THREE.BoxGeometry(w, h, d, seg * 2, seg * 2, seg * 2);
  const p = g.attributes.position, n = g.attributes.normal;
  const half = [w / 2, h / 2, d / 2];
  const v = new THREE.Vector3(), core = new THREE.Vector3();
  const size = [w, h, d];
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    for (let a = 0; a < 3; a++) {
      // squeeze the grid into the rounded band, keep the flat middle
      const x = v.getComponent(a);
      const t = x / half[a];
      const inner = half[a] - r;
      const step = Math.round(((t + 1) / 2) * seg * 2);
      const pos = step <= seg ? -size[a] / 2 + (step / seg) * r : size[a] / 2 - ((seg * 2 - step) / seg) * r;
      v.setComponent(a, pos);
      core.setComponent(a, Math.max(-inner, Math.min(inner, pos)));
    }
    const dir = v.sub(core).normalize();
    n.setXYZ(i, dir.x, dir.y, dir.z);
    p.setXYZ(i, core.x + dir.x * r, core.y + dir.y * r, core.z + dir.z * r);
  }
  return g;
}

export function createMaterials() {
  return {
    shell: new THREE.MeshStandardMaterial({ color: '#efebe3', roughness: 0.38 }),
    accent: new THREE.MeshStandardMaterial({ color: '#c96f8f', roughness: 0.34 }),
    ink: new THREE.MeshStandardMaterial({ color: INK, roughness: 0.48 }),
    gun: new THREE.MeshStandardMaterial({ color: '#72767f', roughness: 0.34, metalness: 0.6 }),
    chrome: new THREE.MeshStandardMaterial({ color: '#d9dce1', roughness: 0.2, metalness: 0.88 }),
    led: new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: WARM_WHITE, emissiveIntensity: 0.95 }),
    trim: new THREE.MeshStandardMaterial({ color: '#c96f8f', emissive: '#c96f8f', emissiveIntensity: 0.35, roughness: 0.3 }),
  };
}

// --- textures ------------------------------------------------------------

function marqueeTexture(machine) {
  return canvasTexture(1024, 150, (c, w, h) => {
    c.fillStyle = machine.theme.accent;
    c.fillRect(0, 0, w, h);
    c.fillStyle = 'rgba(0,0,0,0.12)';
    c.fillRect(0, h - 16, w, 16);
    c.strokeStyle = CREAM;
    c.lineWidth = 4;
    c.strokeRect(14, 12, w - 28, h - 34);
    c.textBaseline = 'middle';
    c.textAlign = 'center';
    c.fillStyle = CREAM;
    c.font = '900 66px system-ui, sans-serif';
    c.fillText('ぬいキャッチャー', w / 2, 55, w - 80);
    c.font = '700 25px system-ui, sans-serif';
    c.fillText(`PLUSH CATCHER DX ${VERSION}  ・  ${machine.jpName}`, w / 2, 105, w - 80);
  });
}

function backTexture(machine) {
  return canvasTexture(768, 672, (c, w, h) => {
    c.fillStyle = machine.theme.backdrop;
    c.fillRect(0, 0, w, h);
    c.fillStyle = machine.theme.accent;
    c.globalAlpha = 0.1;
    for (let y = 0, row = 0; y < h + 60; y += 56, row++) {
      for (let x = (row % 2) * 32; x < w + 60; x += 64) {
        c.beginPath();
        c.arc(x, y, 11, 0, Math.PI * 2);
        c.fill();
      }
    }
    c.globalAlpha = 1;
    const shade = c.createLinearGradient(0, 0, 0, h);
    shade.addColorStop(0, 'rgba(40,30,30,0.22)');
    shade.addColorStop(0.14, 'rgba(40,30,30,0)');
    shade.addColorStop(0.86, 'rgba(40,30,30,0)');
    shade.addColorStop(1, 'rgba(40,30,30,0.2)');
    c.fillStyle = shade;
    c.fillRect(0, 0, w, h);
  });
}

function cardTexture(machine) {
  return canvasTexture(512, 320, (c, w, h) => {
    c.fillStyle = CREAM;
    c.fillRect(0, 0, w, h);
    c.fillStyle = machine.theme.accent;
    c.fillRect(0, 0, w, 56);
    c.fillStyle = INK;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.font = '900 74px system-ui, sans-serif';
    c.fillText('1 PLAY ¥100', w / 2, 120, w - 40);
    c.font = '700 40px system-ui, sans-serif';
    c.fillText(machine.jpName, w / 2, 200, w - 40);
    c.font = '600 32px system-ui, sans-serif';
    c.fillText('① → よこ   ② ↑ おく', w / 2, 266, w - 40);
    c.strokeStyle = INK;
    c.lineWidth = 6;
    c.strokeRect(3, 3, w - 6, h - 6);
  });
}

function glassTexture() {
  return canvasTexture(256, 256, (c) => {
    const streak = (x, w, a) => {
      const g = c.createLinearGradient(x, 0, x + w, w * 0.4);
      g.addColorStop(0, 'rgba(255,255,255,0)');
      g.addColorStop(0.5, `rgba(255,255,255,${a})`);
      g.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = g;
      c.beginPath();
      c.moveTo(x, 0);
      c.lineTo(x + w, 0);
      c.lineTo(x + w - 90, 256);
      c.lineTo(x - 90, 256);
      c.fill();
    };
    streak(60, 30, 0.2);
    streak(108, 10, 0.14);
    streak(232, 22, 0.12);
    c.strokeStyle = 'rgba(235,240,240,0.35)';
    c.lineWidth = 4;
    c.strokeRect(2, 2, 252, 252);
  });
}

// --- seven segment readout ----------------------------------------------

const SEGMENTS = {
  0: 'abcdef', 1: 'bc', 2: 'abged', 3: 'abgcd', 4: 'fgbc', 5: 'afgcd', 6: 'afgedc', 7: 'abc',
  8: 'abcdefg', 9: 'abcfgd', '-': 'g', ' ': '',
};

function drawDigit(c, ch, x, y, w, h) {
  const t = w * 0.17;
  const bars = {
    a: [x + t / 2, y, w - t, t], g: [x + t / 2, y + (h - t) / 2, w - t, t], d: [x + t / 2, y + h - t, w - t, t],
    f: [x, y + t / 2, t, h / 2 - t * 0.75], b: [x + w - t, y + t / 2, t, h / 2 - t * 0.75],
    e: [x, y + h / 2 + t / 4, t, h / 2 - t * 0.75], c: [x + w - t, y + h / 2 + t / 4, t, h / 2 - t * 0.75],
  };
  for (const [key, [bx, by, bw, bh]] of Object.entries(bars)) {
    c.fillStyle = SEGMENTS[ch]?.includes(key) ? '#ffe2b0' : 'rgba(255,226,176,0.09)';
    c.fillRect(bx, by, bw, bh);
  }
}

function createReadout() {
  const canvas = document.createElement('canvas');
  canvas.width = 384;
  canvas.height = 112;
  const ctx = canvas.getContext('2d');
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  let last = '';
  function draw(yen, time) {
    const money = yen == null ? '----' : String(Math.max(0, Math.round(yen))).slice(-5);
    const secs = time == null ? '--' : String(Math.max(0, Math.ceil(time))).padStart(2, '0').slice(-2);
    const key = `${money}|${secs}`;
    if (key === last) return;
    last = key;
    ctx.fillStyle = '#17181d';
    ctx.fillRect(0, 0, 384, 112);
    ctx.fillStyle = '#c9c4ba';
    ctx.font = '700 18px system-ui, sans-serif';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText('CREDIT ¥', 14, 24);
    ctx.fillText('TIME', 288, 24);
    const padded = money.padStart(5, ' ');
    for (let i = 0; i < 5; i++) drawDigit(ctx, padded[i], 14 + i * 46, 34, 34, 64);
    for (let i = 0; i < 2; i++) drawDigit(ctx, secs[i], 288 + i * 44, 34, 34, 64);
    tex.needsUpdate = true;
  }
  draw(null, null);
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(0.48, 0.14), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
  return { mesh, draw };
}

// --- chute pit -----------------------------------------------------------

// Light walls fading to shadow, so the hole reads as a real drop chute.
function buildPit(group, chute) {
  const depth = chute.depth;
  const stops = [[0, '#d9d3c9'], [0.16, '#a9a29a'], [0.45, '#625c58'], [1, '#2b2827']].map(([t, c]) => [t, new THREE.Color(c)]);
  const col = new THREE.Color();
  const shade = (geo, k) => {
    const p = geo.attributes.position;
    const colors = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
      const t = Math.min(1, Math.max(0, -p.getY(i) / depth));
      let j = 1;
      while (j < stops.length - 1 && t > stops[j][0]) j++;
      const [t0, c0] = stops[j - 1], [t1, c1] = stops[j];
      col.copy(c0).lerp(c1, (t - t0) / (t1 - t0)).multiplyScalar(k);
      col.toArray(colors, i * 3);
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    return geo;
  };
  const mat = new THREE.MeshBasicMaterial({ vertexColors: true });
  const wall = (x0, x1, z0, z1, k) => {
    const geo = new THREE.BoxGeometry(x1 - x0, depth, z1 - z0, 1, 16, 1);
    geo.translate((x0 + x1) / 2, -depth / 2 - 0.004, (z0 + z1) / 2);
    group.add(new THREE.Mesh(shade(geo, k), mat));
  };
  // each wall is thick enough to close the gap to the pedestal around it
  const { minX, maxX, minZ, maxZ } = chute;
  wall(minX - 0.045, minX + 0.018, minZ, maxZ + 0.045, 0.9);
  wall(maxX - 0.018, maxX + 0.04, minZ, maxZ + 0.045, 0.78);
  wall(minX, maxX, minZ - 0.012, minZ + 0.018, 1);
  wall(minX, maxX, maxZ - 0.018, maxZ + 0.045, 0.72);
  const floor = new THREE.BoxGeometry(maxX - minX, 0.04, maxZ - minZ);
  floor.translate((minX + maxX) / 2, -depth, (minZ + maxZ) / 2);
  group.add(new THREE.Mesh(shade(floor, 1), mat));
}

// --- wall ramps ----------------------------------------------------------

// Wedge with its high edge on the wall (x = 0), running along +z.
function wedge(width, rise, length) {
  const shape = new THREE.Shape();
  shape.moveTo(0, -0.01);
  shape.lineTo(width, -0.01);
  shape.lineTo(width, 0);
  shape.lineTo(0, rise);
  return new THREE.ExtrudeGeometry(shape, { depth: length, bevelEnabled: false });
}

// --- cabinet -------------------------------------------------------------

// Clear acrylic chute walls, whose height differs per machine. A fat coloured rail and
// two posts banded every 4 cm let the player read that height from the front.
function createChuteLip(group, chute) {
  const acrylic = new THREE.MeshStandardMaterial({ color: '#e9f2f4', roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.3, depthWrite: false });
  const paint = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35 });
  const walls = new THREE.Mesh(new THREE.BufferGeometry(), acrylic);
  const frame = new THREE.Mesh(new THREE.BufferGeometry(), paint);
  walls.renderOrder = 3;
  walls.receiveShadow = frame.receiveShadow = true;
  group.add(walls, frame);
  const bT = chute.barrierThickness;
  const cw = chute.maxX - chute.minX, cd = chute.maxZ - chute.minZ;

  function set(h, color) {
    const panes = [], parts = [], colors = [];
    const box = (list, w, t, d, x, y, z) => list.push(new THREE.BoxGeometry(w, t, d).translate(x, y, z));
    box(panes, bT, h, cd + bT, chute.maxX, h / 2, chute.centerZ);
    box(panes, cw + bT, h, bT, chute.centerX, h / 2, chute.minZ);
    const deep = new THREE.Color(color).multiplyScalar(0.55);
    const part = (tint, ...args) => {
      box(parts, ...args);
      colors.push(tint);
    };
    part(deep, bT + 0.01, 0.03, cd + bT, chute.maxX, h, chute.centerZ);
    part(deep, cw + bT, 0.03, bT + 0.01, chute.centerX, h, chute.minZ);
    for (const z of [chute.maxZ - 0.03, chute.minZ]) {
      for (let y = 0, i = 0; y < h - 0.004; y += 0.04, i++) {
        const t = Math.min(0.04, h - y);
        part(i % 2 ? deep : '#ffd451', 0.042, t, 0.042, chute.maxX, y + t / 2, z);
      }
      part(deep, 0.056, 0.036, 0.056, chute.maxX, h + 0.004, z);
    }
    walls.geometry.dispose();
    frame.geometry.dispose();
    walls.geometry = merge(panes);
    frame.geometry = merge(parts, colors);
  }
  set(chute.barrierHeight, '#c96f8f');
  return { set };
}

export function createCabinet(scene, mats) {
  const { shell, accent, ink, gun, chrome, led, trim } = mats;
  const { width, depth, height, halfW, halfD, chute } = CABINET;
  const group = new THREE.Group();
  scene.add(group);

  const batch = createBatch();
  const box = (mat, w, h, d, x, y, z, rot) => batch.add(mat, new THREE.BoxGeometry(w, h, d), [x, y, z], rot);
  const round = (mat, w, h, d, x, y, z, r, rot) => batch.add(mat, roundedBox(w, h, d, r), [x, y, z], rot);

  const outerW = width + 0.24;
  const outerD = depth + 0.24;
  const pit = chute.depth;
  const gap = 0.035;
  const rightStart = chute.maxX + gap;
  const backEnd = chute.minZ - gap;

  // pedestal built around the recessed chute pit
  const lowH = 1.32 - pit;
  box(shell, outerW, lowH, outerD, 0, -pit - 0.03 - lowH / 2, 0);
  box(shell, outerW / 2 - rightStart, pit, outerD, (rightStart + outerW / 2) / 2, -pit / 2 - 0.03, 0);
  box(shell, rightStart + outerW / 2, pit, backEnd + outerD / 2, (rightStart - outerW / 2) / 2, -pit / 2 - 0.03, (backEnd - outerD / 2) / 2);
  box(shell, 0.12 - gap, pit, outerD / 2 - backEnd, -outerW / 2 + (0.12 - gap) / 2, -pit / 2 - 0.03, (backEnd + outerD / 2) / 2);
  box(shell, rightStart + outerW / 2, pit, 0.12 - gap, (rightStart - outerW / 2) / 2, -pit / 2 - 0.03, outerD / 2 - (0.12 - gap) / 2);
  round(ink, outerW + 0.04, 0.12, outerD + 0.04, 0, -1.29, 0, 0.03);

  // rounded lip around the playfield opening, then the accent band under it
  round(shell, outerW + 0.04, 0.07, 0.1, 0, -0.045, halfD + 0.09, 0.03);
  round(shell, 0.1, 0.07, outerD, halfW + 0.09, -0.045, 0, 0.03);
  round(shell, 0.1, 0.07, outerD, -halfW - 0.09, -0.045, 0, 0.03);
  round(accent, outerW + 0.03, 0.09, 0.05, 0, -0.14, outerD / 2, 0.015);
  round(accent, 0.05, 0.09, outerD + 0.01, outerW / 2, -0.14, 0, 0.015);
  round(accent, 0.05, 0.09, outerD + 0.01, -outerW / 2, -0.14, 0, 0.015);

  // prize door below the chute
  round(chrome, 0.66, 0.46, 0.04, chute.centerX, -0.8, halfD + 0.12, 0.018);
  round(ink, 0.58, 0.38, 0.05, chute.centerX, -0.8, halfD + 0.125, 0.015);
  box(gun, 0.3, 0.025, 0.02, chute.centerX, -0.66, halfD + 0.16);

  // playfield floor (L shape) and chute pit
  const floorMat = new THREE.MeshStandardMaterial({ color: '#ddd8d0', roughness: 0.7 });
  const floorBatch = createBatch();
  const slab = (w, d, x, z) => floorBatch.add(floorMat, new THREE.BoxGeometry(w, 0.08, d), [x, -0.04, z]);
  slab(halfW - chute.maxX, depth, (chute.maxX + halfW) / 2, 0);
  slab(chute.maxX + halfW, chute.minZ + halfD, (chute.maxX - halfW) / 2, (chute.minZ - halfD) / 2);
  floorBatch.build(group, { receive: true });

  const cw = chute.maxX - chute.minX;
  const cd = chute.maxZ - chute.minZ;
  buildPit(group, chute);

  // sensor lights sit dark until a win
  const sensorMat = new THREE.MeshStandardMaterial({ color: '#111111', emissive: WARM_WHITE, emissiveIntensity: 1.1 });
  const sensor = new THREE.Group();
  sensor.visible = false;
  for (const [w, d, x, z] of [
    [0.016, cd - 0.08, chute.maxX - 0.024, chute.centerZ],
    [cw - 0.08, 0.016, chute.centerX, chute.minZ + 0.024],
  ]) {
    const strip = new THREE.Mesh(new THREE.BoxGeometry(w, 0.014, d), sensorMat);
    strip.position.set(x, chute.sensorY, z);
    sensor.add(strip);
  }
  group.add(sensor);

  const lip = createChuteLip(group, chute);

  // perimeter bumper rails
  box(shell, 0.16, 0.035, depth, halfW - 0.05, 0.04, 0, [0, 0, 0.68]);
  box(shell, halfW - chute.maxX, 0.035, 0.18, (chute.maxX + halfW) / 2, 0.045, halfD - 0.06, [-0.68, 0, 0]);
  // depth ticks along the right wall help judge distance
  box(gun, 0.025, 0.025, depth - 0.06, halfW - 0.015, 0.014, 0);
  for (let z = -0.6; z <= 0.61; z += 0.3) box(ink, 0.03, 0.045, 0.016, halfW - 0.016, 0.026, z);

  // moulded slopes along the back wall and behind the chute on the left
  const back = CABINET.backRamp, left = CABINET.leftRamp;
  const backRise = back.width * Math.tan(back.angle), leftRise = left.width * Math.tan(left.angle);
  const leftLength = chute.minZ - chute.barrierThickness / 2 + halfD;
  batch.add(shell, wedge(back.width, backRise, width), [halfW, 0, -halfD], [0, -Math.PI / 2, 0]);
  batch.add(shell, wedge(left.width, leftRise, leftLength), [-halfW, 0, -halfD]);
  // rolled top edges and a shadow gap at the foot
  batch.add(accent, new THREE.CylinderGeometry(0.016, 0.016, width, 10), [0, backRise - 0.006, -halfD + 0.008], [0, 0, Math.PI / 2]);
  batch.add(accent, new THREE.CylinderGeometry(0.016, 0.016, leftLength, 10), [-halfW + 0.008, leftRise - 0.006, -halfD + leftLength / 2], [Math.PI / 2, 0, 0]);
  box(gun, width - left.width, 0.01, 0.022, left.width / 2, 0.004, -halfD + back.width);
  box(gun, 0.022, 0.01, leftLength - back.width, -halfW + left.width, 0.004, -halfD + (leftLength + back.width) / 2);

  // corner posts
  for (const x of [-halfW - 0.05, halfW + 0.05]) {
    for (const z of [-halfD - 0.04, halfD + 0.05]) {
      round(shell, 0.11, height + 0.12, 0.11, x, height / 2 + 0.02, z, 0.035);
      box(chrome, 0.02, height, 0.02, x - Math.sign(x) * 0.055, height / 2, z - Math.sign(z) * 0.055);
    }
  }
  // warm white LED strips
  for (const s of [-1, 1]) {
    box(led, 0.05, 0.02, depth - 0.18, s * (halfW - 0.12), height - 0.005, 0);
    box(led, 0.016, height - 0.14, 0.016, s * (halfW - 0.012), height / 2, halfD - 0.015);
    for (let y = 0.1; y < height; y += 0.19) {
      batch.add(led, new THREE.SphereGeometry(0.012, 6, 5), [s * (halfW + 0.05), y, halfD + 0.108]);
    }
  }
  box(led, width - 0.3, 0.02, 0.05, 0, height - 0.005, halfD - 0.14);

  // canopy
  round(shell, outerW + 0.06, 0.5, outerD + 0.04, 0, height + 0.3, 0, 0.09);
  round(accent, outerW + 0.02, 0.05, outerD, 0, height + 0.565, 0, 0.015);

  // fixed Z rails
  const rail = (r, len, x, y, z, rot) => batch.add(chrome, new THREE.CylinderGeometry(r, r, len, 10), [x, y, z], rot);
  const railY = CABINET.gantry.railY;
  for (const s of [-1, 1]) rail(0.022, depth - 0.12, s * (halfW - 0.08), railY, 0, [Math.PI / 2, 0, 0]);

  // Display case behind a window in the back wall. All of it starts 6 cm behind the
  // playfield's back limit, so no part of the claw can reach a shelf or a shelf toy.
  const firstShelf = backRise + 0.15;
  const rowHeight = (railY - 0.04 - firstShelf) / 2;
  const shelves = [firstShelf, firstShelf + rowHeight];
  const win = { x: halfW - 0.05, y0: firstShelf - 0.05, y1: railY - 0.02 };
  const caseFront = -halfD - 0.06;
  const caseBack = caseFront - 0.44;
  const shelfAcrylic = new THREE.MeshStandardMaterial({ color: '#eef1f1', roughness: 0.12, transparent: true, opacity: 0.55 });
  const caseLength = caseFront - caseBack;
  const caseZ = (caseFront + caseBack) / 2;
  for (const y of shelves) {
    box(shelfAcrylic, win.x * 2, 0.022, caseLength, 0, y, caseZ);
    rail(0.008, win.x * 2, 0, y + 0.04, caseFront - 0.008, [0, 0, Math.PI / 2]);
  }
  // shell round the case, from the back of the wall panel
  const shellFront = -halfD - 0.074;
  const shellLength = shellFront - caseBack + 0.03;
  for (const y of [win.y0 - 0.015, win.y1 + 0.015]) box(shell, win.x * 2 + 0.06, 0.03, shellLength, 0, y, shellFront - shellLength / 2);
  for (const x of [-win.x - 0.015, win.x + 0.015]) box(shell, 0.03, win.y1 - win.y0, 0.04, x, (win.y0 + win.y1) / 2, caseBack - 0.01);
  box(led, win.x * 2 - 0.1, 0.012, 0.03, 0, win.y1 - 0.006, caseFront - 0.04);

  const built = batch.build(group, { receive: true });
  built.get(led).receiveShadow = false;

  // --- textured, theme dependent surfaces --------------------------------
  const backMat = new THREE.MeshStandardMaterial({ roughness: 0.65 });
  // the back wall, with the window of the display case cut out of it
  const wallW = width + 0.08, wallH = height + 0.08;
  const wallPiece = (x0, x1, y0, y1, z, t) => {
    const geo = new THREE.BoxGeometry(x1 - x0, y1 - y0, t).translate((x0 + x1) / 2, (y0 + y1) / 2, z);
    // one picture across all the pieces
    const at = geo.attributes.position, uv = geo.attributes.uv;
    for (let i = 0; i < at.count; i++) uv.setXY(i, at.getX(i) / wallW + 0.5, (at.getY(i) + 0.04) / wallH);
    return geo;
  };
  const panelZ = -halfD - 0.045;
  const backPanel = new THREE.Mesh(
    merge([
      wallPiece(-wallW / 2, wallW / 2, -0.04, win.y0, panelZ, 0.06),
      wallPiece(-wallW / 2, wallW / 2, win.y1, height + 0.04, panelZ, 0.06),
      wallPiece(-wallW / 2, -win.x, win.y0, win.y1, panelZ, 0.06),
      wallPiece(win.x, wallW / 2, win.y0, win.y1, panelZ, 0.06),
      wallPiece(-win.x, win.x, win.y0, win.y1, caseBack - 0.02, 0.02),
    ]),
    backMat
  );
  backPanel.receiveShadow = true;
  group.add(backPanel);

  const marqueeMat = new THREE.MeshBasicMaterial({ toneMapped: false });
  const marquee = new THREE.Mesh(new THREE.PlaneGeometry(width + 0.04, 0.36), marqueeMat);
  marquee.position.set(0, height + 0.3, halfD + 0.146);
  group.add(marquee);
  const sideMarquee = new THREE.Mesh(new THREE.PlaneGeometry(depth + 0.04, 0.36 * ((depth + 0.04) / (width + 0.04))), marqueeMat);
  sideMarquee.rotation.y = Math.PI / 2;
  sideMarquee.position.set(halfW + 0.156, height + 0.3, 0);
  group.add(sideMarquee);
  const sideMarqueeL = sideMarquee.clone();
  sideMarqueeL.rotation.y = -Math.PI / 2;
  sideMarqueeL.position.x = -halfW - 0.156;
  group.add(sideMarqueeL);

  const cardMat = new THREE.MeshBasicMaterial({ color: '#e4e0da' });
  const card = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.35), cardMat);
  card.position.set(0.02, -0.66, outerD / 2 + 0.004);
  group.add(card);

  // --- glass --------------------------------------------------------------
  const glassMat = new THREE.MeshBasicMaterial({ map: glassTexture(), transparent: true, opacity: 0.42, depthWrite: false });
  const glass = (w, h, x, z, ry) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), glassMat);
    m.position.set(x, h / 2, z);
    m.rotation.y = ry;
    m.renderOrder = 6;
    group.add(m);
    return m;
  };
  glass(width, height, 0, halfD + 0.03, 0);
  const rightGlass = glass(depth, height, halfW + 0.02, 0, Math.PI / 2);
  glass(depth, height, -halfW - 0.02, 0, -Math.PI / 2);
  // glass ends on the display case, so the side view sees into it
  for (const s of [-1, 1]) {
    const end = glass(caseLength, win.y1 - win.y0, s * (win.x + 0.015), caseZ, (s * Math.PI) / 2);
    end.position.y = (win.y0 + win.y1) / 2;
  }

  // marquee chase bulbs share two materials so they alternate
  const bulbMats = [0, 1].map(() => new THREE.MeshStandardMaterial({ color: '#fff6e4', emissive: WARM_WHITE, emissiveIntensity: 0.6 }));
  const bulbBatch = createBatch();
  for (let i = 0; i < 13; i++) {
    bulbBatch.add(bulbMats[i % 2], new THREE.SphereGeometry(0.022, 8, 6), [-halfW + (i / 12) * width, height + 0.075, halfD + 0.15]);
  }
  bulbBatch.build(group);

  // --- console deck with the two buttons ----------------------------------
  const consoleDeck = new THREE.Group();
  consoleDeck.position.set(0.45, -0.17, halfD + 0.24);
  consoleDeck.rotation.x = 0.2;
  group.add(consoleDeck);
  const deckBatch = createBatch();
  deckBatch.add(shell, roundedBox(1.5, 0.16, 0.42, 0.05));
  deckBatch.add(gun, new THREE.BoxGeometry(0.11, 0.02, 0.1), [0.64, 0.088, 0.02]);
  deckBatch.add(ink, new THREE.BoxGeometry(0.012, 0.022, 0.07), [0.64, 0.09, 0.02]);
  for (const x of [-0.52, -0.25]) deckBatch.add(chrome, new THREE.CylinderGeometry(0.1, 0.11, 0.035, 20), [x, 0.09, 0.02]);
  deckBatch.add(ink, roundedBox(0.53, 0.17, 0.05, 0.015), [0.21, 0.145, -0.035], [-0.42, 0, 0]);
  deckBatch.build(consoleDeck, { receive: true });
  const buttons = [-0.52, -0.25].map((x) => {
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.084, 0.05, 20), mats.accent.clone());
    cap.position.set(x, 0.122, 0.02);
    consoleDeck.add(cap);
    return cap;
  });

  const readout = createReadout();
  consoleDeck.add(readout.mesh);
  readout.mesh.position.set(0.21, 0.156, -0.01);
  readout.mesh.rotation.set(-0.42, 0, 0);

  // --- gantry --------------------------------------------------------------
  const bridge = new THREE.Group();
  bridge.position.set(0, railY, CABINET.gantry.startZ);
  group.add(bridge);
  const bridgeBatch = createBatch();
  for (const dz of [-0.045, 0.045]) bridgeBatch.add(chrome, new THREE.CylinderGeometry(0.018, 0.018, width - 0.16, 10), [0, 0, dz], [0, 0, Math.PI / 2]);
  for (const s of [-1, 1]) bridgeBatch.add(gun, roundedBox(0.09, 0.08, 0.18, 0.02), [s * (halfW - 0.08), 0, 0]);
  bridgeBatch.build(bridge);
  const carriage = new THREE.Group();
  group.add(carriage);
  const carBatch = createBatch();
  carBatch.add(shell, roundedBox(0.26, 0.12, 0.22, 0.035), [0, 0.005, 0]);
  carBatch.add(accent, new THREE.BoxGeometry(0.265, 0.022, 0.225), [0, -0.012, 0]);
  carBatch.add(gun, new THREE.CylinderGeometry(0.048, 0.048, 0.04, 16), [0, -0.07, 0]);
  carBatch.build(carriage, { cast: true });

  // --- shelves of display plushies and theming ----------------------------
  const display = new THREE.Group();
  group.add(display);
  const textures = [];

  function fillShelves(machine) {
    for (const m of display.children) m.dispose();
    display.clear();
    let specs = machine.catalog.filter(isPlush);
    if (machine.featuredPrizeId) specs = specs.filter((s) => s.id === machine.featuredPrizeId);
    if (!specs.length) return;
    const looks = specs.map((spec) => {
      const look = displayPlush(spec, 0.74);
      const bb = look.geometry.boundingBox;
      // long lounging plush turns a little more toward the front
      const w = bb.max.x - bb.min.x, h = bb.max.y - bb.min.y, d = bb.max.z - bb.min.z;
      const yaw = spec.shapeVariant === 'pillow' ? -0.25 : 0;
      const fw = w * Math.cos(yaw) + d * Math.abs(Math.sin(yaw));
      return { ...look, bb, yaw, w: fw, h, slots: [] };
    });
    const span = width - 0.14;
    // room above a shelf and front to back inside the case
    const tall = rowHeight - 0.06;
    const deep = caseLength - 0.02;
    const dummy = new THREE.Object3D();
    const flat = new THREE.Matrix4();
    let n = 0;
    shelves.forEach((y) => {
      const lead = looks[n % looks.length];
      // three or four to a row, as close to full size as they fit
      const count = lead.w * Math.min(1, tall / lead.h) * 4 <= span ? 4 : 3;
      const slot = span / count;
      for (let i = 0; i < count; i++, n++) {
        const l = looks[n % looks.length];
        // shrink rather than flatten: a copy is squeezed front to back by 15% at most
        const thick = l.bb.max.z - l.bb.min.z + l.w * 0.1;
        const fit = Math.min(1, tall / l.h, (slot * 0.98) / l.w, deep / (thick * 0.85));
        const yaw = l.yaw + ((n % 3) - 1) * 0.1;
        const x = -span / 2 + (i + 0.5) * slot;
        dummy.position.set(0, 0, 0);
        dummy.rotation.set(0, yaw, 0);
        dummy.scale.setScalar(fit);
        dummy.updateMatrix();
        const turned = l.bb.clone().applyMatrix4(dummy.matrix);
        const size = turned.getSize(new THREE.Vector3()), centre = turned.getCenter(new THREE.Vector3());
        const squeeze = Math.min(1, deep / size.z);
        flat.makeScale(1, 1, squeeze);
        const m = dummy.matrix.clone().premultiply(flat);
        const z = caseFront - 0.014 - (size.z * squeeze) / 2;
        m.setPosition(x - centre.x, y + 0.012 - turned.min.y, z - centre.z * squeeze);
        l.slots.push(m);
      }
    });
    for (const l of looks) {
      if (!l.slots.length) continue;
      const mesh = new THREE.InstancedMesh(l.geometry, l.material, l.slots.length);
      l.slots.forEach((m, i) => mesh.setMatrixAt(i, m));
      mesh.receiveShadow = true;
      display.add(mesh);
    }
  }

  function setTheme(machine) {
    const color = machine.theme.accent;
    accent.color.set(color);
    trim.color.set(color);
    trim.emissive.set(color);
    lip.set(machine.lipHeight ?? chute.barrierHeight, color);
    for (const b of buttons) {
      b.material.color.set(color);
      b.material.emissive.set(color);
    }
    textures.splice(0).forEach((t) => t.dispose());
    backMat.map = backTexture(machine);
    marqueeMat.map = marqueeTexture(machine);
    cardMat.map = cardTexture(machine);
    textures.push(backMat.map, marqueeMat.map, cardMat.map);
    for (const m of [backMat, marqueeMat, cardMat]) m.needsUpdate = true;
    fillShelves(machine);
  }

  return {
    group,
    bridge,
    carriage,
    buttons,
    consoleDeck,
    display,
    rightGlass,
    sensorMat,
    sensor,
    bulbMats,
    readout,
    setTheme,
  };
}
