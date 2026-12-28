// Taiwan mode: everything in real metres and seconds, because the swing of the claw only feels right at real size.
// x: left (-) to right (+), z: back (-) to front glass (+), y: up. The chute is front-left, so "thrown away" is toward +x.

export const ROOM = {
  halfW: 0.39,
  halfD: 0.36,
  // hole in the bed the prizes fall through
  chute: { minX: -0.39, maxX: -0.13, minZ: 0.08, maxZ: 0.36, wall: 0.012, pit: 0.34 },
  home: { x: -0.25, z: 0.21 },
  // how far the carriage can travel
  reach: { minX: -0.27, maxX: 0.27, minZ: -0.23, maxZ: 0.23 },
};

// Claw in metres. The arm hangs from its pin at the origin: +x outward, -y down.
const K = 0.86; // overall size of the arms
export const CLAW = {
  mass: 1.0,
  attachY: 0.055,      // where the cable is tied, above the centre of the head
  headRadius: 0.032,
  headHalf: 0.035,
  pinRadius: 0.028,
  pinY: -0.028,
  yaws: [Math.PI, Math.PI / 3, -Math.PI / 3], // one arm toward the chute side, two on the far side
  open: 0.42,
  closed: -0.17,
  tipDrop: 0.028 + 0.167 * K,       // head centre to open tips
  armMass: 0.05,
  // [from, to] centre lines and half sizes
  arm: [
    { a: [0, 0], b: [0.052 * K, -0.058 * K], half: 0.005, wide: 0.012 },
    { a: [0.052 * K, -0.058 * K], b: [0.046 * K, -0.13 * K], half: 0.005, wide: 0.012 },
    { a: [0.046 * K, -0.13 * K], b: [0.02 * K, -0.165 * K], half: 0.006, wide: 0.016 },
  ],
};

export const PLAY_COST = 10;    // NT$
export const PLAY_SECONDS = 30; // the claw drops by itself after this

// Plush are piled up and small. Spheres are in units of `size` (metres), in the frame the mesh is drawn in.
// Local +z is the face, +y is up.
const s = (r, x, y, z = 0) => ({ r, p: [x, y, z] });
export const PRIZES = {
  boba: { id: 'tw-boba', name: 'Bubble Tea', zh: '珍珠奶茶', rarity: 'Common', size: 0.077, mass: 0.1, com: [0, 0.1, 0],
    spheres: [s(0.62, 0, -0.55), s(0.68, 0, 0.12), s(0.64, 0, 0.72), s(0.15, 0.24, 1.42)] },
  bao: { id: 'tw-bao', name: 'Soup Dumpling', zh: '小籠包', rarity: 'Common', size: 0.082, mass: 0.1, com: [0, 0.05, 0],
    spheres: [...[0, 1, 2, 3, 4].map((i) => s(0.58, 0.5 * Math.cos(i * 1.2566), -0.05, 0.5 * Math.sin(i * 1.2566))), s(0.5, 0, 0.42), s(0.18, 0, 0.98)] },
  pineapple: { id: 'tw-pineapple', name: 'Lucky Pineapple', zh: '旺旺鳳梨', rarity: 'Common', size: 0.077, mass: 0.11, com: [0, 0.05, 0],
    spheres: [s(0.74, 0, -0.3), s(0.7, 0, 0.35), s(0.34, 0, 1.2), s(0.2, 0, 1.6)] },
  seal: { id: 'tw-seal', name: 'Chubby Seal', zh: '胖胖海豹', rarity: 'Rare', size: 0.085, mass: 0.12, com: [0.05, 0, 0],
    spheres: [s(0.74, 0.1, 0), s(0.66, 0.85, 0.12), s(0.55, -0.65, -0.08), s(0.34, -1.25, -0.12), s(0.24, 0.45, -0.45, 0.62), s(0.24, 0.45, -0.45, -0.62)] },
  shark: { id: 'tw-shark', name: 'Hug Shark', zh: '抱抱鯊魚', rarity: 'Rare', size: 0.080, mass: 0.12, com: [0.05, 0, 0],
    spheres: [s(0.6, 1.15, 0), s(0.7, 0.45, 0.02), s(0.64, -0.3, 0), s(0.46, -1.0, 0), s(0.27, -1.6, 0.05), s(0.2, -2.0, 0.42), s(0.2, 0.15, 0.85)] },
  cat: { id: 'tw-cat', name: 'Long Cat', zh: '長條貓', rarity: 'Rare', size: 0.082, mass: 0.13, com: [0, 0, 0],
    spheres: [s(0.56, 1.3, 0.05), s(0.5, 0.6, 0), s(0.5, -0.1, 0), s(0.5, -0.8, 0), s(0.46, -1.4, 0), s(0.16, 1.32, 0.62, 0.3), s(0.16, 1.32, 0.62, -0.3)] },
  magpie: { id: 'tw-magpie', name: 'Blue Magpie', zh: '台灣藍鵲', rarity: 'Super Rare', size: 0.080, mass: 0.11, com: [-0.05, 0.1, 0],
    spheres: [s(0.78, 0, 0), s(0.58, 0.35, 0.92), s(0.17, 1.05, 0.88), s(0.32, -0.85, -0.1), s(0.24, -1.35, -0.18), s(0.2, -1.8, -0.24)] },
  bear: { id: 'tw-bear', name: 'Formosan Black Bear', zh: '台灣黑熊', rarity: 'Super Rare', size: 0.088, mass: 0.14, com: [0, 0.2, 0.05],
    spheres: [s(0.84, 0, -0.1), s(0.74, 0, 1.05, 0.05), s(0.22, -0.56, 1.62), s(0.22, 0.56, 1.62), s(0.3, -0.85, 0.1, 0.25), s(0.3, 0.85, 0.1, 0.25), s(0.34, -0.5, -0.65, 0.7), s(0.34, 0.5, -0.65, 0.7)] },
};
for (const [key, p] of Object.entries(PRIZES)) p.key = key;

// Machines differ in rhythm and in how hard they throw, all of it visible. The grip is the same everywhere.
//   railY      height of the carriage above the bed: the "sky to ground" gap
//   carriage   m/s, how briskly the joystick moves it: decides how easily the claw swings
//   drop, rise m/s of the winch
//   maxSwing   rad, how loose the anti-swing plate is
//   throwTilt  rad, how far the plate knocks the claw away from the chute at the top
//   wall       height of the clear panels round the chute
//   ceiling    NT$ after which the machine gives full grip until something is won
export const MACHINES = [
  { id: 'nightmarket', name: 'Night Market', zh: '夜市經典台', note: 'Loose claw, gentle throw',
    tip: 'Quick drop: press when the claw is furthest out on the chute side. It crosses over on the way down.',
    railY: 0.92, carriage: 0.36, drop: 0.66, rise: 0.62, maxSwing: 0.75, throwTilt: 0.32, wall: 0.07, ceiling: 190,
    stock: { boba: 6, bao: 6, pineapple: 5, seal: 3, shark: 3, cat: 3 } },
  { id: 'neon', name: '24h Neon', zh: '霓虹無人店', note: 'Slow drop, stronger throw',
    tip: 'Slow drop: press as the claw swings back past the middle, toward the chute. It swings out again on the way down.',
    railY: 0.96, carriage: 0.36, drop: 0.46, rise: 0.62, maxSwing: 0.65, throwTilt: 0.42, wall: 0.085, ceiling: 290,
    stock: { bao: 5, boba: 4, seal: 5, shark: 4, cat: 4, magpie: 3 } },
  { id: 'king', name: 'King of Throws', zh: '內丟王', note: 'Tight claw, throws hard',
    tip: 'Tight claw: press as it swings back past the middle, toward the chute. Aim for the edge of a plush, not the middle.',
    railY: 1.0, carriage: 0.4, drop: 0.56, rise: 0.7, maxSwing: 0.5, throwTilt: 0.55, wall: 0.1, ceiling: 390,
    stock: { shark: 5, cat: 4, magpie: 5, bear: 5, seal: 4 } },
];

export const getMachine = (id) => MACHINES.find((m) => m.id === id) ?? MACHINES[0];
