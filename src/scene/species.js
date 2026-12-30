// Anatomy of each plush. Everything is anchored on the spheres from getPlushShape(),
// so retuned physics numbers move the fabric with them.
import { sphere, ellipsoid, cone, createField, surface } from './sdf.js';

const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a) => mul(a, 1 / (Math.hypot(...a) || 1));

const INK = '#241612';

function mix(a, b, t) {
  const n = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const x = n(a), y = n(b);
  return `#${x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join('')}`;
}

// --- mark builders -------------------------------------------------------

function frame(n, up = [0, 1, 0]) {
  let u = cross(up, n);
  if (Math.hypot(...u) < 1e-3) u = cross([1, 0, 0], n);
  u = norm(u);
  return [u, norm(cross(n, u))];
}

// Painter: collects marks and keeps them attached to the current surface.
function painter(r) {
  const marks = [];
  const push = (type, c, n, a, b, color, o = {}) => {
    const [u, v] = frame(n, o.up);
    const spin = o.spin || 0;
    const cs = Math.cos(spin), sn = Math.sin(spin);
    const U = add(mul(u, cs), mul(v, sn));
    const V = add(mul(v, cs), mul(u, -sn));
    marks.push({ type, c, U: mul(U, 1 / a), V: mul(V, 1 / b), color, depth: o.depth ?? Math.max(a, b, 0.14 * r), aux: o.aux, span: o.span });
  };
  return {
    marks,
    // sewn-on colour patch: an ellipsoid region (a across, b up, depth along n)
    patch: (c, rad, color, stitch = true, n = [0, 0, 1], o = {}) =>
      push(0, c, n, rad[0], rad[1], color, { ...o, depth: rad[2], aux: o.soft ? -o.soft : stitch ? 1 : 0 }),
    // keep fur off a spot, so that hardware and eyes are not buried
    shave: (c, rad, n = [0, 0, 1]) => push(6, c, n, rad[0], rad[1], '#000000', { depth: rad[2] }),
    star: (s, a, color, o = {}) => push(o.metal ? 23 : 7, s.p, s.n, a, a, color, o),
    heart: (s, a, color, o = {}) => push(o.metal ? 24 : 8, s.p, s.n, a, a, color, o),
    oval: (s, a, b, color, o) => push(1, s.p, s.n, a, b, color, o),
    blush: (s, a, b, color) => push(3, s.p, s.n, a, b, color),
    glint: (s, a) => push(4, s.p, s.n, a, a, '#ffffff'),
    arc: (c, n, radius, thick, span, color, o) => push(2, c, n, radius, radius, color, { ...o, aux: thick / radius, span }),
    line: (s, half, thick, color, o = {}) => push(o.metal ? 21 : 5, s.p, s.n, half, thick, color, { ...o, aux: half / thick }),
  };
}

// Pair of glossy embroidered eyes looking along `fwd` from the head centre.
function eyes(P, f, head, fwd, side, spread, lift, a, b, color = INK) {
  for (const s of [-1, 1]) {
    const hit = surface(f, head, add(add(fwd, mul(side, s * spread)), [0, lift, 0]));
    P.oval(hit, a, b, color);
    const [u, v] = frame(hit.n);
    P.glint({ p: add(add(hit.p, mul(u, a * 0.32)), mul(v, b * 0.36)), n: hit.n }, a * 0.36);
    P.glint({ p: add(add(hit.p, mul(u, -a * 0.34)), mul(v, -b * 0.42)), n: hit.n }, a * 0.17);
  }
}

// Little "w" mouth with a stitch up to the nose.
function catMouth(P, hit, r, color = INK, k = 1) {
  const [u, v] = frame(hit.n);
  P.line({ p: add(hit.p, mul(v, 0.045 * r * k)), n: hit.n }, 0.055 * r * k, 0.016 * r, color, { spin: Math.PI / 2 });
  for (const s of [-1, 1]) {
    const c = add(add(hit.p, mul(u, s * 0.068 * r * k)), mul(v, 0.052 * r * k));
    P.arc(c, hit.n, 0.068 * r * k, 0.018 * r, 1.4, color);
  }
}

const by = (list, i) => [...list].sort((a, b) => a.p[i] - b.p[i]);

const GOLD = '#f6c458';

// Where safety eyes sit: low on the face, wide apart, looking a little forward.
function eyeSpots(f, head, spread, lift, fwd = [0, 0, 1], side = [1, 0, 0]) {
  return [-1, 1].map((s) => {
    const hit = surface(f, head, add(add(fwd, mul(side, s * spread)), [0, lift, 0]));
    return { p: hit.p, n: norm(add(hit.n, mul(fwd, 0.7))), s };
  });
}

// Glossy domed eyes with sewn-on catchlights and, on the finer toys, a coloured iris.
function beadEyes(T, spots, a, b, color, iris) {
  for (const spot of spots) {
    const n = spot.n;
    const [u, v] = frame(n);
    const deep = a * 0.55;
    const c = add(spot.p, mul(n, a * 0.08));
    const on = (x, y, lift) => {
      const z = deep * Math.sqrt(Math.max(0.05, 1 - (x / a) ** 2 - (y / b) ** 2)) + lift;
      return add(add(add(c, mul(u, x)), mul(v, y)), mul(n, z));
    };
    T.ball(c, n, a, b, deep, 'gloss', color);
    if (iris) T.ball(on(0, -b * 0.46, -deep * 0.2), n, a * 0.66, b * 0.38, deep * 0.34, 'gloss', iris);
    T.ball(on(a * 0.28, b * 0.34, 0), n, a * 0.31, a * 0.34, a * 0.1, 'light', '#ffffff', { w: 9, h: 6 });
    if (!T.lo) T.ball(on(-a * 0.36, -b * 0.36, 0), n, a * 0.14, a * 0.14, a * 0.07, 'light', '#ffffff', { w: 7, h: 5 });
  }
}

const shaveEyes = (P, spots, a, b) => spots.forEach((e) => P.shave(e.p, [a * 1.2, b * 1.2, a * 1.6], e.n));

// Samples around a neck or waist: hits walking in from a circle about `c`, square to `axis`.
function girth(f, c, axis = [0, 1, 0], count = 28, lift = 0) {
  const up = norm(axis);
  const front = norm(sub([0, 0, 1], mul(up, up[2])));
  const side = cross(up, front);
  return Array.from({ length: count }, (_, i) => {
    const t = (i / count) * Math.PI * 2;
    const hit = surface(f, c, add(mul(front, Math.cos(t)), mul(side, Math.sin(t))));
    return { p: add(hit.p, mul(hit.n, lift)), n: hit.n };
  });
}

// A tied bow facing `n` at p: two loops, two forked tails and a knot.
function bow(T, p, n, k, color, shade = color) {
  const [u, v] = frame(n);
  const at = (x, y, z) => add(add(add(p, mul(u, x * k)), mul(v, y * k)), mul(n, z * k));
  for (const s of [-1, 1]) {
    T.torus(at(s * 0.6, 0.04, 0.02), n, 0.36 * k, 0.17 * k, 'satin', color, { sx: 1.35, sy: 0.82, sz: 0.62, spin: s * 0.32 });
    const tail = [[0.12, -0.12, 0.1], [0.32, -0.52, 0.16], [0.52, -0.98, 0.12]].map(([x, y, z]) => ({ p: at(s * x, y, z), n }));
    T.band(tail, (t) => k * (0.14 + 0.1 * t), 0.06 * k, 'satin', shade);
  }
  T.ball(at(0, 0, 0.12), n, 0.27 * k, 0.24 * k, 0.2 * k, 'satin', color);
}

// A little crown of points and jewels standing on p.
function crown(T, p, up, R, gems) {
  const n = norm(up);
  const [u, v] = frame(n);
  const ring = (ang, rad, h) => add(add(add(p, mul(u, Math.cos(ang) * rad)), mul(v, Math.sin(ang) * rad)), mul(n, h));
  const hoop = (h, rad, tube) => T.tube(Array.from({ length: 12 }, (_, i) => ring((i / 12) * Math.PI * 2, rad, h)), tube, 'metal', GOLD, true);
  hoop(0, R, R * 0.16);
  if (!T.lo) hoop(R * 0.34, R * 1.02, R * 0.11);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + Math.PI / 2;
    T.cone(ring(a, R, R * 0.12), n, R * 0.27, R * 1.02, 'metal', GOLD);
    if (T.lo) continue;
    T.ball(ring(a, R, R * 1.18), n, R * 0.14, R * 0.14, R * 0.14, 'metal', '#fff0c0', { w: 6, h: 4 });
    T.ball(ring(a + Math.PI / 6, R * 1.12, R * 0.18), norm(sub(ring(a + Math.PI / 6, R * 2, 0), p)), R * 0.14, R * 0.17, R * 0.1, 'gloss', gems[i % gems.length], { w: 6, h: 4 });
  }
}

// A felt daisy lying on p.
function daisy(T, p, n, k, petal, heart) {
  const [u, v] = frame(n);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const c = add(add(add(p, mul(u, Math.cos(a) * k)), mul(v, Math.sin(a) * k)), mul(n, k * 0.1));
    T.ball(c, n, k * 0.68, k * 0.46, k * 0.24, 'felt', petal, { spin: a, w: 10, h: 6 });
  }
  T.ball(add(p, mul(n, k * 0.3)), n, k * 0.55, k * 0.55, k * 0.34, 'felt', heart);
}

// --- species -------------------------------------------------------------

// Where a body is cut into jointed pieces the skin is still one: the spheres of the body and of its heavy pieces.
const spheres = (shape) => [...shape.core, ...shape.parts.filter((p) => p.solid).flatMap((p) => p.spheres.map((s) => ({ r: s.r, p: add(p.origin, s.p) })))];

// Caramel kuma, tier 2: frosted teddy pile, velvet ribbon, heart charm and embroidery.
function bear(spec, shape, r) {
  const row = spheres(shape);
  const big = by(row.filter((s) => s.r > 0.6 * r), 1);
  const body = big[0], head = big[big.length - 1];
  const small = row.filter((s) => s.r <= 0.6 * r);
  const ears = small.filter((s) => s.p[1] > head.p[1]);
  const feet = small.filter((s) => s.p[1] <= head.p[1]);
  const B = body.p, H = head.p, Rb = body.r, Rh = head.r;
  const at = (c, x, y, z) => add(c, [x * r, y * r, z * r]);
  const muzzle = at(H, 0, -0.29, 0);
  muzzle[2] += Rh * 0.85;

  const prims = [
    ellipsoid(B, [Rb * 1.03, Rb, Rb * 0.93]),
    cone(at(B, 0, 0.15, 0), at(B, 0, 0.72, 0.02), 0.74 * r, 0.5 * r, 0.3 * r),
    ellipsoid(H, [Rh * 1.09, Rh * 0.98, Rh * 0.97], 0.12 * r),
    sphere(at(H, -0.36, -0.3, 0.23), 0.42 * r, 0.22 * r),
    sphere(at(H, 0.36, -0.3, 0.23), 0.42 * r, 0.22 * r),
    ellipsoid(muzzle, [0.36 * r, 0.25 * r, 0.24 * r], 0.07 * r),
    sphere(at(B, 0, -0.3, -0.76), 0.24 * r, 0.1 * r),
  ];
  for (const e of ears) prims.push(ellipsoid(e.p, [e.r * 1.16, e.r * 1.16, e.r * 0.72], 0.1 * r));
  for (const ft of feet) {
    const s = Math.sign(ft.p[0] - B[0]);
    prims.push(cone(at(B, s * 0.36, -0.42, 0.28), at(ft.p, 0, 0, -0.14), 0.42 * r, 0.33 * r, 0.14 * r));
    prims.push(ellipsoid(ft.p, [ft.r * 1.02, ft.r * 1.06, ft.r * 1.05], 0.08 * r));
  }
  const grooves = [{ n: [1, 0, 0], o: B[0], w: 0.045 * r, depth: 0.028 * r }];
  const lump = { amp: 0.014 * r, size: 0.95 * r };
  const f = createField(prims, grooves, lump, shape.limit);

  const P = painter(r);
  const fur = '#c98a55', cream = '#fff0d8', pad = '#f2a296', nose = '#4a2418';
  const ribbon = '#e4506c', ribbonDark = '#c93a59';
  P.patch(at(B, 0, -0.1, Rb / r * 0.93), [0.6 * r, 0.62 * r, 0.5 * r], cream);
  P.patch(at(muzzle, 0, -0.01, 0.1), [0.42 * r, 0.3 * r, 0.34 * r], cream, false, [0, 0, 1], { soft: 0.14 });
  for (const e of ears) P.patch(at(e.p, 0, -0.04, e.r / r * 0.72), [e.r * 0.66, e.r * 0.66, e.r * 0.45], '#ffd9c2', false, [0, 0, 1], { soft: 0.2 });
  for (const ft of feet) {
    P.patch(at(ft.p, 0, 0, ft.r / r * 1.06), [ft.r * 0.8, ft.r * 0.84, ft.r * 0.5], cream);
    P.patch(at(ft.p, 0, -0.07, ft.r / r * 1.06), [0.16 * r, 0.14 * r, 0.3 * r], pad, false);
    for (const [x, y] of [[-0.17, 0.11], [0, 0.18], [0.17, 0.11]]) {
      P.patch(at(ft.p, x, y, ft.r / r * 1.02), [0.07 * r, 0.075 * r, 0.3 * r], pad, false);
    }
  }
  // a stitched heart on the tummy
  P.heart(surface(f, B, [0, -0.14, 1]), 0.17 * r, '#f07a86');

  const eyesAt = eyeSpots(f, H, 0.47, -0.04);
  shaveEyes(P, eyesAt, 0.098 * r, 0.11 * r);
  catMouth(P, surface(f, muzzle, [0, -0.26, 1]), r, nose, 0.8);
  for (const s of [-1, 1]) P.blush(surface(f, H, [s * 0.68, -0.26, 0.72]), 0.2 * r, 0.13 * r, '#ff7f8e');

  const neckY = B[1] + (H[1] - B[1]) * 0.45;
  const neck = girth(f, [B[0], neckY, B[2]], [0, 1, 0], 30, 0.012 * r);
  const knot = surface(f, [B[0], neckY, B[2]], [0, -0.04, 1]);
  const dress = (T) => {
    beadEyes(T, eyesAt, 0.098 * r, 0.11 * r, '#22100c', '#7a3a1c');
    const tip = surface(f, muzzle, [0, 0.34, 1]);
    T.ball(add(tip.p, mul(tip.n, 0.012 * r)), norm(add(tip.n, [0, 0, 1])), 0.11 * r, 0.075 * r, 0.06 * r, 'gloss', nose);
    T.band(neck, 0.075 * r, 0.022 * r, 'satin', ribbon, true);
    const front = add(knot.p, [0, 0, 0.04 * r]);
    bow(T, front, [0, 0.05, 1], 0.3 * r, ribbon, ribbonDark);
    // gold heart charm under the knot
    const charm = add(front, [0, -0.2 * r, 0.06 * r]);
    if (!T.lo) T.torus(add(charm, [0, 0.085 * r, -0.01 * r]), [1, 0, 0.3], 0.035 * r, 0.012 * r, 'metal', GOLD, { seg: 10 });
    for (const s of [-1, 1]) T.ball(add(charm, [s * 0.033 * r, 0.018 * r, 0]), [0, 0, 1], 0.052 * r, 0.052 * r, 0.035 * r, 'metal', GOLD);
    T.cone(add(charm, [0, 0.005 * r, 0]), [0, -1, 0], 0.078 * r, 0.085 * r, 'metal', GOLD, 8);
  };

  const arms = shape.parts.filter((p) => !p.solid);
  const parts = arms.map((p) => armPart(p, r, { base: 0.82, mid: 0.98, end: 0.9, reach: 0.12, flat: [1, 1, 1] }));
  for (const p of arms) {
    // paw pad on the front of each arm
    const c = add(p.pivot, p.spheres[0].p);
    P.patch([c[0], c[1] - 0.04 * r, c[2] + p.spheres[0].r], [0.21 * r, 0.21 * r, 0.16 * r], cream);
  }

  return {
    prims, grooves, lump, marks: P.marks, seams: [{ n: [1, 0, 0], o: B[0] }], parts, dress,
    base: fur, furLen: 0.042 * r, density: 235, frost: 0.1, grain: 0.7, maxFur: 6,
    tag: surface(f, B, [-0.9, -0.35, 0.3]),
  };
}

function armPart(part, r, o) {
  const pv = part.pivot;
  const c = add(pv, part.spheres[0].p);
  const R = part.spheres[0].r;
  const dir = norm(part.spheres[0].p);
  const tip = add(c, mul(dir, R * o.reach));
  return {
    key: part.key,
    prims: [cone(pv, c, R * o.base, R * o.mid, 0, o.flat), cone(c, tip, R * o.mid, R * o.end, 0.1 * r, o.flat)],
  };
}

// Berry usagi, tier 3: long silky pile, lace collar, satin bow with a jewel, a tiara.
function bunny(spec, shape, r) {
  const big = by(shape.core, 1);
  const body = big[0], head = big[big.length - 1];
  const B = body.p, H = head.p, Rb = body.r, Rh = head.r;
  const at = (c, x, y, z) => add(c, [x * r, y * r, z * r]);

  const prims = [
    ellipsoid(at(B, 0, -0.02, 0), [Rb * 0.99, Rb * 1.04, Rb * 0.92]),
    cone(at(B, 0, 0.3, 0), at(B, 0, 0.82, 0.04), 0.7 * r, 0.62 * r, 0.26 * r),
    ellipsoid(H, [Rh * 1.13, Rh * 0.98, Rh * 0.98], 0.13 * r),
    sphere(at(H, -0.36, -0.27, 0.25), 0.42 * r, 0.22 * r),
    sphere(at(H, 0.36, -0.27, 0.25), 0.42 * r, 0.22 * r),
    sphere(at(B, 0, -0.3, -0.72), 0.31 * r, 0.05 * r),
  ];
  for (const s of [-1, 1]) {
    prims.push(cone(at(B, s * 0.6, 0.36, 0.28), at(B, s * 0.46, -0.1, 0.7), 0.25 * r, 0.2 * r, 0.05 * r));
    prims.push(ellipsoid(at(B, s * 0.4, -0.52, 0.56), [0.28 * r, 0.24 * r, 0.32 * r], 0.05 * r, [0, s * 0.22, 0]));
  }
  // as thick at the neck as the collider that fills it
  for (const c of shape.support) prims.push(sphere(c.p, c.r * 0.94, 0.14 * r));
  const grooves = [{ n: [1, 0, 0], o: B[0], w: 0.045 * r, depth: 0.025 * r }];
  const lump = { amp: 0.012 * r, size: 0.9 * r };
  const f = createField(prims, grooves, lump, shape.limit);

  const P = painter(r);
  const white = '#fdeef2', satin = '#9d7ae4', satinDark = '#825cd0', rose = '#e2618c';
  const feather = { soft: 0.18 };
  P.patch(at(B, 0, -0.12, Rb / r * 0.9), [0.55 * r, 0.58 * r, 0.45 * r], white, false, [0, 0, 1], feather);
  P.patch(at(H, 0, -0.31, Rh / r * 0.9), [0.38 * r, 0.24 * r, 0.34 * r], white, false, [0, 0, 1], feather);
  P.patch(at(B, 0, -0.3, -0.76), [0.39 * r, 0.39 * r, 0.39 * r], white, false);
  for (const s of [-1, 1]) {
    P.patch(at(B, s * 0.42, -0.52, 0.86), [0.2 * r, 0.19 * r, 0.2 * r], white);
    P.patch(at(B, s * 0.46, -0.1, 0.88), [0.16 * r, 0.17 * r, 0.2 * r], white, false);
  }
  // gold thread blossoms on the foot pads and tummy
  for (const s of [-1, 1]) P.heart(surface(f, at(B, s * 0.41, -0.53, 0.56), [s * 0.1, 0, 1]), 0.09 * r, rose);
  for (const [x, y, k] of [[-0.3, -0.36, 0.13], [-0.14, -0.54, 0.075], [0.34, -0.3, 0.07]]) {
    P.star(surface(f, B, [x, y, 1]), k * r, GOLD, { metal: true });
  }

  const eyesAt = eyeSpots(f, H, 0.5, -0.06);
  shaveEyes(P, eyesAt, 0.112 * r, 0.14 * r);
  P.heart(surface(f, H, [0, -0.24, 1]), 0.068 * r, '#e5527f');
  catMouth(P, surface(f, H, [0, -0.42, 1]), r, '#9a3355', 0.72);
  for (const s of [-1, 1]) P.blush(surface(f, H, [s * 0.68, -0.3, 0.7]), 0.21 * r, 0.14 * r, '#ff5f92');

  const neckY = B[1] + (H[1] - B[1]) * 0.5;
  const neck = girth(f, [B[0], neckY, B[2]], [0, 1, 0], 30, 0.012 * r);
  const lace = girth(f, [B[0], neckY - 0.085 * r, B[2]], [0, 1, 0], 24);
  const knot = surface(f, [B[0], neckY, B[2]], [0, -0.04, 1]);
  const dress = (T) => {
    beadEyes(T, eyesAt, 0.112 * r, 0.14 * r, '#33101f', '#c94f86');
    // scalloped lace under the ribbon
    lace.forEach((q, i) => {
      if (!T.lo || i % 2 === 0) T.ball(add(q.p, mul(q.n, 0.01 * r)), q.n, T.lo ? 0.17 * r : 0.11 * r, 0.11 * r, 0.035 * r, 'felt', '#ffffff', { w: 7, h: 4 });
    });
    T.band(neck, 0.07 * r, 0.026 * r, 'satin', satin, true);
    const front = add(knot.p, [0, -0.02 * r, 0.04 * r]);
    bow(T, front, [0, 0.05, 1], 0.33 * r, satin, satinDark);
    const jewel = add(front, [0, 0, 0.07 * r]);
    T.torus(jewel, [0, 0, 1], 0.082 * r, 0.024 * r, 'metal', GOLD);
    T.ball(jewel, [0, 0, 1], 0.075 * r, 0.075 * r, 0.05 * r, 'gloss', '#ff4f9a');
    T.ball(add(jewel, [0.024 * r, 0.028 * r, 0.048 * r]), [0, 0, 1], 0.02 * r, 0.02 * r, 0.008 * r, 'light', '#ffffff', { w: 7, h: 5 });
    // tiara lying along the brow
    const brow = [-0.34, -0.23, -0.115, 0, 0.115, 0.23, 0.34].map((x) => surface(f, H, [x, 0.56 - x * x * 0.55, 0.83]));
    T.tube(brow.map((q) => add(q.p, mul(q.n, 0.034 * r))), 0.03 * r, 'metal', GOLD);
    for (const [i, h] of [[1, 0.15], [3, 0.27], [5, 0.15]]) {
      const q = brow[i];
      const [, v] = frame(q.n);
      const foot = add(q.p, mul(q.n, 0.035 * r));
      T.cone(foot, norm(add(v, mul(q.n, 0.12))), 0.06 * r, h * r, 'metal', GOLD);
      if (T.lo) continue;
      T.ball(add(foot, mul(v, h * r)), q.n, 0.038 * r, 0.038 * r, 0.038 * r, 'metal', '#fff2cc', { w: 6, h: 4 });
      T.ball(add(foot, mul(q.n, 0.026 * r)), q.n, 0.056 * r, 0.066 * r, 0.032 * r, 'gloss', i === 3 ? '#ff4f9a' : '#8fd8ff', { w: 7, h: 5 });
    }
  };

  const parts = shape.parts.map((part) => {
    const s0 = add(part.pivot, part.spheres[0].p);
    const s1 = add(part.pivot, part.spheres[part.spheres.length - 1].p);
    const R0 = part.spheres[0].r;
    const R1 = part.spheres[part.spheres.length - 1].r;
    const root = add(part.pivot, mul(part.spheres[0].p, -0.35));
    const flat = [1, 1, 1.55];
    const axis = norm(sub(s1, s0));
    const mid = add(mul(add(s0, s1), 0.5), [0, 0, R0 * 0.55]);
    P.patch(mid, [R0 * 0.56, Math.hypot(...sub(s1, s0)) * 0.74, R0 * 0.62], '#ffd3e0', true, [0, 0, 1], { up: axis });
    return { key: part.key, prims: [cone(root, s0, R0 * 0.8, R0 * 1.04, 0, flat), cone(s0, s1, R0 * 1.04, R1 * 1.05, 0.04 * r, flat)] };
  });
  const ear = shape.parts[shape.parts.length - 1];
  const flower = add(add(ear.pivot, ear.spheres[0].p), [0.02 * r, 0.05 * r, ear.spheres[0].r * 0.64]);
  P.star({ p: flower, n: [0, 0, 1] }, 0.15 * r, GOLD, { metal: true });
  P.star({ p: flower, n: [0, 0, 1] }, 0.11 * r, GOLD, { metal: true, spin: Math.PI / 4 });

  return {
    prims, grooves, lump, marks: P.marks, seams: [{ n: [1, 0, 0], o: B[0] }], parts, dress,
    base: '#f298b6', furLen: 0.084 * r, density: 215, silk: 1, frost: 0.1, grain: 0.35, sparkle: 0.45, maxFur: 6, cellScale: 1.08,
    tag: surface(f, B, [-0.9, -0.35, 0.3]),
  };
}

// Sky penguin, tier 2: short plush, knitted scarf with pompoms, silver snowflakes.
function penguin(spec, shape, r) {
  const big = by(shape.core, 1);
  const body = big[0], head = big[big.length - 1];
  const B = body.p, H = head.p, Rb = body.r, Rh = head.r;
  const at = (c, x, y, z) => add(c, [x * r, y * r, z * r]);
  const beak = at(H, 0, -0.22, Rh / r * 0.93);

  const prims = [
    ellipsoid(B, [Rb * 1.02, Rb * 1.03, Rb * 0.97]),
    ellipsoid(H, [Rh * 1.12, Rh * 0.98, Rh * 0.99], 0.42 * r),
    cone(at(H, 0, Rh / r * 0.82, 0), at(H, 0.1, Rh / r + 0.11, 0.02), 0.13 * r, 0.035 * r, 0.09 * r),
    ellipsoid(beak, [0.19 * r, 0.1 * r, 0.21 * r], 0.035 * r),
  ];
  for (const s of [-1, 1]) {
    prims.push(sphere(at(H, s * 0.31, -0.27, 0.31), 0.35 * r, 0.24 * r));
    prims.push(ellipsoid(at(B, s * 0.46, -0.9, 0.56), [0.3 * r, 0.14 * r, 0.38 * r], 0.035 * r, [0, s * 0.3, 0]));
  }
  // the flattened seat it rests on
  for (const c of shape.support) if (c.r > 0.3 * r) prims.push(sphere(c.p, c.r, 0.12 * r));
  const grooves = [{ n: [1, 0, 0], o: B[0], w: 0.045 * r, depth: 0.018 * r }];
  const lump = { amp: 0.012 * r, size: 1.0 * r };
  const f = createField(prims, grooves, lump, shape.limit);

  const P = painter(r);
  const white = '#fdf6ec', orange = '#ffb53c', knit = '#ef5d7c', cream = '#fff0da', silver = '#aad4ff';
  P.patch(at(B, 0, -0.04, Rb / r * 0.82), [0.76 * r, 0.86 * r, 0.56 * r], white);
  for (const s of [-1, 1]) P.patch(at(H, s * 0.25, -0.02, Rh / r * 0.8), [0.38 * r, 0.38 * r, 0.44 * r], white, false);
  P.patch(at(H, 0, -0.28, Rh / r * 0.76), [0.56 * r, 0.3 * r, 0.48 * r], white, false);
  P.patch(beak, [0.23 * r, 0.135 * r, 0.25 * r], orange, false);
  for (const s of [-1, 1]) P.patch(at(B, s * 0.46, -0.9, 0.56), [0.36 * r, 0.19 * r, 0.45 * r], orange, false);
  P.line(surface(f, beak, [0, -0.06, 1]), 0.11 * r, 0.011 * r, '#b9610a');
  // silver thread snowflakes
  for (const [x, y, k] of [[0.26, -0.3, 0.15], [-0.34, -0.56, 0.085]]) {
    const hit = surface(f, B, [x, y, 1]);
    for (const spin of [0, Math.PI / 3, -Math.PI / 3]) P.line(hit, k * r, 0.017 * r, silver, { spin, metal: true });
  }

  const eyesAt = eyeSpots(f, H, 0.42, -0.02);
  shaveEyes(P, eyesAt, 0.095 * r, 0.11 * r);
  for (const s of [-1, 1]) P.blush(surface(f, H, [s * 0.66, -0.27, 0.72]), 0.19 * r, 0.12 * r, '#ff7392');

  const neckY = B[1] + (H[1] - B[1]) * 0.47;
  const centre = [B[0], neckY, B[2]];
  const scarf = girth(f, centre, [0, 1, 0], 30, 0.022 * r);
  const stripe = girth(f, centre, [0, 1, 0], 30, 0.062 * r);
  const tail = [0.02, -0.14, -0.3, -0.46].map((y) => {
    const q = surface(f, [B[0] - 0.36 * r, neckY + y * r, B[2]], [0, 0, 1]);
    return { p: add(q.p, mul(q.n, (0.05 - y * 0.02) * r)), n: q.n };
  });
  const dress = (T) => {
    beadEyes(T, eyesAt, 0.095 * r, 0.11 * r, '#0d1630', '#3563b8');
    T.band(scarf, 0.12 * r, 0.04 * r, 'knit', knit, true);
    T.tube(stripe.map((q) => q.p), 0.026 * r, 'knit', cream, true);
    T.band(tail, 0.13 * r, 0.04 * r, 'knit', knit);
    const end = tail[tail.length - 1], mid = tail[2];
    T.tube([-1, 0, 1].map((x) => add(mid.p, [x * 0.13 * r, 0, mid.n[2] * 0.042 * r])), 0.022 * r, 'knit', cream);
    for (const x of [-0.075, 0.075]) T.ball(add(end.p, [x * r, -0.055 * r, 0.01 * r]), end.n, 0.075 * r, 0.075 * r, 0.065 * r, 'knit', cream, { w: 8, h: 6 });
  };

  const parts = shape.parts.map((p) => armPart(p, r, { base: 0.62, mid: 0.9, end: 0.34, reach: 0.72, flat: [1, 1, 1.5] }));
  return {
    prims, grooves, lump, marks: P.marks, seams: [{ n: [1, 0, 0], o: B[0] }], parts, dress,
    base: '#74b4e8', furLen: 0.028 * r, density: 250, frost: 0.08, grain: 0.55, maxFur: 6,
    tag: surface(f, B, [-0.8, -0.4, -0.1]),
  };
}

// Matcha kaeru, tier 1: soft mochi fleece and a felt daisy.
function frog(spec, shape, r) {
  const base = shape.core.filter((s) => s.r > 0.6 * r);
  const domes = shape.core.filter((s) => s.r <= 0.6 * r);
  const mid = mul(base.reduce((a, s) => add(a, s.p), [0, 0, 0]), 1 / base.length);
  const front = by(base, 2)[base.length - 1];
  const at = (c, x, y, z) => add(c, [x * r, y * r, z * r]);

  const prims = base.map((s, i) => sphere(s.p, s.r, i ? 0.55 * r : 0));
  prims.push(ellipsoid(at(mid, 0, 0.06, 0.12), [1.48 * r, 0.86 * r, 1.23 * r], 0.4 * r));
  for (const e of domes) prims.push(sphere(e.p, e.r * 1.02, 0.14 * r));
  const belly = at(front.p, 0, -0.4, 0.42);
  prims.push(ellipsoid(belly, [0.8 * r, 0.58 * r, 0.55 * r], 0.07 * r));
  const toes = [], hands = [];
  for (const s of [-1, 1]) {
    // arm coming round the side with a three fingered hand on the belly
    const hand = at(front.p, s * 0.6, -0.42, 0.76);
    hands.push(hand);
    prims.push(cone(at(front.p, s * 0.82, 0, 0.22), at(hand, s * 0.04, 0.05, -0.04), 0.24 * r, 0.15 * r, 0.05 * r));
    prims.push(ellipsoid(hand, [0.21 * r, 0.14 * r, 0.14 * r], 0.04 * r));
    for (const t of [-1, 0, 1]) {
      prims.push(cone(hand, at(hand, t * 0.17 - s * 0.03, -0.13 + Math.abs(t) * 0.03, 0.03), 0.08 * r, 0.085 * r, 0.025 * r));
    }
    // splayed foot, tucked beside the belly
    const foot = at(front.p, s * 0.82, -0.48, 0.22);
    toes.push(foot);
    prims.push(cone(at(front.p, s * 0.7, -0.3, -0.35), foot, 0.36 * r, 0.2 * r, 0.1 * r));
    prims.push(ellipsoid(foot, [0.27 * r, 0.17 * r, 0.28 * r], 0.06 * r, [0, s * 0.6, 0]));
    for (const t of [-1, 0, 1]) {
      const tip = at(foot, s * 0.06 + t * 0.18, -0.03, 0.24 - Math.abs(t) * 0.07);
      prims.push(cone(foot, tip, 0.11 * r, 0.1 * r, 0.03 * r));
    }
  }
  const grooves = [];
  const lump = { amp: 0.012 * r, size: 1.1 * r };
  const f = createField(prims, grooves, lump, shape.limit);

  const P = painter(r);
  const cream = '#fff5d6', ink = '#173a22';
  P.patch(at(belly, 0, -0.02, 0.28), [0.6 * r, 0.52 * r, 0.62 * r], cream, false, [0, 0, 1], { soft: 0.12 });
  const web = mix(spec.color, cream, 0.34);
  for (const hand of hands) P.patch(at(hand, 0, -0.07, 0.03), [0.29 * r, 0.21 * r, 0.25 * r], web, false, [0, 0, 1], { soft: 0.35 });
  for (const foot of toes) P.patch(at(foot, Math.sign(foot[0] - mid[0]) * 0.12, 0, 0.12), [0.4 * r, 0.28 * r, 0.4 * r], web, false, [0, 0, 1], { soft: 0.35 });
  for (const e of domes) {
    const s = Math.sign(e.p[0] - mid[0]);
    // big round bead-dark eyes, set low on the bumps with a thin cream rim
    const rim = surface(f, e.p, [s * 0.1, -0.08, 1]);
    P.patch(rim.p, [0.25 * r, 0.27 * r, 0.26 * r], cream, false, rim.n);
    P.oval(rim, 0.19 * r, 0.215 * r, '#14261a');
    const [u, v] = frame(rim.n);
    P.glint({ p: add(add(rim.p, mul(u, 0.062 * r)), mul(v, 0.082 * r)), n: rim.n }, 0.072 * r);
    P.glint({ p: add(add(rim.p, mul(u, -0.07 * r)), mul(v, -0.085 * r)), n: rim.n }, 0.033 * r);
  }
  // a little "w" smile with a tongue tip, tucked right under the nose
  const face = surface(f, at(mid, 0, 0.3, 0.3), [0, 0, 1], 0.9);
  const mouth = surface(f, at(mid, 0, 0.17, 0.3), [0, 0, 1], 0.9);
  P.oval({ p: add(mouth.p, [0, -0.07 * r, 0]), n: mouth.n }, 0.07 * r, 0.065 * r, '#ff8598');
  catMouth(P, mouth, r, ink, 1.35);
  for (const s of [-1, 1]) {
    P.oval(surface(f, at(face.p, s * 0.1, 0.06, -0.5), [0, 0, 1]), 0.026 * r, 0.022 * r, ink);
    P.blush(surface(f, at(mid, s * 0.74, 0.14, 0.2), [s * 0.14, 0, 1], 0.9), 0.3 * r, 0.19 * r, '#ff7596');
  }
  const crownHit = surface(f, domes[0].p, [-0.55, 0.62, 0.6]);
  const dress = (T) => daisy(T, add(crownHit.p, mul(crownHit.n, 0.02 * r)), crownHit.n, 0.15 * r, '#fffdf4', '#ffd34f');

  return {
    prims, grooves, lump, marks: P.marks, seams: [{ n: [1, 0, 0], o: mid[0] }], dress,
    base: '#76c98e', furLen: 0.018 * r, density: 250, frost: 0.08, grain: 0.5, maxFur: 3,
    tag: surface(f, mid, [-1, -0.25, -0.2], 0.9),
  };
}

// Mochi shiba, tier 1: soft fleece, a dotted kerchief and a tongue tip.
function shiba(spec, shape, r) {
  const row = spheres(shape);
  const big = row.filter((s) => s.r > 0.6 * r);
  const top = by(big, 1)[big.length - 1];
  // shorter and chubbier than the collider row: ends pulled in, girth up
  const plump = (s, kx, kr, lift = 0) => ({ r: s.r * kr, p: [s.p[0] * kx, s.p[1] + lift * r, s.p[2]] });
  const head = plump(top, 0.94, 1.03, 0.01);
  const spine = by(big.filter((s) => s !== top), 0).map((s) => plump(s, 0.81, 1.03, 0.03));
  const ears = row.filter((s) => s.r <= 0.6 * r && s.r > 0.25 * r).map((s) => plump(s, 0.92, 1.02, 0.02));
  const tailEnd = spine[0], chest = spine[spine.length - 1];
  const H = head.p, Rh = head.r;
  const at = (c, x, y, z) => add(c, [x * r, y * r, z * r]);
  const turn = 0.7;
  const fwd = [Math.cos(turn), 0, Math.sin(turn)];
  const side = [Math.sin(turn), 0, -Math.cos(turn)];
  // offset in head space: forward, up, sideways
  const face = (a, y, b) => add(H, [(fwd[0] * a + side[0] * b) * r, y * r, (fwd[2] * a + side[2] * b) * r]);
  const look = (a, y, b) => [fwd[0] * a + side[0] * b, y, fwd[2] * a + side[2] * b];
  const muzzle = face(Rh / r * 0.86, -0.2, 0);

  const prims = [];
  for (let i = 0; i + 1 < spine.length; i++) {
    prims.push(cone(spine[i].p, spine[i + 1].p, spine[i].r, spine[i + 1].r, i ? 0.12 * r : 0));
  }
  prims.push(cone(chest.p, H, 0.86 * r, 0.72 * r, 0.26 * r));
  prims.push(ellipsoid(H, [Rh * 0.98, Rh * 0.95, Rh * 1.06], 0.18 * r));
  for (const s of [-1, 1]) prims.push(sphere(face(0.26, -0.24, s * 0.45), 0.47 * r, 0.18 * r));
  prims.push(ellipsoid(muzzle, [0.34 * r, 0.27 * r, 0.4 * r], 0.08 * r, [0, turn, 0]));
  for (const e of ears) {
    const s = Math.sign(e.p[2]);
    prims.push(cone(at(e.p, -0.02, -0.34, -s * 0.05), at(e.p, 0.02, 0.2, s * 0.05), 0.33 * r, 0.075 * r, 0.07 * r, [1.7, 1, 1]));
  }
  const paws = [];
  for (const x of [tailEnd.p[0], chest.p[0] + 0.05 * r]) {
    for (const s of [-1, 1]) {
      const p = [x, tailEnd.p[1] - 0.63 * r, s * 0.53 * r];
      paws.push(p);
      prims.push(ellipsoid(p, [0.43 * r, 0.24 * r, 0.3 * r], 0.08 * r));
    }
  }
  // curled tail
  const root = at(tailEnd.p, -0.24, 0.38, 0);
  for (let i = 0; i < 9; i++) {
    const a = -0.5 + (i / 8) * 4.6;
    const p = at(root, -Math.sin(a) * 0.29 - 0.02, -Math.cos(a) * 0.29 + 0.27, 0.06);
    prims.push(sphere(p, (0.23 - i * 0.012) * r, 0.04 * r));
  }
  const grooves = [{ n: [0, 0, 1], o: 0, w: 0.045 * r, depth: 0.02 * r }];
  const lump = { amp: 0.014 * r, size: 1.0 * r };
  const f = createField(prims, grooves, lump, shape.limit);

  const P = painter(r);
  const cream = '#fff3de', dark = '#3a2015';
  const feather = { soft: 0.14 };
  // a warmer saddle so the back is not one flat loaf
  P.patch([-0.35 * r, tailEnd.p[1] + 0.95 * r, 0], [1.15 * r, 0.7 * r, 1.2 * r], '#d88a3f', false, [0, 1, 0], { soft: 0.55 });
  P.patch([0.1 * r, tailEnd.p[1] - 1.14 * r, 0], [3 * r, 0.68 * r, 0.95 * r], cream, false, [0, 0, 1], feather);
  P.patch(add(muzzle, [-0.06 * r * fwd[0], -0.09 * r, -0.06 * r * fwd[2]]), [0.54 * r, 0.38 * r, 0.56 * r], cream, false, fwd, feather);
  for (const s of [-1, 1]) P.patch(face(0.55, -0.36, s * 0.56), [0.38 * r, 0.31 * r, 0.38 * r], cream, false, fwd, feather);
  for (const p of paws) P.patch(at(p, 0.14, 0, 0), [0.42 * r, 0.34 * r, 0.44 * r], cream, false, [0, 0, 1], feather);
  P.patch(at(root, -0.3, 0.55, 0.06), [0.42 * r, 0.36 * r, 0.5 * r], cream, false, [0, 0, 1], feather);
  for (const e of ears) {
    const s = Math.sign(e.p[2]);
    P.patch(at(e.p, 0.19, -0.09, s * 0.0), [0.17 * r, 0.26 * r, 0.17 * r], '#ffc3b4', false, [1, 0, 0]);
  }

  eyes(P, f, H, fwd, side, 0.47, -0.01, 0.105 * r, 0.127 * r);
  for (const s of [-1, 1]) {
    P.oval(surface(f, H, look(1, 0.42, s * 0.36)), 0.095 * r, 0.07 * r, '#fff0d4');
    P.blush(surface(f, H, look(0.76, -0.2, s * 0.68)), 0.21 * r, 0.135 * r, '#ff7868');
  }
  P.oval(surface(f, muzzle, look(1, 0.3, 0)), 0.115 * r, 0.078 * r, dark);
  const lips = surface(f, muzzle, look(1, -0.24, 0));
  catMouth(P, lips, r, dark, 0.8);
  // the tip of a pink tongue
  P.oval(surface(f, muzzle, look(1, -0.55, 0)), 0.062 * r, 0.068 * r, '#ff8b93');

  // kerchief tied under the chin
  const hoop = Array.from({ length: 13 }, (_, i) => {
    const t = i / 6 - 1;
    const q = surface(f, H, look(0.62 - 0.3 * t * t, -0.7 + 0.34 * t * t, 0.95 * t), 1.2);
    return { p: add(q.p, mul(q.n, 0.025 * r)), n: q.n };
  });
  const bib = [-0.66, -0.82, -0.98, -1.14].map((y) => {
    const q = surface(f, at(H, 0, y, 0), look(1, 0, 0), 1.2);
    return { p: add(q.p, mul(q.n, 0.03 * r)), n: q.n };
  });
  const scarf = '#56b9a4';
  const dress = (T) => {
    T.band(hoop, (t) => (0.035 + 0.075 * Math.sin(Math.PI * t)) * r, 0.025 * r, 'felt', scarf);
    T.band(bib, (t) => 0.46 * r * (1 - t) + 0.025 * r, 0.025 * r, 'felt', scarf);
    for (const [i, x] of [[0, -0.22], [0, 0.22], [0, 0], [1, -0.12], [1, 0.12], [2, 0]]) {
      const q = bib[i];
      const [u] = frame(q.n);
      T.ball(add(add(q.p, mul(u, x * r)), mul(q.n, 0.022 * r)), q.n, 0.032 * r, 0.032 * r, 0.012 * r, 'felt', '#fffdf2', { w: 8, h: 5 });
    }
  };

  return {
    prims, grooves, lump, marks: P.marks, seams: [], dress,
    base: '#e99c50', furLen: 0.022 * r, density: 245, frost: 0.08, grain: 0.55, maxFur: 3,
    tag: surface(f, spine[0].p, [-0.5, -0.15, 1]),
  };
}

// Golden lucky cat, the top prize: champagne gold velvet, gold thread, and real metal
// for the crown, bell and coin. Anchored on the same spheres physics uses for it.
function neko(spec, shape, r) {
  const at = (x, y, z) => [x * r, y * r, z * r];
  const body = [0, -0.04, 0], head = [0, 1.05 * r, 0];
  const prims = [
    ellipsoid(body, [0.99 * r, 0.95 * r, 0.92 * r]),
    ellipsoid(head, [0.9 * r, 0.71 * r, 0.76 * r], 0.08 * r),
    sphere(at(-0.36, 0.83, 0.3), 0.4 * r, 0.2 * r),
    sphere(at(0.36, 0.83, 0.3), 0.4 * r, 0.2 * r),
    cone(at(0.6, 0.18, 0.34), at(0.75, 0.94, 0.36), 0.23 * r, 0.22 * r, 0.05 * r),
    ellipsoid(at(-0.34, 0.02, 0.82), [0.24 * r, 0.3 * r, 0.2 * r], 0.05 * r),
  ];
  for (const s of [-1, 1]) {
    prims.push(cone(at(s * 0.46, 1.5, 0), at(s * 0.62, 1.98, 0), 0.29 * r, 0.05 * r, 0.06 * r, [1, 1, 1.7]));
    prims.push(ellipsoid(at(s * 0.42, -0.69, 0.53), [0.3 * r, 0.23 * r, 0.33 * r], 0.06 * r));
  }
  const f = createField(prims, [], null, shape.limit);

  const P = painter(r);
  const ivory = '#fff3dc', red = '#c4183c', dark = '#4a220a', thread = '#fff0b0';
  const feather = { soft: 0.16 };
  // ivory velvet muzzle, tummy and paws
  P.patch(at(0, 0.82, 0.76), [0.52 * r, 0.3 * r, 0.4 * r], ivory, false, [0, 0, 1], feather);
  P.patch(at(0, -0.24, 0.92), [0.66 * r, 0.62 * r, 0.42 * r], ivory, true);
  for (const s of [-1, 1]) P.patch(at(s * 0.42, -0.71, 0.84), [0.25 * r, 0.2 * r, 0.27 * r], ivory, false, [0, 0, 1], feather);
  const paw = surface(f, head, [0.86, -0.02, 0.5]);
  const [pu, pv] = frame(paw.n);
  P.patch(paw.p, [0.21 * r, 0.27 * r, 0.24 * r], ivory, true, paw.n);
  P.heart(paw, 0.085 * r, '#ff8c94');
  for (const [x, y] of [[-0.11, 0.1], [0, 0.155], [0.11, 0.1]]) {
    P.oval(surface(f, head, sub(add(add(paw.p, mul(pu, x * r)), mul(pv, y * r)), head)), 0.036 * r, 0.042 * r, '#ff8c94');
  }
  for (const s of [-1, 1]) P.patch(at(s * 0.53, 1.71, 0.16), [0.13 * r, 0.21 * r, 0.18 * r], red, false, [0, 0, 1], { spin: -s * 0.25 });

  const eyesAt = eyeSpots(f, head, 0.47, -0.02);
  P.heart(surface(f, head, [0, -0.17, 1]), 0.062 * r, '#d9466a');
  catMouth(P, surface(f, head, [0, -0.33, 1]), r, dark, 0.74);
  for (const s of [-1, 1]) {
    P.blush(surface(f, head, [s * 0.68, -0.25, 0.7]), 0.19 * r, 0.12 * r, '#ff5d62');
    for (const [dy, tilt] of [[-0.14, 0.1], [-0.27, -0.1]]) {
      P.line(surface(f, head, [s * 0.86, dy, 0.52]), 0.13 * r, 0.011 * r, thread, { spin: s * tilt, metal: true });
    }
  }
  // gold thread sparkles scattered over the velvet
  const stars = [
    [body, [-0.35, 0.35, -1], 0.16], [body, [0.3, 0.05, -1], 0.1], [body, [0.02, -0.4, -1], 0.07],
    [body, [-1, 0.05, -0.05], 0.14], [body, [-1, -0.35, 0.3], 0.075], [body, [1, -0.2, 0.05], 0.12],
    [head, [-0.15, 0.3, -1], 0.11], [head, [-1, 0.15, 0.1], 0.08],
  ];
  for (const [c, dir, k] of stars) P.star(surface(f, c, dir), k * r, thread, { metal: true });
  P.star(surface(f, head, [0, 0.42, 1]), 0.09 * r, thread, { metal: true });

  const collar = girth(f, at(0, 0.5, 0), [0, 1, 0], 32, 0.016 * r);
  const edges = [-1, 1].map((s) => girth(f, at(0, 0.5 + s * 0.095, 0), [0, 1, 0], 32, 0.028 * r).map((q) => q.p));
  const medal = surface(f, at(0, -0.3, 0), [0.04, -0.08, 1]);
  const dress = (T) => {
    beadEyes(T, eyesAt, 0.11 * r, 0.135 * r, '#2a1204', '#e89a1c');
    for (const e of T.lo ? [] : eyesAt) {
      // lashes at the outer corner
      const [u, v] = frame(e.n);
      for (const k of [0, 1]) {
        const root = add(add(add(e.p, mul(u, e.s * 0.1 * r)), mul(v, (0.085 - k * 0.07) * r)), mul(e.n, 0.035 * r));
        const tip = add(add(root, mul(u, e.s * 0.07 * r)), mul(v, (0.045 - k * 0.025) * r));
        T.tube([root, tip], 0.012 * r, 'felt', '#2a1204');
      }
    }
    // red satin collar piped with gold
    T.band(collar, 0.085 * r, 0.025 * r, 'satin', red, true);
    if (!T.lo) for (const line of edges) T.tube(line, 0.016 * r, 'metal', GOLD, true);
    // the bell
    const bell = at(0, 0.34, 0.77);
    T.ball(bell, [0, 0, 1], 0.165 * r, 0.165 * r, 0.155 * r, 'metal', GOLD, { w: 16, h: 12 });
    if (!T.lo) {
    T.torus(add(bell, at(0, 0.17, -0.02)), [1, 0, 0.2], 0.045 * r, 0.016 * r, 'metal', GOLD, { seg: 10 });
    T.torus(add(bell, at(0, 0.012, 0)), [0, 1, 0], 0.163 * r, 0.013 * r, 'metal', '#c99535');
    T.ball(add(bell, at(0, -0.075, 0.133)), [0, -0.5, 1], 0.06 * r, 0.016 * r, 0.012 * r, 'felt', '#3a2204', { w: 8, h: 5 });
    T.ball(add(bell, at(0, -0.045, 0.145)), [0, -0.3, 1], 0.028 * r, 0.028 * r, 0.014 * r, 'felt', '#3a2204', { w: 8, h: 5 });
    T.ball(add(bell, at(-0.055, 0.075, 0.135)), [-0.3, 0.5, 1], 0.035 * r, 0.024 * r, 0.01 * r, 'light', '#ffffff', { w: 7, h: 5 });
    }
    // the koban coin
    const n = norm(add(medal.n, [0, 0, 1]));
    const [u, v] = frame(n);
    const c = add(medal.p, mul(n, -0.015 * r));
    T.ball(c, n, 0.27 * r, 0.37 * r, 0.055 * r, 'metal', GOLD, { w: 16, h: 10 });
    T.torus(add(c, mul(n, 0.035 * r)), n, 0.25 * r, 0.02 * r, 'metal', '#ffe39a', { sy: 1.36, seg: 18 });
    for (const [y, w] of [[0.15, 0.1], [0, 0.135], [-0.15, 0.1]]) {
      const m = add(add(c, mul(v, y * r)), mul(n, 0.056 * r));
      T.tube([add(m, mul(u, -w * r)), add(m, mul(u, w * r))], 0.022 * r, 'satin', red);
    }
    crown(T, add(head, at(-0.2, 0.66, 0.1)), [-0.28, 1, 0.2], 0.17 * r, ['#e8294f', '#2fbfa8']);
  };

  return {
    prims, grooves: [], marks: P.marks, seams: [{ n: [1, 0, 0], o: 0 }], dress,
    base: '#e9a93f', rough: 0.9, velvet: 1, grain: 0.45, sparkle: 1, maxFur: 0, cellScale: 1.2,
    tag: surface(f, body, [-1, -0.2, 0.1], 0.6),
  };
}

// Closed, smiling eyes: a dark arc for each lid
function sleepyEyes(P, spots, a, thick) {
  for (const spot of spots) P.arc(spot.p, spot.n, a, thick, 1.25, INK);
}

// Strawberry doughnut: icing with drips on top, sprinkles, and a small face on the front of the ring
function donut(spec, shape, r) {
  const ring = shape.core;
  const R = ring[0].p[0], tube = ring[0].r;
  const prims = ring.map((s, i) => cone(s.p, ring[(i + 1) % ring.length].p, tube, tube, i ? 0.05 * r : 0));
  const lump = { amp: 0.01 * r, size: 1.1 * r };
  const f = createField(prims, [], lump, shape.limit);
  const P = painter(r);
  const on = (a, lift) => surface(f, [Math.cos(a) * R, 0, Math.sin(a) * R], [Math.cos(a) * Math.cos(lift), Math.sin(lift), Math.sin(a) * Math.cos(lift)]);
  P.patch([0, 0.62 * r, 0], [2.6 * r, 0.6 * r, 2.6 * r], spec.accent, false, [0, 0, 1], { soft: 0.03 });
  for (let i = 0; i < 9; i++) {
    const a = 0.3 + (i / 9) * 2 * Math.PI;
    const q = on(a, 0.12 + 0.16 * (i % 2));
    P.patch(q.p, [0.24 * r, 0.24 * r, 0.24 * r], spec.accent, false, [Math.cos(a), 0, Math.sin(a)]);
  }
  const candy = ['#fffdf2', '#f7d25c', '#7ccfc0', '#a98be0', '#ff6f7d'];
  const dress = (T) => {
    for (let i = 0; i < 40; i++) {
      const a = (i * 2.39996) % (2 * Math.PI);
      if (Math.abs(a - Math.PI / 2) < 0.4) continue; // the face
      const q = on(a, 0.9 + ((i * 7) % 5) * 0.36);
      const long = i % 2 === 0;
      T.ball(q.p, q.n, (long ? 0.085 : 0.03) * r, (long ? 0.03 : 0.085) * r, 0.022 * r, 'felt', candy[i % 5], { w: 8, h: 5 });
    }
  };
  const front = [0, 0, R];
  eyes(P, f, front, [0, 0.62, 0.78], [1, 0, 0], 0.62, 0, 0.082 * r, 0.1 * r);
  catMouth(P, surface(f, front, [0, 0.42, 0.9]), r, INK, 0.8);
  for (const s of [-1, 1]) P.blush(surface(f, front, [s * 0.95, 0.4, 0.75]), 0.13 * r, 0.085 * r, '#ff5f7c');
  return {
    prims, grooves: [], lump, marks: P.marks, seams: [], dress,
    base: spec.color, furLen: 0.012 * r, density: 245, frost: 0.08, grain: 0.5, maxFur: 2,
    tag: on(-0.5, -0.2),
  };
}

// Eel asleep: dusk blue with a cream belly and a trail of stars down the back
function eel(spec, shape, r) {
  const row = shape.core; // head first
  const head = row[0];
  const prims = [];
  for (let i = 0; i + 1 < row.length; i++) prims.push(cone(row[i].p, row[i + 1].p, row[i].r * (i ? 1 : 0.94), row[i + 1].r, i ? 0.1 * r : 0));
  prims.push(ellipsoid(head.p, [head.r * 1.04, head.r * 0.97, head.r * 1.02], 0.12 * r));
  const lump = { amp: 0.01 * r, size: 1.2 * r };
  const f = createField(prims, [], lump, shape.limit);
  const P = painter(r);
  for (const s of row) P.patch([s.p[0], s.p[1] - s.r * 0.95, s.p[2]], [0.75 * r, s.r * 0.72, s.r * 1.25], spec.accent, false, [0, 0, 1], { soft: 0.1 });
  row.slice(1, -1).forEach((s, i) => {
    P.star(surface(f, s.p, [0.1, 1, i % 2 ? 0.45 : -0.05]), (i % 2 ? 0.1 : 0.15) * r, '#ffe9a3');
    P.oval(surface(f, add(s.p, [0.3 * r, 0, 0]), [0, 1, i % 2 ? -0.2 : 0.75]), 0.035 * r, 0.035 * r, '#ffe9a3');
  });
  const fwd = norm([0.3, 0.42, 0.85]);
  const side = norm([0.85, 0, -0.3]);
  const look = (y, b) => add(add(fwd, mul(side, b)), [0, y, 0]);
  sleepyEyes(P, [-1, 1].map((s) => surface(f, head.p, look(0.12, s * 0.52))), 0.17 * r, 0.042 * r);
  catMouth(P, surface(f, head.p, look(-0.16, 0)), r, INK, 1.2);
  for (const s of [-1, 1]) P.blush(surface(f, head.p, look(-0.14, s * 0.8)), 0.17 * r, 0.11 * r, '#ff7f93');
  return {
    prims, grooves: [], lump, marks: P.marks, seams: [],
    base: spec.color, furLen: 0.012 * r, density: 245, frost: 0.08, grain: 0.5, maxFur: 2,
    tag: surface(f, row[5].p, [0, 0.1, -1]),
  };
}

// Stingray: a flat cushion with thin wings, pale rings on the back and a cream belly
function ray(spec, shape, r) {
  const row = shape.core;
  const nose = row[0], bl = row[8];
  const prims = web(row, 0.82 * r, 0.1 * r);
  const lump = { amp: 0.008 * r, size: 1.2 * r };
  const f = createField(prims, [], lump, shape.limit);
  const P = painter(r);
  P.patch([0, -0.62 * r, 0], [3 * r, 0.6 * r, 3 * r], spec.accent, false, [0, 0, 1], { soft: 0.06 });
  for (const s of [-1, 1]) {
    for (const [x, z, a] of [[0.58, 0.12, 0.13], [0.95, 0, 0.09], [0.5, -0.32, 0.09], [0.26, -0.6, 0.06], [1.3, -0.06, 0.05]]) {
      const q = surface(f, [s * x * r, -0.05 * r, z * r], [0, 1, 0]);
      P.oval(q, a * r, a * r, '#d8f0ec');
      if (a > 0.08) P.oval(q, a * 0.55 * r, a * 0.55 * r, spec.color);
    }
  }
  eyes(P, f, nose.p, [0, 0.62, 0.78], [1, 0, 0], 0.6, 0, 0.085 * r, 0.105 * r);
  catMouth(P, surface(f, nose.p, [0, 0.28, 0.96]), r, INK, 0.9);
  for (const s of [-1, 1]) P.blush(surface(f, nose.p, [s * 0.85, 0.35, 0.72]), 0.12 * r, 0.08 * r, '#ff8a8a');
  return {
    prims, grooves: [], lump, marks: P.marks, seams: [],
    base: spec.color, furLen: 0.012 * r, density: 245, frost: 0.08, grain: 0.5, maxFur: 2,
    tag: surface(f, bl.p, [-0.3, 0, -1]),
  };
}

// A skin over every pair of beads that nearly touch
function web(row, near, k) {
  const prims = [];
  row.forEach((c, i) => row.slice(i + 1).forEach((o) => {
    if (Math.hypot(...sub(c.p, o.p)) < near) prims.push(cone(c.p, o.p, c.r, o.r, prims.length ? k : 0));
  }));
  return prims;
}

const PLAIN = { grooves: [], seams: [], furLen: 0, density: 245, frost: 0.08, grain: 0.5, maxFur: 2 };

// Toadstool: coral cap with cream spots and a sleepy face on its front, cream stem
function mushroom(spec, shape, r) {
  const row = shape.core;
  const prims = web(row, 0.95 * r, 0.1 * r);
  const lump = { amp: 0.01 * r, size: 1.2 * r };
  const f = createField(prims, [], lump, shape.limit);
  const P = painter(r);
  P.patch([0, 1.02 * r, 0], [3 * r, 0.66 * r, 3 * r], spec.accent, false, [0, 0, 1], { soft: 0.04 });
  const mid = [0, 0.6 * r, 0];
  for (const [a, up, k] of [[-0.6, 1.1, 0.24], [0.7, 0.75, 0.18], [2.2, 1, 0.25], [3.5, 0.8, 0.2], [4.6, 0.7, 0.24], [0, 6, 0.27], [2.9, 0.35, 0.13], [5.4, 0.35, 0.13], [0.15, 0.4, 0.13]]) {
    P.oval(surface(f, mid, [Math.cos(a), up, Math.sin(a)], 2), k * r, k * r, '#fff4e0');
  }
  const front = [0, 0.5 * r, 1.25 * r];
  eyes(P, f, front, [0, 0.55, 0.83], [1, 0, 0], 0.75, 0, 0.085 * r, 0.105 * r);
  catMouth(P, surface(f, front, [0, 0.28, 0.96]), r, INK, 0.9);
  for (const s of [-1, 1]) P.blush(surface(f, front, [s * 1.05, 0.3, 0.8]), 0.13 * r, 0.085 * r, '#ffb0a0');
  return { ...PLAIN, prims, lump, marks: P.marks, base: spec.color, furLen: 0.012 * r, tag: surface(f, row[row.length - 1].p, [-0.6, 0.1, -1]) };
}

// Rice ball: a white rounded triangle in a sheet of seaweed whose loose ends stick out like small arms
function onigiri(spec, shape, r) {
  // drawn close to the colliders: the blends between so many of them add up, and the claw would sink into the rice
  const [middle, ...rest] = shape.core;
  const slim = (c, o) => cone(c.p, o.p, c.r * 0.98, o.r * 0.98, 0.09 * r);
  const sides = [0, 6].flatMap((n) => { const [left, right, , top] = rest.slice(n); return [slim(left, right), slim(left, top), slim(right, top)]; });
  const prims = [...sides, sphere(middle.p, middle.r * 0.97, 0.2 * r)];
  const lump = { amp: 0.006 * r, size: 0.9 * r };
  const f = createField(prims, [], lump, shape.limit);
  const P = painter(r);
  P.patch([0, -1.05 * r, 0], [4 * r, 0.76 * r, 4 * r], spec.accent, false, [0, 0, 1]);
  // grains of rice, stitched here and there
  for (const [x, y, z, spin] of [[-0.35, 1, 0.5, 0.6], [0.3, 1.15, 0.6, -0.5], [-0.75, 0.35, 0.8, 0.2], [0.8, 0.42, 0.75, -0.8], [0.1, 0.9, -0.9, 0.4], [-0.5, 0.4, -1, -0.6], [0.55, 0.3, -1, 0.7], [0, 0.1, -1, 0]]) {
    P.oval(surface(f, [0, 0.1 * r, 0], [x, y, z], 2), 0.085 * r, 0.042 * r, '#e6dfcf', { spin });
  }
  const mid = [0, 0.2 * r, 0];
  eyes(P, f, mid, [0, 0.08, 1], [1, 0, 0], 0.4, 0, 0.09 * r, 0.115 * r);
  catMouth(P, surface(f, mid, [0, -0.1, 1]), r, INK, 0.95);
  for (const s of [-1, 1]) P.blush(surface(f, mid, [s * 0.62, -0.1, 1]), 0.14 * r, 0.09 * r, '#ff9a90');
  const parts = shape.parts.map((part) => {
    const [a, b] = part.spheres.map((c) => ({ r: c.r, p: add(part.pivot, c.p) }));
    P.patch([Math.sign(b.p[0]) * 1.8 * r, -0.3 * r, 0], [0.8 * r, 0.66 * r, 0.75 * r], spec.accent, false, [0, 0, 1]);
    return { key: part.key, prims: [cone(part.pivot, a.p, a.r, a.r, 0), cone(a.p, b.p, a.r, b.r, 0.05 * r)] };
  });
  return { ...PLAIN, prims, lump, marks: P.marks, parts, base: spec.color, furLen: 0.012 * r, tag: surface(f, mid, [-0.5, 0.2, -1]) };
}

// Twisted festival headband: white strands with a coloured one, following a ring of beads, and a knot with two ends
function twist(T, band, knot, r, out, thick, color) {
  const k = thick / 0.16;
  band.forEach((c, i) => {
    const side = out((i / band.length) * 2 * Math.PI);
    T.ball(c.p, side, 0.17 * k * r, 0.1 * k * r, 0.16 * k * r, 'felt', i % 3 ? '#fbf6ea' : color, { spin: 0.75, w: 12, h: 8 });
  });
  T.ball(knot, [0.6, 0.3, 0.7], 0.13 * k * r, 0.12 * k * r, 0.12 * k * r, 'felt', '#fbf6ea', { w: 12, h: 8 });
  for (const s of [-1, 1]) T.ball(add(knot, [s * 0.13 * k * r, 0.13 * k * r, -s * 0.06 * k * r]), [0.5, 0.2, 0.8], 0.16 * k * r, 0.07 * k * r, 0.06 * k * r, 'felt', color, { spin: s * 0.8, w: 12, h: 8 });
}

// Daruma: red ball with a cream face, bristling brows and beard, gold swirls, and one eye still to be filled in
function daruma(spec, shape, r) {
  const [body, top] = shape.core;
  const prims = [ellipsoid(body.p, [body.r, body.r * 0.99, body.r], 0), sphere(top.p, top.r, 0.08 * r), sphere(shape.support[0].p, shape.support[0].r, 0.08 * r)];
  const lump = { amp: 0.006 * r, size: 1.2 * r };
  const f = createField(prims, [], lump, shape.limit);
  const P = painter(r);
  const mid = [0, 0.16 * r, 0];
  const hit = (x, y) => surface(f, mid, [x, y, 1], 2);
  P.patch([0, 0.2 * r, 0.95 * r], [0.76 * r, 0.6 * r, 0.7 * r], spec.accent, true);
  for (const s of [-1, 1]) {
    const eye = hit(s * 0.3, 0.02);
    P.oval(eye, 0.17 * r, 0.18 * r, INK);
    P.oval(eye, 0.14 * r, 0.15 * r, '#ffffff');
    if (s < 0) { P.oval(eye, 0.105 * r, 0.115 * r, INK); P.glint({ p: add(eye.p, [0.035 * r, 0.045 * r, 0]), n: eye.n }, 0.036 * r); }
    const brow = hit(s * 0.35, 0.16);
    P.arc(brow.p, brow.n, 0.25 * r, 0.06 * r, 0.85, INK, { spin: Math.PI - s * 0.2 });
    const whisker = hit(s * 0.5, -0.27);
    P.line(whisker, 0.12 * r, 0.03 * r, INK, { spin: -s * 0.35 });
    P.blush(hit(s * 0.58, -0.12), 0.11 * r, 0.075 * r, '#ff8f7c');
    // gold waves on its robe
    const wave = surface(f, [0, 0, 0], [s * 0.62, -0.62, 0.8], 2);
    for (const k of [0.1, 0.19, 0.28]) P.arc(wave.p, wave.n, k * r, 0.026 * r, 1.25, '#f2c14e', { spin: Math.PI });
  }
  catMouth(P, hit(0, -0.22), r, INK, 1);
  P.star(surface(f, [0, 0, 0], [0, -0.62, 1], 2), 0.15 * r, '#f2c14e');
  // twisted white and blue festival headband, knotted over one eye
  const band = shape.support.slice(1, 25), knot = shape.support[25].p;
  const dress = (T) => {
    twist(T, band, knot, r, (a) => [Math.cos(a), 0, Math.sin(a)], 0.16, '#3f6fb0');
  };
  return { ...PLAIN, prims, lump, marks: P.marks, dress, base: spec.color, furLen: 0.012 * r, tag: surface(f, body.p, [-0.8, -0.1, -0.6]) };
}

// Fried prawn: a crumbed roll with a sleepy face on its side and a red tail
function prawn(spec, shape, r) {
  const row = shape.core.slice(0, 7), fins = shape.core.slice(7);
  const prims = row.slice(1).map((c, i) => cone(row[i].p, c.p, row[i].r, c.r, i ? 0.06 * r : 0));
  for (const i of [0, 1]) prims.push(cone(row[6].p, fins[i].p, 0.2 * r, fins[i].r, 0.05 * r), cone(fins[i].p, fins[i + 2].p, fins[i].r, fins[i + 2].r, 0.04 * r));
  const lump = { amp: 0.03 * r, size: 0.42 * r }; // crunchy
  const f = createField(prims, [], lump, shape.limit);
  const P = painter(r);
  P.patch([1.42 * r, 0.95 * r, 0], [0.6 * r, 0.62 * r, 0.8 * r], spec.accent, false, [0, 0, 1], { soft: 0.05 });
  for (const s of [-1, 1]) {
    const q = add(fins[2 + (s < 0)].p, [0, 0, 0]);
    P.patch(add(q, [0.1 * r, 0.16 * r, 0]), [0.16 * r, 0.13 * r, 0.2 * r], '#ff9c80', false, [0, 0, 1], { soft: 0.3 });
  }
  const head = row[1].p;
  eyes(P, f, head, [0, 0.42, 0.9], [1, 0, 0], 0.42, 0, 0.085 * r, 0.11 * r);
  catMouth(P, surface(f, head, [0, 0.2, 0.97]), r, INK, 1);
  for (const s of [-1, 1]) P.blush(surface(f, head, [s * 0.55 - 0.02, 0.17, 0.9]), 0.12 * r, 0.085 * r, '#ff7a5c');
  // loose crumbs, but not on the face or the tail
  const dress = (T) => {
    for (let i = 0; i < 90; i++) {
      const c = row[i % 6], a = i * 2.39996, up = Math.sin(a), out = Math.cos(a);
      if (i % 6 < 3 && out > 0.45 && up > -0.35) continue;
      const q = surface(f, add(c.p, [((i * 0.37) % 1 - 0.5) * 0.5 * r, 0, 0]), [i % 6 ? 0 : -0.7 * ((i >> 2) % 2), up, out], 2);
      T.ball(q.p, q.n, 0.06 * r, 0.045 * r, 0.035 * r, 'felt', ['#f0bd6c', '#c98436', '#e8ae5a'][i % 3], { spin: a, w: 6, h: 4 });
    }
    twist(T, shape.support.slice(0, -1), shape.support.at(-1).p, r, (a) => [0, Math.sin(a), Math.cos(a)], 0.13, '#d8453c');
  };
  return { ...PLAIN, prims, lump, marks: P.marks, dress, base: spec.color, furLen: 0.012 * r, tag: surface(f, row[3].p, [0, -0.1, -1]) };
}

// Kotatsu: wooden table top on a dotted quilt, a cream cat asleep with its head out at the front, a mandarin on top
function kotatsu(spec, shape, r) {
  const corners = (from) => [0, 8, 16, 24].map((i) => shape.core[from + i]);
  const rim = corners(0), quilt = corners(41), upper = shape.core.slice(73, 85), [middle, head] = shape.core.slice(85);
  const ears = shape.support.slice(0, 2), fruit = shape.support[2];
  const ring = (list, k, blend) => list.map((c, i) => { const o = list[(i + 1) % list.length]; return cone(c.p, o.p, c.r * k, o.r * k, blend); });
  const board = [...ring(rim, 0.9, 0), ellipsoid([0, 0.5 * r, 0], [1.35 * r, 0.25 * r, 1.35 * r], 0.03 * r)];
  const prims = [...board, ...ring(quilt, 0.98, 0.04 * r), ...ring(upper, 0.95, 0.12 * r), sphere(middle.p, middle.r * 0.9, 0.05 * r),
    ellipsoid(head.p, [head.r * 1.08, head.r * 0.94, head.r * 0.98], 0.05 * r),
    ...ears.map((c) => cone(add(c.p, [0, -0.2 * r, -0.04 * r]), add(c.p, [Math.sign(c.p[0]) * 0.04 * r, 0.06 * r, 0]), 0.17 * r, 0.05 * r, 0.03 * r, [1, 1, 1.4]))];
  const lump = { amp: 0.006 * r, size: 1.1 * r };
  const f = createField(prims, [], lump, shape.limit);
  const P = painter(r);
  const dots = '#f4ead6', cream = '#fbf3e4';
  P.patch([0, 0.93 * r, 0], [4 * r, 0.6 * r, 4 * r], spec.color, false, [0, 0, 1]);
  P.patch(add(head.p, [0, 0.04 * r, 0.26 * r]), [0.78 * r, 0.66 * r, 0.5 * r], cream, false, [0, 0, 1]);
  for (let i = 0; i < 11; i++) {
    const a = (i / 11) * 2 * Math.PI + 0.9;
    if (Math.sin(a) > 0.6) continue;
    P.oval(surface(f, [0, -0.1 * r, 0], [Math.cos(a), i % 2 ? -0.22 : 0.02, Math.sin(a)], 2), 0.09 * r, 0.09 * r, dots);
  }
  const look = (x, y) => surface(f, head.p, [x, y, 1], 2);
  P.patch(add(head.p, [0.3 * r, 0.42 * r, 0.1 * r]), [0.3 * r, 0.3 * r, 0.4 * r], '#e6a25c', false, [0, 0, 1], { soft: 0.1 });
  sleepyEyes(P, [-1, 1].map((s) => look(s * 0.42, 0.12)), 0.1 * r, 0.03 * r);
  P.oval(look(0, -0.03), 0.04 * r, 0.03 * r, '#e8637a');
  catMouth(P, look(0, -0.17), r, INK, 0.75);
  for (const s of [-1, 1]) P.blush(look(s * 0.68, -0.14), 0.1 * r, 0.07 * r, '#ff9a90');
  const dress = (T) => {
    T.ball(add(fruit.p, [0, -0.03 * r, 0]), [0, 0, 1], 0.23 * r, 0.19 * r, 0.23 * r, 'felt', '#f39a2e', { w: 14, h: 10 });
    T.ball(add(fruit.p, [0.03 * r, 0.16 * r, 0.02 * r]), [0, 1, 0.2], 0.09 * r, 0.05 * r, 0.014 * r, 'felt', '#5a9a48', { w: 8, h: 5 });
  };
  return { ...PLAIN, prims, lump, marks: P.marks, dress, base: spec.accent, furLen: 0.012 * r, tag: surface(f, shape.core[53].p, [1, 0, -0.2]) };
}

// Octopus: a squashed head with a big face and six soft legs
function octopus(spec, shape, r) {
  const prims = web(shape.core, 1.0 * r, 0.14 * r);
  const lump = { amp: 0.01 * r, size: 1.2 * r };
  const f = createField(prims, [], lump, shape.limit);
  const P = painter(r);
  const head = shape.core[0].p;
  P.patch([0, -0.6 * r, 0], [3.2 * r, 0.42 * r, 3.2 * r], spec.accent, false, [0, 0, 1], { soft: 0.06 });
  for (const [x, z, k] of [[0.35, -0.35, 0.13], [0.55, -0.1, 0.08], [0.15, -0.6, 0.08], [-0.5, -0.4, 0.1]]) {
    P.oval(surface(f, head, [x, 1, z]), k * r, k * r, spec.accent);
  }
  eyes(P, f, head, [0, 0.42, 0.9], [1, 0, 0], 0.4, 0, 0.12 * r, 0.15 * r);
  P.arc(surface(f, head, [0, 0.2, 0.95]).p, surface(f, head, [0, 0.2, 0.95]).n, 0.085 * r, 0.026 * r, 3.1, '#a13f7e');
  for (const s of [-1, 1]) P.blush(surface(f, head, [s * 0.68, 0.24, 0.8]), 0.17 * r, 0.11 * r, '#ff6f9c');
  const parts = shape.parts.map((part) => {
    const beads = part.spheres.map((c) => ({ r: c.r, p: add(part.pivot, c.p) }));
    return { key: part.key, prims: [cone(part.pivot, beads[0].p, beads[0].r * 0.95, beads[0].r, 0), ...beads.slice(1).map((b, i) => cone(beads[i].p, b.p, beads[i].r, b.r, 0.06 * r))] };
  });
  return { ...PLAIN, prims, lump, marks: P.marks, parts, base: spec.color, furLen: 0.012 * r, tag: surface(f, head, [-0.5, 0.3, -1]) };
}

// Crescent moon asleep, with stitched craters
function moon(spec, shape, r) {
  const row = shape.core;
  const prims = row.slice(1).map((c, i) => cone(row[i].p, c.p, row[i].r, c.r, i ? 0.08 * r : 0));
  const lump = { amp: 0.01 * r, size: 1.2 * r };
  const f = createField(prims, [], lump, shape.limit);
  const P = painter(r);
  const mid = row[5].p;
  // it looks out through the opening of the curve
  const face = (x, y, z) => surface(f, mid, [z, y, -x]);
  sleepyEyes(P, [-1, 1].map((s) => face(s * 0.5, 1, 0.5)), 0.16 * r, 0.04 * r);
  catMouth(P, face(0, 0.68, 0.8), r, INK, 1.3);
  for (const s of [-1, 1]) P.blush(face(s * 0.9, 0.7, 0.75), 0.16 * r, 0.1 * r, '#ff8f9c');
  for (const [i, x, z, k] of [[2, 0.2, 0, 0.12], [3, -0.3, 0.2, 0.08], [7, 0.1, 0.3, 0.13], [8, -0.2, -0.2, 0.09], [9, 0.1, 0.1, 0.06]]) {
    P.oval(surface(f, row[i].p, [x, 1, z]), k * r, k * r, spec.accent);
  }
  for (const [i, x, z, k] of [[1, 0, 0, 0.12], [3, 0.4, -0.3, 0.14], [6, -0.2, 0.2, 0.1], [8, 0.35, 0.35, 0.13], [10, 0, 0, 0.09]]) {
    P.star(surface(f, row[i].p, [x, 1, z]), k * 1.25 * r, '#7f8fdc');
  }
  return { ...PLAIN, prims, lump, marks: P.marks, base: spec.color, furLen: 0.012 * r, tag: surface(f, row[3].p, [-0.6, 0.1, -1]) };
}

// Snail: a swirled shell riding on a cream foot
function snail(spec, shape, r) {
  const [shell, ...foot] = shape.core;
  const head = foot[foot.length - 1].p;
  const prims = [sphere(shell.p, shell.r, 0), ...web(foot, 0.95 * r, 0.1 * r)];
  for (const s of shape.support) prims.push(cone(add(head, [0, 0.2 * r, (s.p[2] - head[2]) * 0.6]), s.p, 0.11 * r, 0.1 * r, 0.04 * r), sphere(s.p, s.r, 0.03 * r));
  const lump = { amp: 0.01 * r, size: 1.2 * r };
  const f = createField(prims, [], lump, shape.limit);
  const P = painter(r);
  P.patch(add(shell.p, [0, 0.2 * r, 0]), [1.3 * r, 1.04 * r, 1.3 * r], spec.accent, false, [0, 0, 1], { soft: 0.03 });
  for (const side of [1, -1]) {
    // the swirl, as short dashes that follow the shell
    for (let i = 0; i < 13; i++) {
      const a = 0.9 + i * 0.72 - i * i * 0.012;
      const k = 0.1 + i * 0.058;
      P.oval(surface(f, shell.p, [Math.cos(a) * k, Math.sin(a) * k + 0.12, side * Math.sqrt(1 - k * k)]), (0.075 + k * 0.12) * r, (0.075 + k * 0.06) * r, '#e4dcff', { spin: side * (a + Math.PI / 2) });
    }
  }
  for (const s of shape.support) {
    const hit = surface(f, s.p, [0.35, 0.25, 1]);
    P.oval(hit, 0.095 * r, 0.115 * r, INK);
    P.glint({ p: add(hit.p, [0.03 * r, 0.04 * r, 0]), n: hit.n }, 0.035 * r);
  }
  catMouth(P, surface(f, head, [0.45, 0, 1]), r, INK, 1.1);
  P.blush(surface(f, head, [-0.25, -0.05, 1]), 0.13 * r, 0.09 * r, '#ff9a86');
  P.blush(surface(f, head, [1, -0.05, 0.5]), 0.13 * r, 0.09 * r, '#ff9a86');
  return { ...PLAIN, prims, lump, marks: P.marks, base: spec.color, furLen: 0.012 * r, tag: surface(f, foot[0].p, [-1, 0.4, -0.4]) };
}

// Giraffe flopped on its side, face up, with patches and soft brown hooves
function giraffe(spec, shape, r) {
  const row = shape.core;
  const head = row[row.length - 2].p, nose = row[row.length - 1].p;
  const [hornL, hornR, earL, earR] = shape.support;
  const prims = web(row, 0.9 * r, 0.12 * r);
  for (const s of [hornL, hornR]) prims.push(cone(head, s.p, 0.09 * r, 0.08 * r, 0.04 * r), sphere(s.p, s.r, 0.03 * r));
  for (const s of [earL, earR]) prims.push(cone(head, s.p, 0.13 * r, 0.12 * r, 0.05 * r));
  const lump = { amp: 0.01 * r, size: 1.2 * r };
  const f = createField(prims, [], lump, shape.limit);
  const P = painter(r);
  for (const [i, x, z, a, b] of [[0, 0, 0.1, 0.3, 0.24], [1, -0.5, -0.1, 0.22, 0.25], [1, 0.75, -0.3, 0.2, 0.17], [2, -0.45, 0.7, 0.2, 0.17], [2, 0.5, 0.1, 0.25, 0.27], [3, -0.2, -0.2, 0.28, 0.22], [4, 0.2, 0.1, 0.19, 0.16], [5, -0.1, 0.4, 0.15, 0.13], [6, 0.2, 0.4, 0.13, 0.12], [7, -0.1, 0.4, 0.12, 0.11]]) {
    P.oval(surface(f, row[i].p, [-x, 1, z]), a * r, b * r, spec.accent, { spin: -i - x });
  }
  for (const s of [hornL, hornR]) P.patch(s.p, [0.17 * r, 0.17 * r, 0.17 * r], spec.accent, false);
  const face = (x, y, z) => surface(f, head, [x, y, z]);
  for (const s of [-1, 1]) {
    const hit = face(s * 0.62 - 0.12, 0.42, 0.9);
    P.oval(hit, 0.095 * r, 0.125 * r, INK);
    P.glint({ p: add(hit.p, [0.03 * r, 0.04 * r, 0]), n: hit.n }, 0.03 * r);
  }
  const muzzle = (x, y, z) => surface(f, nose, [x, y, z]);
  P.oval(muzzle(0, 0.1, 1), 0.32 * r, 0.25 * r, '#fff1d2');
  for (const s of [-1, 1]) P.oval(muzzle(s * 0.3, 0.5, 1), 0.03 * r, 0.04 * r, INK);
  catMouth(P, muzzle(0, 0.08, 1), r, INK, 0.95);
  for (const s of [-1, 1]) P.blush(face(s * 0.95 - 0.12, 0, 0.75), 0.11 * r, 0.08 * r, '#ff8f7c');
  const parts = shape.parts.map((part) => {
    const [a, b] = part.spheres.map((c) => ({ r: c.r, p: add(part.pivot, c.p) }));
    P.patch(add(b.p, [0, 0, 0.16 * r]), [0.4 * r, 0.4 * r, 0.2 * r], spec.accent, false, [0, 0, 1], { soft: 0.02 });
    return { key: part.key, prims: [cone(part.pivot, a.p, a.r, a.r * 0.95, 0), cone(a.p, b.p, a.r * 0.95, b.r, 0.05 * r)] };
  });
  return { ...PLAIN, prims, lump, marks: P.marks, parts, base: spec.color, furLen: 0.012 * r, tag: surface(f, row[1].p, [1, 0.2, -0.6]) };
}

const BUILDERS = { snail, giraffe, mushroom, onigiri, daruma, prawn, kotatsu, octopus, crescent: moon, ring: donut, eel, ray, pillow: shiba, mochi: frog, 'tall-ears': bunny, 'pear-wings': penguin, 'seated-arms': bear };

export function designPlush(spec, shape, r) {
  const gold = spec.type === 'golden';
  const build = gold ? neko : BUILDERS[spec.shapeVariant] ?? bear;
  const at = (part) => part.spheres.map((c) => ({ r: c.r, p: c.p.map((v, i) => v + part.origin[i]) }));
  // the golden cat's colliders as physics.js builds them
  const core = gold
    ? [[0.95, 0, -0.04, 0], [0.76, 0, r * 1.05, 0], [0.26, -r * 0.52, r * 1.65, 0], [0.26, r * 0.52, r * 1.65, 0]].map(([k, ...p]) => ({ r: k * r, p }))
    : [...shape.core, ...shape.support];
  const d = build(spec, { ...shape, limit: gold ? core : [...core, ...shape.parts.flatMap(at)] }, r);
  d.base ??= spec.color;
  d.parts ??= [];
  d.limit = gold ? core : [...core, ...shape.parts.flatMap(at)];
  for (const part of d.parts) part.limit = [...core, ...at(shape.parts.find((p) => p.key === part.key))];
  return d;
}
