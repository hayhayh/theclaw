// Single source of truth for plushie anatomy, shared by physics colliders and the renderer.
//
// "Model space" is the coordinate frame the plush meshes are authored in (metres, +Y up, +Z = face).
// A plush body's origin is its centre of mass, so:  bodyLocal = model - com
// `parts` are floppy limbs: separate small bodies jointed to the torso at `pivot` (model space).
// A part body's origin is its pivot, and `spheres` are given relative to that pivot.
// `joints` cut a long body into jointed pieces, so that it sags where it is not held: the core and support spheres
// beyond `at` (on the side of `side`) become a heavy part of their own, whose origin is its centre of mass. The cut
// is square to X, or to `axis` (1 = Y, a neck). The skin bends over `soft` to each side of it.
// `com` is the centre of the stuffing volume, a little lower where a real one is weighted with beans in the seat.
// `support` spheres are extra torso colliders for details the renderer draws itself.
// All numbers are multiples of spec.radius until getPlushShape() scales them.

// Ten beads round a hole wide enough for one arm, lying flat
const RING = Array.from({ length: 10 }, (_, i) => {
  const a = (i / 10) * 2 * Math.PI;
  return { r: 0.5, p: [1.1 * Math.cos(a), 0, 1.1 * Math.sin(a)] };
});

// Crescent moon lying flat: thick in the middle, thin at both horns. The opening faces +X
const CRESCENT = Array.from({ length: 11 }, (_, i) => {
  const t = i / 5 - 1; // -1 at one horn, 1 at the other
  const a = Math.PI + t * 1.9;
  return { r: 0.66 - 0.44 * Math.abs(t) ** 1.4, p: [Math.cos(a) * 1.5, 0, Math.sin(a) * 1.5] };
});

// Rim that makes the mushroom's cap wider than the open arms
const CAP = Array.from({ length: 10 }, (_, i) => {
  const a = (i / 10) * 2 * Math.PI;
  return { r: 0.34, p: [Math.cos(a) * 1.25, 0.5, Math.sin(a) * 1.25] };
});
const CAP_TOP = Array.from({ length: 6 }, (_, i) => {
  const a = (i / 6) * 2 * Math.PI;
  return { r: 0.44, p: [Math.cos(a) * 0.68, 0.66, Math.sin(a) * 0.68] };
});
// Low dome of the octopus: too wide and too close to the bed for the arms to get under
const DOME = Array.from({ length: 6 }, (_, i) => {
  const a = (i / 6) * 2 * Math.PI;
  return { r: 0.55, p: [Math.cos(a) * 0.68, 0, Math.sin(a) * 0.68] };
});

// Octopus legs: short, soft and splayed all round
const LEGS = Array.from({ length: 6 }, (_, i) => {
  const a = ((i + 0.5) / 6) * 2 * Math.PI;
  const c = Math.cos(a), s = Math.sin(a);
  return {
    key: `leg${i}`, pivot: [c * 0.95, -0.2, s * 0.95], massFrac: 0.05, maxAngle: 1.0,
    spheres: [{ r: 0.3, p: [c * 0.28, -0.04, s * 0.28] }, { r: 0.26, p: [c * 0.62, -0.08, s * 0.62] }, { r: 0.22, p: [c * 0.92, -0.12, s * 0.92] }],
  };
});

// Headband round the daruma, a little higher at the front
const HEADBAND = Array.from({ length: 24 }, (_, i) => {
  const a = (i / 24) * 2 * Math.PI;
  return { r: 0.16, p: [Math.cos(a) * 0.79, 0.61 + 0.06 * Math.sin(a), Math.sin(a) * 0.79] };
});

// Band round the fried prawn, just behind its face
const BELT = Array.from({ length: 20 }, (_, i) => {
  const a = (i / 20) * 2 * Math.PI;
  return { r: 0.13, p: [-0.12, 0.02 + Math.sin(a) * 0.62, Math.cos(a) * 0.62] };
});

// Beads along a square of half width `half`, `n` to a side
const square = (half, n, r, y) => Array.from({ length: 4 * n }, (_, i) => {
  const t = ((i % n) * 2) / n - 1;
  const [x, z] = [[t, -1], [1, t], [-t, 1], [-1, -t]][Math.floor(i / n)];
  return { r, p: [x * half, y, z * half] };
});
// Top of the heated table. The edges are smooth: with the beads further apart a claw finger locks into the dip between two of them
const TABLE = [...square(0.88, 8, 0.26, 0.52), ...square(0.44, 2, 0.28, 0.5), { r: 0.28, p: [0, 0.5, 0] }];

const VARIANTS = {
  // A tall round shell on a long low foot, head at the +X end
  snail: {
    com: [-0.2, 0.3, 0],
    core: [
      { r: 1.12, p: [-0.3, 0.62, 0] },
      { r: 0.34, p: [-1.55, -0.32, 0] },
      { r: 0.42, p: [-1.0, -0.26, 0] },
      { r: 0.46, p: [-0.3, -0.22, 0.24] },
      { r: 0.46, p: [-0.3, -0.22, -0.24] },
      { r: 0.46, p: [0.45, -0.22, 0] },
      { r: 0.44, p: [1.0, -0.12, 0] },
      { r: 0.5, p: [1.4, 0.3, 0.06] },
    ],
    // eyes on their stalks
    support: [
      { r: 0.17, p: [1.42, 0.95, 0.3] },
      { r: 0.17, p: [1.42, 0.95, -0.2] },
    ],
    parts: [],
  },
  // Flopped on its side: heavy body at +X, long thin neck to a small raised head near the chute, soft legs toward +Z
  giraffe: {
    com: [0.35, -0.02, 0.1],
    core: [
      { r: 0.6, p: [1, 0, 0.42] },
      { r: 0.6, p: [1, 0, -0.3] },
      { r: 0.6, p: [0.12, 0, 0.42] },
      { r: 0.6, p: [0.12, 0, -0.3] },
      { r: 0.42, p: [-0.36, 0.06, -0.42] },
      { r: 0.34, p: [-0.72, 0.2, -0.78] },
      { r: 0.31, p: [-1.06, 0.36, -1.12] },
      { r: 0.31, p: [-1.4, 0.54, -1.44] },
      { r: 0.46, p: [-1.72, 0.76, -1.72] },
      { r: 0.34, p: [-1.84, 0.68, -1.4] },
    ],
    // horns and ears
    support: [
      { r: 0.13, p: [-1.56, 1.38, -1.9] },
      { r: 0.13, p: [-1.94, 1.36, -1.9] },
      { r: 0.15, p: [-1.2, 0.98, -1.82] },
      { r: 0.15, p: [-2.26, 0.92, -1.8] },
    ],
    parts: [1.3, 0.82, 0.12, -0.34].map((x, i) => ({
      key: `leg${i}`, pivot: [x, -0.12, 0.85], massFrac: 0.03, maxAngle: 0.9,
      spheres: [{ r: 0.25, p: [0, -0.04, 0.32] }, { r: 0.25, p: [-0.02, -0.08, 0.74] }],
    })),
  },
  crescent: { com: [-0.98, -0.02, 0], core: CRESCENT, parts: [] },
  mushroom: {
    com: [0, 0.3, 0],
    core: [
      { r: 0.62, p: [0, 0.7, 0] },
      ...CAP_TOP,
      ...CAP,
      { r: 0.52, p: [0, 0.1, 0] },
      { r: 0.54, p: [0, -0.35, 0] },
    ],
    parts: [],
  },
  // Rice ball standing on its flat side: a rounded triangle, too slippery to lift by its slopes.
  // The two loose ends of the seaweed stick out at the sides, for an arm to get under
  onigiri: {
    com: [0, -0.08, 0],
    core: [
      { r: 0.74, p: [0, 0, 0] },
      ...[-0.17, 0.17].flatMap((z) => [
        { r: 0.56, p: [-0.88, -0.44, z] },
        { r: 0.56, p: [0.88, -0.44, z] },
        { r: 0.57, p: [0, -0.45, z] },
        { r: 0.56, p: [0, 0.86, z] },
        { r: 0.58, p: [-0.43, 0.26, z] },
        { r: 0.58, p: [0.43, 0.26, z] },
      ]),
    ],
    parts: [-1, 1].map((s) => ({
      key: s < 0 ? 'noriL' : 'noriR', pivot: [s * 1.28, -0.42, 0], massFrac: 0.03, maxAngle: 0.8,
      spheres: [{ r: 0.2, p: [s * 0.24, 0.12, 0] }, { r: 0.18, p: [s * 0.52, 0.38, 0] }],
    })),
  },
  // Good-luck daruma: a ball with all its weight in the seat, so it rocks back up when it is tipped. The rolled festival headband
  // is the one ridge a claw finger can get under
  daruma: {
    com: [0, -0.4, 0],
    core: [
      { r: 1.0, p: [0, 0, 0] },
      { r: 0.92, p: [0, 0.14, 0] },
    ],
    support: [
      { r: 0.84, p: [0, -0.18, 0] },
      ...HEADBAND,
      { r: 0.17, p: [0.58, 0.83, 0.58] },
    ],
    parts: [],
  },
  // Fried prawn lying across the bed: a heavy crumbed body at -X and a light tail that curls up at +X, clear of the bed
  prawn: {
    com: [-0.45, -0.02, 0],
    core: [
      { r: 0.62, p: [-1.12, 0, 0] },
      { r: 0.67, p: [-0.76, 0.02, 0] },
      { r: 0.64, p: [-0.34, 0.02, 0] },
      { r: 0.57, p: [0.08, 0.03, 0] },
      { r: 0.48, p: [0.46, 0.1, 0] },
      { r: 0.33, p: [0.78, 0.25, 0] },
      { r: 0.2, p: [1.04, 0.46, 0] },
      { r: 0.24, p: [1.24, 0.72, 0.26] },
      { r: 0.24, p: [1.24, 0.72, -0.26] },
      { r: 0.24, p: [1.38, 0.94, 0.54] },
      { r: 0.24, p: [1.38, 0.94, -0.54] },
    ],
    // rolled band round the middle: it stops a claw finger sliding off along the body
    support: [...BELT, { r: 0.13, p: [-0.12, 0.78, 0.2] }],
    parts: [],
  },
  // Cat asleep under a heated table: the quilt spreads out past the table top, so there is little to get under; the head at the front, a mandarin on top
  kotatsu: {
    com: [0, 0.02, 0.1],
    core: [
      ...TABLE,
      ...square(1.12, 8, 0.36, -0.26),
      ...square(0.8, 3, 0.4, 0.06),
      { r: 0.7, p: [0, -0.02, 0] },
      { r: 0.5, p: [0, -0.1, 1.72] },
    ],
    support: [
      { r: 0.13, p: [-0.3, 0.34, 1.76] },
      { r: 0.13, p: [0.3, 0.34, 1.76] },
      { r: 0.22, p: [0.1, 0.9, 0] },
    ],
    parts: [],
  },
  octopus: {
    com: [0, 0.05, 0],
    core: [{ r: 0.8, p: [0, 0.3, 0] }, ...DOME],
    parts: LEGS,
  },
  ring: { com: [0, -0.03, 0], core: RING, parts: [] },
  // Long and thin, asleep in a lazy curve: head at the +X end.
  // Beans in the tail balance the big head
  eel: {
    com: [0.36, -0.02, 0.02],
    core: [
      { r: 0.76, p: [1.6, 0.08, 0.46] },
      { r: 0.58, p: [0.98, -0.04, 0.02] },
      { r: 0.53, p: [0.4, -0.05, -0.2] },
      { r: 0.5, p: [-0.18, -0.06, -0.18] },
      { r: 0.45, p: [-0.72, -0.08, 0.04] },
      { r: 0.38, p: [-1.2, -0.1, 0.38] },
      { r: 0.3, p: [-1.55, -0.12, 0.76] },
    ],
    parts: [],
  },
  // Flat and wider than the open arms, so they cannot close round the middle: only the edges can be hooked
  ray: {
    com: [0, 0, 0.05],
    core: [
      { r: 0.4, p: [0, 0, 0.95] },
      { r: 0.44, p: [0, 0.03, 0.4] },
      { r: 0.44, p: [0, 0.03, -0.25] },
      { r: 0.36, p: [0, 0, -0.85] },
      { r: 0.36, p: [-0.55, 0, 0.7] },
      { r: 0.36, p: [0.55, 0, 0.7] },
      { r: 0.38, p: [-0.62, 0, 0.08] },
      { r: 0.38, p: [0.62, 0, 0.08] },
      { r: 0.34, p: [-0.52, -0.02, -0.52] },
      { r: 0.34, p: [0.52, -0.02, -0.52] },
      { r: 0.31, p: [-1.05, -0.04, 0.3] },
      { r: 0.31, p: [1.05, -0.04, 0.3] },
      { r: 0.29, p: [-1.08, -0.05, -0.18] },
      { r: 0.29, p: [1.08, -0.05, -0.18] },
      { r: 0.22, p: [-1.5, -0.06, 0] },
      { r: 0.22, p: [1.5, -0.06, 0] },
      { r: 0.18, p: [0, -0.05, -1.25] },
    ],
    parts: [],
  },
  // Long lounging shiba: heavy head at the +X end
  pillow: {
    com: [0, -0.02, 0],
    core: [
      { r: 0.84, p: [-1.15, -0.05, 0] },
      { r: 0.9, p: [0, 0, 0] },
      { r: 0.86, p: [1.15, -0.05, 0] },
      { r: 0.84, p: [1.65, 0.5, 0] },
      { r: 0.28, p: [1.52, 1.32, -0.44] },
      { r: 0.28, p: [1.52, 1.32, 0.44] },
    ],
    // paws and tail
    support: [
      { r: 0.22, p: [-0.72, -0.7, -0.62] },
      { r: 0.22, p: [-0.72, -0.7, 0.62] },
      { r: 0.22, p: [0.75, -0.7, -0.62] },
      { r: 0.22, p: [0.75, -0.7, 0.62] },
      { r: 0.22, p: [-1.25, 0.88, 0.06] },
    ],
    parts: [],
    joints: [
      { key: 'front', side: 1, at: 0.58, massFrac: 0.45, maxAngle: 0.6 },
      { key: 'rear', side: -1, at: -0.58, massFrac: 0.26, maxAngle: 0.6 },
    ],
  },
  // Squat frog: weight over the haunches
  mochi: {
    com: [0, -0.12, -0.2],
    core: [
      { r: 0.98, p: [0, -0.12, 0.62] },
      { r: 0.98, p: [-0.92, -0.12, -0.48] },
      { r: 0.98, p: [0.92, -0.12, -0.48] },
      { r: 0.48, p: [-0.68, 0.98, 0.42] },
      { r: 0.48, p: [0.68, 0.98, 0.42] },
    ],
    // front feet
    support: [
      { r: 0.32, p: [-0.9, -0.62, 0.85] },
      { r: 0.32, p: [0.9, -0.62, 0.85] },
    ],
    parts: [],
  },
  'tall-ears': {
    com: [0, 0.25, 0.02],
    core: [
      { r: 0.92, p: [0, -0.23, 0] },
      { r: 0.78, p: [0, 1.15, 0.06] },
    ],
    // the groove at the neck, then the feet
    support: [
      { r: 0.76, p: [0, 0.55, 0.03] },
      { r: 0.22, p: [-0.45, -0.75, 0.68] },
      { r: 0.22, p: [0.45, -0.75, 0.68] },
    ],
    parts: [
      { key: 'earL', pivot: [-0.42, 1.72, 0], massFrac: 0.03, maxAngle: 1.1, spheres: [{ r: 0.28, p: [-0.1, 0.26, 0] }, { r: 0.26, p: [-0.36, 0.8, 0.1] }] },
      { key: 'earR', pivot: [0.42, 1.72, 0], massFrac: 0.03, maxAngle: 1.1, spheres: [{ r: 0.28, p: [0.1, 0.26, 0] }, { r: 0.26, p: [0.36, 0.8, 0.1] }] },
    ],
  },
  'pear-wings': {
    com: [0, -0.05, 0.02],
    core: [
      { r: 1.02, p: [0, -0.2, 0] },
      { r: 0.78, p: [0, 0.96, 0.05] },
    ],
    // feet and the flattened seat behind them, so it sits upright
    support: [
      { r: 0.2, p: [-0.46, -1.06, 0.66] },
      { r: 0.2, p: [0.46, -1.06, 0.66] },
      { r: 0.5, p: [-0.25, -0.76, -0.45] },
      { r: 0.5, p: [0.25, -0.76, -0.45] },
    ],
    parts: [
      { key: 'armL', pivot: [-0.92, 0.3, 0.05], massFrac: 0.03, maxAngle: 1.0, spheres: [{ r: 0.44, p: [-0.32, -0.16, 0.05] }] },
      { key: 'armR', pivot: [0.92, 0.3, 0.05], massFrac: 0.03, maxAngle: 1.0, spheres: [{ r: 0.44, p: [0.32, -0.16, 0.05] }] },
    ],
  },
  // Seated bear: soft arms, and a neck, so that the body dangles when the claw holds the head
  'seated-arms': {
    com: [0, -0.3, 0.1],
    core: [
      { r: 0.95, p: [0, -0.11, 0] },
      { r: 0.78, p: [0, 1.12, 0.05] },
      { r: 0.28, p: [-0.52, 1.72, 0] },
      { r: 0.28, p: [0.52, 1.72, 0] },
      { r: 0.38, p: [-0.58, -0.62, 0.85] },
      { r: 0.38, p: [0.58, -0.62, 0.85] },
    ],
    parts: [
      { key: 'armL', pivot: [-0.82, 0.4, 0.15], massFrac: 0.03, maxAngle: 1.0, spheres: [{ r: 0.38, p: [-0.33, -0.15, 0.15] }] },
      { key: 'armR', pivot: [0.82, 0.4, 0.15], massFrac: 0.03, maxAngle: 1.0, spheres: [{ r: 0.38, p: [0.33, -0.15, 0.15] }] },
    ],
    support: [],
    joints: [{ key: 'head', axis: 1, side: 1, at: 0.6, soft: 0.3, massFrac: 0.28, maxAngle: 0.5 }],
  },
};

const scale3 = (v, k) => [v[0] * k, v[1] * k, v[2] * k];
const scaleSpheres = (list, k) => list.map((s) => ({ r: s.r * k, p: scale3(s.p, k) }));

// Cuts the pieces of `joints` off the body. The rest keeps the body's origin
function cutJoints(v) {
  if (!v.joints) return v;
  const beyond = (s, j) => (s.p[j.axis ?? 0] - j.at) * j.side > 0;
  const kept = (s) => !v.joints.some((j) => beyond(s, j));
  const pieces = v.joints.map(({ side, at, axis = 0, soft = 0.5, ...j }) => {
    const mine = [...v.core, ...v.support].filter((s) => beyond(s, { side, at, axis }));
    const vol = mine.reduce((sum, s) => sum + s.r ** 3, 0);
    const origin = [0, 1, 2].map((i) => mine.reduce((sum, s) => sum + s.p[i] * s.r ** 3, 0) / vol);
    const pivot = [...v.com];
    pivot[axis] = at;
    return { ...j, side, axis, soft, solid: true, pivot, origin, spheres: mine.map((s) => ({ r: s.r, p: s.p.map((x, i) => x - origin[i]) })) };
  });
  return { com: v.com, core: v.core.filter(kept), support: v.support.filter(kept), parts: [...pieces, ...v.parts] };
}

/**
 * Returns metre-scaled { com, core, support, parts } for a plushie spec, or null for non-plushies.
 * A part has its joint at `pivot` and its body's origin, which its spheres are relative to, at `origin`.
 */
export function getPlushShape(spec) {
  if (!spec || spec.type !== 'plushie') return null;
  const v = cutJoints(VARIANTS[spec.shapeVariant] ?? VARIANTS['seated-arms']);
  const k = spec.radius || 0.155;
  return {
    com: scale3(v.com, k),
    core: scaleSpheres(v.core, k),
    support: scaleSpheres(v.support ?? [], k),
    parts: v.parts.map((p) => ({
      key: p.key,
      pivot: scale3(p.pivot, k),
      origin: scale3(p.origin ?? p.pivot, k),
      ...(p.solid && { solid: true, side: p.side, axis: p.axis, soft: p.soft * k }),
      massFrac: p.massFrac,
      maxAngle: p.maxAngle,
      spheres: scaleSpheres(p.spheres, k),
    })),
  };
}
