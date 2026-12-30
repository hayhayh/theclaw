// Everything printed on the machines: header signs, body artwork, stickers and the LED counter. All drawn here, no image files.
import * as THREE from 'three';
import { rng } from '../scene/util.js';
import { VERSION } from '../version.js';

export const FONT = '"PingFang TC","Heiti TC","Noto Sans TC","Microsoft JhengHei",sans-serif';

export function paper(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  return c;
}

export function texture(canvas) {
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

// Fat sign lettering: a dark block shadow, coloured outlines, then a gradient face
function lettering(c, text, x, y, size, { fill, rings, drop, tilt = 0, hop = 0, gap = 1 }) {
  c.save();
  c.font = `900 ${size}px ${FONT}`;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.lineJoin = 'round';
  const chars = [...text];
  const widths = chars.map((ch) => c.measureText(ch).width * gap);
  const total = widths.reduce((a, b) => a + b, 0);
  const spots = [];
  let at = x - total / 2;
  chars.forEach((ch, i) => { spots.push([ch, at + widths[i] / 2, y + (i % 2 ? hop : -hop), (i % 2 ? 1 : -1) * tilt]); at += widths[i]; });
  const each = (fn) => spots.forEach(([ch, cx, cy, r]) => { c.save(); c.translate(cx, cy); c.rotate(r); fn(ch); c.restore(); });
  if (drop) {
    c.fillStyle = c.strokeStyle = drop.color;
    c.lineWidth = rings[0][1] * size;
    for (let k = 4; k >= 1; k--) each((ch) => { c.strokeText(ch, (drop.x * size * k) / 4, (drop.y * size * k) / 4); });
  }
  for (const [color, width] of rings) { c.strokeStyle = color; c.lineWidth = width * size; each((ch) => c.strokeText(ch, 0, 0)); }
  each((ch) => {
    const g = c.createLinearGradient(0, -size * 0.5, 0, size * 0.5);
    fill.forEach((col, i) => g.addColorStop(i / Math.max(1, fill.length - 1), col));
    c.fillStyle = g;
    // system fonts without a black weight get thickened
    c.strokeStyle = g;
    c.lineWidth = size * 0.045;
    c.strokeText(ch, 0, 0);
    c.fillText(ch, 0, 0);
  });
  c.restore();
}

// curved rays turning round a point
function swirl(c, x, y, R, n, twist, colors) {
  for (let i = 0; i < n; i++) {
    const a0 = (i / n) * Math.PI * 2, a1 = ((i + 1.03) / n) * Math.PI * 2;
    c.fillStyle = colors[i % colors.length];
    c.beginPath();
    const steps = 18;
    for (let k = 0; k <= steps; k++) { const t = k / steps, a = a0 + twist * t; c.lineTo(x + Math.cos(a) * R * t, y + Math.sin(a) * R * t); }
    for (let k = steps; k >= 0; k--) { const t = k / steps, a = a1 + twist * t; c.lineTo(x + Math.cos(a) * R * t, y + Math.sin(a) * R * t); }
    c.fill();
  }
}

function bubble(c, x, y, r, color) {
  const g = c.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.05, x, y, r);
  g.addColorStop(0, '#ffffff');
  g.addColorStop(0.35, color);
  g.addColorStop(1, color);
  c.fillStyle = g;
  c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill();
  c.strokeStyle = 'rgba(255,255,255,0.75)';
  c.lineWidth = r * 0.1;
  c.beginPath(); c.arc(x, y, r * 0.78, 0.3, 1.3); c.stroke();
}

function star(c, x, y, r, color, points = 5, inner = 0.45, turn = 0) {
  c.fillStyle = color;
  c.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const a = turn - Math.PI / 2 + (i * Math.PI) / points, k = i % 2 ? r * inner : r;
    c.lineTo(x + Math.cos(a) * k, y + Math.sin(a) * k);
  }
  c.fill();
}

// A toy portrait as a die-cut sticker with a white border
function sticker(c, pic, x, y, size, turn = 0, border = 0.03, edge = '#ffffff') {
  if (!pic) return;
  const w = Math.ceil(size);
  const mask = paper(w, w, (m) => { m.drawImage(pic, 0, 0, w, w); m.globalCompositeOperation = 'source-in'; m.fillStyle = edge; m.fillRect(0, 0, w, w); });
  c.save();
  c.translate(x, y);
  c.rotate(turn);
  const b = size * border;
  for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; c.drawImage(mask, -size / 2 + Math.cos(a) * b, -size / 2 + Math.sin(a) * b, size, size); }
  c.drawImage(pic, -size / 2, -size / 2, size, size);
  c.restore();
}

function cloudScroll(c, x, y, r, color, width) {
  c.strokeStyle = color;
  c.lineWidth = width;
  c.lineCap = 'round';
  c.beginPath();
  for (let i = 0; i <= 40; i++) { const t = i / 40, a = t * Math.PI * 3.4; c.lineTo(x + Math.cos(a) * r * (1 - t * 0.85), y + Math.sin(a) * r * (1 - t * 0.85)); }
  c.stroke();
}

function round(c, x, y, w, h, r) { c.beginPath(); c.roundRect(x, y, w, h, r); }

function badge(c, text, x, y, size, bg, fg, line) {
  c.font = `800 ${size}px ${FONT}`;
  const w = c.measureText(text).width + size * 1.5;
  round(c, x - w / 2, y - size * 0.82, w, size * 1.64, size * 0.82);
  c.fillStyle = bg; c.fill();
  if (line) { c.strokeStyle = line; c.lineWidth = size * 0.13; c.stroke(); }
  c.fillStyle = fg;
  c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillText(text, x, y + size * 0.04);
}

const SMALL = `選物販賣機 ${VERSION}`.trim();

// Colours of the night-market look unless a skin brings its own: rays, and the dark and bright of the lettering
const MARKET = { rays: ['#ffd21c', '#ff9a0a', '#ffc414', '#f4720b'], ink: ['#8d0f14', '#e3222a'] };

// --- header signs ------------------------------------------------------------

export const signArt = {
  market: (machine, pics, skin) => paper(1024, 320, (c, w, h) => {
    const toy = Object.keys(machine.stock)[0], ink = skin.ink ?? MARKET.ink;
    swirl(c, w / 2, h * 1.15, w * 0.75, 26, 0.35, skin.rays ?? MARKET.rays);
    const glow = c.createRadialGradient(w / 2, h * 0.6, 20, w / 2, h * 0.6, w * 0.42);
    glow.addColorStop(0, 'rgba(255,248,190,0.95)'); glow.addColorStop(1, 'rgba(255,248,190,0)');
    c.fillStyle = glow; c.fillRect(0, 0, w, h);
    [[62, 246, 34, '#e52b2b'], [128, 292, 22, '#2f9fdb'], [960, 250, 32, '#35a853'], [900, 294, 20, '#e52b2b'], [30, 176, 16, '#35a853'], [994, 180, 15, '#2f9fdb'], [330, 50, 13, '#ffffff'], [700, 46, 15, '#ffffff']].forEach((b) => bubble(c, ...b));
    star(c, 250, 74, 22, '#fff7c4', 5, 0.45, 0.2); star(c, 786, 78, 24, '#fff7c4', 5, 0.45, -0.2);
    sticker(c, pics[toy], 116, 172, 204, -0.14); sticker(c, pics[toy], 908, 168, 204, 0.14);
    lettering(c, machine.zh, w / 2, 180, 124, { fill: ['#fff36b', '#ffffff', '#ffe04a'], rings: [[ink[0], 0.36], ['#ffffff', 0.24], [ink[1], 0.17]], drop: { x: 0.05, y: 0.09, color: ink[0] }, tilt: 0.05, hop: 7, gap: 1.02 });
    badge(c, SMALL, w / 2, 282, 31, ink[1], '#ffffff', '#ffffff');
  }),

  neon: (machine, pics) => paper(1024, 320, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, '#2b1660'); g.addColorStop(0.5, '#4a1b7a'); g.addColorStop(1, '#241a68');
    c.fillStyle = g; c.fillRect(0, 0, w, h);
    c.strokeStyle = 'rgba(120,226,255,0.22)'; c.lineWidth = 2;
    for (let i = -10; i <= 10; i++) { c.beginPath(); c.moveTo(w / 2 + i * 26, h * 0.55); c.lineTo(w / 2 + i * 150, h); c.stroke(); }
    for (let i = 0; i < 6; i++) { const y = h * (0.56 + 0.44 * (i / 5) ** 1.8); c.beginPath(); c.moveTo(0, y); c.lineTo(w, y); c.stroke(); }
    const tube = (path, color, width) => {
      c.save(); c.lineCap = c.lineJoin = 'round';
      c.shadowColor = color; c.shadowBlur = 26; c.strokeStyle = color; c.lineWidth = width; path(); c.stroke(); c.stroke();
      c.shadowBlur = 0; c.strokeStyle = '#fff'; c.lineWidth = width * 0.36; path(); c.stroke(); c.restore();
    };
    tube(() => round(c, 26, 26, w - 52, h - 52, 62), '#ff4fa8', 11);
    tube(() => { c.beginPath(); c.moveTo(200, 268); c.lineTo(330, 268); c.moveTo(694, 268); c.lineTo(824, 268); }, '#4fe3ff', 8);
    const toy = Object.keys(machine.stock)[0];
    sticker(c, pics[toy], 132, 160, 196, -0.08, 0.02, '#8ff0ff'); sticker(c, pics[toy], 896, 164, 196, 0.1, 0.02, '#ff9fd0');
    c.save(); c.shadowColor = '#ff4fa8'; c.shadowBlur = 34;
    lettering(c, machine.zh, w / 2, 142, 112, { fill: ['#ffffff', '#ffe3f2'], rings: [['#ff3d9c', 0.17]], gap: 1.06 });
    c.restore();
    c.save(); c.shadowColor = '#4fe3ff'; c.shadowBlur = 16; c.fillStyle = '#c9f8ff'; c.font = `700 34px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(`24H ${SMALL}`, w / 2, 262); c.restore();
  }),

  big: (machine, pics) => paper(1024, 320, (c, w, h) => {
    c.fillStyle = '#ffd83a'; c.fillRect(0, 0, w, h);
    swirl(c, w / 2, h * 1.3, w * 0.8, 22, 0, ['#ffe264', '#ffcf2a']);
    [[232, 56, 26, '#e5533d'], [300, 278, 20, '#3f9fd8'], [792, 52, 22, '#4fae5a'], [724, 284, 24, '#e5533d'], [512, 40, 14, '#3f9fd8'], [26, 40, 20, '#4fae5a'], [998, 34, 22, '#3f9fd8']].forEach((b) => bubble(c, ...b));
    sticker(c, pics.bigTeddy, 124, 164, 250, -0.08); sticker(c, pics.bigTeddy, 900, 168, 236, 0.1);
    lettering(c, machine.zh, w / 2, 146, 118, { fill: ['#ffffff', '#fff3dc'], rings: [['#8a2413', 0.32], ['#ffffff', 0.2], ['#e0523a', 0.15]], drop: { x: 0.03, y: 0.08, color: '#6b1a0d' }, tilt: 0.03, hop: 5, gap: 1.02 });
    badge(c, `超大隻 ${VERSION}`.trim(), w / 2, 266, 38, '#8a4a1c', '#ffffff', '#ffffff');
  }),

  cloud: (machine, pics) => paper(1024, 320, (c, w, h) => {
    c.fillStyle = '#5fb6ea'; c.fillRect(0, 0, w, h);
    swirl(c, w / 2, h * 1.3, w * 0.8, 22, 0, ['#74c3f0', '#58aee4']);
    // puffy clouds along the foot
    c.fillStyle = '#ffffff';
    for (const [x, y, r] of [[40, 318, 64], [130, 330, 70], [226, 332, 52], [w - 40, 318, 64], [w - 130, 330, 70], [w - 226, 332, 52], [w / 2, 352, 86], [w / 2 - 110, 350, 66], [w / 2 + 110, 350, 66]]) { c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill(); }
    const toy = Object.keys(machine.stock)[0];
    sticker(c, pics[toy], 124, 164, 210, -0.08); sticker(c, pics[toy], 900, 168, 210, 0.08);
    lettering(c, machine.zh, w / 2, 146, 122, { fill: ['#ffd83a', '#ffffff'], rings: [['#12456e', 0.32], ['#ffffff', 0.2], ['#1d6ca6', 0.14]], drop: { x: 0.03, y: 0.08, color: '#0d3352' }, tilt: 0.03, hop: 5, gap: 1.02 });
    badge(c, SMALL, w / 2, 276, 31, '#1d6ca6', '#ffffff', '#ffffff');
  }),

  king: (machine, pics) => paper(1024, 320, (c, w, h) => {
    c.fillStyle = '#17100f'; c.fillRect(0, 0, w, h);
    const gold = c.createLinearGradient(0, 0, 0, h);
    ['#fff0b0', '#e7b144', '#9c6417', '#f3cb66', '#a86d1c'].forEach((col, i) => gold.addColorStop(i / 4, col));
    for (const [i, lw] of [[16, 12], [38, 4]]) { c.strokeStyle = gold; c.lineWidth = lw; c.strokeRect(i, i, w - 2 * i, h - 2 * i); }
    // key pattern along the frame corners
    c.lineWidth = 6;
    for (const [sx, sy, ox, oy] of [[1, 1, 52, 52], [-1, 1, w - 52, 52], [1, -1, 52, h - 52], [-1, -1, w - 52, h - 52]]) {
      c.beginPath();
      [[0, 48], [0, 0], [48, 0], [48, 32], [18, 32], [18, 17], [32, 17]].forEach(([x, y]) => c.lineTo(ox + sx * x, oy + sy * y));
      c.stroke();
    }
    for (const s of [-1, 1]) for (const [x, y, r] of [[368, 232, 22], [328, 246, 17], [400, 252, 15]]) cloudScroll(c, w / 2 + s * x, y, r, '#b57a25', 5);
    const toy = Object.keys(machine.stock)[0];
    sticker(c, pics[toy], 162, 158, 196, -0.05, 0.025, '#f0c04e'); sticker(c, pics[toy], 862, 164, 196, 0.02, 0.025, '#f0c04e');
    lettering(c, machine.zh, w / 2, 146, 150, { fill: ['#fff6c8', '#ffd964', '#d8932a', '#ffe58a'], rings: [['#6c0d10', 0.2], ['#a3131b', 0.12]], drop: { x: 0.03, y: 0.06, color: '#000000' }, gap: 1.12 });
    c.fillStyle = gold; c.font = `700 32px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(`【 ${SMALL} 】`, w / 2, 262);
  }),
};

// --- body artwork: one big square used for the sides, and cropped for the front ---------

/** Printed panel for a machine: its look, with the plush it holds as stickers. */

export function bodyArt(machine, skin, pics, side) {
  const { look } = skin, toys = Object.keys(machine.stock), [a, b, d, e] = [0, 1, 0, 1].map((i) => toys[i % toys.length]);
  return paper(768, 640, (c, w, h) => {
    const x = side ? w * 0.5 : w * 0.62, y = side ? h * 0.48 : h * 0.62;
    if (look === 'king') {
      c.fillStyle = '#8f1119'; c.fillRect(0, 0, w, h);
      swirl(c, x, y, w, 32, 0, ['#a3131b', '#8a0f17']);
      // rolling gold clouds along the foot
      for (let row = 0; row < 3; row++) {
        for (let i = -1; i < 10; i++) {
          const cx = i * 92 + (row % 2) * 46, cy = h - 96 + row * 44;
          for (const [r, col] of [[56, '#e9b64a'], [47, '#7a0d14'], [38, '#d08f2b'], [28, '#7a0d14'], [18, '#e9b64a']]) { c.fillStyle = col; c.beginPath(); c.arc(cx, cy, r, Math.PI, 0); c.fill(); }
        }
      }
      for (const [r, col] of [[222, '#e9b64a'], [208, '#1c1212'], [196, '#e9b64a'], [190, '#c21d27']]) { c.fillStyle = col; c.beginPath(); c.arc(x, y - 30, r, 0, Math.PI * 2); c.fill(); }
      c.save(); c.beginPath(); c.arc(x, y - 30, 190, 0, Math.PI * 2); c.clip(); swirl(c, x, y - 30, 200, 20, 0.5, ['#d42a30', '#b81823']); c.restore();
      sticker(c, pics[a], x, y - 26, 350, 0, 0.022, '#ffe9a8');
      for (const [sx, sy, r] of [[70, 80, 34], [120, 60, 24], [w - 70, 80, 34], [w - 120, 60, 24]]) cloudScroll(c, sx, sy, r, '#d99f38', 7);
      if (!side) sticker(c, pics[b], 150, 400, 210, -0.1, 0.022, '#ffe9a8');
      return;
    }
    if (look === 'neon') {
      const g = c.createLinearGradient(0, 0, w, h);
      g.addColorStop(0, '#ffd3e8'); g.addColorStop(0.5, '#ff9fcb'); g.addColorStop(1, '#c9a8ff');
      c.fillStyle = g; c.fillRect(0, 0, w, h);
      // loose retro shapes on the pink
      const r = rng(9);
      for (let i = 0; i < 34; i++) {
        const px = r() * w, py = r() * h, col = ['#ffffff', '#ff5fa8', '#59d8f2', '#7b5bd6'][i % 4];
        c.strokeStyle = c.fillStyle = col; c.lineWidth = 7; c.lineCap = c.lineJoin = 'round';
        c.save(); c.translate(px, py); c.rotate(r() * 6);
        c.beginPath();
        if (i % 3 === 0) { c.moveTo(-34, 0); c.lineTo(-17, -16); c.lineTo(0, 0); c.lineTo(17, -16); c.lineTo(34, 0); c.stroke(); }
        else if (i % 3 === 1) { c.arc(0, 0, 13, 0, Math.PI * 2); c.stroke(); }
        else { c.moveTo(-14, 10); c.lineTo(0, -15); c.lineTo(14, 10); c.closePath(); c.stroke(); }
        c.restore();
      }
      for (const [rad, col] of [[215, '#ffffff'], [200, '#ff5fa8'], [188, '#ffffff'], [180, '#8fe6f7']]) { c.fillStyle = col; c.beginPath(); c.arc(x, y, rad, 0, Math.PI * 2); c.fill(); }
      sticker(c, pics[a], x, y, 350, -0.06);
      sticker(c, pics[b], x + 190, y + 130, 200, 0.14);
      if (!side) sticker(c, pics[d], 130, 450, 200, -0.1); else sticker(c, pics[d], 140, 520, 220, -0.1);
      return;
    }
    if (look === 'big') {
      // yellow and orange with a ring round the bear and loose bubbles, after the jumbo machines
      c.fillStyle = '#ffd83a'; c.fillRect(0, 0, w, h);
      swirl(c, x, y, w, 20, 0.3, ['#ffe264', '#ffc21f']);
      for (const [r, col] of [[240, '#ee6a2c'], [214, '#ffe264'], [192, '#f6923a'], [170, '#fff3cf']]) { c.fillStyle = col; c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill(); }
      [[70, 100, 44, '#4fae5a'], [150, 50, 24, '#e5533d'], [w - 60, 80, 38, '#3f9fd8'], [w - 60, h - 60, 46, '#e5533d'], [w - 140, h - 34, 24, '#4fae5a'], [66, h - 54, 34, '#3f9fd8'], [142, h - 96, 20, '#ffffff']].forEach((q) => bubble(c, ...q));
      sticker(c, pics[a], x, y - 8, 380, -0.04);
      sticker(c, pics[b], x + 186, y + 160, 220, 0.08);
      if (side) sticker(c, pics[d], x - 214, y + 150, 220, -0.1);
      return;
    }
    if (look === 'cloud') {
      c.fillStyle = '#5fb6ea'; c.fillRect(0, 0, w, h);
      swirl(c, x, y, w, 26, 0.4, ['#74c3f0', '#58aee4']);
      for (const [r, col] of [[236, '#ffffff'], [216, '#ffd83a'], [194, '#ffffff']]) { c.fillStyle = col; c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill(); }
      c.fillStyle = '#ffffff';
      for (let i = 0; i < 9; i++) { c.beginPath(); c.arc(i * 100 - 10, h + 8, 62 + (i % 3) * 10, 0, Math.PI * 2); c.fill(); }
      sticker(c, pics[a], x, y - 10, 370, -0.04);
      sticker(c, pics[b], x + 186, y + 160, 220, 0.08);
      if (side) sticker(c, pics[d], x - 214, y + 150, 210, -0.1);
      return;
    }
    // market: a whirl with bubbles, like a fruit-stall wrapper
    const rays = skin.rays ?? MARKET.rays, ink = skin.ink ?? MARKET.ink;
    swirl(c, x, y, w * 1.05, 22, 1.5, rays);
    for (const [r, col] of [[238, ink[1]], [214, rays[0]], [190, rays[3]], [168, '#fff2b0']]) { c.fillStyle = col; c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill(); }
    c.save(); c.beginPath(); c.arc(x, y, 168, 0, Math.PI * 2); c.clip(); swirl(c, x, y, 180, 16, 0.6, ['#fff6cf', '#ffe67a']); c.restore();
    [[60, 90, 40, '#35a853'], [138, 48, 22, '#e52b2b'], [w - 60, 70, 34, '#2f9fdb'], [w - 128, 120, 18, '#ffffff'], [w - 50, h - 60, 44, '#e52b2b'], [w - 130, h - 36, 24, '#35a853'], [70, h - 50, 30, '#2f9fdb'], [150, h - 90, 18, '#ffffff']].forEach((q) => bubble(c, ...q));
    sticker(c, pics[a], x, y - 6, 350, -0.05);
    sticker(c, pics[b], x + 178, y + 152, 230, 0.1);
    sticker(c, pics[d], x - 200, y + 150, 190, -0.12);
    if (side) sticker(c, pics[e], x - 190, y - 170, 230, -0.1);
  });
}

// --- small prints ------------------------------------------------------------

export const noticeArt = (machine, skin) => paper(256, 192, (c, w, h) => {
  c.fillStyle = '#fffdf3'; c.fillRect(0, 0, w, h);
  c.strokeStyle = skin.accent; c.lineWidth = 12; c.strokeRect(6, 6, w - 12, h - 12);
  c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillStyle = skin.accent; c.font = `900 46px ${FONT}`; c.fillText('保證取物', w / 2, 54);
  c.fillStyle = '#1c1a1a'; c.font = `900 66px ${FONT}`; c.fillText(`${machine.ceiling}元`, w / 2, 122);
});

export const coinArt = (skin) => paper(256, 128, (c, w, h) => {
  c.fillStyle = skin.plate; c.fillRect(0, 0, w, h);
  c.textAlign = 'center'; c.textBaseline = 'middle';
  for (const x of [64, 192]) {
    const g = c.createLinearGradient(x - 44, 0, x + 44, h);
    g.addColorStop(0, '#f2f3f4'); g.addColorStop(0.5, '#aab0b5'); g.addColorStop(1, '#dfe2e4');
    c.fillStyle = g; round(c, x - 46, 10, 92, 108, 8); c.fill();
    c.fillStyle = '#d8232a'; round(c, x - 34, 18, 68, 30, 5); c.fill();
    c.fillStyle = '#fff'; c.font = `900 22px ${FONT}`; c.fillText('10元', x, 34);
    c.fillStyle = '#16181b'; round(c, x - 5, 56, 10, 30, 4); c.fill();
    c.fillStyle = '#5b6066'; round(c, x - 20, 94, 40, 16, 5); c.fill();
  }
});

export const exitArt = (skin) => paper(256, 192, (c, w, h) => {
  c.fillStyle = '#23262b'; c.fillRect(0, 0, w, h);
  const g = c.createLinearGradient(0, 0, w, h);
  g.addColorStop(0, 'rgba(255,255,255,0.22)'); g.addColorStop(0.4, 'rgba(255,255,255,0.02)'); g.addColorStop(1, 'rgba(255,255,255,0.1)');
  c.fillStyle = g; c.fillRect(0, 0, w, h);
  badge(c, '取物口', w / 2, 54, 36, skin.accent, '#ffffff', '#ffffff');
  c.fillStyle = '#ffffff';
  c.beginPath(); [[-26, 98], [26, 98], [26, 126], [48, 126], [0, 168], [-48, 126], [-26, 126]].forEach(([x, y]) => c.lineTo(w / 2 + x, y)); c.fill();
});

// two red seven-segment counters: paid so far, and the guaranteed price
const SEGMENTS = [0x77, 0x24, 0x5d, 0x6d, 0x2e, 0x6b, 0x7b, 0x25, 0x7f, 0x6f];
export function drawLed(c, w, h, spent, ceiling, hot) {
  c.fillStyle = '#150a0b'; c.fillRect(0, 0, w, h);
  const digit = (value, x, y, s) => {
    const mask = value < 0 ? 0 : SEGMENTS[value];
    const bars = [[0.12, 0, 1], [0, 0.1, 0], [0.88, 0.1, 0], [0.12, 0.9, 1], [0, 1, 0], [0.88, 1, 0], [0.12, 1.8, 1]];
    bars.forEach(([bx, by, flat], i) => {
      const on = mask & (1 << i);
      c.fillStyle = on ? (hot ? '#ffd23a' : '#ff3b30') : '#3a1214';
      c.shadowColor = hot ? '#ffb400' : '#ff2a1c'; c.shadowBlur = on ? s * 0.2 : 0;
      round(c, x + bx * s, y + by * s, flat ? s * 0.76 : s * 0.14, flat ? s * 0.14 : s * 0.8, s * 0.06); c.fill();
    });
    c.shadowBlur = 0;
  };
  const field = (label, value, x) => {
    c.fillStyle = '#ffe9c9'; c.font = `800 ${h * 0.27}px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(label[0], x, h * 0.33); c.fillText(label[1], x, h * 0.67);
    const text = String(Math.min(999, Math.max(0, Math.round(value)))).padStart(3, ' ');
    [...text].forEach((ch, i) => digit(ch === ' ' ? -1 : Number(ch), x + h * (0.26 + i * 0.44), h * 0.17, h * 0.34));
  };
  field('已投', spent, h * 0.32);
  field('保夾', ceiling, w / 2 + h * 0.3);
}
