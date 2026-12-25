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

  // Namco Clena style gently sloped raised plushie mound / display stage on back-right
  // Elevates the stacked BIG plushie pyramid and rewards nudges/flips toward the front-left chute!
  mound: {
    centerX: 0.34,
    centerY: 0.03,
    centerZ: -0.22,
    width: 1.56,
    depth: 1.24,
    height: 0.14,
    tiltX: 0.055,   // gentle slope downward toward +Z (front)
    tiltZ: 0.045,   // gentle slope downward toward -X (left / chute)
  },

  // Overhead gantry rails & claw travel bounds
  gantry: {
    railY: 1.94,
    homeX: -0.80,
    maxX: 0.90,
    homeZ: 0.56,
    minZ: -0.68,
    speedX: 0.88,
    speedZ: 0.84,
    returnSpeed: 0.92,
    topHeadY: 1.58,
    dropSpeed: 0.94,
    liftSpeed: 0.68,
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
  gripStrength: 0.38,   // 0.02 (brutal weak) -> 1.0 (generous strong)
  clawFriction: 0.62,   // 0.15 (slippery) -> 1.5 (high grip rubber)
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
    gripStrength: 0.38,
    clawFriction: 0.62,
    dropDepth: 0.84,
  },
  brutal: {
    label: 'Brutal JP Arcade',
    gripStrength: 0.16,
    clawFriction: 0.28,
    dropDepth: 0.64,
  },
};

// 10 Namco-style stacked BIG plushies (Yamagata pyramid) + collector boxes + gacha capsules + Golden peak prize
export const PRIZE_CATALOG = [
  // --- Front-Left Tempting "Target" Plushies (near the acrylic chute lip!) ---
  {
    id: 'plush-shiba',
    name: 'BIG Mochi Shiba',
    jpName: 'もちしば BIGぬいぐるみ',
    type: 'plushie',
    species: 'shiba',
    rarity: 'Common',
    color: '#f59e0b',
    accent: '#fef3c7',
    mass: 0.56,
    friction: 0.90,
    restitution: 0.32,
    radius: 0.185,
    spawn: [-0.18, 0.24, 0.34],
    spawnYaw: 0.32,
  },
  {
    id: 'plush-frog',
    name: 'BIG Matcha Keroppi',
    jpName: 'まっちゃガエル BIG',
    type: 'plushie',
    species: 'frog',
    rarity: 'Common',
    color: '#22c55e',
    accent: '#dcfce7',
    mass: 0.54,
    friction: 0.92,
    restitution: 0.34,
    radius: 0.18,
    spawn: [-0.72, 0.24, -0.18],
    spawnYaw: -0.22,
  },

  // --- Center-Back Tight Base Cushion Tier (supports the upper stacked plushie mountain!) ---
  {
    id: 'plush-bunny',
    name: 'BIG Berry Usagi',
    jpName: 'ベリーうさぎ BIG',
    type: 'plushie',
    species: 'bunny',
    rarity: 'Rare',
    color: '#fb7185',
    accent: '#fff1f2',
    mass: 0.58,
    friction: 0.90,
    restitution: 0.30,
    radius: 0.185,
    spawn: [0.06, 0.32, -0.02],
    spawnYaw: 0.38,
  },
  {
    id: 'plush-penguin',
    name: 'BIG Mint Penguin',
    jpName: 'ミントペンギン BIG',
    type: 'plushie',
    species: 'penguin',
    rarity: 'Common',
    color: '#38bdf8',
    accent: '#f0f9ff',
    mass: 0.56,
    friction: 0.90,
    restitution: 0.30,
    radius: 0.185,
    spawn: [0.42, 0.34, 0.14],
    spawnYaw: -0.35,
  },

  // --- Upper Stacked Yamagata Pyramid Tier (genuinely perched HIGH ON TOP of the base plushies!) ---
  {
    id: 'plush-bear',
    name: 'BIG Caramel Kuma',
    jpName: 'キャラメルくま BIG',
    type: 'plushie',
    species: 'bear',
    rarity: 'Rare',
    color: '#d97706',
    accent: '#fef3c7',
    mass: 0.48,
    friction: 0.94,
    restitution: 0.26,
    radius: 0.175,
    // Nestled right in the tight 3-plushie cradle (Shiba + Bunny + Penguin) on top of the mound!
    spawn: [0.12, 0.62, 0.16],
    spawnYaw: 0.12,
  },

  // --- 2 Collector Anime Figure Boxes (off-center CoM propped along the right flank of the stack) ---
  {
    id: 'box-mecha',
    name: 'Mecha Robo Vol.1',
    jpName: 'メカロボ 1号',
    type: 'box',
    rarity: 'Uncommon',
    color: '#2563eb',
    accent: '#38bdf8',
    mass: 0.62,
    friction: 0.52,
    restitution: 0.12,
    dims: [0.35, 0.25, 0.23],
    comOffset: [0.065, -0.02, 0.02],
    spawn: [0.58, 0.26, 0.58],
    spawnYaw: -0.22,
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
    friction: 0.52,
    restitution: 0.12,
    dims: [0.34, 0.25, 0.22],
    comOffset: [-0.06, -0.02, -0.02],
    spawn: [0.80, 0.36, -0.04],
    spawnYaw: -0.42,
  },

  // --- 2 Low-Friction Gachapon Capsule Spheres tucked into the stack crevices ---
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
    radius: 0.15,
    spawn: [0.20, 0.22, 0.56],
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
    radius: 0.15,
    spawn: [-0.42, 0.26, -0.56],
    spawnYaw: 0.6,
  },

  // --- 1 Ultra Rare BIG Golden Prize perched high on the back-right peak of the Namco mound! ---
  {
    id: 'golden-neko',
    name: 'Golden Maneki-Neko',
    jpName: '黄金の招き猫 BIG',
    type: 'golden',
    rarity: 'Ultra Rare',
    color: '#fbbf24',
    accent: '#fffbeb',
    mass: 0.80,
    friction: 0.56,
    restitution: 0.18,
    radius: 0.185,
    spawn: [0.64, 0.46, -0.48],
    spawnYaw: -0.55,
  },
];
