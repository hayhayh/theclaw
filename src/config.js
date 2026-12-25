// Shared spatial layout, physics defaults, operator presets, and prize catalog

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
    barrierHeight: 0.13,  // clear acrylic lip height above floor
    barrierThickness: 0.032,
    sensorY: -0.22,       // prize center Y below this inside chute X/Z triggers WIN
  },

  // Overhead gantry rails & claw travel bounds
  gantry: {
    railY: 1.94,
    homeX: -0.80,
    maxX: 0.90,
    homeZ: 0.56,
    minZ: -0.68,
    speedX: 0.90,
    speedZ: 0.86,
    returnSpeed: 0.92,
    topHeadY: 1.58,
    dropSpeed: 0.95,
    liftSpeed: 0.70,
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

// Operator tuning defaults & bounds
export const TUNING_DEFAULTS = {
  gripStrength: 0.52,   // 0.02 (brutal weak) -> 1.0 (generous strong)
  clawFriction: 0.68,   // 0.15 (slippery) -> 1.5 (high grip rubber)
  dropDepth: 0.82,      // 0.0 (shallow) -> 1.0 (full floor sweep)
};

export const TUNING_PRESETS = {
  generous: {
    label: 'Generous',
    gripStrength: 0.90,
    clawFriction: 1.12,
    dropDepth: 0.92,
  },
  standard: {
    label: 'Standard Arcade',
    gripStrength: 0.52,
    clawFriction: 0.68,
    dropDepth: 0.82,
  },
  brutal: {
    label: 'Brutal JP Arcade',
    gripStrength: 0.22,
    clawFriction: 0.30,
    dropDepth: 0.64,
  },
};

// 9 distinct procedural 3D prizes (within 8-10 requirement)
export const PRIZE_CATALOG = [
  // --- 3 Rectangular Figure Boxes (off-center CoM so they tip realistically) ---
  {
    id: 'box-mecha',
    name: 'Mecha Robo Vol.1',
    jpName: 'メカロボ 1号',
    type: 'box',
    rarity: 'Uncommon',
    color: '#2563eb',
    accent: '#38bdf8',
    mass: 0.58,
    friction: 0.48,
    restitution: 0.12,
    dims: [0.34, 0.24, 0.22],
    comOffset: [0.065, -0.02, 0.02], // off-center weight!
    spawn: [0.02, 0.20, 0.36],
    spawnYaw: 0.22,
  },
  {
    id: 'box-sakura',
    name: 'Sakura Idol DX',
    jpName: 'サクラアイドル DX',
    type: 'box',
    rarity: 'Uncommon',
    color: '#ec4899',
    accent: '#fbcfe8',
    mass: 0.54,
    friction: 0.50,
    restitution: 0.14,
    dims: [0.32, 0.25, 0.20],
    comOffset: [-0.06, -0.02, -0.02],
    spawn: [0.56, 0.20, 0.42],
    spawnYaw: -0.35,
  },
  {
    id: 'box-kitsune',
    name: 'Cyber Kitsune Fig',
    jpName: '電脳キツネ',
    type: 'box',
    rarity: 'Rare',
    color: '#7c3aed',
    accent: '#f472b6',
    mass: 0.62,
    friction: 0.46,
    restitution: 0.12,
    dims: [0.34, 0.22, 0.24],
    comOffset: [0.055, -0.015, -0.03],
    spawn: [0.18, 0.20, -0.22],
    spawnYaw: 0.48,
  },

  // --- 3 Multi-Sphere Plushie Critters (higher friction & bounciness) ---
  {
    id: 'plush-shiba',
    name: 'Mochi Shiba',
    jpName: 'もちしば',
    type: 'plushie',
    species: 'shiba',
    rarity: 'Common',
    color: '#f59e0b',
    accent: '#fef3c7',
    mass: 0.38,
    friction: 0.85,
    restitution: 0.38,
    radius: 0.14,
    spawn: [-0.12, 0.24, 0.02],
    spawnYaw: 0.1,
  },
  {
    id: 'plush-frog',
    name: 'Matcha Keroppi',
    jpName: 'まっちゃガエル',
    type: 'plushie',
    species: 'frog',
    rarity: 'Common',
    color: '#22c55e',
    accent: '#dcfce7',
    mass: 0.36,
    friction: 0.88,
    restitution: 0.42,
    radius: 0.135,
    spawn: [-0.72, 0.24, -0.28],
    spawnYaw: -0.4,
  },
  {
    id: 'plush-bunny',
    name: 'Berry Usagi',
    jpName: 'ベリーうさぎ',
    type: 'plushie',
    species: 'bunny',
    rarity: 'Rare',
    color: '#f43f5e',
    accent: '#ffe4e6',
    mass: 0.40,
    friction: 0.84,
    restitution: 0.36,
    radius: 0.135,
    spawn: [0.64, 0.24, -0.10],
    spawnYaw: 0.65,
  },

  // --- 2 Low-Friction Capsule Spheres (slippery & hard to grip!) ---
  {
    id: 'capsule-cyan',
    name: 'Neon Gacha Cyan',
    jpName: 'ガチャカプセル・青',
    type: 'capsule',
    rarity: 'Common',
    color: '#06b6d4',
    accent: '#f8fafc',
    mass: 0.34,
    friction: 0.16,
    restitution: 0.45,
    radius: 0.145,
    spawn: [-0.20, 0.22, -0.54],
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
    mass: 0.35,
    friction: 0.16,
    restitution: 0.45,
    radius: 0.145,
    spawn: [0.34, 0.22, 0.08],
    spawnYaw: 0.8,
  },

  // --- 1 Rare Golden Prize tucked near the back-right corner ---
  {
    id: 'golden-neko',
    name: 'Golden Maneki-Neko',
    jpName: '黄金の招き猫',
    type: 'golden',
    rarity: 'Ultra Rare',
    color: '#fbbf24',
    accent: '#fffbeb',
    mass: 0.72,
    friction: 0.52,
    restitution: 0.20,
    radius: 0.15,
    spawn: [0.74, 0.26, -0.56],
    spawnYaw: -0.6,
  },
];
