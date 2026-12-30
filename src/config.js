// Shared spatial layout, physics defaults, operator presets, and stacked BIG plushie catalog

export const CABINET = {
  // Interior playfield bounds (meters-like scale)
  width: 2.4,         // X: [-1.2, +1.2]
  depth: 1.8,         // Z: [-0.9, +0.9] (+0.9 = front glass, -0.9 = back wall)
  height: 2.22,       // Y: [0.0, 2.22]
  halfW: 1.2,
  halfD: 0.9,
  floorY: 0.0,
  wallThickness: 0.08,

  // Front-left recessed drop chute
  chute: {
    minX: -1.2,
    maxX: -0.04,
    minZ: -0.31,
    maxZ: 0.9,
    centerX: -0.62,
    centerZ: 0.295,
    depth: 0.85,          // pit floor at Y = -0.85
    barrierHeight: 0.18,  // panels around the opening, height above the bed; machine.lipHeight overrides it
    barrierThickness: 0.032,
    sensorY: 0.06,        // prize center Y below this inside chute X/Z triggers WIN
  },

  // Ramp along the left wall behind the chute, from the wall (high edge) down to the bed.
  // It keeps prizes from settling left of the claw's reach.
  leftRamp: { width: 0.38, angle: 0.6 },
  // The same along the whole back wall
  backRamp: { width: 0.34, angle: 0.5 },

  // Flat playfield bed covered in translucent pearl cushion balls around the front-left drop chute
  // (authentic Tokyo arcade plushie cushion-ball setup!)
  mound: null,

  // Overhead gantry rails & deliberate, authentic Japanese claw speeds
  gantry: {
    railY: 2.06,
    homeX: -0.62,
    maxX: 0.62,
    homeZ: 0.3,         // release point, over the middle of the chute
    startZ: 0.48,       // where a play starts: near the front glass, open arms 4 cm short of it
    minZ: -0.28,
    speedX: 0.56,
    speedZ: 0.42,
    returnSpeed: 0.66,
    topHeadY: 1.72,
    minHeadY: 0.68,     // head height of the deepest drop
    dropSpeed: 0.62,
    liftSpeed: 0.46,
  },
};

// Claw shape in metres, shared by the colliders and the renderer.
// Slender curved arms with a downward sloping rubber tip. The slope matters: a flat tip would self-lock
// like ice tongs, and the prize could never slide out when the holding power drops.
const CLAW_SCALE = 1.4;
const k = (v) => v * CLAW_SCALE;
export const CLAW_GEOM = {
  twoArmWidth: 1.7, // the arms of the 2-arm claw are this much wider (hz), or round prizes roll out between them
  headRadius: k(0.14),
  headHeight: k(0.125),
  pivotOffsetX: k(0.092),
  pivotOffsetY: k(-0.04),
  prongPivotLocalY: k(0.23),
  prongDepthZ: k(0.095),
  openAngle: 0.56,
  closedAngle: -0.25,
  // Segments in prong-local coords (+X outward, +Y up)
  segments: [
    // Upper blade, lower blade, rubber tip sleeve (sloping down 53 degrees)
    { cx: k(0.098), cy: k(0.125), hx: k(0.014), hy: k(0.148), hz: k(0.032), rotZ: 0.76 },
    { cx: k(0.160), cy: k(-0.095), hx: k(0.014), hy: k(0.130), hz: k(0.034), rotZ: -0.32 },
    { cx: k(0.104), cy: k(-0.246), hx: k(0.022), hy: k(0.036), hz: k(0.044), rotZ: -0.92 },
  ],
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

// Operator tuning defaults — calibrated to authentic Japanese arcade voltage-drop grip!
export const TUNING_DEFAULTS = {
  gripStrength: 0.12,   // holding power after the top of the lift: 0.02 (almost none) -> 1.0 (never lets go)
  clawFriction: 0.05,   // friction coefficient of the tips: 0.05 (very slippery) -> 1.5 (sticky rubber). Set by feel with liftGrip, so a plush slips and turns
  liftGrip: 2.6,        // squeeze per arm while lifting, in Nm: 1.5 (most prizes fall) -> 6.0 (clamped tight). The same on every machine
  dropDepth: 0.95,      // 0.0 (shallow) -> 1.0 (full floor sweep)
  prongCount: 3,        // 3 (3-prong default) or 2 (classic 2-prong)
};

// Friction belongs to the surfaces, so every setting and machine uses the same: difficulty is grip and payout
export const TUNING_PRESETS = {
  generous: {
    label: 'Generous',
    gripStrength: 0.23,
    clawFriction: TUNING_DEFAULTS.clawFriction,
    liftGrip: TUNING_DEFAULTS.liftGrip,
    dropDepth: 0.95,
  },
  standard: {
    label: 'Standard Arcade',
    gripStrength: 0.12,
    clawFriction: TUNING_DEFAULTS.clawFriction,
    liftGrip: TUNING_DEFAULTS.liftGrip,
    dropDepth: 0.95,
  },
  brutal: {
    label: 'Brutal JP Arcade',
    gripStrength: 0.06,
    clawFriction: TUNING_DEFAULTS.clawFriction,
    liftGrip: TUNING_DEFAULTS.liftGrip,
    dropDepth: 0.95,
  },
};

// 10 Tokyo Arcade prizes lounging naturally on the pearl-ball cushion bed
// Each BIG plushie has a distinct physical shapeVariant & collider footprint for varied crane challenges!
export const PRIZE_CATALOG = [
  // --- 5 Distinct-Shape BIG Plushies (soft cotton-stuffed low bounce!) ---
  {
    id: 'plush-shiba',
    name: 'BIG Mochi Shiba',
    jpName: 'もちしば 抱き枕BIG',
    type: 'plushie',
    species: 'shiba',
    shapeVariant: 'pillow', // Long horizontal lounging bolster pillow: hook an end or flip lengthwise!
    rarity: 'Common',
    color: '#c68b59',
    accent: '#f5e6cc',
    mass: 0.70,
    friction: 0.88,
    restitution: 0.04,
    radius: 0.298,
    // Lounging horizontally right beside the acrylic chute lip!
    spawn: [0.365, 0.32, 0.028],
    spawnYaw: 0.32,
  },
  {
    id: 'plush-frog',
    name: 'BIG Matcha Kaeru',
    jpName: 'まっちゃガエル もちクッション',
    type: 'plushie',
    species: 'frog',
    shapeVariant: 'mochi', // Wide, low, squat flattened mochi cushion with big protruding top eyes!
    rarity: 'Common',
    color: '#4ead6b',
    accent: '#e2f5e6',
    mass: 0.80,
    friction: 0.90,
    restitution: 0.04,
    radius: 0.29,
    spawn: [0.45, 0.34, 0.0],
    spawnYaw: -0.22,
  },
  {
    id: 'plush-bunny',
    name: 'BIG Berry Usagi',
    jpName: 'ベリーうさぎ ロング耳BIG',
    type: 'plushie',
    species: 'bunny',
    shapeVariant: 'tall-ears', // Tall slender upright plush with extra-long hookable ears!
    rarity: 'Rare',
    color: '#e88da3',
    accent: '#fff1f4',
    mass: 0.72,
    friction: 0.88,
    restitution: 0.04,
    radius: 0.35,
    spawn: [0.45, 0.3, 0.0],
    spawnYaw: 0.28,
    spawnTiltZ: 0.06,
  },
  {
    id: 'plush-penguin',
    name: 'BIG Sky Penguin',
    jpName: 'スカイペンギン まるBIG',
    type: 'plushie',
    species: 'penguin',
    shapeVariant: 'pear-wings', // Chubby round egg/pear body + wide protruding flipper wings!
    rarity: 'Super Rare',
    color: '#5b9bd5',
    accent: '#eef4fa',
    mass: 0.76,
    friction: 0.88,
    restitution: 0.04,
    radius: 0.332,
    spawn: [0.45, 0.55, 0.0],
    spawnYaw: -0.45,
    spawnTiltZ: -0.16,
  },
  {
    id: 'plush-bear',
    name: 'BIG Caramel Kuma',
    jpName: 'キャラメルくま おすわりBIG',
    type: 'plushie',
    species: 'bear',
    shapeVariant: 'seated-arms', // Classic seated teddy bear with outstretched arms & forward feet!
    rarity: 'Rare',
    color: '#b87a4b',
    accent: '#f5e4c8',
    mass: 0.80,
    friction: 0.92,
    restitution: 0.04,
    radius: 0.325,
    spawn: [0.62, 0.25, -0.144],
    spawnYaw: 0.15,
    spawnTiltZ: 0.12,
  },

  // --- 2 Collector Anime Figure Boxes (off-center CoM propped on the right side) ---
  {
    id: 'box-mecha',
    name: 'Mecha Robo Vol.1',
    jpName: 'メカロボ 1号',
    type: 'box',
    rarity: 'Common',
    color: '#2563eb',
    accent: '#38bdf8',
    mass: 0.62,
    friction: 0.50,
    restitution: 0.12,
    dims: [0.56, 0.4, 0.36],
    comOffset: [0.105, -0.03, 0.03],
    spawn: [0.3, 0.24, 0.5],
    spawnYaw: -0.24,
  },
  {
    id: 'box-sakura',
    name: 'Sakura Idol DX',
    jpName: 'サクラアイドル DX',
    type: 'box',
    rarity: 'Common',
    color: '#ec4899',
    accent: '#fbcfe8',
    mass: 0.60,
    friction: 0.50,
    restitution: 0.12,
    dims: [0.54, 0.4, 0.34],
    comOffset: [-0.1, -0.03, -0.03],
    spawn: [0.02, 0.24, -0.6],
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
    mass: 0.45,
    friction: 0.16,
    restitution: 0.42,
    radius: 0.23,
    spawn: [0.8, 0.24, 0.45],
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
    mass: 0.45,
    friction: 0.16,
    restitution: 0.42,
    radius: 0.23,
    spawn: [-0.45, 0.24, -0.55],
    spawnYaw: 0.6,
  },

  // --- Shapes with no neck to go for: each wants its own catch ---
  {
    id: 'plush-donut',
    name: 'BIG Ichigo Donut',
    jpName: 'いちごドーナツ クッションBIG',
    type: 'plushie',
    species: 'donut',
    shapeVariant: 'ring', // A real hole: put one arm through it
    rarity: 'Common',
    color: '#d9a066',
    accent: '#f49ab5',
    mass: 0.9,
    friction: 0.88,
    restitution: 0.04,
    radius: 0.27,
    spawn: [0.5, 0.2, 0.0],
    spawnYaw: 0,
  },
  {
    id: 'plush-eel',
    name: 'BIG Nemuri Unagi',
    jpName: 'ねむりうなぎ 抱き枕BIG',
    type: 'plushie',
    species: 'eel',
    shapeVariant: 'eel', // Long and thin: read how it lies, the ends slip away
    rarity: 'Super Rare',
    color: '#7f8fc4',
    accent: '#f3ead9',
    mass: 0.8,
    friction: 0.88,
    restitution: 0.04,
    radius: 0.24,
    spawn: [0.45, 0.17, 0.0],
    spawnYaw: -0.2,
  },
  {
    id: 'plush-ray',
    name: 'BIG Hirari Ray',
    jpName: 'ひらりエイ BIG',
    type: 'plushie',
    species: 'ray',
    shapeVariant: 'ray', // Flat: hook a wing and tip it up
    rarity: 'Rare',
    color: '#5b9aa8',
    accent: '#f6efe2',
    mass: 0.8,
    friction: 0.88,
    restitution: 0.04,
    radius: 0.31,
    spawn: [0.5, 0.2, 0.05],
    spawnYaw: 0.3,
  },
  {
    id: 'plush-mushroom',
    name: 'BIG Poko Kinoko',
    jpName: 'ぽこきのこ クッションBIG',
    type: 'plushie',
    species: 'mushroom',
    shapeVariant: 'mushroom', // Wide cap, slim stem: hook under the cap
    rarity: 'Common',
    color: '#f6ead6',
    accent: '#e0705a',
    mass: 0.8,
    friction: 0.88,
    restitution: 0.04,
    radius: 0.27,
    spawn: [0.5, 0.3, 0.0],
    spawnYaw: 0.4,
  },
  {
    id: 'plush-onigiri',
    name: 'BIG Mochi Onigiri',
    jpName: 'もちもちおにぎり BIG',
    type: 'plushie',
    species: 'onigiri',
    shapeVariant: 'onigiri', // Slippery slopes: get an arm under a loose end of the seaweed, or tip it over a corner
    rarity: 'Common',
    color: '#fbf8f0',
    accent: '#2f4a3c',
    mass: 0.85,
    friction: 0.88,
    restitution: 0.04,
    radius: 0.25,
    spawn: [0.5, 0.26, 0.0],
    spawnYaw: 0.3,
  },
  {
    id: 'plush-prawn',
    name: 'BIG Saku Ebi Fry',
    jpName: 'さくさくエビフライ 抱き枕BIG',
    type: 'plushie',
    species: 'prawn',
    shapeVariant: 'prawn', // Heavy body, light tail held clear of the bed: hook the tail and swing it round
    rarity: 'Rare',
    color: '#dfa251',
    accent: '#e2573f',
    mass: 0.8,
    friction: 0.88,
    restitution: 0.04,
    radius: 0.29,
    spawn: [0.5, 0.3, 0.0],
    spawnYaw: 0.2,
  },
  {
    id: 'plush-kotatsu',
    name: 'BIG Kotatsu Neko',
    jpName: 'こたつねこ BIG',
    type: 'plushie',
    species: 'kotatsu',
    shapeVariant: 'kotatsu', // Too wide to hold round the middle: catch the edge of the table top
    rarity: 'Common',
    color: '#bd8650',
    accent: '#4a6fa5',
    mass: 0.85,
    friction: 0.88,
    restitution: 0.04,
    radius: 0.29,
    spawn: [0.5, 0.3, 0.0],
    spawnYaw: 0.2,
  },
  {
    id: 'plush-daruma',
    name: 'BIG Fuku Daruma',
    jpName: 'ふくだるま BIG',
    type: 'plushie',
    species: 'daruma',
    shapeVariant: 'daruma', // Heavy seat: it rocks back up. The headband is the ridge to catch a finger under
    rarity: 'Super Rare',
    color: '#cf3a34',
    accent: '#fbeedd',
    mass: 0.9,
    friction: 0.88,
    restitution: 0.04,
    radius: 0.33,
    spawn: [0.5, 0.3, 0.0],
    spawnYaw: 0.2,
  },
  {
    id: 'plush-octopus',
    name: 'BIG Yura Tako',
    jpName: 'ゆらタコ BIG',
    type: 'plushie',
    species: 'octopus',
    shapeVariant: 'octopus', // Smooth head, floppy legs: catch the legs
    rarity: 'Rare',
    color: '#d58ac4',
    accent: '#fbe3ee',
    mass: 0.9,
    friction: 0.88,
    restitution: 0.04,
    radius: 0.26,
    spawn: [0.5, 0.24, 0.0],
    spawnYaw: 0,
  },
  {
    id: 'plush-moon',
    name: 'BIG Oyasumi Moon',
    jpName: 'おやすみムーン 抱き枕BIG',
    type: 'plushie',
    species: 'moon',
    shapeVariant: 'crescent', // Hang it from one arm by the inside of the curve
    rarity: 'Common',
    color: '#f8e8ac',
    accent: '#e6cf86',
    mass: 0.8,
    friction: 0.88,
    restitution: 0.04,
    radius: 0.215,
    spawn: [0.5, 0.16, 0.0],
    spawnYaw: 0.3,
  },
  {
    id: 'plush-snail',
    name: 'BIG Noro Katatsumuri',
    jpName: 'のろかたつむり BIG',
    type: 'plushie',
    species: 'snail',
    shapeVariant: 'snail', // Round shell on a flat foot
    rarity: 'Rare',
    color: '#f3e6c4',
    accent: '#8f7bd0',
    mass: 0.85,
    friction: 0.88,
    restitution: 0.04,
    radius: 0.27,
    spawn: [0.5, 0.2, 0.0],
    spawnYaw: 0,
  },
  {
    id: 'plush-giraffe',
    name: 'BIG Nagai Kirin',
    jpName: 'ながーいきりん BIG',
    type: 'plushie',
    species: 'giraffe',
    shapeVariant: 'giraffe', // Heavy body, long thin neck: the neck is a trap
    rarity: 'Rare',
    color: '#f4cd76',
    accent: '#b9713d',
    mass: 0.85,
    friction: 0.88,
    restitution: 0.04,
    radius: 0.225,
    spawn: [0.5, 0.2, 0.0],
    spawnYaw: 0,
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
    mass: 0.90,
    friction: 0.54,
    restitution: 0.18,
    radius: 0.36,
    spawn: [0.45, 0.42, 0.0],
    spawnYaw: -0.52,
  },
];
