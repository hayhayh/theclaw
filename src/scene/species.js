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
      push(0, c, n, rad[0], rad[1], color, { ...o, depth: rad[2], aux: stitch ? 1 : 0 }),
    oval: (s, a, b, color, o) => push(1, s.p, s.n, a, b, color, o),
    blush: (s, a, b, color) => push(3, s.p, s.n, a, b, color),
    glint: (s, a) => push(4, s.p, s.n, a, a, '#ffffff'),
    arc: (c, n, radius, thick, span, color, o) => push(2, c, n, radius, radius, color, { ...o, aux: thick / radius, span }),
    line: (s, half, thick, color, o = {}) => push(5, s.p, s.n, half, thick, color, { ...o, aux: half / thick }),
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

// --- species -------------------------------------------------------------

function bear(spec, shape, r) {
  const big = by(shape.core.filter((s) => s.r > 0.6 * r), 1);
  const body = big[0], head = big[big.length - 1];
  const small = shape.core.filter((s) => s.r <= 0.6 * r);
  const ears = small.filter((s) => s.p[1] > head.p[1]);
  const feet = small.filter((s) => s.p[1] <= head.p[1]);
  const B = body.p, H = head.p, Rb = body.r, Rh = head.r;
  const at = (c, x, y, z) => add(c, [x * r, y * r, z * r]);
  const muzzle = at(H, 0, -0.22, 0);
  muzzle[2] += Rh * 0.83;

  const prims = [
    ellipsoid(B, [Rb * 1.03, Rb, Rb * 0.93]),
    cone(at(B, 0, 0.15, 0), at(B, 0, 0.72, 0.02), 0.74 * r, 0.5 * r, 0.3 * r),
    ellipsoid(H, [Rh * 1.13, Rh * 0.98, Rh * 0.98], 0.12 * r),
    sphere(at(H, -0.37, -0.25, 0.26), 0.44 * r, 0.22 * r),
    sphere(at(H, 0.37, -0.25, 0.26), 0.44 * r, 0.22 * r),
    ellipsoid(muzzle, [0.4 * r, 0.29 * r, 0.27 * r], 0.07 * r),
    sphere(at(B, 0, -0.32, -0.88), 0.25 * r, 0.1 * r),
  ];
  for (const e of ears) prims.push(ellipsoid(e.p, [e.r * 1.16, e.r * 1.16, e.r * 0.72], 0.1 * r));
  for (const ft of feet) {
    const s = Math.sign(ft.p[0] - B[0]);
    prims.push(cone(at(B, s * 0.36, -0.42, 0.28), at(ft.p, 0, 0, -0.14), 0.42 * r, 0.33 * r, 0.14 * r));
    prims.push(ellipsoid(ft.p, [ft.r * 1.02, ft.r * 1.06, ft.r * 1.05], 0.08 * r));
  }
  const grooves = [{ n: [1, 0, 0], o: B[0], w: 0.045 * r, depth: 0.028 * r }];

  // neck ribbon and bow
  let f = createField(prims, grooves);
  const neckY = B[1] + (H[1] - B[1]) * 0.47;
  const knot = surface(f, [B[0], neckY, B[2]], [0, -0.05, 1]).p;
  const bowPrims = [sphere(at(knot, 0, 0, 0.06), 0.1 * r, 0.02 * r)];
  for (const s of [-1, 1]) {
    bowPrims.push(ellipsoid(at(knot, s * 0.22, 0.0, 0.03), [0.21 * r, 0.14 * r, 0.085 * r], 0.02 * r, [0, -s * 0.3, -s * 0.38]));
    bowPrims.push(cone(at(knot, s * 0.05, -0.04, 0.05), at(knot, s * 0.17, -0.34, 0.08), 0.06 * r, 0.085 * r, 0.02 * r, [1, 1, 1.8]));
  }
  prims.push(...bowPrims);
  f = createField(prims, grooves);

  const P = painter(r);
  const cream = spec.accent, pad = mix(spec.accent, '#d9746f', 0.42), red = '#e0334f';
  P.patch(at(B, 0, -0.08, Rb / r * 0.93), [0.6 * r, 0.64 * r, 0.5 * r], cream);
  P.patch(at(muzzle, 0, -0.01, 0.1), [0.44 * r, 0.33 * r, 0.34 * r], cream);
  for (const e of ears) P.patch(at(e.p, 0, -0.04, e.r / r * 0.72), [e.r * 0.62, e.r * 0.62, e.r * 0.45], cream);
  for (const ft of feet) {
    P.patch(at(ft.p, 0, 0, ft.r / r * 1.06), [ft.r * 0.78, ft.r * 0.82, ft.r * 0.5], cream);
    P.patch(at(ft.p, 0, -0.07, ft.r / r * 1.06), [0.16 * r, 0.14 * r, 0.3 * r], pad, false);
    for (const [x, y] of [[-0.16, 0.12], [0, 0.18], [0.16, 0.12]]) {
      P.patch(at(ft.p, x, y, ft.r / r * 1.02), [0.068 * r, 0.068 * r, 0.3 * r], pad, false);
    }
  }
  P.patch([B[0], neckY, B[2]], [0.86 * r, 0.1 * r, 0.9 * r], red, false);
  P.patch(at(knot, 0, 0.0, 0.1), [0.46 * r, 0.17 * r, 0.1 * r], red, false);
  for (const s of [-1, 1]) P.patch(at(knot, s * 0.14, -0.27, 0.11), [0.11 * r, 0.2 * r, 0.11 * r], red, false, [0, 0, 1], { spin: s * 0.4 });

  eyes(P, f, H, [0, 0, 1], [1, 0, 0], 0.4, 0.04, 0.1 * r, 0.125 * r);
  const nose = surface(f, muzzle, [0, 0.42, 1]);
  P.oval(nose, 0.125 * r, 0.085 * r, '#4a2418');
  catMouth(P, surface(f, muzzle, [0, -0.3, 1]), r, '#4a2418');
  for (const s of [-1, 1]) P.blush(surface(f, H, [s * 0.66, -0.16, 0.74]), 0.17 * r, 0.11 * r, '#ff8a9c');

  const parts = shape.parts.map((p) => armPart(p, r, { base: 0.82, mid: 0.98, end: 0.9, reach: 0.12, flat: [1, 1, 1] }));
  for (const p of shape.parts) {
    // paw pad on the front of each arm
    const c = add(p.pivot, p.spheres[0].p);
    P.patch([c[0], c[1] - 0.04 * r, c[2] + p.spheres[0].r], [0.2 * r, 0.2 * r, 0.16 * r], cream);
  }

  return { prims, grooves, marks: P.marks, seams: [{ n: [1, 0, 0], o: B[0] }], parts, tag: surface(f, B, [-0.9, -0.35, 0.3]) };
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

function bunny(spec, shape, r) {
  const big = by(shape.core, 1);
  const body = big[0], head = big[big.length - 1];
  const B = body.p, H = head.p, Rb = body.r, Rh = head.r;
  const at = (c, x, y, z) => add(c, [x * r, y * r, z * r]);

  const prims = [
    ellipsoid(at(B, 0, -0.02, 0), [Rb * 0.99, Rb * 1.04, Rb * 0.92]),
    cone(at(B, 0, 0.3, 0), at(B, 0, 0.82, 0.04), 0.7 * r, 0.62 * r, 0.26 * r),
    ellipsoid(H, [Rh * 1.16, Rh * 0.98, Rh * 0.99], 0.13 * r),
    sphere(at(H, -0.36, -0.24, 0.3), 0.41 * r, 0.22 * r),
    sphere(at(H, 0.36, -0.24, 0.3), 0.41 * r, 0.22 * r),
    sphere(at(B, 0, -0.32, -0.95), 0.34 * r, 0.05 * r),
  ];
  for (const s of [-1, 1]) {
    prims.push(cone(at(B, s * 0.62, 0.36, 0.3), at(B, s * 0.56, -0.16, 0.78), 0.26 * r, 0.23 * r, 0.05 * r));
    prims.push(ellipsoid(at(B, s * 0.5, -0.66, 0.66), [0.33 * r, 0.28 * r, 0.46 * r], 0.05 * r, [0, s * 0.22, 0]));
  }
  // as thick at the neck as the collider that fills it
  for (const c of shape.support) prims.push(sphere(c.p, c.r * 0.94, 0.14 * r));
  const grooves = [{ n: [1, 0, 0], o: B[0], w: 0.045 * r, depth: 0.025 * r }];
  let f = createField(prims, grooves);

  const neckY = B[1] + (H[1] - B[1]) * 0.52;
  const knot = surface(f, [B[0], neckY, B[2]], [0, -0.05, 1]).p;
  prims.push(sphere(at(knot, 0, 0, 0.05), 0.09 * r, 0.02 * r));
  for (const s of [-1, 1]) {
    prims.push(ellipsoid(at(knot, s * 0.19, 0, 0.03), [0.18 * r, 0.12 * r, 0.075 * r], 0.02 * r, [0, -s * 0.3, -s * 0.4]));
  }
  f = createField(prims, grooves);

  const P = painter(r);
  const white = spec.accent, ribbon = '#8b6fe8';
  P.patch(at(B, 0, -0.1, Rb / r * 0.9), [0.55 * r, 0.6 * r, 0.45 * r], white);
  P.patch(at(H, 0, -0.27, Rh / r * 0.9), [0.4 * r, 0.27 * r, 0.34 * r], white);
  P.patch(at(B, 0, -0.32, -0.98), [0.42 * r, 0.42 * r, 0.42 * r], white, false);
  for (const s of [-1, 1]) {
    P.patch(at(B, s * 0.53, -0.66, 1.06), [0.24 * r, 0.22 * r, 0.22 * r], white);
    P.patch(at(B, s * 0.56, -0.16, 0.98), [0.17 * r, 0.18 * r, 0.2 * r], white, false);
  }
  P.patch([B[0], neckY, B[2]], [0.8 * r, 0.065 * r, 0.82 * r], ribbon, false);
  P.patch(at(knot, 0, 0, 0.07), [0.4 * r, 0.17 * r, 0.14 * r], ribbon, false);

  eyes(P, f, H, [0, 0, 1], [1, 0, 0], 0.42, 0.02, 0.095 * r, 0.13 * r, '#3a1322');
  const nose = surface(f, H, [0, -0.2, 1]);
  P.oval(nose, 0.082 * r, 0.056 * r, '#dd4f77');
  catMouth(P, surface(f, H, [0, -0.38, 1]), r, '#8d2c48');
  for (const s of [-1, 1]) P.blush(surface(f, H, [s * 0.68, -0.22, 0.72]), 0.17 * r, 0.11 * r, '#ff5f8c');

  const parts = shape.parts.map((part) => {
    const s0 = add(part.pivot, part.spheres[0].p);
    const s1 = add(part.pivot, part.spheres[part.spheres.length - 1].p);
    const R0 = part.spheres[0].r;
    const R1 = part.spheres[part.spheres.length - 1].r;
    const root = add(part.pivot, mul(part.spheres[0].p, -0.35));
    const flat = [1, 1, 1.55];
    const axis = norm(sub(s1, s0));
    const mid = add(mul(add(s0, s1), 0.5), [0, 0, R0 * 0.55]);
    P.patch(mid, [R0 * 0.52, Math.hypot(...sub(s1, s0)) * 0.72, R0 * 0.62], '#ffc4d6', true, [0, 0, 1], { up: axis });
    return { key: part.key, prims: [cone(root, s0, R0 * 0.8, R0 * 1.04, 0, flat), cone(s0, s1, R0 * 1.04, R1 * 1.05, 0.04 * r, flat)] };
  });

  return { prims, grooves, marks: P.marks, seams: [{ n: [1, 0, 0], o: B[0] }], parts, tag: surface(f, B, [-0.9, -0.35, 0.3]) };
}

function penguin(spec, shape, r) {
  const big = by(shape.core, 1);
  const body = big[0], head = big[big.length - 1];
  const B = body.p, H = head.p, Rb = body.r, Rh = head.r;
  const at = (c, x, y, z) => add(c, [x * r, y * r, z * r]);
  const beak = at(H, 0, -0.17, Rh / r * 0.99);

  const prims = [
    ellipsoid(B, [Rb * 1.02, Rb * 1.03, Rb * 0.97]),
    ellipsoid(H, [Rh * 1.1, Rh * 0.98, Rh * 0.99], 0.42 * r),
    cone(at(H, 0, Rh / r * 0.84, 0), at(H, 0.12, Rh / r + 0.2, 0.02), 0.13 * r, 0.035 * r, 0.09 * r),
    ellipsoid(beak, [0.24 * r, 0.12 * r, 0.24 * r], 0.035 * r),
  ];
  for (const s of [-1, 1]) {
    prims.push(ellipsoid(at(B, s * 0.46, -0.9, 0.66), [0.31 * r, 0.14 * r, 0.44 * r], 0.035 * r, [0, s * 0.3, 0]));
  }
  // the flattened seat it rests on
  for (const c of shape.support) if (c.r > 0.3 * r) prims.push(sphere(c.p, c.r, 0.12 * r));
  const grooves = [{ n: [1, 0, 0], o: B[0], w: 0.045 * r, depth: 0.018 * r }];
  const f = createField(prims, grooves);

  const P = painter(r);
  const white = spec.accent, orange = '#ffab1f', scarf = '#ff5470';
  P.patch(at(B, 0, -0.02, Rb / r * 0.82), [0.76 * r, 0.88 * r, 0.56 * r], white);
  for (const s of [-1, 1]) P.patch(at(H, s * 0.23, 0.03, Rh / r * 0.8), [0.35 * r, 0.37 * r, 0.42 * r], white, false);
  P.patch(at(H, 0, -0.23, Rh / r * 0.72), [0.5 * r, 0.3 * r, 0.45 * r], white, false);
  const neckY = B[1] + (H[1] - B[1]) * 0.5;
  P.patch([B[0], neckY, B[2]], [1.02 * r, 0.18 * r, 1.04 * r], scarf, false);
  P.patch(at([B[0], neckY, B[2]], -0.34, -0.22, 0.95), [0.15 * r, 0.3 * r, 0.45 * r], scarf, false, [0, 0, 1], { spin: -0.25 });
  P.patch(beak, [0.28 * r, 0.155 * r, 0.28 * r], orange, false);
  for (const s of [-1, 1]) P.patch(at(B, s * 0.46, -0.9, 0.66), [0.36 * r, 0.19 * r, 0.5 * r], orange, false);
  P.line(surface(f, beak, [0, -0.05, 1]), 0.15 * r, 0.012 * r, '#b9610a');

  eyes(P, f, H, [0, 0, 1], [1, 0, 0], 0.37, 0.08, 0.092 * r, 0.118 * r, '#101a33');
  for (const s of [-1, 1]) P.blush(surface(f, H, [s * 0.66, -0.18, 0.74]), 0.16 * r, 0.1 * r, '#ff7d9a');

  const parts = shape.parts.map((p) => armPart(p, r, { base: 0.62, mid: 0.9, end: 0.34, reach: 0.72, flat: [1, 1, 1.5] }));
  return { prims, grooves, marks: P.marks, seams: [{ n: [1, 0, 0], o: B[0] }], parts, tag: surface(f, B, [-0.8, -0.4, -0.1]) };
}

function frog(spec, shape, r) {
  const base = shape.core.filter((s) => s.r > 0.6 * r);
  const domes = shape.core.filter((s) => s.r <= 0.6 * r);
  const mid = mul(base.reduce((a, s) => add(a, s.p), [0, 0, 0]), 1 / base.length);
  const front = by(base, 2)[base.length - 1];
  const at = (c, x, y, z) => add(c, [x * r, y * r, z * r]);

  const prims = base.map((s, i) => sphere(s.p, s.r, i ? 0.55 * r : 0));
  prims.push(ellipsoid(at(mid, 0, 0.06, 0.12), [1.52 * r, 0.9 * r, 1.3 * r], 0.4 * r));
  for (const e of domes) prims.push(sphere(e.p, e.r * 1.02, 0.14 * r));
  const belly = at(front.p, 0, -0.42, 0.5);
  prims.push(ellipsoid(belly, [0.82 * r, 0.62 * r, 0.6 * r], 0.07 * r));
  const toes = [], hands = [];
  for (const s of [-1, 1]) {
    // arm coming round the side with a three fingered hand on the belly
    const hand = at(front.p, s * 0.7, -0.45, 1.06);
    hands.push(hand);
    prims.push(cone(at(front.p, s * 1.08, 0.02, 0.3), at(hand, s * 0.04, 0.05, -0.04), 0.28 * r, 0.17 * r, 0.05 * r));
    prims.push(ellipsoid(hand, [0.24 * r, 0.15 * r, 0.17 * r], 0.04 * r));
    for (const t of [-1, 0, 1]) {
      prims.push(cone(hand, at(hand, t * 0.21 - s * 0.05, -0.2 + Math.abs(t) * 0.04, 0.09), 0.09 * r, 0.105 * r, 0.025 * r));
    }
    // big splayed foot
    const foot = at(front.p, s * 1.42, -0.6, 0.42);
    toes.push(foot);
    prims.push(cone(at(front.p, s * 0.9, -0.35, -0.3), foot, 0.4 * r, 0.22 * r, 0.1 * r));
    prims.push(ellipsoid(foot, [0.36 * r, 0.2 * r, 0.36 * r], 0.06 * r, [0, s * 0.6, 0]));
    for (const t of [-1, 0, 1]) {
      const tip = at(foot, s * (0.24 + t * 0.06) + t * 0.27 * s, -0.04, 0.44 - Math.abs(t) * 0.1);
      prims.push(cone(foot, tip, 0.13 * r, 0.12 * r, 0.03 * r));
    }
  }
  const grooves = [];
  const f = createField(prims, grooves);

  const P = painter(r);
  const cream = spec.accent;
  P.patch(at(belly, 0, 0, 0.3), [0.76 * r, 0.56 * r, 0.62 * r], cream);
  const web = mix(spec.color, cream, 0.62);
  for (const hand of hands) P.patch(at(hand, 0, -0.08, 0.06), [0.4 * r, 0.3 * r, 0.3 * r], web, false);
  for (const foot of toes) P.patch(at(foot, Math.sign(foot[0] - mid[0]) * 0.16, 0, 0.18), [0.6 * r, 0.42 * r, 0.6 * r], web, false);
  for (const e of domes) {
    const s = Math.sign(e.p[0] - mid[0]);
    const white = surface(f, e.p, [s * 0.1, 0.06, 1]);
    P.patch(white.p, [0.37 * r, 0.38 * r, 0.3 * r], '#ffffff', true, white.n);
    const pupil = surface(f, e.p, [s * 0.05, 0.02, 1]);
    P.oval(pupil, 0.2 * r, 0.23 * r, '#10240f');
    const [u, v] = frame(pupil.n);
    P.glint({ p: add(add(pupil.p, mul(u, 0.07 * r)), mul(v, 0.085 * r)), n: pupil.n }, 0.075 * r);
    P.glint({ p: add(add(pupil.p, mul(u, -0.07 * r)), mul(v, -0.09 * r)), n: pupil.n }, 0.035 * r);
  }
  const lip = surface(f, at(mid, 0, 0.02, 0.3), [0, 0, 1], 0.9);
  P.arc(at(lip.p, 0, 0.62, 0), [0, 0, 1], 0.62 * r, 0.032 * r, 0.82, '#14351c', { depth: 0.55 * r });
  for (const s of [-1, 1]) {
    P.oval(surface(f, at(mid, s * 0.13, 0.36, 0.3), [0, 0.1, 1], 0.9), 0.035 * r, 0.028 * r, '#14351c');
    P.blush(surface(f, at(mid, s * 0.92, 0.08, 0.2), [s * 0.12, 0, 1], 0.9), 0.24 * r, 0.14 * r, '#ff7fa0');
  }

  return { prims, grooves, marks: P.marks, seams: [{ n: [1, 0, 0], o: mid[0] }], tag: surface(f, mid, [-1, -0.25, -0.2], 0.9) };
}

function shiba(spec, shape, r) {
  const big = shape.core.filter((s) => s.r > 0.6 * r);
  const top = by(big, 1)[big.length - 1];
  // shorter and chubbier than the collider row: ends pulled in, girth up
  const plump = (s, kx, kr, lift = 0) => ({ r: s.r * kr, p: [s.p[0] * kx, s.p[1] + lift * r, s.p[2]] });
  const head = plump(top, 0.86, 1.07, 0.08);
  const spine = by(big.filter((s) => s !== top), 0).map((s) => plump(s, 0.81, 1.03, 0.03));
  const ears = shape.core.filter((s) => s.r <= 0.6 * r).map((s) => plump(s, 0.86, 1.04, 0.14));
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
      const p = [x, tailEnd.p[1] - 0.7 * r, s * 0.68 * r];
      paws.push(p);
      prims.push(ellipsoid(p, [0.46 * r, 0.26 * r, 0.32 * r], 0.08 * r));
    }
  }
  // curled tail
  const root = at(tailEnd.p, -0.6, 0.5, 0);
  for (let i = 0; i < 9; i++) {
    const a = -0.5 + (i / 8) * 4.6;
    const p = at(root, -Math.sin(a) * 0.38 - 0.02, -Math.cos(a) * 0.4 + 0.36, 0.06);
    prims.push(sphere(p, (0.3 - i * 0.014) * r, 0.06 * r));
  }
  const grooves = [{ n: [0, 0, 1], o: 0, w: 0.045 * r, depth: 0.02 * r }];
  const f = createField(prims, grooves);

  const P = painter(r);
  const cream = spec.accent;
  P.patch([0.1 * r, tailEnd.p[1] - 1.14 * r, 0], [3 * r, 0.68 * r, 0.95 * r], cream, true, [0, 0, 1]);
  P.patch(add(muzzle, [-0.06 * r * fwd[0], -0.07 * r, -0.06 * r * fwd[2]]), [0.54 * r, 0.4 * r, 0.56 * r], cream, true, fwd);
  for (const s of [-1, 1]) P.patch(face(0.55, -0.34, s * 0.56), [0.36 * r, 0.3 * r, 0.36 * r], cream, false, fwd);
  for (const p of paws) P.patch(at(p, 0.14, 0, 0), [0.42 * r, 0.34 * r, 0.44 * r], cream, false);
  P.patch(at(root, -0.3, 0.55, 0.06), [0.42 * r, 0.36 * r, 0.5 * r], cream, false);
  for (const e of ears) {
    const s = Math.sign(e.p[2]);
    P.patch(at(e.p, 0.19, -0.09, s * 0.0), [0.17 * r, 0.26 * r, 0.17 * r], '#f4b7a6', false, [1, 0, 0]);
  }

  eyes(P, f, H, fwd, side, 0.44, 0.1, 0.095 * r, 0.11 * r);
  for (const s of [-1, 1]) {
    P.oval(surface(f, H, look(1, 0.56, s * 0.4)), 0.1 * r, 0.068 * r, '#fdf0d8');
    P.blush(surface(f, H, look(0.78, -0.12, s * 0.66)), 0.17 * r, 0.11 * r, '#f77f72');
  }
  P.oval(surface(f, muzzle, look(1, 0.36, 0)), 0.13 * r, 0.085 * r, '#2a1a15');
  catMouth(P, surface(f, muzzle, look(1, -0.28, 0)), r);

  return { prims, grooves, marks: P.marks, seams: [{ n: [0, 0, 1], o: 0 }], tag: surface(f, spine[0].p, [-0.5, -0.15, 1]) };
}

// Golden lucky cat: gold satin plush, anchored on the same spheres physics uses for it.
function neko(spec, shape, r) {
  const at = (x, y, z) => [x * r, y * r, z * r];
  const body = [0, -0.04, 0], head = [0, 1.05 * r, 0];
  const prims = [
    ellipsoid(body, [0.99 * r, 0.95 * r, 0.92 * r]),
    ellipsoid(head, [0.87 * r, 0.74 * r, 0.75 * r], 0.08 * r),
    cone(at(0.68, 0.18, 0.34), at(0.86, 0.98, 0.42), 0.25 * r, 0.23 * r, 0.05 * r),
    ellipsoid(at(-0.34, 0.02, 0.82), [0.24 * r, 0.3 * r, 0.2 * r], 0.05 * r),
    ellipsoid(at(0.05, -0.34, 0.86), [0.34 * r, 0.44 * r, 0.13 * r], 0.025 * r),
  ];
  for (const s of [-1, 1]) {
    prims.push(cone(at(s * 0.46, 1.5, 0), at(s * 0.62, 2.0, 0), 0.29 * r, 0.04 * r, 0.06 * r, [1, 1, 1.7]));
    prims.push(ellipsoid(at(s * 0.52, -0.78, 0.6), [0.34 * r, 0.24 * r, 0.42 * r], 0.06 * r));
  }
  const bell = at(0, 0.36, 0.82);
  prims.push(sphere(bell, 0.16 * r, 0.015 * r));
  const f = createField(prims, []);

  const P = painter(r);
  const red = '#d92338', dark = '#4a2408';
  P.patch(at(0, 0.5, 0), [1.5 * r, 0.1 * r, 1.5 * r], red, false);
  P.patch(bell, [0.19 * r, 0.19 * r, 0.19 * r], '#fff1a0', false);
  P.line(surface(f, bell, [0, -0.35, 1]), 0.08 * r, 0.014 * r, dark);
  P.patch(at(0.05, -0.34, 0.96), [0.34 * r, 0.44 * r, 0.14 * r], '#fff0a8');
  for (const [y, w] of [[-0.14, 0.14], [-0.34, 0.2], [-0.54, 0.14]]) {
    P.line(surface(f, at(0.05, y, 0.4), [0, 0, 1], 0.6), w * r, 0.028 * r, red);
  }
  for (const s of [-1, 1]) {
    P.patch(at(s * 0.53, 1.72, 0.14), [0.13 * r, 0.22 * r, 0.16 * r], red, false, [0, 0, 1], { spin: -s * 0.25 });
    const eye = surface(f, head, [s * 0.42, 0.06, 0.9]);
    P.arc([eye.p[0], eye.p[1] - 0.07 * r, eye.p[2]], eye.n, 0.12 * r, 0.026 * r, 1.25, dark, { up: [0, -1, 0] });
    P.blush(surface(f, head, [s * 0.66, -0.2, 0.72]), 0.17 * r, 0.11 * r, '#ff6a5c');
    for (const dy of [-0.02, -0.14]) {
      P.line(surface(f, head, [s * 0.72, dy - 0.12, 0.68]), 0.15 * r, 0.01 * r, dark, { spin: s * (dy + 0.08) * 1.6 });
    }
  }
  P.oval(surface(f, head, [0, -0.12, 1]), 0.07 * r, 0.05 * r, '#c2334a');
  catMouth(P, surface(f, head, [0, -0.3, 1]), r, dark);

  return { prims, grooves: [], marks: P.marks, seams: [{ n: [1, 0, 0], o: 0 }], tag: surface(f, body, [-1, -0.2, 0.1], 0.6) };
}

const BUILDERS = { pillow: shiba, mochi: frog, 'tall-ears': bunny, 'pear-wings': penguin, 'seated-arms': bear };

export function designPlush(spec, shape, r) {
  const gold = spec.type === 'golden';
  const build = gold ? neko : BUILDERS[spec.shapeVariant] ?? bear;
  const d = build(spec, shape, r);
  d.base = gold ? '#ffc92e' : spec.color;
  if (gold) {
    d.metalness = 0.42;
    d.rough = 0.36;
  }
  d.parts ??= [];
  return d;
}
