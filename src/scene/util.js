import * as THREE from 'three';

export function rng(seed = 1) {
  let s = seed % 2147483647 || 1;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

export function canvasTexture(w, h, draw, { repeat, srgb = true } = {}) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const tex = new THREE.CanvasTexture(c);
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  if (repeat) {
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeat[0], repeat[1]);
  }
  tex.anisotropy = 4;
  return tex;
}

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();

export function xform(geo, pos = [0, 0, 0], rot = [0, 0, 0], scale = [1, 1, 1]) {
  _q.setFromEuler(_e.set(rot[0], rot[1], rot[2]));
  _m.compose(new THREE.Vector3(...pos), _q, new THREE.Vector3(...scale));
  return geo.applyMatrix4(_m);
}

// Merge geometries into one non-indexed buffer. `colors` (optional) bakes a flat colour per input.
export function merge(geos, colors) {
  const flat = geos.map((g) => (g.index ? g.toNonIndexed() : g));
  const total = flat.reduce((n, g) => n + g.attributes.position.count, 0);
  const pos = new Float32Array(total * 3);
  const nor = new Float32Array(total * 3);
  const uv = new Float32Array(total * 2);
  const col = colors ? new Float32Array(total * 3) : null;
  const tmp = new THREE.Color();
  let o = 0;
  flat.forEach((g, i) => {
    const n = g.attributes.position.count;
    pos.set(g.attributes.position.array, o * 3);
    nor.set(g.attributes.normal.array, o * 3);
    if (g.attributes.uv) uv.set(g.attributes.uv.array, o * 2);
    if (col) {
      tmp.set(colors[i] ?? '#ffffff');
      for (let k = 0; k < n; k++) tmp.toArray(col, (o + k) * 3);
    }
    o += n;
  });
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  if (col) out.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geos.forEach((g) => g.dispose());
  flat.forEach((g) => g.dispose());
  return out;
}

// Collects static geometry by material so each material costs one draw call.
export function createBatch() {
  const buckets = new Map();
  return {
    add(mat, geo, pos, rot, scale) {
      if (!buckets.has(mat)) buckets.set(mat, []);
      buckets.get(mat).push(xform(geo, pos, rot, scale));
    },
    build(parent, { cast = false, receive = false } = {}) {
      const meshes = new Map();
      for (const [mat, list] of buckets) {
        const mesh = new THREE.Mesh(merge(list), mat);
        mesh.castShadow = cast;
        mesh.receiveShadow = receive;
        if (mat.transparent) mesh.renderOrder = 3;
        parent.add(mesh);
        meshes.set(mat, mesh);
      }
      buckets.clear();
      return meshes;
    },
  };
}

// --- plush accessories ---------------------------------------------------

// Surface kinds the fabric shader knows; 0 is the plush fabric itself.
export const TRIM = { metal: 1, satin: 2, gloss: 3, knit: 4, light: 5, felt: 6 };

/**
 * Small sewn-on hardware in model space. Everything ends up in the toy's own mesh,
 * so it costs no extra draw calls. `lo` builds the coarse version for display copies.
 */
export function trimKit(lo) {
  const list = [];
  const pick = (hi, low) => (lo ? low : hi);
  const add = (geo, kind, color) => list.push({ geo, kind: TRIM[kind], color });

  // local +z along n, +y as close to `up` as it can be
  function place(geo, p, n, spin = 0, up = [0, 1, 0]) {
    const z = new THREE.Vector3(...n).normalize();
    const x = new THREE.Vector3(...up).cross(z);
    if (x.lengthSq() < 1e-6) x.set(1, 0, 0);
    x.normalize();
    const y = z.clone().cross(x);
    const m = new THREE.Matrix4().makeBasis(x, y, z).multiply(new THREE.Matrix4().makeRotationZ(spin));
    m.setPosition(p[0], p[1], p[2]);
    return geo.applyMatrix4(m);
  }

  // flattened ball with radii a (across), b (up), c (out)
  function ball(p, n, a, b, c, kind, color, { spin = 0, w = 12, h = 8, up } = {}) {
    const geo = new THREE.SphereGeometry(1, pick(w, Math.min(w, 6)), pick(h, 4)).scale(a, b, c);
    add(place(geo, p, n, spin, up), kind, color);
  }

  function torus(p, n, radius, tube, kind, color, { sx = 1, sy = 1, sz = 1, spin = 0, seg = 18, up } = {}) {
    const geo = new THREE.TorusGeometry(radius, tube, pick(5, 3), pick(seg, 8)).scale(sx, sy, sz);
    add(place(geo, p, n, spin, up), kind, color);
  }

  function cone(p, n, radius, height, kind, color, sides = 6) {
    const geo = new THREE.ConeGeometry(radius, height, pick(sides, 3), 1, true).translate(0, height / 2, 0).rotateX(Math.PI / 2);
    add(place(geo, p, n), kind, color);
  }

  function tube(points, radius, kind, color, closed = false) {
    const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)), closed);
    const n = closed ? points.length : points.length - 1;
    add(new THREE.TubeGeometry(curve, pick(n + (closed ? 8 : n), Math.ceil(n / 2)), radius, pick(5, 3), closed), kind, color);
  }

  // flat band lying on the surface through samples { p, n }, with a little thickness
  function band(samples, half, thick, kind, color, closed = false) {
    if (lo && samples.length > 8) samples = samples.filter((_, i) => i % 3 === 0);
    const rows = closed ? [...samples, samples[0]] : samples;
    const pos = [], idx = [];
    const ring = [[-1, 1], [1, 1], [1, 0], [-1, 0]];
    const count = samples.length;
    const across = samples.map((s, i) => {
      const prev = samples[closed ? (i - 1 + count) % count : Math.max(0, i - 1)].p;
      const next = samples[closed ? (i + 1) % count : Math.min(count - 1, i + 1)].p;
      const t = new THREE.Vector3(next[0] - prev[0], next[1] - prev[1], next[2] - prev[2]);
      return new THREE.Vector3(...s.n).cross(t).normalize().toArray();
    });
    rows.forEach((s, i) => {
      const w = across[i % count];
      const h = typeof half === 'function' ? half(i / (rows.length - 1)) : half;
      // each side gets its own pair of vertices so edges stay crisp
      for (let k = 0; k < 4; k++) {
        for (const [a, t] of [ring[k], ring[(k + 1) % 4]]) {
          for (let j = 0; j < 3; j++) pos.push(s.p[j] + w[j] * a * h + s.n[j] * t * thick);
        }
      }
    });
    for (let i = 0; i + 1 < rows.length; i++) {
      for (let k = 0; k < 4; k++) {
        const a = i * 8 + k * 2, b = a + 8;
        idx.push(a, b, a + 1, a + 1, b, b + 1);
      }
    }
    if (!closed) {
      // cap both ends
      for (const [i, flip] of [[0, false], [rows.length - 1, true]]) {
        const [a, b, c, d] = [0, 2, 4, 6].map((v) => i * 8 + v);
        if (flip) idx.push(a, c, b, a, d, c);
        else idx.push(a, b, c, a, c, d);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    add(geo, kind, color);
  }

  return { lo, list, ball, torus, cone, tube, band };
}
