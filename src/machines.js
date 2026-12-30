// The row of machines on the arcade floor, from the easiest prizes to the top ones. Each one features a single big plushie, like a real shop,
// plus one mixed pile of smaller prizes. PRIZE_CATALOG stays the full list used by the trophy shelf.
import { PRIZE_CATALOG } from './config.js';

const byId = (id) => PRIZE_CATALOG.find((p) => p.id === id);

function featured(tier, id, prizeId, theme, lipHeight, payoutRange, { grip, hold, holdTime, softClaw = false }, spawn) {
  const prize = byId(prizeId);
  return {
    id,
    tier,        // 1 = starter prizes, 2 = rare, 3 = the top prizes
    lipHeight,   // height of the chute panels in metres: the higher, the harder to tip a prize in
    payoutRange, // Standard: plays without a win after which the arcade payout steps in (see payout.js)
    name: prize.name.replace(/^BIG /, ''),
    jpName: prize.jpName,
    featuredPrizeId: prizeId,
    theme,
    grip,        // lifting power per arm in Nm. Never rises toward the harder machines, nor does the holding power
    hold,        // holding power per arm in Nm on Standard. Never rises toward the harder machines
    softClaw,    // on trial on two machines: arms on one plunger and soft stuffing, see armTorque() and addStuffed() in physics.js
    holdTime,    // s until the power has run down to that after the lift: how far a well held prize is carried
    catalog: [{ ...prize, spawnYaw: 0, spawnTiltX: 0, spawnTiltZ: 0, spawnTurn: 0.4, spawnShift: 0.03, ...spawn }],
  };
}

// theme: accent = cabinet trim and the UI colour, ballColors = cushion ball palette, backdrop = back panel tint.
// Accents share one lightness and chroma band (OKLCH L 0.70 to 0.79, C 0.09 to 0.13) and carry dark ink text at 5:1 or more.
export const MACHINES = [
  featured(1, 'kaeru', 'plush-frog', { accent: '#75b683', ballColors: ['#c4e5ca', '#fbf8f1', '#c9d0a0'], backdrop: '#eaf3eb' }, 0.21, [6, 10], { grip: 3.8, hold: 0.6, holdTime: 0.45 }, { spawn: [0.575, 0.28, 0.0], mass: 1.0 }),
  featured(1, 'shiba', 'plush-shiba', { accent: '#e79459', ballColors: ['#f6d3bc', '#fbf8f1', '#dec89a'], backdrop: '#f8eee7' }, 0.22, [6, 10], { grip: 3.8, hold: 0.6, holdTime: 0.45 }, { spawn: [0.617, 0.27, -0.081], spawnYaw: -2.0, spawnTurn: 0.15, mass: 0.85 }),
  featured(1, 'donut', 'plush-donut', { accent: '#e58aa8', ballColors: ['#f8d3de', '#fbf8f1', '#ead0b0'], backdrop: '#faecf0' }, 0.225, [6, 10], { grip: 3.8, hold: 0.6, holdTime: 0.45 }, { spawn: [0.5, 0.14, 0.0] }),
  featured(1, 'kinoko', 'plush-mushroom', { accent: '#e08b72', ballColors: ['#f6d2c6', '#fbf8f1', '#dfe0b8'], backdrop: '#f9ede8' }, 0.2275, [6, 10], { grip: 3.8, hold: 0.6, holdTime: 0.45 }, { spawn: [0.5, 0.33, 0.0] }),
  {
    id: 'mix',
    tier: 1,
    lipHeight: 0.23,
    payoutRange: [6, 10],
    grip: 3.8,
    hold: 0.6,
    holdTime: 0.45,
    name: 'Mixed Pile',
    jpName: 'ミックス',
    featuredPrizeId: null,
    theme: { accent: '#5db5b5', ballColors: ['#b5e6e5', '#fbf8f1', '#add7b5', '#facece'], backdrop: '#e6f3f3' },
    catalog: ['plush-bear', 'box-mecha', 'box-sakura', 'capsule-cyan', 'capsule-pink'].map(byId)
  },
  featured(1, 'tsuki', 'plush-moon', { accent: '#b3b45c', ballColors: ['#ecebb8', '#fbf8f1', '#cfd3ee'], backdrop: '#f4f4e6' }, 0.235, [6, 10], { grip: 3.8, hold: 0.6, holdTime: 0.45 }, { spawn: [0.5, 0.15, 0.0], spawnYaw: -1.3 }),
  featured(1, 'onigiri', 'plush-onigiri', { accent: '#8fb06a', ballColors: ['#d3e3bd', '#fbf8f1', '#f3c9b4'], backdrop: '#f0f4e8' }, 0.2375, [6, 10], { grip: 3.8, hold: 0.6, holdTime: 0.45 }, { spawn: [0.5, 0.26, 0.0], spawnYaw: 0.3 }),
  featured(1, 'kotatsu', 'plush-kotatsu', { accent: '#7fa6dc', ballColors: ['#cbdcf3', '#fbf8f1', '#f3cfa9'], backdrop: '#ebf1f9' }, 0.239, [6, 10], { grip: 3.8, hold: 0.6, holdTime: 0.45 }, { spawn: [0.55, 0.21, 0.0] }),
  featured(2, 'usagi', 'plush-bunny', { accent: '#b08dcf', ballColors: ['#e4d3f5', '#fbf8f1', '#ecbad0'], backdrop: '#f3eef8' }, 0.24, [9, 14], { grip: 3.8, hold: 0.6, holdTime: 0.45 }, { spawn: [0.57, 0.3, -0.07], spawnTiltX: -0.6, spawnTiltZ: 1.55, spawnYaw: 1.3, spawnTurn: 0.2 }),
  featured(2, 'ei', 'plush-ray', { accent: '#62b0bd', ballColors: ['#bfe3e8', '#fbf8f1', '#e6dcc0'], backdrop: '#e8f3f5' }, 0.245, [9, 14], { grip: 3.8, hold: 0.6, holdTime: 0.45 }, { spawn: [0.54, 0.14, 0.05], spawnYaw: 0.3 }),
  featured(2, 'maimai', 'plush-snail', { accent: '#a99bd8', ballColors: ['#dcd5f3', '#fbf8f1', '#d5e3b8'], backdrop: '#f1eff9' }, 0.2475, [9, 14], { grip: 3.8, hold: 0.6, holdTime: 0.45 }, { spawn: [0.5, 0.265, 0.0], spawnYaw: 0 }),
  featured(2, 'kuma', 'plush-bear', { accent: '#e28185', ballColors: ['#facece', '#fbf8f1', '#eebfa5'], backdrop: '#faedec' }, 0.25, [9, 14], { grip: 3.8, hold: 0.15, holdTime: 0.45, softClaw: true }, { spawn: [0.62, 0.336, 0.15], spawnYaw: -1.15, spawnTiltX: -0.846, spawnTiltZ: 1.747, spawnTurn: 0.2 }),
  featured(2, 'kirin', 'plush-giraffe', { accent: '#d3a05c', ballColors: ['#f0dcb4', '#fbf8f1', '#cfe0b4'], backdrop: '#f8f1e4' }, 0.2525, [9, 14], { grip: 3.8, hold: 0.6, holdTime: 0.45 }, { spawn: [0.57, 0.13, 0.0], spawnYaw: -0.5, spawnTurn: 0.2 }),
  featured(2, 'tako', 'plush-octopus', { accent: '#d188c0', ballColors: ['#f2d0ea', '#fbf8f1', '#c9d8f0'], backdrop: '#f8edf5' }, 0.255, [9, 14], { grip: 3.8, hold: 0.6, holdTime: 0.45 }, { spawn: [0.55, 0.16, 0.0] }),
  featured(2, 'ebi', 'plush-prawn', { accent: '#dca24f', ballColors: ['#f6e0b4', '#fbf8f1', '#cfe3b6'], backdrop: '#f9f2e4' }, 0.257, [9, 14], { grip: 3.8, hold: 0.6, holdTime: 0.45 }, { spawn: [0.5, 0.17, 0.0], spawnYaw: -0.4, spawnTurn: 0.2 }),
  featured(3, 'penguin', 'plush-penguin', { accent: '#62a7d3', ballColors: ['#bde0f8', '#fbf8f1', '#98d7df'], backdrop: '#e8f2f9' }, 0.27, [15, 21], { grip: 3.8, hold: 0.6, holdTime: 0.45 }, { spawn: [0.52, 0.41, 0.05], spawnYaw: 0.7 }),
  featured(3, 'daruma', 'plush-daruma', { accent: '#e5807a', ballColors: ['#f8cfc9', '#fbf8f1', '#eddcae'], backdrop: '#fbeeec' }, 0.275, [15, 21], { grip: 3.8, hold: 0.6, holdTime: 0.45 }, { spawn: [0.53, 0.2, 0.0], spawnYaw: 0.2 }),
  featured(3, 'unagi', 'plush-eel', { accent: '#93a0dd', ballColors: ['#d3d9f5', '#fbf8f1', '#c5dfe8'], backdrop: '#eef0f9' }, 0.28, [15, 21], { grip: 3.8, hold: 0.6, holdTime: 0.45 }, { spawn: [0.57, 0.145, 0.0], spawnYaw: -0.2 }),
  featured(3, 'neko', 'golden-neko', { accent: '#ddb558', ballColors: ['#ead9b6', '#fbf8f1', '#edc0a3'], backdrop: '#f4f0e6' }, 0.29, [16, 25], { grip: 3.8, hold: 0.15, holdTime: 0.45, softClaw: true }, { spawn: [0.585, 0.34, 0.05], spawnYaw: -0.8, spawnTiltX: -0.05, spawnTiltZ: 1.56, spawnTurn: 0.2 }),
];

export const DEFAULT_MACHINE_ID = MACHINES[0].id;

export function getMachine(id) {
  return MACHINES.find((m) => m.id === id) ?? MACHINES.find((m) => m.id === DEFAULT_MACHINE_ID);
}
