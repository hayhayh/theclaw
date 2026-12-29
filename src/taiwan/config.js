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

// Claws in metres. An arm hangs from its pin at the origin: +x outward, -y down.
// Small plush are played with a short claw, big plush with a long heavy one on a stronger coil, as in the arcades.
const makeClaw = ({ k, mass, armMass, attachY, headRadius, headHalf, pinRadius, pinY, force, cord = 1, knock = 1, letgo = 1, fling = letgo, steady = 1, open = 0.42 }) => ({
  k, mass, armMass,
  attachY,             // where the cable is tied, above the centre of the head
  headRadius, headHalf, pinRadius, pinY,
  cord,                // how stiff its coiled cord is against turning
  knock,               // how much harder the plate must push to throw its weight
  letgo,               // the part of the tilt at which its arms open: a slow heavy claw must let go early, or the prize leaves on the swing back
  fling,               // the same when a good swing sends it the other way, toward the chute
  steady,              // how well it stands up on the plush it lands on, for its height
  force,               // how much stronger the coil is than the small claw's
  yaws: [-0.75 * Math.PI, -Math.PI / 12, (7 * Math.PI) / 12], // one arm toward the chute corner, so the gap between the others lies along the throw
  open,
  closed: -0.17,
  tipDrop: -pinY + 0.167 * k, // head centre to open tips
  // [from, to] centre lines and half sizes
  arm: [
    { a: [0, 0], b: [0.052 * k, -0.058 * k], half: 0.005, wide: 0.012 },
    { a: [0.052 * k, -0.058 * k], b: [0.046 * k, -0.13 * k], half: 0.005, wide: 0.012 },
    { a: [0.046 * k, -0.13 * k], b: [0.02 * k, -0.165 * k], half: 0.006, wide: 0.016 },
  ],
});
export const CLAWS = {
  short: makeClaw({ k: 0.86, mass: 1, armMass: 0.05, attachY: 0.055, headRadius: 0.032, headHalf: 0.035, pinRadius: 0.028, pinY: -0.028, force: 1 }),
  long: makeClaw({ k: 1.83, mass: 1.7, armMass: 0.1, attachY: 0.107, headRadius: 0.0445, headHalf: 0.081, pinRadius: 0.042, pinY: -0.073, force: 5.5, cord: 40, knock: 2, letgo: 0.1, fling: 0.3, steady: 4 }),
};
export const clawOf = (machine) => CLAWS[machine.claw] ?? CLAWS.short;
export const roomOf = (machine) => ({ ...ROOM, ...machine.room });

// The knock goes away from the chute corner: to the right and deeper into the machine
export const THROW_WAY = { x: Math.SQRT1_2, z: -Math.SQRT1_2 };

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
  pineapple: { id: 'tw-pineapple', name: 'Lucky Pineapple', zh: '旺旺鳳梨', rarity: 'Super Rare', size: 0.077, mass: 0.11, com: [0, 0.05, 0],
    spheres: [s(0.74, 0, -0.3), s(0.7, 0, 0.35), s(0.34, 0, 1.2), s(0.2, 0, 1.6)] },
  seal: { id: 'tw-seal', name: 'Chubby Seal', zh: '胖胖海豹', rarity: 'Rare', size: 0.085, mass: 0.12, com: [0.05, 0, 0],
    spheres: [s(0.74, 0.1, 0), s(0.66, 0.85, 0.12), s(0.55, -0.65, -0.08), s(0.34, -1.25, -0.12), s(0.24, 0.45, -0.45, 0.62), s(0.24, 0.45, -0.45, -0.62)] },
  shark: { id: 'tw-shark', name: 'Hug Shark', zh: '抱抱鯊魚', rarity: 'Super Rare', size: 0.080, mass: 0.12, com: [0.05, 0, 0],
    spheres: [s(0.6, 1.15, 0), s(0.7, 0.45, 0.02), s(0.64, -0.3, 0), s(0.46, -1.0, 0), s(0.27, -1.6, 0.05), s(0.2, -2.0, 0.42), s(0.2, 0.15, 0.85)] },
  cat: { id: 'tw-cat', name: 'Long Cat', zh: '長條貓', rarity: 'Rare', size: 0.082, mass: 0.13, com: [0, 0, 0],
    spheres: [s(0.56, 1.3, 0.05), s(0.5, 0.6, 0), s(0.5, -0.1, 0), s(0.5, -0.8, 0), s(0.46, -1.4, 0), s(0.16, 1.32, 0.62, 0.3), s(0.16, 1.32, 0.62, -0.3)] },
  magpie: { id: 'tw-magpie', name: 'Blue Magpie', zh: '台灣藍鵲', rarity: 'Super Rare', size: 0.080, mass: 0.11, com: [-0.05, 0.1, 0],
    spheres: [s(0.78, 0, 0), s(0.58, 0.35, 0.92), s(0.17, 1.05, 0.88), s(0.32, -0.85, -0.1), s(0.24, -1.35, -0.18), s(0.2, -1.8, -0.24)] },
  bear: { id: 'tw-bear', name: 'Formosan Black Bear', zh: '台灣黑熊', rarity: 'Super Rare', size: 0.088, mass: 0.14, com: [0, 0.2, 0.05],
    spheres: [s(0.84, 0, -0.1), s(0.74, 0, 1.05, 0.05), s(0.22, -0.56, 1.62), s(0.22, 0.56, 1.62), s(0.26, -0.72, 0.08, 0.42), s(0.26, 0.72, 0.08, 0.42), s(0.34, -0.5, -0.65, 0.7), s(0.34, 0.5, -0.65, 0.7)] },
};
// A soft road cone with a face and a floppy square foot, and a puppy lying flat out: after clips of real jumbo machines
PRIZES.cone = { id: 'tw-cone', name: 'Traffic Cone', zh: '三角錐', rarity: 'Super Rare', size: 0.086, mass: 0.13, com: [0, 0.05, 0],
  spheres: [s(0.64, 0, -0.42), s(0.56, 0, 0.12), s(0.46, 0, 0.66), s(0.37, 0, 1.14), s(0.28, 0, 1.58),
    ...[[-1, -1], [0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0]].map(([x, z]) => s(0.17, 0.8 * x, -0.95, 0.8 * z))] };
PRIZES.puppy = { id: 'tw-puppy', name: 'Floppy Puppy', zh: '趴趴狗', rarity: 'Super Rare', size: 0.084, mass: 0.13, com: [0.1, 0, 0],
  spheres: [s(0.68, 0.85, 0.22), s(0.36, 1.42, 0.02), s(0.56, 0.05, -0.04), s(0.56, -0.6, -0.04), s(0.46, -1.1, -0.06), s(0.17, -1.62, 0.22),
    s(0.22, 0.8, -0.42, 0.62), s(0.22, 0.8, -0.42, -0.62), s(0.24, -1.2, -0.36, 0.56), s(0.24, -1.2, -0.36, -0.56)] };
// Local things with faces. A concrete wave-breaker whose four legs hook into each other, a skewer of candied haws with gaps
// between the fruits for the fingers, and a round clay teapot whose handle is a real loop the claw can hook
PRIZES.wave = { id: 'tw-wave', name: 'Wave-breaker Block', zh: '消波塊', rarity: 'Super Rare', size: 0.064, mass: 0.13, com: [0, 0.05, 0],
  spheres: [s(0.6, 0, 0), ...[[0, 1, 0], [0.816, -0.333, 0.471], [-0.816, -0.333, 0.471], [0, -0.333, -0.943]].flatMap((d) =>
    [[0.5, 0.62], [0.42, 1.12]].map(([r, t]) => s(r, ...d.map((v) => v * t))))] };
PRIZES.haw = { id: 'tw-haw', name: 'Candied Haws', zh: '糖葫蘆', rarity: 'Rare', size: 0.07, mass: 0.12, com: [0, 0.1, 0],
  spheres: [...[-1.41, -0.47, 0.47, 1.41].map((y) => s(0.55, 0, y)), ...[-2.05, -2.25, -2.45].map((y) => s(0.12, 0, y)), s(0.1, 0, 2.05)] };
PRIZES.teapot = { id: 'tw-teapot', name: 'Little Teapot', zh: '小茶壺', rarity: 'Rare', size: 0.083, mass: 0.12, com: [0, -0.05, 0],
  spheres: [...[[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([x, z]) => s(0.64, 0.25 * x, -0.05, 0.25 * z)), s(0.42, 0, 0.42), s(0.17, 0, 0.98),
    s(0.27, 1.05, -0.06), s(0.19, 1.42, 0.36), // spout
    s(0.14, -1.05, 0.38), s(0.14, -1.42, 0.36), s(0.14, -1.58, 0.06), s(0.14, -1.46, -0.24), s(0.14, -1.14, -0.4)] }; // handle
PRIZES.teddy = { ...PRIZES.bear, id: 'tw-teddy', name: 'Teddy Bear', zh: '泰迪熊', rarity: 'Rare' };
// The big ones are the same characters, sewn larger. `of` says whose pattern they use, `scale` how much larger.
const big = (of, scale, mass, name, zh, rarity) => ({ ...PRIZES[of], id: `tw-big-${of}`, name, zh, rarity, mass, of, scale, size: PRIZES[of].size * scale });
Object.assign(PRIZES, {
  bigTeddy: big('teddy', 1.7, 0.25, 'Giant Teddy', '巨無霸泰迪熊', 'Super Rare'),
  bigBao: big('bao', 1.4, 0.28, 'Giant Dumpling', '巨無霸小籠包', 'Rare'),
  bigBoba: big('boba', 1.7, 0.33, 'Giant Bubble Tea', '巨無霸珍奶', 'Rare'),
  bigSeal: big('seal', 1.45, 0.36, 'Giant Seal', '巨無霸海豹', 'Super Rare'),
  bigCone: big('cone', 1.7, 0.25, 'Giant Traffic Cone', '巨無霸三角錐', 'Super Rare'),
  bigPuppy: big('puppy', 1.55, 0.26, 'Giant Floppy Puppy', '巨無霸趴趴狗', 'Super Rare'),
  bigBear: big('bear', 1.7, 0.27, 'Giant Black Bear', '巨無霸黑熊', 'Ultra Rare'),
});
for (const [key, p] of Object.entries(PRIZES)) p.key = key;

// Listed from easy to hard: rarer prizes sit behind higher walls, are thrown harder and take more money to full grip.
// All of that can be seen. The grip and the friction are the same everywhere.
//   railY      height of the carriage above the bed: the "sky to ground" gap
//   carriage   m/s, how briskly the joystick moves it: decides how easily the claw swings
//   drop, rise m/s of the winch
//   maxSwing   rad, how loose the anti-swing plate is
//   throwTilt  rad, how far the plate knocks the claw at the top: along THROW_WAY, away from the chute, unless a good swing beats it
//   catch      m, how far beyond its carriage, seen from the chute, the claw must land to be thrown toward the chute instead
//   wall       height of the clear panels round the chute: tall, because they also hold back a deep pile
//   step       the bed is raised by h behind z, so the pile climbs toward the back wall
//   seats      how each toy is put in when the machine is filled by hand: [x, z, turn, height, lean to the front, lean to the left]
//   claw       which claw it has, room: what differs in its cabinet, restock: refilled when fewer than this are left
//   ceiling    NT$ after which the machine gives full grip until something is won
// One small plush each, on the same frame, claw and rhythm
const small = (id, name, zh, hard, stock) => ({ id, name, zh, railY: 0.8, carriage: 0.2, drop: 0.64, rise: 0.6, maxSwing: 0.95, step: { h: 0.1, z: -0.12 }, ...hard, stock });

// Large plush: a wider chute, a long claw and more height. It stops short of the glass, so that its open arms never lean on it. A few toys, leaning on each other and over the edge of the chute
const large = (id, name, zh, hard, seats, stock) => ({ id, name, zh, claw: 'long',
  room: { chute: { minX: -0.39, maxX: -0.03, minZ: -0.02, maxZ: 0.36, wall: 0.012, pit: 0.42 }, home: { x: -0.2, z: 0.17 }, reach: { minX: -0.2, maxX: 0.185, minZ: -0.155, maxZ: 0.17 } },
  railY: 1.18, carriage: 0.2, drop: 0.55, rise: 1.1, maxSwing: 0.95, restock: 3, ...hard, seats, stock });

export const MACHINES = [
  small('bao', 'Dumpling House', '小籠包專賣', { throwTilt: 0.5, catch: 0.013, wall: 0.17, ceiling: 120 }, { bao: 26 }),
  small('boba', 'Bubble Tea Bar', '珍奶夾夾樂', { throwTilt: 0.51, catch: 0.013, wall: 0.172, ceiling: 150 }, { boba: 34 }),
  small('cat', 'Long Cat Alley', '長條貓巷', { throwTilt: 0.56, catch: 0.031, wall: 0.178, ceiling: 190 }, { cat: 26 }),
  small('seal', 'Seal Bay', '海豹樂園', { throwTilt: 0.6, catch: 0.036, wall: 0.185, ceiling: 230 }, { seal: 26 }),
  small('teapot', 'Teapot House', '茶壺小館', { throwTilt: 0.61, catch: 0.031, wall: 0.19, ceiling: 240 }, { teapot: 21 }),
  small('haw', 'Candied Haw Stall', '糖葫蘆攤', { throwTilt: 0.62, catch: 0.025, wall: 0.195, ceiling: 250 }, { haw: 26 }),
  small('shark', 'Shark King', '鯊魚王', { throwTilt: 0.63, catch: 0.038, wall: 0.2, ceiling: 260 }, { shark: 26 }),
  small('wave', 'Breakwater Bay', '消波塊海岸', { throwTilt: 0.645, catch: 0.019, wall: 0.205, ceiling: 275 }, { wave: 28 }),
  small('pineapple', 'Lucky Pineapple', '旺旺鳳梨王', { throwTilt: 0.66, catch: 0.023, wall: 0.21, ceiling: 290 }, { pineapple: 32 }),
  large('cone', 'Giant Cones', '巨無霸三角錐', { throwTilt: 0.68, catch: 0.043, wall: 0.26, ceiling: 330 }, [
    [-0.23, -0.18, 0.2, 0.2, 0.55, 0], [0.03, -0.22, -0.3, 0.2, 0.1, -0.1], [0.26, -0.21, 0.4, 0.2, -0.1, 0.15],
    [0.12, 0.02, 0.2, 0.2, 0, 0.6], [0.25, 0.22, -0.2, 0.2, 0, 0.4], [0.2, -0.1, 0.3, 0.42, 0.9, 0.5]], { bigCone: 6 }),
  large('puppy', 'Lazy Puppies', '趴趴狗樂園', { throwTilt: 0.69, catch: 0.053, wall: 0.3, ceiling: 360 }, [
    [-0.2, -0.2, 0.1, 0.12, 0, 0], [0.22, -0.23, 0.2, 0.12, 0, 0], [0.24, 0.02, 0.1, 0.12, 0, 0], [0.23, 0.24, -0.1, 0.12, 0, 0],
    [0.12, 0.1, -0.1, 0.32, 0, -0.3], [-0.06, -0.17, 1.2, 0.34, 0.3, 0], [0.26, -0.14, 0.4, 0.34, 0, 0]], { bigPuppy: 7 }),
  large('big', 'Big Plush', '大型娃娃台', { throwTilt: 0.7, catch: 0.045, wall: 0.36, ceiling: 390 }, [
    [-0.25, -0.19, 0.2, 0.2, 0.25, 0], [0.02, -0.24, -0.2, 0.2, 0.1, 0], [0.27, -0.22, -0.3, 0.2, 0, 0.1],
    [0.15, 0.02, 0.3, 0.2, 0, 0.3], [0.26, 0.23, -0.2, 0.2, 0, 0.15]], { bigTeddy: 3, bigBear: 2 }),
];

/** Toys that can be won from the machines on the floor. */
export const ON_FLOOR = Object.values(PRIZES).filter((p) => MACHINES.some((m) => m.stock[p.key]));

const RARITY = ['Common', 'Rare', 'Super Rare', 'Ultra Rare'];
/** The rarest thing a machine holds, which is also how hard it is. */
export const rarityOf = (machine) => RARITY.findLast((r) => Object.keys(machine.stock).some((k) => PRIZES[k].rarity === r));

export const getMachine = (id) => MACHINES.find((m) => m.id === id) ?? MACHINES[0];
