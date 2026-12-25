// Cushion ball bed: instanced balls that part around prizes and claw tips and darken under them.
import * as THREE from 'three';
import { CABINET } from '../config.js';
import { rng } from './util.js';

const R = 0.05;

// Height of the wall slopes under a point of the bed, 0 away from them.
function slopeAt(x, z) {
  const { halfW, halfD, chute, leftRamp, backRamp } = CABINET;
  const back = (backRamp.width - (z + halfD)) * Math.tan(backRamp.angle);
  const left = z < chute.minZ ? (leftRamp.width - (x + halfW)) * Math.tan(leftRamp.angle) : 0;
  return Math.max(0, back, left);
}

function layout(sparse) {
  const { halfW, halfD, chute, leftRamp, backRamp } = CABINET;
  const rand = rng(4242);
  const out = [];
  const step = R * 1.82;
  const layers = [
    { y: R * 0.3, off: 0, keep: 1 },
    { y: R * 0.9, off: 0.5, keep: sparse ? 0.3 : 0.55 },
  ];
  for (const layer of layers) {
    let row = 0;
    for (let z = -halfD + R + 0.03; z <= halfD - R - 0.01; z += step * 0.866, row++) {
      const shift = ((row % 2) * 0.5 + layer.off) % 1;
      for (let x = -halfW + R + 0.03 + shift * step; x <= halfW - R - 0.03; x += step) {
        const px = x + (rand() - 0.5) * 0.018;
        const pz = z + (rand() - 0.5) * 0.018;
        const keep = rand() < layer.keep || (layer.keep < 1 && (pz > 0.68 || pz < -0.7 || px > 0.98));
        if (!keep || (px < chute.maxX + R + 0.012 && pz > chute.minZ - R - 0.012)) continue;
        const ramp = slopeAt(px, pz);
        if (ramp > R * 1.5) continue;
        out.push({ x: px, y: layer.y + ramp * 0.9 + rand() * 0.012, z: pz, s: 0.9 + rand() * 0.18, c: rand() });
      }
    }
  }
  // balls that have rolled down the slopes pile up along their feet
  const pile = (x, z) => {
    if (x < chute.maxX + R + 0.012 && z > chute.minZ - R - 0.012) return;
    if (rand() < (sparse ? 0.4 : 0.7)) out.push({ x, y: R * 1.55 + rand() * 0.015, z, s: 0.9 + rand() * 0.18, c: rand() });
  };
  for (let x = -halfW + leftRamp.width + R; x < halfW - R; x += step) pile(x + (rand() - 0.5) * 0.03, -halfD + backRamp.width + rand() * 0.035);
  for (let z = -halfD + backRamp.width + R; z < chute.minZ - R; z += step) pile(-halfW + leftRamp.width + rand() * 0.035, z + (rand() - 0.5) * 0.02);
  return out;
}

export function createBallBed(parent, { sparse = false } = {}) {
  const balls = layout(sparse);
  // smooth normals keep a coarse ball round at this size; the finer one is for zoomed views
  const sphere = (detail) => {
    const g = new THREE.IcosahedronGeometry(R, detail);
    const v = new THREE.Vector3();
    for (let i = 0; i < g.attributes.position.count; i++) {
      v.fromBufferAttribute(g.attributes.position, i).normalize();
      g.attributes.normal.setXYZ(i, v.x, v.y, v.z);
    }
    return g;
  };
  const geo = sphere(1);
  const fine = sparse ? geo : sphere(2);
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.16, metalness: 0 });
  // fake translucency: light leaking through the thin shell, brightest at the rim
  mat.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      `float edge = 1.0 - abs(dot(normal, normalize(vViewPosition)));
       totalEmissiveRadiance += diffuseColor.rgb * (0.1 + 0.34 * edge * edge);
       diffuseColor.rgb *= 0.74;`
    );
  };
  const inst = new THREE.InstancedMesh(geo, mat, balls.length);
  inst.receiveShadow = true;
  inst.frustumCulled = false;
  inst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  parent.add(inst);

  const base = balls.map(() => new THREE.Color(1, 1, 1));
  const off = new Float32Array(balls.length * 4); // dx, dy, dz, shade
  const m = new THREE.Matrix4();
  const col = new THREE.Color();
  let lastKey = NaN;
  let settling = true;

  function write(i) {
    const b = balls[i];
    const k = i * 4;
    m.makeScale(b.s, b.s, b.s);
    m.setPosition(b.x + off[k], b.y + off[k + 1], b.z + off[k + 2]);
    inst.setMatrixAt(i, m);
    col.copy(base[i]).multiplyScalar(1 - off[k + 3]);
    inst.setColorAt(i, col);
  }

  function setColors(list) {
    const colors = (list?.length ? list : ['#ffffff']).map((c) => new THREE.Color(c));
    const white = new THREE.Color('#ffffff');
    balls.forEach((b, i) => {
      base[i].copy(colors[Math.floor(b.c * colors.length)]);
      // a little pearl variation between neighbours
      base[i].lerp(white, ((i * 7) % 5) * 0.035);
      write(i);
    });
    inst.instanceColor.needsUpdate = true;
    inst.instanceMatrix.needsUpdate = true;
    lastKey = NaN;
  }

  const { chute } = CABINET;

  /** spheres: flat [x, y, z, r, ...] of everything that presses into the bed. */
  function update(spheres, dt) {
    let key = spheres.length;
    for (let i = 0; i < spheres.length; i++) key += spheres[i] * (1 + (i % 13));
    if (Math.abs(key - lastKey) < 0.004 && !settling) return;
    lastKey = key;
    const near = [];
    for (let j = 0; j < spheres.length; j += 4) if (spheres[j + 1] - spheres[j + 3] < 0.16) near.push(j);
    const ease = Math.min(1, dt * 14);
    let moving = false;
    for (let i = 0; i < balls.length; i++) {
      const b = balls[i];
      let dx = 0, dy = 0, dz = 0, shade = 0;
      for (const j of near) {
        const ex = b.x - spheres[j], ez = b.z - spheres[j + 2];
        const rr = spheres[j + 3];
        const h2 = ex * ex + ez * ez;
        const reach = rr + R * 1.6;
        if (h2 > reach * reach) continue;
        const h = Math.sqrt(h2) || 1e-3;
        const gap = spheres[j + 1] - rr; // how high the underside sits
        const low = 1 - Math.min(1, Math.max(0, (gap - 0.02) / 0.13));
        shade = Math.max(shade, Math.min(1, (reach - h) / (R * 2.2)) * low * 0.36);
        const ey = b.y - spheres[j + 1];
        // nestle: a ball under the plush never pokes up past its underside
        if (h < rr * 1.12) {
          const under = spheres[j + 1] - Math.sqrt(Math.max(0, rr * rr * 1.25 - h2));
          if (under < 0.12) dy = Math.min(dy, under + 0.012 - R - b.y);
        }
        const d = Math.sqrt(h2 + ey * ey) || 1e-3;
        const over = rr + R * 0.7 - d;
        if (over <= 0) continue;
        dx += (ex / h) * over * 0.55;
        dz += (ez / h) * over * 0.55;
        dy = Math.min(dy, -over * 0.75);
      }
      const k = i * 4;
      dx = Math.max(-0.05, Math.min(0.05, dx));
      dz = Math.max(-0.05, Math.min(0.05, dz));
      dy = Math.max(-b.y - R * 0.35, Math.min(0, dy));
      // never shoved out over the chute
      if (b.x + dx < chute.maxX + R && b.z + dz > chute.minZ - R) {
        if (b.x >= chute.maxX + R) dx = chute.maxX + R - b.x;
        else dz = chute.minZ - R - b.z;
      }
      const next = [dx, dy, dz, shade];
      let changed = false;
      for (let n = 0; n < 4; n++) {
        const diff = next[n] - off[k + n];
        if (Math.abs(diff) > 0.0008) {
          off[k + n] += diff * ease;
          changed = true;
        }
      }
      if (changed) {
        write(i);
        moving = true;
      }
    }
    settling = moving;
    if (moving) {
      inst.instanceMatrix.needsUpdate = true;
      inst.instanceColor.needsUpdate = true;
    }
  }

  const setFine = (on) => {
    inst.geometry = on ? fine : geo;
  };

  return { mesh: inst, setColors, update, setFine };
}
