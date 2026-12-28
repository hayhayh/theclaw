// The shop around the machine: white tiles, tube lights, posters, and rows of the same machine drawn as instances.
import * as THREE from 'three';
import { merge, rng, xform } from '../scene/util.js';
import { FONT, paper, texture } from './art.js';
import { FLOOR_Y, OUTER } from './cabinet.js';
import { PRIZES, ROOM, roomOf } from './config.js';
import { farPlush } from './plush.js';

const PITCH = OUTER.halfW * 2 + 0.05;
// [x, z, turn]: our own row runs off to the left, an aisle is kept free on the right for the side view
const SPOTS = [
  [-PITCH, 0, 0], [-2 * PITCH, 0, 0], [-3 * PITCH, 0, 0],
  ...[-2, -1, 0, 1, 2].map((i) => [0.35 + i * PITCH, -2.55, 0]),
  ...[1.1, 0.1, -0.9, -1.9].map((z) => [3.75, z, -Math.PI / 2]),
];
const CEILING = 1.95;

function floorTexture(skin) {
  const t = texture(paper(512, 512, (c) => {
    const r = rng(3);
    c.fillStyle = skin.grout; c.fillRect(0, 0, 512, 512);
    for (let x = 0; x < 2; x++) for (let y = 0; y < 2; y++) {
      c.fillStyle = skin.floor; c.fillRect(x * 256 + 3, y * 256 + 3, 250, 250);
      c.fillStyle = `rgba(90,80,70,${0.012 + r() * 0.03})`; c.fillRect(x * 256 + 3, y * 256 + 3, 250, 250);
      c.strokeStyle = 'rgba(255,255,255,0.7)'; c.lineWidth = 2; c.strokeRect(x * 256 + 5, y * 256 + 5, 246, 246);
      for (let k = 0; k < 90; k++) { c.fillStyle = `rgba(120,110,100,${r() * 0.09})`; c.fillRect(x * 256 + r() * 250, y * 256 + r() * 250, 2, 2); }
    }
  }));
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

// soft dark pools under the machines
function poolTexture() {
  return texture(paper(128, 128, (c) => {
    const img = c.createImageData(128, 128);
    for (let y = 0; y < 128; y++) for (let x = 0; x < 128; x++) {
      const dx = Math.max(0, Math.abs(x - 63.5) - 34) / 29, dy = Math.max(0, Math.abs(y - 63.5) - 34) / 29;
      const k = Math.max(0, 1 - Math.hypot(dx, dy));
      img.data[(y * 128 + x) * 4 + 3] = 255 * k * k * (3 - 2 * k) * 0.62;
    }
    c.putImageData(img, 0, 0);
  }));
}

function wallArt(skin, id) {
  return texture(paper(1024, 512, (c, w, h) => {
    c.fillStyle = skin.wall; c.fillRect(0, 0, w, h);
    c.fillStyle = skin.wallLow; c.fillRect(0, h * 0.7, w, h * 0.3);
    c.fillStyle = 'rgba(255,255,255,0.75)'; c.fillRect(0, h * 0.69, w, 6);
    c.textAlign = 'center'; c.textBaseline = 'middle';
    const poster = (x, y, pw, ph, bg, fg, big, small, turn = 0) => {
      c.save(); c.translate(x, y); c.rotate(turn);
      c.fillStyle = 'rgba(0,0,0,0.12)'; c.fillRect(-pw / 2 + 4, -ph / 2 + 5, pw, ph);
      c.fillStyle = bg; c.fillRect(-pw / 2, -ph / 2, pw, ph);
      c.fillStyle = fg;
      [...big].forEach((ch, i) => { c.font = `900 ${pw * 0.56}px ${FONT}`; c.fillText(ch, 0, -ph / 2 + pw * (0.44 + i * 0.6)); });
      c.font = `700 ${pw * 0.17}px ${FONT}`; c.fillText(small, 0, ph / 2 - pw * 0.16);
      c.restore();
    };
    const bright = id === 'neon' ? '#ff3d93' : '#d8232a', other = id === 'king' ? '#1c1212' : id === 'neon' ? '#4a2ba0' : '#f4b400';
    poster(120, 180, 110, 250, bright, '#ffffff', '出貨', '天天補貨');
    poster(300, 190, 110, 230, '#ffffff', bright, '保夾', '親民價');
    poster(500, 170, 110, 250, other, '#ffffff', '爽夾', '歡迎挑戰', 0.02);
    poster(700, 190, 110, 230, bright, '#fff3b0', '換幣', '自助機台', -0.02);
    poster(890, 176, 110, 250, '#ffffff', other, '監視', '錄影中');
  }));
}

export function createShop(cabinet, machine, still) {
  const { skin, id } = cabinet;
  const group = new THREE.Group();
  const own = [];
  const keep = (x) => { own.push(x); return x; };
  const mesh = (geo, mat) => { const m = new THREE.Mesh(keep(geo), mat); group.add(m); return m; };

  const X0 = -4.6, X1 = 4.5, Z0 = -3.35, Z1 = 4.2;
  const floorTex = keep(floorTexture(skin));
  floorTex.repeat.set((X1 - X0) / 0.9, (Z1 - Z0) / 0.9);
  mesh(new THREE.PlaneGeometry(X1 - X0, Z1 - Z0).rotateX(-Math.PI / 2).translate((X0 + X1) / 2, FLOOR_Y, (Z0 + Z1) / 2),
    keep(new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.32 })));

  const tall = CEILING - FLOOR_Y, y = (CEILING + FLOOR_Y) / 2;
  const wallMat = keep(new THREE.MeshStandardMaterial({ map: keep(wallArt(skin, id)), roughness: 0.85 }));
  mesh(merge([
    xform(new THREE.PlaneGeometry(X1 - X0, tall), [(X0 + X1) / 2, y, Z0]),
    xform(new THREE.PlaneGeometry(Z1 - Z0, tall), [X0, y, (Z0 + Z1) / 2], [0, Math.PI / 2, 0]),
    xform(new THREE.PlaneGeometry(Z1 - Z0, tall), [X1, y, (Z0 + Z1) / 2], [0, -Math.PI / 2, 0]),
  ]), wallMat);
  mesh(new THREE.PlaneGeometry(X1 - X0, Z1 - Z0).rotateX(Math.PI / 2).translate((X0 + X1) / 2, CEILING, (Z0 + Z1) / 2),
    keep(new THREE.MeshBasicMaterial({ color: new THREE.Color(skin.sky).multiplyScalar(0.8) })));

  // long tubes on the ceiling and a coloured line where wall meets ceiling
  const lights = [], tint = [];
  for (const z of [-2.1, -0.9, 0.9]) for (const x of [-3.2, -1.1, 1.1, 3.1]) { lights.push(xform(new THREE.BoxGeometry(1.5, 0.035, 0.09), [x, CEILING - 0.03, z])); tint.push('#ffffff'); }
  lights.push(xform(new THREE.BoxGeometry(X1 - X0, 0.03, 0.03), [(X0 + X1) / 2, CEILING - 0.18, Z0 + 0.03])); tint.push(skin.tube);
  for (const x of [X0 + 0.03, X1 - 0.03]) { lights.push(xform(new THREE.BoxGeometry(0.03, 0.03, Z1 - Z0), [x, CEILING - 0.18, (Z0 + Z1) / 2])); tint.push(skin.tube); }
  mesh(merge(lights, tint), keep(new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false })));

  // the other machines
  const base = SPOTS.map(([x, z, turn]) => new THREE.Matrix4().makeRotationY(turn).setPosition(x, 0, z));
  for (const { mat, geo, far, order = 0 } of cabinet.shell) {
    const inst = new THREE.InstancedMesh(far ?? geo, mat, base.length);
    base.forEach((m, i) => inst.setMatrixAt(i, m));
    inst.renderOrder = order;
    inst.computeBoundingSphere();
    group.add(inst);
    own.push(inst);
  }
  const idle = new THREE.InstancedMesh(keep(still.geometry), still.material, base.length);
  // each one was left somewhere else by the last player
  const park = rng(23);
  base.forEach((m, i) => idle.setMatrixAt(i, new THREE.Matrix4().makeTranslation((park() - 0.5) * 0.4, 0, 0).premultiply(m)));
  group.add(idle);
  own.push(idle);
  const pools = new THREE.InstancedMesh(keep(new THREE.PlaneGeometry(1.35, 1.35).rotateX(-Math.PI / 2)),
    keep(new THREE.MeshBasicMaterial({ map: keep(poolTexture()), color: '#1a1512', transparent: true, depthWrite: false })), base.length + 1);
  [new THREE.Matrix4(), ...base].forEach((m, i) => pools.setMatrixAt(i, m.clone().setPosition(m.elements[12], FLOOR_Y + 0.003, m.elements[14])));
  // the same soft pool, small, grounds the toys on the felt
  const mats = new THREE.InstancedMesh(keep(new THREE.PlaneGeometry(0.78, 0.86).rotateX(-Math.PI / 2)), pools.material, base.length);
  const lay = new THREE.Matrix4().makeTranslation(0.09, 0.004, -0.02);
  base.forEach((m, i) => mats.setMatrixAt(i, new THREE.Matrix4().multiplyMatrices(m, lay)));
  mats.renderOrder = 1;
  group.add(mats);
  own.push(mats);
  pools.renderOrder = 1;
  group.add(pools);
  own.push(pools);

  // and what is piled up in them: the same toys, coarse, one draw per species
  let toys = [];
  function stock() {
    toys.forEach((t) => { group.remove(t); t.dispose(); });
    toys = [];
    const r = rng(17), { chute } = roomOf(machine);
    const keys = Object.keys(machine.stock), giant = keys.some((k) => PRIZES[k].scale), lift = giant ? 0.05 : 0;
    const heaps = Object.fromEntries(keys.map((k) => [k, []]));
    const q = new THREE.Quaternion(), e = new THREE.Euler(), one = new THREE.Vector3(1, 1, 1);
    base.forEach((m, i) => {
      // the machines that are only half visible get fewer
      const count = giant ? 6 : i < 2 ? 12 : 7;
      for (let k = 0; k < count; k++) {
        const key = keys[Math.floor(r() * keys.length)];
        const px = -0.02 + (r() - 0.3) * 0.5, pz = (r() - 0.45) * 0.52;
        if (Math.abs(px) > ROOM.halfW - 0.13 - lift) continue;
        // a layer on the felt, then a few on top
        const high = k >= count * 0.62, x = high ? px * 0.7 + 0.04 : px, z = high ? pz * 0.7 : pz;
        if (x < chute.maxX && z > chute.minZ) continue;
        const bed = machine.step && z < machine.step.z ? machine.step.h : 0;
        q.setFromEuler(e.set((r() - 0.5) * 0.8, r() * 6.28, (r() - 0.5) * 0.8));
        heaps[key].push(new THREE.Matrix4().compose(new THREE.Vector3(x, bed + (high ? 0.15 + 2 * lift : 0.052 + lift) + r() * 0.02, z), q, one).premultiply(m));
      }
    });
    for (const [key, list] of Object.entries(heaps)) {
      if (!list.length) continue;
      const { geometry, material } = farPlush(PRIZES[key]);
      const inst = new THREE.InstancedMesh(geometry, material, list.length);
      list.forEach((m, i) => inst.setMatrixAt(i, m));
      inst.computeBoundingSphere();
      group.add(inst);
      toys.push(inst);
    }
  }

  return { group, stock, dispose() { toys.forEach((t) => t.dispose()); for (const x of own) x.dispose(); } };
}
