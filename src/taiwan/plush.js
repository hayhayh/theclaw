// Small night-market plush. Everything is designed in units of `size`, in the frame of the collider spheres in config.js,
// and turned into metres at the end. One geometry and one material per species, shared by every toy in the pile.
import * as THREE from 'three';
import { cone, createField, ellipsoid, polygonise, reach, sphere, surface } from '../scene/sdf.js';
import { createPlushMaterial } from '../scene/plushMaterial.js';
import { trimKit } from '../scene/util.js';
import { ON_FLOOR, PRIZES } from './config.js';

const OVER = 0.065; // how far the skin may stand off the colliders, about 5 mm
const CELL = 0.115;
const FAR_CELL = 0.26;
const INK = '#2a1a1c';
const PINK = '#ff8f9f';

const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a) => mul(a, 1 / (Math.hypot(...a) || 1));

function frame(n, up = [0, 1, 0]) {
  let u = cross(up, n);
  if (Math.hypot(...u) < 1e-3) u = cross([1, 0, 0], n);
  u = norm(u);
  return [u, norm(cross(n, u))];
}

// Collects embroidery and sewn patches for the fabric shader
function painter() {
  const marks = [];
  const push = (type, c, n, a, b, color, { spin = 0, depth, aux, span, up } = {}) => {
    const [u, v] = frame(n, up);
    const cs = Math.cos(spin), sn = Math.sin(spin);
    marks.push({
      type, c, color, aux, span, depth: depth ?? Math.max(a, b, 0.2),
      U: mul(add(mul(u, cs), v, sn), 1 / a), V: mul(add(mul(v, cs), u, -sn), 1 / b),
    });
  };
  return {
    marks,
    // everything inside an ellipsoid takes the colour; soft feathers its edge
    patch: (c, rad, color, { soft = 0, n = [0, 0, 1], ...o } = {}) => push(0, c, n, rad[0], rad[1], color, { ...o, depth: rad[2], aux: soft ? -soft : 1 }),
    oval: (s, a, b, color, o) => push(1, s.p, s.n, a, b, color, o),
    glint: (s, a) => push(4, s.p, s.n, a, a, '#ffffff'),
    blush: (s, a, b, color = PINK) => push(3, s.p, s.n, a, b, color),
    arc: (s, radius, thick, span, color = INK, o = {}) => push(2, s.p, s.n, radius, radius, color, { ...o, aux: thick / radius, span }),
    line: (s, half, thick, color = INK, o = {}) => push(5, s.p, s.n, half, thick, color, { ...o, aux: half / thick }),
    heart: (s, a, color) => push(8, s.p, s.n, a, a, color),
  };
}

// Simple embroidered face: dot eyes, small smile, pink cheeks.
// `hit(across, up)` finds the skin of the face at an offset from its middle.
function face(P, hit, { gap, lift = 0, eye = 0.105, tall = 1.2, cheek = 0.17, mouth = 0.085, ink = INK, smile = true }) {
  for (const s of [-1, 1]) {
    const e = hit(s * gap, lift);
    const [u, v] = frame(e.n);
    P.oval(e, eye, eye * tall, ink);
    P.glint({ p: add(add(e.p, u, eye * 0.3), v, eye * tall * 0.38), n: e.n }, eye * 0.36);
    if (cheek) P.blush(hit(s * (gap + eye * 1.35), lift - eye * 2.1), cheek, cheek * 0.68);
  }
  if (!smile) return;
  for (const s of [-1, 1]) P.arc(hit(s * mouth * 0.95, lift - eye * 1.15), mouth, 0.026, 1.35, ink);
}

const towards = (f, from, fwd, side) => (x, y) => surface(f, from, add(add(fwd, side, x), [0, 1, 0], y), 2);
// a pleated skin: d is pushed in and out around the upright axis
const pleat = (f, wave) => (x, y, z) => f(x, y, z) + wave(x, y, z);

const BUILD = {
  boba() {
    const cup = '#d7a06c';
    const prims = [cone([0, -0.62, 0], [0, 0.55, 0], 0.55, 0.7, 0), cone([0, -0.9, 0], [0, -0.86, 0], 0.36, 0.4, 0.3), sphere([0, 0.72, 0], 0.62, 0.2)];
    return {
      base: cup, prims,
      paint(P, f) {
        // milk on top, pearls at the bottom, a cream dome over it all
        P.patch([0, 1.45, 0], [1.3, 0.72, 1.3], '#fff6e6');
        P.patch([0, 0.55, 0], [1.2, 0.42, 1.2], '#efcfa4', { soft: 0.45 });
        P.patch([0, -1.2, 0], [0.42, 0.17, 0.42], '#fff6e6');
        for (let i = 0; i < 15; i++) {
          const low = i % 2, a = (i / 15) * Math.PI * 2 + 0.2;
          const h = surface(f, [0, low ? -0.86 : -0.6, 0], [Math.sin(a), low ? -0.12 : 0, Math.cos(a)], 1.4);
          P.oval(h, 0.125, 0.125, '#4a2a22');
        }
        face(P, towards(f, [0, 0.18, 0], [0, 0, 1], [1, 0, 0]), { gap: 0.36, lift: 0.02, eye: 0.115 });
      },
      sew(T) {
        // rim of the lid and a fat straw
        T.torus([0, 0.76, 0], [0, 1, 0], 0.665, 0.05, 'felt', '#ffffff', { seg: 20 });
        const at = (t) => add([0.12, 1.1, 0], [0.18, 0.62, 0], t);
        T.tube([at(0), at(0.5), at(1)], 0.105, 'felt', '#ff6f91');
        for (const t of [0.32, 0.72]) T.torus(at(t), [0.28, 0.96, 0], 0.104, 0.035, 'felt', '#fff4f0', { seg: 10 });
        T.ball(at(1), [0.28, 0.96, 0], 0.1, 0.1, 0.03, 'felt', '#c7405f');
      },
      bag: { top: [0, 1.62, 0] },
    };
  },

  bao() {
    const prims = [ellipsoid([0, -0.1, 0], [1.08, 0.56, 1.08], 0), cone([0, 0.1, 0], [0, 0.62, 0], 0.78, 0.3, 0.35), sphere([0, 0.93, 0], 0.17, 0.18)];
    const wave = (x, y, z) => {
      const up = Math.min(1, Math.max(0, (y + 0.05) / 0.35)) * (y > 0.98 ? 0.3 : 1);
      return up ? up * 0.05 * (Math.cos(12 * Math.atan2(x, z) + y * 2.6) - 0.35) * Math.min(1, Math.hypot(x, z) / 0.3) : 0;
    };
    return {
      base: '#fff1dc', prims, wave,
      shade: (x, y, z) => (y > 0 ? 1 - 1.5 * Math.max(0, wave(x, y, z)) * 2.2 : 1),
      paint(P, f) {
        P.patch([0, -0.85, 0], [1.4, 0.42, 1.4], '#f3d9b4', { soft: 0.5 });
        P.patch([0, 1.12, 0], [0.3, 0.26, 0.3], '#f6d8ae', { soft: 0.6 });
        face(P, towards(f, [0, -0.12, 0], [0, 0.02, 1], [1, 0, 0]), { gap: 0.33, lift: 0.1, eye: 0.115, cheek: 0.18 });
      },
      sew() {},
      bag: { top: [0, 1.15, 0] },
    };
  },

  pineapple() {
    const prims = [ellipsoid([0, 0.0, 0], [0.76, 1.08, 0.76], 0), sphere([0, -0.32, 0], 0.72, 0.2)];
    const leaves = [];
    const leaf = (a, y0, out, h, w) => {
      const s = Math.sin(a), c = Math.cos(a);
      leaves.push(cone([s * 0.06, y0, c * 0.06], [s * out * 0.7, y0 + h * 0.55, c * out * 0.7], w * 0.75, w, 0.02));
      leaves.push(cone([s * out * 0.7, y0 + h * 0.55, c * out * 0.7], [s * out, y0 + h, c * out], w, 0.03, 0.05));
    };
    for (let i = 0; i < 6; i++) leaf((i / 6) * Math.PI * 2 + 0.3, 1.0, 0.46, 0.42, 0.13);
    for (let i = 0; i < 4; i++) leaf((i / 4) * Math.PI * 2, 1.05, 0.24, 0.66, 0.12);
    leaf(0, 1.1, 0.02, 0.84, 0.13);
    return {
      base: '#ffc02e', prims, pattern: 1,
      parts: [{ prims: leaves, color: '#3f9b4b', cell: 0.075, kind: 6 }],
      paint(P, f) {
        const hit = towards(f, [0, -0.05, 0], [0, 0, 1], [1, 0, 0]);
        P.patch([0, -0.1, 0.72], [0.56, 0.42, 0.4], '#ffe08a');
        face(P, hit, { gap: 0.32, lift: 0.04, eye: 0.11, cheek: 0.16 });
      },
      sew(T) {
        // lucky red ribbon and bell
        T.torus([0, 0.84, 0], [0, 1, 0], 0.5, 0.075, 'satin', '#e0263a', { seg: 20 });
        for (const s of [-1, 1]) T.ball([s * 0.2, 0.78, 0.55], [s * 0.4, 0.3, 1], 0.2, 0.13, 0.08, 'satin', '#e0263a', { spin: s * 0.35 });
        T.ball([0, 0.74, 0.62], [0, 0.2, 1], 0.12, 0.12, 0.11, 'metal', '#ffd257');
      },
      bag: null,
    };
  },

  seal() {
    const prims = [sphere([0.12, 0, 0], 0.75, 0), sphere([0.84, 0.13, 0], 0.68, 0.35), sphere([-0.62, -0.08, 0], 0.56, 0.35), sphere([-1.15, -0.12, 0], 0.33, 0.35)];
    for (const s of [-1, 1]) {
      prims.push(ellipsoid([0.42, -0.5, s * 0.68], [0.3, 0.13, 0.32], 0.1, [s * 0.5, s * 0.5, 0]));
      prims.push(ellipsoid([-1.5, -0.12, s * 0.2], [0.34, 0.1, 0.2], 0.1, [0, s * -0.6, 0]));
    }
    return {
      base: '#a9bccd', prims, free: 0.16,
      paint(P, f) {
        const hit = towards(f, [0.84, 0.13, 0], [1, 0, 0], [0, 0, -1]);
        P.patch([0.35, -0.95, 0], [1.9, 0.75, 1.1], '#f7f4ee', { soft: 0.04 });
        for (const [x, z, r] of [[-0.35, 0.3, 0.11], [-0.05, -0.42, 0.14], [0.2, 0.2, 0.09], [-0.7, -0.15, 0.1], [0.05, 0.62, 0.08], [-0.55, 0.5, 0.07]]) {
          P.oval(surface(f, [x, 0, 0], [0, 1, z * 1.4], 1.4), r, r * 0.8, '#7f95aa');
        }
        for (const s of [-1, 1]) P.oval(hit(s * 0.15, -0.2), 0.19, 0.15, '#fffaf2');
        P.oval(hit(0, -0.06), 0.1, 0.07, INK);
        face(P, hit, { gap: 0.4, lift: 0.14, eye: 0.135, tall: 1.12, cheek: 0.2, smile: false });
        for (const s of [-1, 1]) {
          P.oval(hit(s * 0.38, 0.44), 0.05, 0.035, '#6d8399');
          for (const y of [-0.17, -0.26]) P.line(hit(s * 0.42, y), 0.12, 0.014, '#6d8399', { spin: s * (y < -0.2 ? -0.25 : 0.05) });
        }
      },
      sew() {},
      bag: { top: [0.1, 0.92, 0] },
    };
  },

  shark() {
    const prims = [ellipsoid([1.12, 0, 0], [0.66, 0.6, 0.62], 0), sphere([0.45, 0.02, 0], 0.72, 0.35), sphere([-0.3, 0, 0], 0.65, 0.3), sphere([-1, 0, 0], 0.46, 0.4), sphere([-1.6, 0.04, 0], 0.24, 0.4)];
    // dorsal fin, tail and side fins are flat and soft
    prims.push(cone([0.3, 0.6, 0], [-0.02, 1.02, 0], 0.26, 0.09, 0.08, [1, 1, 2.6]));
    prims.push(cone([-1.7, 0.08, 0], [-2.12, 0.62, 0], 0.2, 0.09, 0.1, [1, 1, 2]));
    prims.push(cone([-1.7, 0.02, 0], [-2.0, -0.36, 0], 0.17, 0.07, 0.1, [1, 1, 2]));
    for (const s of [-1, 1]) prims.push(cone([0.55, -0.25, s * 0.55], [0.18, -0.5, s * 0.98], 0.22, 0.08, 0.08, [1, 2.2, 1]));
    return {
      base: '#4f8fc4', prims, free: 0.26,
      paint(P, f) {
        const hit = towards(f, [1.12, 0, 0], [1, 0, 0], [0, 0, -1]);
        P.patch([0.1, -1.02, 0], [2.3, 0.86, 1.3], '#f8f6f1', { soft: 0.03 });
        P.patch([1.66, -0.25, 0], [0.62, 0.17, 0.46], '#b8344e');
        for (const s of [-1, 1]) {
          const e = surface(f, [1.12, 0, 0], [0.62, 0.36, s], 2);
          P.oval(e, 0.115, 0.125, INK);
          const [u, v] = frame(e.n);
          P.glint({ p: add(add(e.p, u, 0.035), v, 0.05), n: e.n }, 0.042);
          P.blush(surface(f, [1.12, 0, 0], [0.5, -0.02, s], 2), 0.18, 0.12);
          for (const x of [0.42, 0.56, 0.7]) P.line(surface(f, [x, 0, 0], [0, 0.12, s], 2), 0.15, 0.022, '#336b9b', { spin: Math.PI / 2 });
          P.oval(hit(s * 0.12, 0.16), 0.03, 0.022, '#336b9b');
        }
      },
      sew(T, f) {
        for (let i = 0; i < 7; i++) {
          const a = ((i - 3) / 3) * 0.6;
          const h = surface(f, [1.12, 0, 0], [Math.cos(a), -0.17, Math.sin(a)], 2);
          T.cone(add(h.p, h.n, -0.01), norm(add([0, -1, 0], h.n, 0.25)), 0.075, 0.15, 'felt', '#ffffff', 4);
        }
      },
      bag: null,
    };
  },

  cat() {
    const prims = [cone([0.6, 0, 0], [-1.38, 0, 0], 0.52, 0.48, 0), ellipsoid([1.3, 0.05, 0], [0.54, 0.54, 0.6], 0.25)];
    for (const s of [-1, 1]) {
      prims.push(cone([1.3, 0.42, s * 0.32], [1.32, 0.78, s * 0.36], 0.2, 0.04, 0.06, [1.8, 1, 1]));
      for (const x of [0.78, -1.3]) prims.push(ellipsoid([x, -0.42, s * 0.36], [0.2, 0.16, 0.16], 0.1));
    }
    prims.push(cone([-1.78, 0.1, 0], [-2.02, 0.42, 0.1], 0.11, 0.1, 0.08), cone([-2.02, 0.42, 0.1], [-1.9, 0.74, 0.2], 0.1, 0.09, 0.05));
    return {
      base: '#f39a3f', prims, free: 0.5,
      paint(P, f) {
        const hit = towards(f, [1.3, 0.05, 0], [1, 0, 0], [0, 0, -1]);
        P.patch([-0.2, -0.85, 0], [2.2, 0.62, 0.9], '#fff3df', { soft: 0.04 });
        P.patch([1.86, -0.1, 0], [0.42, 0.27, 0.36], '#fff3df', { soft: 0.05 });
        for (let i = 0; i < 6; i++) P.patch([0.55 - i * 0.38, 0.62, 0], [0.075, 0.5, 0.42], '#c9682a', { soft: 0.12 });
        for (const z of [-0.14, 0, 0.14]) P.line(surface(f, [1.3, 0.05, 0], [0.55, 1, z * 1.6], 2), 0.13, 0.034, '#c9682a', { up: [0, 0, 1] });
        // sleepy closed eyes
        for (const s of [-1, 1]) {
          P.arc(hit(s * 0.42, 0.24), 0.13, 0.032, 1.25);
          P.blush(hit(s * 0.6, -0.03), 0.17, 0.12);
          P.arc(hit(s * 0.09, -0.02), 0.085, 0.026, 1.35);
          P.oval(surface(f, [1.36, 0.5, s * 0.35], [1, 0.1, 0], 0.5), 0.08, 0.11, '#ffc4b4');
        }
        P.oval(hit(0, 0.06), 0.06, 0.042, '#e8637a');
      },
      sew() {},
      bag: { top: [0, 0.68, 0] },
    };
  },

  magpie() {
    const blue = '#2459c9';
    const prims = [sphere([0, 0, 0], 0.8, 0), sphere([0.35, 0.92, 0], 0.61, 0.22), sphere([-0.8, -0.08, 0], 0.32, 0.3)];
    // long flat tail
    prims.push(cone([-0.9, -0.1, 0], [-2.2, -0.28, 0], 0.27, 0.24, 0.12, [1, 2.2, 1]));
    const wings = [-1, 1].map((s) => ellipsoid([-0.16, 0.04, s * 0.72], [0.62, 0.4, 0.15], 0, [0, s * -0.16, -0.34]));
    return {
      base: blue, prims, free: 0.12,
      parts: [
        { prims: wings, color: '#173f9e', cell: 0.12, kind: 6 },
        { prims: [cone([0.86, 0.9, 0], [1.24, 0.82, 0], 0.17, 0.045, 0)], color: '#ee3b2c', cell: 0.09, kind: 6 },
      ],
      paint(P, f) {
        const hit = towards(f, [0.35, 0.92, 0], [1, 0, 0], [0, 0, -1]);
        P.patch([0.42, 1.12, 0], [0.86, 0.86, 0.86], '#20212b');
        P.patch([0.55, -0.42, 0], [0.62, 0.66, 0.55], '#5f8fe8', { soft: 0.25 });
        P.patch([-1.8, -0.2, 0], [0.16, 0.6, 0.6], '#20212b');
        P.patch([-2.28, -0.24, 0], [0.34, 0.6, 0.6], '#ffffff');
        for (const s of [-1, 1]) {
          const e = hit(s * 0.62, 0.12);
          P.oval(e, 0.17, 0.17, '#ffd233');
          P.oval(e, 0.1, 0.11, INK);
          const [u, v] = frame(e.n);
          P.glint({ p: add(add(e.p, u, 0.03), v, 0.04), n: e.n }, 0.036);
          P.blush(hit(s * 0.62, -0.26), 0.15, 0.1, '#ff7f8f');
        }
      },
      sew(T) {
        for (const s of [-1, 1]) {
          for (const [x, y] of [[-0.56, 0.02], [-0.5, -0.12], [-0.38, -0.22]]) T.ball([x, y, s * (0.85 + x * 0.16)], [-0.16, 0, s], 0.12, 0.05, 0.03, 'felt', '#ffffff', { spin: s * 0.4, w: 8, h: 5 });
          T.ball([0.24, -0.79, s * 0.24], [0.2, -1, 0], 0.13, 0.17, 0.07, 'felt', '#ee3b2c', { up: [1, 0, 0], w: 8, h: 5 });
        }
      },
      bag: null,
    };
  },

  bear() {
    const prims = [ellipsoid([0, -0.1, 0], [0.86, 0.84, 0.82], 0), ellipsoid([0, 1.05, 0.05], [0.8, 0.7, 0.74], 0.12)];
    for (const s of [-1, 1]) {
      prims.push(ellipsoid([s * 0.56, 1.6, 0.02], [0.25, 0.25, 0.15], 0.06));
      prims.push(cone([s * 0.72, 0.32, 0.14], [s * 0.9, -0.05, 0.34], 0.25, 0.26, 0.08));
      prims.push(cone([s * 0.46, -0.62, 0.4], [s * 0.52, -0.62, 0.82], 0.32, 0.3, 0.08));
    }
    return {
      base: '#2e2c38', prims, rough: 0.96,
      paint(P, f) {
        const hit = towards(f, [0, 1.05, 0.05], [0, 0, 1], [1, 0, 0]);
        // the white V on its chest
        for (const s of [-1, 1]) P.patch([s * 0.25, 0.3, 0.66], [0.4, 0.105, 0.5], '#fffdf4', { spin: s * 0.86 });
        P.patch([0, 0.86, 0.74], [0.33, 0.25, 0.3], '#d9b48a');
        for (const s of [-1, 1]) {
          P.oval(surface(f, [s * 0.52, -0.62, 0.7], [0, 0.06, 1], 1), 0.17, 0.18, '#d9b48a');
          P.oval(surface(f, [s * 0.56, 1.62, 0.02], [0, 0, 1], 0.6), 0.13, 0.13, '#8d6a5c');
          const e = hit(s * 0.38, 0.1);
          // a pale ring keeps the eyes readable on black cloth
          P.oval(e, 0.122, 0.134, '#f4ead9');
          P.oval(e, 0.1, 0.11, '#17131a');
          const [u, v] = frame(e.n);
          P.glint({ p: add(add(e.p, u, 0.03), v, 0.045), n: e.n }, 0.036);
          P.blush(hit(s * 0.58, -0.2), 0.17, 0.12, '#ff7c90');
          P.arc(hit(s * 0.075, -0.33), 0.07, 0.024, 1.35);
        }
        P.oval(hit(0, -0.14), 0.105, 0.075, INK);
      },
      sew() {},
      bag: null,
    };
  },
};

// A tan teddy on the bear's pattern: cream muzzle and paws, stitched nose, big ribbon
BUILD.teddy = () => ({
  ...BUILD.bear(), base: '#d79a55',
  paint(P, f) {
    const hit = towards(f, [0, 1.05, 0.05], [0, 0, 1], [1, 0, 0]);
    P.patch([0, 0.86, 0.74], [0.35, 0.27, 0.32], '#f7e2bd');
    P.patch([0, -0.12, 0.74], [0.42, 0.42, 0.4], '#ecc48b');
    for (const s of [-1, 1]) {
      P.oval(surface(f, [s * 0.52, -0.62, 0.7], [0, 0.06, 1], 1), 0.18, 0.19, '#f7e2bd');
      P.oval(surface(f, [s * 0.56, 1.62, 0.02], [0, 0, 1], 0.6), 0.14, 0.14, '#f3cf9a');
      const e = hit(s * 0.34, 0.08);
      P.oval(e, 0.085, 0.095, '#2a1a14');
      const [u, v] = frame(e.n);
      P.glint({ p: add(add(e.p, u, 0.026), v, 0.036), n: e.n }, 0.03);
      P.blush(hit(s * 0.56, -0.18), 0.16, 0.11, '#ff9a80');
      P.arc(hit(s * 0.075, -0.33), 0.07, 0.024, 1.35, '#4a2a1c');
    }
    P.oval(hit(0, -0.13), 0.12, 0.085, '#4a2a1c');
  },
  sew(T) {
    T.torus([0, 0.5, 0.02], [0, 1, 0], 0.6, 0.07, 'satin', '#d8402a', { seg: 20 });
    for (const s of [-1, 1]) T.ball([s * 0.24, 0.42, 0.72], [s * 0.4, 0.2, 1], 0.24, 0.15, 0.08, 'satin', '#d8402a', { spin: s * 0.35 });
    T.ball([0, 0.42, 0.78], [0, 0.2, 1], 0.09, 0.09, 0.07, 'satin', '#b52f1c');
  },
});

const assets = new Map();

// Skin limited to the colliders plus a few millimetres; `free` loosens it for fins, ears and tails
function fieldFor(d, limit) {
  const raw = d.wave ? pleat(createField(d.prims), d.wave) : createField(d.prims);
  const over = d.free ? d.free : OVER;
  return (x, y, z) => {
    const a = raw(x, y, z);
    if (a > 0.6) return a;
    const b = reach(limit, x, y, z) - over;
    const h = Math.max(0.1 - Math.abs(a - b), 0) / 0.1;
    return Math.max(a, b) + h * h * 0.025;
  };
}

function build(spec, cell, lo) {
  const limit = spec.spheres;
  const d = BUILD[spec.key]();
  const f = fieldFor(d, limit);
  const skin = polygonise(f, d.prims, cell);
  const pos = [], nor = [], trim = [], tint = [], index = [];
  const color = new THREE.Color();
  const push = (geo, kind, c, own) => {
    const base = pos.length / 3;
    const p = geo.attributes.position.array, n = geo.attributes.normal.array;
    color.set(c);
    for (let i = 0; i < p.length; i += 3) {
      const x = p[i], y = p[i + 1], z = p[i + 2];
      pos.push(x, y, z);
      nor.push(n[i], n[i + 1], n[i + 2]);
      // darker where the stuffing folds in on itself
      const near = f(x + n[i] * 0.22, y + n[i + 1] * 0.22, z + n[i + 2] * 0.22) / 0.22;
      const ao = 0.72 + 0.28 * Math.max(0, Math.min(1, near * 1.05));
      const t = own ? ao * (d.shade ? d.shade(x, y, z) : 1) : 1;
      tint.push(t);
      const k = own ? 1 : 0.8 + 0.2 * Math.max(0, Math.min(1, near));
      trim.push(color.r * k, color.g * k, color.b * k, kind);
    }
    if (geo.index) for (const i of geo.index.array) index.push(i + base);
    else for (let i = 0; i < p.length / 3; i++) index.push(i + base);
    geo.dispose();
  };
  push(skin, 0, '#ffffff', true);
  for (const part of d.parts ?? []) {
    const pf = createField(part.prims);
    push(polygonise(pf, part.prims, part.cell * (lo ? 1.9 : 1)), part.kind, part.color, false);
  }
  const kit = trimKit(lo);
  d.sew(kit, f);
  for (const t of kit.list) push(t.geo, t.kind, t.color, false);

  const k = spec.size;
  const geo = new THREE.BufferGeometry();
  const local = new Float32Array(pos.length), model = new Float32Array(pos.length);
  for (let i = 0; i < pos.length; i++) {
    model[i] = pos[i] * k;
    local[i] = (pos[i] - spec.com[i % 3]) * k;
  }
  geo.setAttribute('position', new THREE.BufferAttribute(local, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute('mpos', new THREE.BufferAttribute(model, 3));
  geo.setAttribute('trim', new THREE.Float32BufferAttribute(trim, 4));
  geo.setAttribute('tint', new THREE.Float32BufferAttribute(tint, 1));
  geo.setIndex(index);
  geo.computeBoundingSphere();
  return { geo, d, f };
}

function materialFor(spec, d, f) {
  const P = painter();
  d.paint(P, f);
  const k = spec.size;
  const look = {
    base: d.base, r: k * 1.05, rough: d.rough ?? 0.92, grain: 0.9, seams: [],
    marks: P.marks.map((m) => ({ ...m, c: mul(m.c, k), U: mul(m.U, 1 / k), V: mul(m.V, 1 / k), depth: m.depth * k })),
  };
  const mat = createPlushMaterial(look);
  const inner = mat.onBeforeCompile;
  const pattern = { value: d.pattern ?? 0 };
  const unit = { value: 1 / k };
  // adds baked shading and the quilted pineapple skin to the shared fabric shader
  mat.onBeforeCompile = (shader, renderer) => {
    inner(shader, renderer);
    shader.uniforms.uPattern = pattern;
    shader.uniforms.uUnit = unit;
    shader.vertexShader = `attribute float tint;\nvarying float vTint;\n${shader.vertexShader}`.replace('vM = mpos;', 'vM = mpos; vTint = tint;');
    shader.fragmentShader = `varying float vTint;\nuniform float uPattern;\nuniform float uUnit;\n${shader.fragmentShader}`
      .replace('vec3 fab = uBase;', `vec3 fab = uBase;
        float quilt = 0.0;
        if (uPattern > 0.5) {
          vec3 q = vM * uUnit;
          float a = atan(q.x, q.z) * 1.5915, h = q.y * 2.1;
          vec2 g = abs(fract(vec2(a + h, a - h) * 0.5 + 0.25) - 0.5);
          float w = min(g.x, g.y);
          float aw = fwidth(h) * 0.6;
          quilt = (1.0 - smoothstep(0.02, 0.07 + aw, w)) * smoothstep(0.22, 0.42, length(q.xz));
          fab = mix(fab, vec3(0.86, 0.36, 0.03), quilt * 0.7);
          fab = mix(fab, vec3(0.62, 0.3, 0.05), (1.0 - smoothstep(0.05, 0.09, length(g - 0.25))) * smoothstep(0.3, 0.45, length(q.xz)));
        }`)
      .replace('diffuseColor.rgb = fab * uDim;', 'diffuseColor.rgb = fab * uDim * vTint;');
  };
  mat.customProgramCacheKey = () => 'tw-plush';
  return mat;
}

// --- the loose plastic bag ---------------------------------------------------

const bagMaterial = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, side: THREE.DoubleSide, premultipliedAlpha: true,
  blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  uniforms: { uUnit: { value: 12 } },
  vertexShader: `
    varying vec3 vP; varying vec3 vN; varying vec3 vV; varying vec3 vW;
    void main() {
      vP = position;
      vN = normalMatrix * normal;
      vW = mat3(modelMatrix) * normal;
      vec4 mv = modelViewMatrix * vec4(position, 1.0);
      vV = -mv.xyz;
      gl_Position = projectionMatrix * mv;
    }`,
  fragmentShader: `
    varying vec3 vP; varying vec3 vN; varying vec3 vV; varying vec3 vW;
    float h(vec3 p) { p = fract(p * 0.3183 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
    float n3(vec3 x) {
      vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(mix(h(i), h(i + vec3(1,0,0)), f.x), mix(h(i + vec3(0,1,0)), h(i + vec3(1,1,0)), f.x), f.y),
                 mix(mix(h(i + vec3(0,0,1)), h(i + vec3(1,0,1)), f.x), mix(h(i + vec3(0,1,1)), h(i + vec3(1,1,1)), f.x), f.y), f.z);
    }
    void main() {
      vec3 p = vP * 42.0;
      // long creases, like film pulled tight here and there
      float c1 = n3(vec3(p.x * 1.6 + p.y * 0.7, p.y * 0.55, p.z * 1.3));
      float c2 = n3(p * 2.3 + 9.0);
      vec3 bump = vec3(c1 - 0.5, c2 - 0.5, n3(p * 1.7 + 4.0) - 0.5);
      vec3 N = normalize(normalize(vW) + bump * 0.95);
      vec3 V = normalize(vV);
      float facing = abs(dot(normalize(vN), V));
      float rim = pow(1.0 - facing, 2.0);
      // two shop tubes mirrored in the film
      float s1 = smoothstep(0.93, 0.99, dot(N, normalize(vec3(0.25, 0.8, 0.55))));
      float s2 = smoothstep(0.95, 0.995, dot(N, normalize(vec3(-0.6, 0.45, 0.65))));
      float crease = smoothstep(0.045, 0.0, abs(c1 - 0.52)) * 0.34;
      float glow = s1 * 0.6 + s2 * 0.4 + crease * (0.35 + rim);
      float a = 0.07 + rim * 0.26;
      vec3 col = vec3(0.95, 0.98, 1.0) * (a * 0.95 + glow * 0.7);
      gl_FragColor = vec4(col, min(1.0, a + glow * 0.6));
    }`,
});

function buildBag(spec, d, f) {
  if (!d.bag) return null;
  const k = spec.size;
  const loose = (x, y, z) => f(x, y, z) - 0.09 - 0.035 * Math.sin(x * 5 + y * 3) * Math.sin(z * 5.5 - y * 2);
  const wide = d.prims.map((p) => ({ lo: p.lo.map((v) => v - 0.15), hi: p.hi.map((v) => v + 0.15) }));
  const sack = polygonise(loose, wide, 0.2);
  const pos = [...sack.attributes.position.array], nor = [...sack.attributes.normal.array], idx = [...sack.index.array];
  sack.dispose();
  // gathered neck: a frill of film fanning out above the tie
  const [tx, ty, tz] = d.bag.top;
  const around = 20;
  const rows = [[-0.2, 0.3], [0, 0.07], [0.12, 0.1], [0.42, 0.34]];
  const base = pos.length / 3;
  rows.forEach(([y, r], j) => {
    for (let i = 0; i <= around; i++) {
      const a = (i / around) * Math.PI * 2;
      const ruffle = 1 + (i % 2 ? 0.28 : -0.22) * (j === 1 ? 0.4 : 1);
      const x = Math.cos(a) * r * ruffle, z = Math.sin(a) * r * ruffle * 0.75;
      pos.push(tx + x, ty + y + (j === 3 ? 0.05 * Math.sin(i * 2.3) : 0), tz + z);
      const n = norm([Math.cos(a + (i % 2 ? 0.8 : -0.8)), 0.2, Math.sin(a + (i % 2 ? 0.8 : -0.8))]);
      nor.push(...n);
    }
  });
  for (let j = 0; j + 1 < rows.length; j++) {
    for (let i = 0; i < around; i++) {
      const a = base + j * (around + 1) + i, b = a + around + 1;
      idx.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos.map((v, i) => (v - spec.com[i % 3]) * k), 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setIndex(idx);
  geo.computeBoundingSphere();
  return geo;
}

const enlarge = (geo, k) => {
  const g = geo.clone();
  g.setAttribute('position', geo.attributes.position.clone());
  for (let i = 0, p = g.attributes.position.array; i < p.length; i++) p[i] *= k;
  g.computeBoundingSphere();
  return g;
};

export function plushAssets(spec) {
  let a = assets.get(spec.key);
  if (!a && spec.of) {
    // same pattern sewn larger: the shape grows, the material is shared
    const base = plushAssets(PRIZES[spec.of]);
    a = { geo: enlarge(base.geo, spec.scale), d: base.d, f: base.f, mat: base.mat, bag: undefined, far: undefined };
    assets.set(spec.key, a);
  }
  if (!a) {
    const { geo, d, f } = build(spec, CELL, false);
    a = { geo, d, f, mat: materialFor(spec, d, f), bag: undefined, far: undefined };
    assets.set(spec.key, a);
  }
  return a;
}

export function farPlush(spec) {
  const a = plushAssets(spec);
  a.far ??= spec.of ? enlarge(farPlush(PRIZES[spec.of]).geometry, spec.scale) : build(spec, FAR_CELL, true).geo;
  return { geometry: a.far, material: a.mat };
}

function bagGeometry(spec) {
  const a = plushAssets(spec);
  if (a.bag === undefined) a.bag = buildBag(spec, a.d, a.f);
  return a.bag;
}

/** One toy, origin at its centre of mass. `bag` wraps it in clear film if the species comes in one. */
export function makePlush(spec, { bag = false } = {}) {
  const { geo, mat } = plushAssets(spec);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  const film = bag ? bagGeometry(spec) : null;
  if (film) {
    const wrap = new THREE.Mesh(film, bagMaterial);
    wrap.renderOrder = 2;
    mesh.add(wrap);
  }
  return mesh;
}

// which way each toy looks, so portraits can turn it to the camera
export const FACING = { boba: 0, bao: 0, pineapple: 0, bear: 0, teddy: 0, seal: -0.95, shark: -0.85, cat: -0.95, magpie: -0.75 };

/** Meshing in small steps, for spreading over frames. */
export function plushSteps() {
  return ON_FLOOR.flatMap((spec) => [() => plushAssets(spec), () => { bagGeometry(spec); farPlush(spec); }]);
}

export function disposePlushGpu() {
  for (const a of assets.values()) { a.geo.dispose(); a.far?.dispose(); a.bag?.dispose?.(); a.mat.dispose(); }
}
