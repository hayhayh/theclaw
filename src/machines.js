// The row of machines on the arcade floor, from the easiest prizes to the top ones. Each one features a single big plushie, like a real shop,
// plus one mixed pile of smaller prizes. PRIZE_CATALOG stays the full list used by the trophy shelf.
import { PRIZE_CATALOG } from './config.js';

const byId = (id) => PRIZE_CATALOG.find((p) => p.id === id);

function featured(tier, id, prizeId, theme, lipHeight, payoutRange, { hold, holdTime }, spawn) {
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
    hold,        // holding power per arm in Nm on Standard. Never rises toward the harder machines
    holdTime,    // s until the power has run down to that after the lift: how far a well held prize is carried
    catalog: [{ ...prize, spawnYaw: 0, spawnTiltX: 0, spawnTiltZ: 0, spawnTurn: 0.4, spawnShift: 0.03, ...spawn }],
  };
}

// theme: accent = cabinet trim and the UI colour, ballColors = cushion ball palette, backdrop = back panel tint.
// Accents share one lightness and chroma band (OKLCH L 0.70 to 0.79, C 0.09 to 0.13) and carry dark ink text at 5:1 or more.
export const MACHINES = [
  featured(1, 'kaeru', 'plush-frog', { accent: '#75b683', ballColors: ['#c4e5ca', '#fbf8f1', '#c9d0a0'], backdrop: '#eaf3eb' }, 0.08, [6, 10], { hold: 0.5, holdTime: 0.56 }, { mass: 1.0, spawn: [0.57, 0.29, -0.03], spawnTurn: 1.6 }),
  featured(1, 'shiba', 'plush-shiba', { accent: '#e79459', ballColors: ['#f6d3bc', '#fbf8f1', '#dec89a'], backdrop: '#f8eee7' }, 0.08, [6, 10], { hold: 0.45, holdTime: 0.54 }, { mass: 1.0, spawn: [0.57, 0.28, 0.0], spawnYaw: 3.0, spawnTurn: 0.6 }),
  {
    id: 'mix',
    tier: 1,
    lipHeight: 0.1,
    payoutRange: [6, 10],
    hold: 0.4,
    holdTime: 0.52,
    name: 'Mixed Pile',
    jpName: 'ミックス',
    featuredPrizeId: null,
    theme: { accent: '#5db5b5', ballColors: ['#b5e6e5', '#fbf8f1', '#add7b5', '#facece'], backdrop: '#e6f3f3' },
    catalog: ['plush-bear', 'box-mecha', 'box-sakura', 'capsule-cyan', 'capsule-pink'].map(byId)
      .map((p) => (p.id === 'plush-bear' ? { ...p, mass: 0.55 } : p)), // light enough not to stand in the way of the rest
  },
  featured(2, 'kuma', 'plush-bear', { accent: '#e28185', ballColors: ['#facece', '#fbf8f1', '#eebfa5'], backdrop: '#faedec' }, 0.08, [9, 14], { hold: 0.35, holdTime: 0.5 }, { mass: 0.7, spawn: [0.56, 0.38, 0.0], spawnYaw: 0 }),
  featured(2, 'penguin', 'plush-penguin', { accent: '#62a7d3', ballColors: ['#bde0f8', '#fbf8f1', '#98d7df'], backdrop: '#e8f2f9' }, 0.08, [9, 14], { hold: 0.32, holdTime: 0.47 }, { mass: 0.55, spawn: [0.56, 0.41, 0.0], spawnYaw: 0.7 }),
  featured(3, 'usagi', 'plush-bunny', { accent: '#b08dcf', ballColors: ['#e4d3f5', '#fbf8f1', '#ecbad0'], backdrop: '#f3eef8' }, 0.12, [15, 21], { hold: 0.25, holdTime: 0.42 }, { mass: 0.8, spawn: [0.5, 0.3, 0.0], spawnTiltX: -0.6, spawnTiltZ: 1.55, spawnYaw: 0.5, spawnTurn: 0.2 }),
  featured(3, 'neko', 'golden-neko', { accent: '#ddb558', ballColors: ['#ead9b6', '#fbf8f1', '#edc0a3'], backdrop: '#f4f0e6' }, 0.05, [16, 25], { hold: 0.22, holdTime: 0.38 }, { mass: 0.5, spawn: [0.56, 0.42, 0.0] }),
];

export const DEFAULT_MACHINE_ID = MACHINES[0].id;

export function getMachine(id) {
  return MACHINES.find((m) => m.id === id) ?? MACHINES.find((m) => m.id === DEFAULT_MACHINE_ID);
}
