// Small signed-distance toolkit: smooth-blended primitives meshed with surface nets.
import * as THREE from 'three';

// Math.hypot is far slower and this runs a few million times
const len3 = (x, y, z) => Math.sqrt(x * x + y * y + z * z);

export function sphere(c, r, k = 0) {
  return { k, lo: c.map((v) => v - r), hi: c.map((v) => v + r), f: (x, y, z) => len3(x - c[0], y - c[1], z - c[2]) - r };
}

// Ellipsoid with radii [a,b,c], optionally tilted by euler angles.
export function ellipsoid(c, rad, k = 0, rot = null) {
  const R = Math.max(...rad);
  let m = null;
  if (rot) {
    const e = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...rot)).elements;
    m = [e[0], e[1], e[2], e[4], e[5], e[6], e[8], e[9], e[10]];
  }
  const [a, b, cc] = rad;
  return {
    k,
    lo: c.map((v) => v - R),
    hi: c.map((v) => v + R),
    f: (x, y, z) => {
      let dx = x - c[0], dy = y - c[1], dz = z - c[2];
      if (m) {
        const lx = m[0] * dx + m[1] * dy + m[2] * dz;
        const ly = m[3] * dx + m[4] * dy + m[5] * dz;
        dz = m[6] * dx + m[7] * dy + m[8] * dz;
        dx = lx; dy = ly;
      }
      const k0 = len3(dx / a, dy / b, dz / cc);
      const k1 = len3(dx / (a * a), dy / (b * b), dz / (cc * cc));
      return k1 > 0 ? (k0 * (k0 - 1)) / k1 : -Math.min(a, b, cc);
    },
  };
}

// Tapered capsule from a to b. flat squashes the cross-section along one axis (1 = round).
export function cone(a, b, ra, rb, k = 0, flat = [1, 1, 1]) {
  const mid = a.map((v, i) => (v + b[i]) / 2);
  const bx = (b[0] - a[0]) * flat[0], by = (b[1] - a[1]) * flat[1], bz = (b[2] - a[2]) * flat[2];
  const l2 = bx * bx + by * by + bz * bz || 1e-9;
  const s = Math.max(flat[0], flat[1], flat[2]);
  const R = Math.max(ra, rb);
  return {
    k,
    lo: a.map((v, i) => Math.min(v, b[i]) - R),
    hi: a.map((v, i) => Math.max(v, b[i]) + R),
    f: (x, y, z) => {
      // project in the unsquashed frame centred on the segment
      const px = (x - mid[0]) * flat[0] + bx / 2;
      const py = (y - mid[1]) * flat[1] + by / 2;
      const pz = (z - mid[2]) * flat[2] + bz / 2;
      let t = (px * bx + py * by + pz * bz) / l2;
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      return (len3(px - bx * t, py - by * t, pz - bz * t) - (ra + (rb - ra) * t)) / s;
    },
  };
}

// `lump` = { amp, size } makes the stuffing a little uneven, like a real toy.
// `limit` spheres are the colliders: the skin is trimmed to within OVERHANG of their union,
// so the claw and the walls never pass through what the player sees.
const OVERHANG = 0.022;
// the creases between spheres are filled by up to a quarter of this, or a toy looks like beads
const FILL = 0.12;

// distance to the colliders, creases filled
export function reach(limit, x, y, z) {
  let u = 1e9;
  for (let i = 0; i < limit.length; i++) {
    const c = limit[i].p;
    const e = len3(x - c[0], y - c[1], z - c[2]) - limit[i].r;
    const h = Math.max(FILL - Math.abs(u - e), 0) / FILL;
    u = Math.min(u, e) - h * h * FILL * 0.25;
  }
  return u;
}

export function createField(prims, grooves = [], lump = null, limit = null) {
  const wave = lump ? (Math.PI * 2) / lump.size : 0;
  return (x, y, z) => {
    let d = 1e9;
    for (let i = 0; i < prims.length; i++) {
      const p = prims[i];
      const e = p.f(x, y, z);
      if (p.k > 0) {
        const h = Math.max(p.k - Math.abs(d - e), 0) / p.k;
        d = Math.min(d, e) - h * h * p.k * 0.25;
      } else if (e < d) d = e;
    }
    // shallow creases along sewn panel planes
    for (const g of grooves) {
      const t = (x * g.n[0] + y * g.n[1] + z * g.n[2] - g.o) / g.w;
      if (t > -2.5 && t < 2.5) d += g.depth * Math.exp(-t * t);
    }
    // only near the skin, the far field is never drawn
    if (lump && d < lump.size && d > -lump.size) {
      d += lump.amp * Math.sin(x * wave + 1.3 + Math.sin(y * wave * 0.7)) * Math.sin(y * wave * 0.9 + 4.1) * Math.sin(z * wave * 1.1 + 2.2);
    }
    if (limit) {
      const u = reach(limit, x, y, z) - OVERHANG;
      const h = Math.max(0.03 - Math.abs(d - u), 0) / 0.03;
      d = Math.max(d, u) + h * h * 0.0075;
    }
    return d;
  };
}

export function gradient(f, x, y, z, out = [0, 0, 0], e = 0.003) {
  const gx = f(x + e, y, z) - f(x - e, y, z);
  const gy = f(x, y + e, z) - f(x, y - e, z);
  const gz = f(x, y, z + e) - f(x, y, z - e);
  const l = len3(gx, gy, gz) || 1;
  out[0] = gx / l; out[1] = gy / l; out[2] = gz / l;
  return out;
}

// Outermost surface hit walking back toward `from` along dir.
export function surface(f, from, dir, reach = 0.8) {
  const l = len3(...dir) || 1;
  const d = dir.map((v) => v / l);
  const at = (t) => f(from[0] + d[0] * t, from[1] + d[1] * t, from[2] + d[2] * t);
  let hi = reach;
  let lo = reach;
  while (lo > 0 && at(lo) > 0) { hi = lo; lo -= 0.008; }
  for (let i = 0; i < 14; i++) {
    const m = (lo + hi) / 2;
    if (at(m) > 0) hi = m; else lo = m;
  }
  const p = from.map((v, i) => v + d[i] * lo);
  return { p, n: gradient(f, p[0], p[1], p[2]) };
}

export function polygonise(f, prims, cell) {
  const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  for (const p of prims) {
    for (let i = 0; i < 3; i++) {
      lo[i] = Math.min(lo[i], p.lo[i]);
      hi[i] = Math.max(hi[i], p.hi[i]);
    }
  }
  for (let i = 0; i < 3; i++) { lo[i] -= cell * 2.5; hi[i] += cell * 2.5; }
  const nx = Math.ceil((hi[0] - lo[0]) / cell) + 1;
  const ny = Math.ceil((hi[1] - lo[1]) / cell) + 1;
  const nz = Math.ceil((hi[2] - lo[2]) / cell) + 1;
  const val = new Float32Array(nx * ny * nz);
  // skip whole blocks that are far from the surface
  const B = 4;
  const reach = cell * B * 1.5;
  for (let bz = 0; bz < nz; bz += B)
    for (let by = 0; by < ny; by += B)
      for (let bx = 0; bx < nx; bx += B) {
        const mid = f(lo[0] + (bx + 1.5) * cell, lo[1] + (by + 1.5) * cell, lo[2] + (bz + 1.5) * cell);
        const far = Math.abs(mid) > reach;
        for (let z = bz; z < Math.min(nz, bz + B); z++)
          for (let y = by; y < Math.min(ny, by + B); y++)
            for (let x = bx; x < Math.min(nx, bx + B); x++)
              val[x + nx * (y + ny * z)] = far ? mid : f(lo[0] + x * cell, lo[1] + y * cell, lo[2] + z * cell);
      }

  const at = (x, y, z) => x + nx * (y + ny * z);
  const vid = new Int32Array(nx * ny * nz).fill(-1);
  const pos = [], nor = [];
  const corner = [0, 0, 0, 0, 0, 0, 0, 0];
  const off = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]];
  const edges = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  const g = [0, 0, 0];
  for (let z = 0; z < nz - 1; z++)
    for (let y = 0; y < ny - 1; y++)
      for (let x = 0; x < nx - 1; x++) {
        let mask = 0;
        for (let c = 0; c < 8; c++) {
          corner[c] = val[at(x + off[c][0], y + off[c][1], z + off[c][2])];
          if (corner[c] < 0) mask |= 1 << c;
        }
        if (mask === 0 || mask === 255) continue;
        let sx = 0, sy = 0, sz = 0, n = 0;
        for (const [a, b] of edges) {
          if ((corner[a] < 0) === (corner[b] < 0)) continue;
          const t = corner[a] / (corner[a] - corner[b]);
          sx += off[a][0] + (off[b][0] - off[a][0]) * t;
          sy += off[a][1] + (off[b][1] - off[a][1]) * t;
          sz += off[a][2] + (off[b][2] - off[a][2]) * t;
          n++;
        }
        let px = lo[0] + (x + sx / n) * cell;
        let py = lo[1] + (y + sy / n) * cell;
        let pz = lo[2] + (z + sz / n) * cell;
        // pull onto the true surface for smooth silhouettes
        gradient(f, px, py, pz, g, cell * 0.6);
        const d = Math.max(-cell, Math.min(cell, f(px, py, pz)));
        px -= g[0] * d; py -= g[1] * d; pz -= g[2] * d;
        vid[at(x, y, z)] = pos.length / 3;
        pos.push(px, py, pz);
        nor.push(g[0], g[1], g[2]);
      }

  const idx = [];
  const quad = (a, b, c, d, flip) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    if (flip) idx.push(a, c, b, b, c, d);
    else idx.push(a, b, c, c, b, d);
  };
  for (let z = 1; z < nz - 1; z++)
    for (let y = 1; y < ny - 1; y++)
      for (let x = 1; x < nx - 1; x++) {
        const s = val[at(x, y, z)] < 0;
        if (s !== val[at(x + 1, y, z)] < 0)
          quad(vid[at(x, y - 1, z - 1)], vid[at(x, y, z - 1)], vid[at(x, y - 1, z)], vid[at(x, y, z)], !s);
        if (s !== val[at(x, y + 1, z)] < 0)
          quad(vid[at(x - 1, y, z - 1)], vid[at(x - 1, y, z)], vid[at(x, y, z - 1)], vid[at(x, y, z)], !s);
        if (s !== val[at(x, y, z + 1)] < 0)
          quad(vid[at(x - 1, y - 1, z)], vid[at(x, y - 1, z)], vid[at(x - 1, y, z)], vid[at(x, y, z)], !s);
      }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setIndex(idx);
  return geo;
}
