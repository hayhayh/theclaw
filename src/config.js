// Shared spatial layout, physics defaults, operator presets, and Namco stacked BIG plushie catalog

export const CABINET = {
  // Interior playfield bounds (meters-like scale)
  width: 2.4,         // X: [-1.2, +1.2]
  depth: 1.8,         // Z: [-0.9, +0.9] (+0.9 = front glass, -0.9 = back wall)
  height: 2.1,        // Y: [0.0, 2.1]
  halfW: 1.2,
  halfD: 0.9,
  floorY: 0.0,
  wallThickness: 0.08,

  // Front-left recessed drop chute
  chute: {
    minX: -1.2,
    maxX: -0.45,
    minZ: 0.15,
    maxZ: 0.9,
    centerX: -0.825,
    centerZ: 0.525,
    depth: 0.85,          // pit floor at Y = -0.85
    barrierHeight: 0.145, // clear acrylic retaining lip height above floor
    barrierThickness: 0.032,
    sensorY: -0.22,       // prize center Y below this inside chute X/Z triggers WIN
  },

  // Flat playfield bed covered in translucent pearl cushion balls around the front-left drop chute
  // (authentic Tokyo UFO Catcher Triple / Namco plushie cushion-ball setup!)
  mound: null,

  // Overhead gantry rails & deliberate, authentic Japanese UFO Catcher claw speeds
  gantry: {
    railY: 1.94,
    homeX: -0.80,
    maxX: 0.90,
    homeZ: 0.56,
    minZ: -0.68,
    speedX: 0.56,
    speedZ: 0.54,
    returnSpeed: 0.66,
    topHeadY: 1.58,
    dropSpeed: 0.62,
    liftSpeed: 0.46,
  },
};

export const STATES = Object.freeze({
  IDLE: 'IDLE',
  MOVING_X: 'MOVING_X',
  WAIT_Z: 'WAIT_Z',
  MOVING_Z: 'MOVING_Z',
  DROPPING: 'DROPPING',
  GRABBING: 'GRABBING',
  LIFTING: 'LIFTING',
  RETURNING: 'RETURNING',
  RELEASING: 'RELEASING',
});

export const CAMERA_VIEWS = Object.freeze({
  FRONT: 'FRONT',
  SIDE: 'SIDE',
});

export const ECONOMY_DEFAULTS = {
  startingYen: 1000,
  playCost: 100,
  insertAmount: 500,
  storageKey: 'ufo_catcher_dx_save_v1',
};

// Operator tuning defaults — calibrated to authentic Japanese Namco Clena voltage-drop grip!
export const TUNING_DEFAULTS = {
  gripStrength: 0.31,   // 0.02 (brutal weak) -> 1.0 (generous strong)
  clawFriction: 0.52,   // 0.15 (slippery) -> 1.5 (high grip rubber)
  dropDepth: 0.84,      // 0.0 (shallow) -> 1.0 (full floor sweep)
};

export const TUNING_PRESETS = {
  generous: {
    label: 'Generous',
    gripStrength: 0.88,
    clawFriction: 1.10,
    dropDepth: 0.92,
  },
  standard: {
    label: 'Standard Arcade',
    gripStrength: 0.31,
    clawFriction: 0.52,
    dropDepth: 0.84,
  },
  brutal: {
    label: 'Brutal JP Arcade',
    gripStrength: 0.16,
    clawFriction: 0.28,
    dropDepth: 0.64,
  },
};

// 10 Tokyo Arcade prizes lounging naturally on the pearl-ball cushion bed (authentic ref.jpg setup!)
export const PRIZE_CATALOG = [
  // --- Front-Center & Chute-Side BIG Lounging Plushies (lying casually on the pearl-ball bed!) ---
  {
    id: 'plush-shiba',
    name: 'BIG Mochi Shiba',
    jpName: 'もちしば BIGぬいぐるみ',
    type: 'plushie',
    species: 'shiba',
    rarity: 'Common',
    color: '#c68b59',
    accent: '#f5e6cc',
    mass: 0.58,
    friction: 0.88,
    restitution: 0.28,
    radius: 0.21,
    // Sitting enticingly right beside the acrylic chute lip!
    spawn: [-0.17, 0.25, 0.36],
    spawnYaw: 0.25,
  },
  {
    id: 'plush-frog',
    name: 'BIG Matcha Keroppi',
    jpName: 'まっちゃガエル BIG',
    type: 'plushie',
    species: 'frog',
    rarity: 'Common',
    color: '#4ead6b',
    accent: '#e2f5e6',
    mass: 0.56,
    friction: 0.90,
    restitution: 0.30,
    radius: 0.205,
    spawn: [-0.74, 0.25, -0.22],
    spawnYaw: -0.25,
    spawnTiltZ: -0.18,
  },
  {
    id: 'plush-bunny',
    name: 'BIG Berry Usagi',
    jpName: 'ベリーうさぎ BIG',
    type: 'plushie',
    species: 'bunny',
    rarity: 'Rare',
    color: '#e88da3',
    accent: '#fff1f4',
    mass: 0.60,
    friction: 0.88,
    restitution: 0.28,
    radius: 0.21,
    spawn: [0.14, 0.26, -0.18],
    spawnYaw: 0.32,
    spawnTiltZ: 0.24,
  },
  {
    id: 'plush-penguin',
    name: 'BIG Sky Dragon',
    jpName: 'スカイドリーム BIG',
    type: 'plushie',
    species: 'penguin',
    rarity: 'Common',
    color: '#5b9bd5',
    accent: '#eef4fa',
    mass: 0.58,
    friction: 0.88,
    restitution: 0.28,
    radius: 0.21,
    spawn: [0.54, 0.26, 0.22],
    spawnYaw: -0.55,
    spawnTiltZ: -0.72, // lounging on the pearl balls like the Lugia plush in ref.jpg!
  },
  {
    id: 'plush-bear',
    name: 'BIG Caramel Kuma',
    jpName: 'キャラメルくま BIG',
    type: 'plushie',
    species: 'bear',
    rarity: 'Rare',
    color: '#b87a4b',
    accent: '#f5e4c8',
    mass: 0.52,
    friction: 0.92,
    restitution: 0.24,
    radius: 0.20,
    // Leaning propped over the center-right plushies!
    spawn: [0.34, 0.58, 0.02],
    spawnYaw: 0.18,
    spawnTiltZ: 0.18,
  },

  // --- 2 Collector Anime Figure Boxes (off-center CoM propped on the right side) ---
  {
    id: 'box-mecha',
    name: 'Mecha Robo Vol.1',
    jpName: 'メカロボ 1号',
    type: 'box',
    rarity: 'Uncommon',
    color: '#2563eb',
    accent: '#38bdf8',
    mass: 0.62,
    friction: 0.50,
    restitution: 0.12,
    dims: [0.34, 0.24, 0.22],
    comOffset: [0.065, -0.02, 0.02],
    spawn: [0.76, 0.20, 0.56],
    spawnYaw: -0.24,
  },
  {
    id: 'box-sakura',
    name: 'Sakura Idol DX',
    jpName: 'サクラアイドル DX',
    type: 'box',
    rarity: 'Uncommon',
    color: '#ec4899',
    accent: '#fbcfe8',
    mass: 0.60,
    friction: 0.50,
    restitution: 0.12,
    dims: [0.33, 0.24, 0.21],
    comOffset: [-0.06, -0.02, -0.02],
    spawn: [0.84, 0.22, -0.06],
    spawnYaw: -0.40,
  },

  // --- 2 Low-Friction Gachapon Capsule Spheres nestled in the pearl ball bed ---
  {
    id: 'capsule-cyan',
    name: 'Neon Gacha Cyan',
    jpName: 'ガチャカプセル・青',
    type: 'capsule',
    rarity: 'Common',
    color: '#06b6d4',
    accent: '#f8fafc',
    mass: 0.38,
    friction: 0.16,
    restitution: 0.42,
    radius: 0.145,
    spawn: [0.28, 0.18, 0.64],
    spawnYaw: 0,
  },
  {
    id: 'capsule-pink',
    name: 'Starlight Gacha Pink',
    jpName: 'ガチャカプセル・桃',
    type: 'capsule',
    rarity: 'Common',
    color: '#e879f9',
    accent: '#fef9c3',
    mass: 0.38,
    friction: 0.16,
    restitution: 0.42,
    radius: 0.145,
    spawn: [-0.42, 0.18, -0.54],
    spawnYaw: 0.6,
  },

  // --- 1 Ultra Rare BIG Golden Prize tucked near the back-right corner ---
  {
    id: 'golden-neko',
    name: 'Golden Maneki-Neko',
    jpName: '黄金の招き猫 BIG',
    type: 'golden',
    rarity: 'Ultra Rare',
    color: '#fbbf24',
    accent: '#fffbeb',
    mass: 0.82,
    friction: 0.54,
    restitution: 0.18,
    radius: 0.21,
    spawn: [0.68, 0.28, -0.52],
    spawnYaw: -0.52,
  },
];
