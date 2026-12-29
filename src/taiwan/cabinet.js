// The machine itself: a tall steel cabinet with a lit header, printed body, foil back wall and a control box.
// The shell is a short list of { geo, mat }, so the same buffers also draw the neighbouring machines as instances.
import * as THREE from 'three';
import { merge, rng, xform } from '../scene/util.js';
import { ROOM, roomOf } from './config.js';
import { bodyArt, coinArt, drawLed, exitArt, noticeArt, paper, signArt, texture } from './art.js';

export const FLOOR_Y = -0.84;
const { halfW, halfD } = ROOM;
const POST = 0.052;
const PX = halfW + POST / 2 + 0.002; // post centres
const PZ = halfD + POST / 2 + 0.002;
const FACE = PZ + POST / 2; // front plane of the frame
export const OUTER = { halfW: PX + POST / 2, halfD: FACE };
export const openingTop = (machine) => machine.railY + 0.075;
export const SIGN_H = 0.27;

export const SKINS = {
  bao: {
    look: 'market', frame: '#ffc61a', frameDark: '#f2a100', accent: '#d8232a', plate: '#ffc107', felt: '#b8242e', pit: '#c06a10',
    foil: '#e4e6ea', foilTint: '#ffe9ef', foilGain: 0.34, foilWarm: 0, strip: ['#ff4033', '#52e06a'], knob: '#ffd21f', button: '#ff5a1f', bulb: '#ffe7a0',
    wall: '#f2efe7', wallLow: '#e8b23a', floor: '#f1f0ec', grout: '#cfccc4', sky: '#ffffff', tube: '#ffffff', lift: 1,
  },
  cat: {
    look: 'neon', frame: '#f7f5fa', frameDark: '#ff6fb0', accent: '#ff3d93', plate: '#ffd9ea', felt: '#dc5c99', pit: '#a04f94',
    foil: '#e9e6f6', foilTint: '#dff6ff', foilGain: 0.6, foilWarm: 0, strip: ['#ff58b0', '#58e6ff'], knob: '#ff3d93', button: '#45d6f5', bulb: '#ff9fd2',
    wall: '#ddd6ee', wallLow: '#8f7fd0', floor: '#e6e4ef', grout: '#c4bfd8', sky: '#f3eaff', tube: '#ff8fd0', lift: 0.95,
  },
  big: {
    look: 'big', frame: '#ffd43a', frameDark: '#f0b400', accent: '#d9452a', plate: '#ffe27a', felt: '#4f9a86', pit: '#8a6a2a',
    foil: '#cfe3da', foilTint: '#eafff6', foilGain: 0.14, foilWarm: 0, strip: ['#ffffff', '#ffb347'], knob: '#e8372c', button: '#e8372c', bulb: '#fff0b8',
    wall: '#eef2f3', wallLow: '#7fb6d8', floor: '#eef0ee', grout: '#c9cecd', sky: '#f4fbff', tube: '#ffffff', lift: 1,
  },
  cone: {
    look: 'market', rays: ['#ffb24d', '#f2651f', '#ffd9a0', '#d94a12'], ink: ['#3a2438', '#5a3a58'],
    frame: '#4a3f73', frameDark: '#352c57', accent: '#f2651f', plate: '#ffe0b8', felt: '#5b5285', pit: '#6a4a3a',
    foil: '#dcdcea', foilTint: '#f0ecff', foilGain: 0.22, foilWarm: 0, strip: ['#ffd84a', '#ff8a3a'], knob: '#ffd21f', button: '#f2651f', bulb: '#ffe9a8',
    wall: '#e9e6f0', wallLow: '#8f86b8', floor: '#eae9ef', grout: '#c6c3d2', sky: '#f8f5ff', tube: '#ffffff', lift: 1,
  },
  puppy: {
    look: 'cloud', frame: '#e58a7a', frameDark: '#c56656', accent: '#b9503f', plate: '#fde6dc', felt: '#7fa98a', pit: '#8a6248',
    foil: '#efe9e2', foilTint: '#fff4ea', foilGain: 0.2, foilWarm: 0.1, strip: ['#ffffff', '#ffc7b8'], knob: '#ffd21f', button: '#d8402a', bulb: '#fff0c8',
    wall: '#f3ede4', wallLow: '#dba797', floor: '#f1eee9', grout: '#d0c8bf', sky: '#fffaf4', tube: '#ffffff', lift: 1,
  },
  wave: {
    look: 'cloud', frame: '#5f9ea0', frameDark: '#41787b', accent: '#2f6468', plate: '#dcebe8', felt: '#4f7f86', pit: '#40606a',
    foil: '#e2eaea', foilTint: '#e8f8f6', foilGain: 0.26, foilWarm: 0, strip: ['#ffffff', '#ff9a6a'], knob: '#ffd21f', button: '#e2502f', bulb: '#fff0c8',
    wall: '#eaf0ee', wallLow: '#8fb8b4', floor: '#ecefed', grout: '#c4ccc9', sky: '#f4fdfb', tube: '#ffffff', lift: 1,
  },
  haw: {
    look: 'market', rays: ['#fbe3df', '#e98d86', '#f7d0ca', '#d95f58'], ink: ['#7a1420', '#c8202c'],
    frame: '#f3ece6', frameDark: '#d6c8be', accent: '#c8202c', plate: '#fbe6df', felt: '#e6dcd2', pit: '#8d4a3a',
    foil: '#eae8ea', foilTint: '#fff4f2', foilGain: 0.26, foilWarm: 0.1, strip: ['#ff4a3c', '#ffffff'], knob: '#d3202b', button: '#d3202b', bulb: '#ffe0b8',
    wall: '#f2ece6', wallLow: '#d98f86', floor: '#f1ede9', grout: '#cfc6bf', sky: '#fffaf6', tube: '#ffffff', lift: 1,
  },
  teapot: {
    look: 'market', rays: ['#dfe9d2', '#a9c39a', '#cddcba', '#85a87a'], ink: ['#4a2416', '#8a4526'],
    frame: '#8a4f35', frameDark: '#683a26', accent: '#8a4526', plate: '#e6ecd6', felt: '#8fae84', pit: '#5f4530',
    foil: '#e8e8dc', foilTint: '#fbfbe8', foilGain: 0.2, foilWarm: 0.2, strip: ['#fff0c8', '#a8d08a'], knob: '#c0663f', button: '#c0502f', bulb: '#ffeac0',
    wall: '#efeee2', wallLow: '#a9bd98', floor: '#efeee6', grout: '#cac8b8', sky: '#fdfdf2', tube: '#fff8e6', lift: 1,
  },
  shark: {
    look: 'king', frame: '#a8141c', frameDark: '#7c0c13', accent: '#a8141c', plate: '#d9a23a', felt: '#a82428', pit: '#8f3a1a',
    foil: '#f0cd80', foilTint: '#ffdf98', foilGain: 0.2, foilWarm: 0.75, strip: ['#ffce5a', '#ffce5a'], knob: '#f2c14e', button: '#e8b23a', bulb: '#ffd98a',
    wall: '#e9dcc6', wallLow: '#8d1a1e', floor: '#e9e4da', grout: '#c3b9a8', sky: '#fff2dc', tube: '#fff1cf', lift: 0.95,
  },
  boba: {
    look: 'market', rays: ['#f3dcb4', '#c98f55', '#ecc994', '#a9683a'], ink: ['#3d2114', '#7a4526'],
    frame: '#e9cfa4', frameDark: '#c79a63', accent: '#7a4526', plate: '#f0d9b0', felt: '#8a5a3a', pit: '#6e4528',
    foil: '#e6e2da', foilTint: '#fff3df', foilGain: 0.3, foilWarm: 0.2, strip: ['#ffffff', '#ffc98a'], knob: '#7a4526', button: '#d8602a', bulb: '#ffe7c0',
    wall: '#f1ebe0', wallLow: '#c9a077', floor: '#f0ece4', grout: '#cfc6b8', sky: '#fffaf0', tube: '#ffffff', lift: 1,
  },
  seal: {
    look: 'cloud', frame: '#2f8fd0', frameDark: '#1d6ca6', accent: '#1d6ca6', plate: '#dff0fb', felt: '#3f7fb0', pit: '#3a6a94',
    foil: '#e8eef4', foilTint: '#e6f5ff', foilGain: 0.36, foilWarm: 0.1, strip: ['#ffffff', '#ffd84a'], knob: '#ffd21f', button: '#e8372c', bulb: '#fff0b8',
    wall: '#eef2f3', wallLow: '#7fb6d8', floor: '#eef0ee', grout: '#c9cecd', sky: '#f4fbff', tube: '#ffffff', lift: 1,
  },
  pineapple: {
    look: 'market', rays: ['#bfe07a', '#5fae4a', '#a6d264', '#2f8a45'], ink: ['#14452a', '#1f7a3f'],
    frame: '#3f9a4d', frameDark: '#2a7438', accent: '#1f7a3f', plate: '#d9efb0', felt: '#3f7a48', pit: '#4a6a2a',
    foil: '#e4ebe2', foilTint: '#f0ffe6', foilGain: 0.3, foilWarm: 0.1, strip: ['#ffffff', '#ffe14a'], knob: '#ffd21f', button: '#e8372c', bulb: '#fff0b8',
    wall: '#eef1e8', wallLow: '#8fbf7a', floor: '#eff0ea', grout: '#c9ccc0', sky: '#fbfff4', tube: '#ffffff', lift: 1,
  },
};

// Box with rounded edges; n = 3 is one bevel, 5 is two
export function slab(w, h, d, r = 0.006, n = 3) {
  const g = new THREE.BoxGeometry(1, 1, 1, n, n, n).toNonIndexed();
  const p = g.attributes.position, nor = g.attributes.normal;
  const half = [w / 2 - r, h / 2 - r, d / 2 - r];
  const v = new THREE.Vector3();
  const inner = 0.5 / n;
  for (let i = 0; i < p.count; i++) {
    const q = [p.getX(i), p.getY(i), p.getZ(i)], s = q.map(Math.sign);
    v.set(q[0] - s[0] * inner, q[1] - s[1] * inner, q[2] - s[2] * inner).normalize();
    p.setXYZ(i, s[0] * half[0] + v.x * r, s[1] * half[1] + v.y * r, s[2] * half[2] + v.z * r);
    nor.setXYZ(i, v.x, v.y, v.z);
  }
  return g;
}

function plane(w, h, uv = [0, 0, 1, 1]) {
  const g = new THREE.PlaneGeometry(w, h);
  const a = g.attributes.uv;
  for (let i = 0; i < a.count; i++) a.setXY(i, uv[0] + a.getX(i) * (uv[2] - uv[0]), uv[1] + a.getY(i) * (uv[3] - uv[1]));
  return g;
}

// Prismatic film: small tilted facets, each throwing back its own colour as the eye moves
function foilMaterial(skin) {
  const mat = new THREE.MeshStandardMaterial({ color: skin.foil, roughness: 0.42, metalness: 0.15 });
  const u = { uGain: { value: skin.foilGain }, uWarm: { value: skin.foilWarm }, uTint: { value: new THREE.Color(skin.foilTint) } };
  mat.customProgramCacheKey = () => 'tw-foil';
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = `varying vec3 vFoil;\n${s.vertexShader}`.replace('#include <project_vertex>', `
      vec4 fp = vec4(transformed, 1.0);
      #ifdef USE_INSTANCING
        fp = instanceMatrix * fp;
      #endif
      vFoil = (modelMatrix * fp).xyz;
      #include <project_vertex>`);
    s.fragmentShader = `varying vec3 vFoil;\nuniform float uGain;\nuniform float uWarm;\nuniform vec3 uTint;\n${s.fragmentShader}`.replace('#include <color_fragment>', `
      vec2 fq = vec2(vFoil.x + vFoil.z, vFoil.y) / 0.024;
      fq = vec2(fq.x + fq.y, fq.x - fq.y);
      vec2 fi = floor(fq), ff = fract(fq) - 0.5;
      float seed = fract(sin(dot(fi, vec2(12.9898, 78.233))) * 43758.5453);
      float quad = abs(ff.x) > abs(ff.y) ? (ff.x > 0.0 ? 0.0 : 1.0) : (ff.y > 0.0 ? 2.0 : 3.0);
      vec3 toEye = normalize(cameraPosition - vFoil);
      float ang = quad * 1.571 + 0.6;
      float phase = dot(toEye.xy, vec2(cos(ang), sin(ang))) * 0.55 + sin(vFoil.x * 2.6 + vFoil.y * 1.7) * 0.45 + vFoil.y * 0.7 + seed * 0.07;
      vec3 rainbow = 0.5 + 0.5 * cos(6.28318 * (phase + vec3(0.0, 0.33, 0.67)));
      rainbow = mix(rainbow, vec3(0.95, 0.74, 0.42) * (0.55 + 0.75 * rainbow.g), uWarm);
      float blur = clamp(length(fwidth(fq)) * 1.2, 0.0, 1.0);
      float facet = 0.85 + 0.05 * quad + 0.05 * seed;
      vec3 film = mix(diffuseColor.rgb, uTint, 0.5) * mix(facet, 0.97, blur);
      diffuseColor.rgb = mix(film, film * (0.45 + rainbow * 0.95), uGain);`);
  };
  return mat;
}

function feltMaterial(color) {
  const r = rng(5);
  const grain = texture(paper(128, 128, (c) => {
    const img = c.createImageData(128, 128);
    for (let i = 0; i < img.data.length; i += 4) { const v = 222 + r() * 33; img.data[i] = img.data[i + 1] = img.data[i + 2] = v; img.data[i + 3] = 255; }
    c.putImageData(img, 0, 0);
  }));
  grain.wrapS = grain.wrapT = THREE.RepeatWrapping;
  grain.repeat.set(4, 4);
  return new THREE.MeshStandardMaterial({ color, map: grain, roughness: 1 });
}

const streaks = () => texture(paper(256, 256, (c) => {
  c.clearRect(0, 0, 256, 256);
  for (const [x, w, a] of [[40, 34, 0.5], [88, 10, 0.35], [190, 52, 0.4]]) {
    const g = c.createLinearGradient(x, 0, x + w, 0);
    g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.5, `rgba(255,255,255,${a})`); g.addColorStop(1, 'rgba(255,255,255,0)');
    c.save(); c.transform(1, 0, -0.42, 1, 60, 0); c.fillStyle = g; c.fillRect(x, 0, w, 256); c.restore();
  }
}));

export function createCabinet(machine, { pics = {}, reflections } = {}) {
  const skin = SKINS[machine.id] ?? SKINS.bao;
  const { look } = skin;
  const H = openingTop(machine);
  const { chute } = roomOf(machine);
  const TOP = H + SIGN_H;
  const own = []; // things to free with the cabinet

  const F = skin.frame, D = skin.frameDark;
  const foot = FLOOR_Y + 0.075;
  const box = { x: 0.13, w: 0.55, top: -0.118, front: FACE + 0.2, h: 0.24 };
  const boxZ = (FACE + box.front) / 2, boxD = box.front - FACE;
  const hx = (chute.minX + chute.maxX) / 2, hw = chute.maxX - chute.minX;
  const hz = (chute.minZ + chute.maxZ) / 2, hd = chute.maxZ - chute.minZ;
  const sign = { w: 2 * PX + POST, h: SIGN_H + 0.012, z: FACE + 0.02, y: H + SIGN_H / 2 + 0.002 };

  // Solid parts share materials and carry their colour per vertex. `lo` is the cheaper copy for the neighbours.
  function solids(lo) {
    const bins = { paint: [[], []], metal: [[], []], glow: [[], []] };
    const put = (bin, color, geo, pos, rot, scale) => { bins[bin][0].push(xform(geo, pos, rot, scale)); bins[bin][1].push(color); };
    const bar = (color, w, h, d, x, y, z, r = 0.008, n = 5, bin = 'paint') => put(bin, color, lo && n < 5 ? new THREE.BoxGeometry(w, h, d) : slab(w, h, d, r, lo ? 3 : n), [x, y, z]);

    // frame: four posts, rails round the glass, a skirt at the foot
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) bar(F, POST, TOP - foot, POST, sx * PX, (TOP + foot) / 2, sz * PZ, 0.014);
      for (const y of [-0.044, H + 0.02]) bar(F, 0.03, y < 0 ? 0.09 : 0.04, 2 * PZ - POST + 0.01, sx * (PX + 0.004), y, 0);
      bar(F, 0.03, 0.05, 2 * PZ - POST + 0.01, sx * (PX + 0.004), foot + 0.025, 0);
    }
    bar(F, 2 * PX - POST + 0.01, 0.09, 0.034, 0, -0.044, PZ + 0.006);
    bar(F, 2 * PX - POST + 0.01, 0.04, 0.034, 0, H + 0.02, PZ + 0.006);
    bar(F, 2 * PX - POST + 0.01, 0.05, 0.034, 0, foot + 0.025, PZ + 0.006);
    // solid back, ceiling and a lid
    put('paint', D, new THREE.BoxGeometry(2 * PX, TOP - foot, 0.012), [0, (TOP + foot) / 2, -PZ - 0.012]);
    put('paint', '#f3f1ea', new THREE.BoxGeometry(2 * halfW + 0.02, 0.012, 2 * halfD + 0.02), [0, H + 0.03, 0]);
    bar(F, 2 * PX + POST, 0.03, 2 * PZ + POST, 0, TOP - 0.01, 0, 0.012);
    // black rubber round the glass, so the opening has a crisp edge
    for (const sx of [-1, 1]) put('paint', '#1d1c1f', new THREE.BoxGeometry(0.006, H, 0.01), [sx * (halfW - 0.001), H / 2, halfD + 0.004]);
    put('paint', '#1d1c1f', new THREE.BoxGeometry(2 * halfW, 0.007, 0.01), [0, H - 0.002, halfD + 0.004]);
    // castors
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      put('metal', '#9aa0a6', new THREE.BoxGeometry(0.04, 0.03, 0.04), [sx * (PX - 0.03), foot - 0.01, sz * (PZ - 0.03)]);
      put('paint', '#242428', new THREE.CylinderGeometry(0.031, 0.031, 0.026, 10), [sx * (PX - 0.03), FLOOR_Y + 0.031, sz * (PZ - 0.03)], [0, 0, Math.PI / 2]);
    }
    // LED strips down the front posts
    for (const sx of [-1, 1]) {
      const n = 26;
      for (let i = 0; i < n; i++) put('glow', skin.strip[i % 2], new THREE.PlaneGeometry(0.011, look === 'neon' ? H / n : 0.012), [sx * PX, (H * (i + 0.5)) / n, FACE + 0.0015]);
    }
    // fluorescent tubes inside, above the opening
    for (const z of [-0.2, 0.2]) put('glow', '#ffffff', new THREE.CylinderGeometry(0.012, 0.012, 0.62, 6), [0, H + 0.012, z], [0, 0, Math.PI / 2]);

    // control box: joystick on the left, button on the right, coin slots in front
    bar(F, box.w, box.h, boxD, box.x, box.top - box.h / 2, boxZ, 0.012);
    // slanted LED housing behind it
    bar('#1b1518', 0.36, 0.094, 0.03, 0.215, -0.052, FACE + 0.013, 0.006);
    // door handle and lock
    put('metal', '#c9ced2', new THREE.CylinderGeometry(0.012, 0.012, 0.012, 10), [box.x + 0.2, box.top - 0.2, box.front + 0.004], [Math.PI / 2, 0, 0]);

    // bed frame and pit
    const edge = look === 'king' ? '#f0c04e' : look === 'neon' ? '#ffffff' : '#ffd52e';
    put('paint', edge, new THREE.BoxGeometry(0.013, 0.006, hd), [chute.maxX, 0.003, hz]);
    put('paint', edge, new THREE.BoxGeometry(hw, 0.006, 0.013), [hx, 0.003, chute.minZ]);

    // header
    put('paint', D, new THREE.BoxGeometry(sign.w - 0.01, sign.h - 0.01, 0.03), [0, sign.y, FACE + 0.002]);
    const rim = (color, t, z, bin = 'paint') => {
      bar(color, sign.w + 0.012, t, 0.03, 0, sign.y - sign.h / 2, z, 0.006, 3, bin);
      bar(color, sign.w + 0.012, t, 0.03, 0, sign.y + sign.h / 2, z, 0.006, 3, bin);
      for (const s of [-1, 1]) bar(color, t, sign.h, 0.03, s * (sign.w / 2), sign.y, z, 0.006, 3, bin);
    };
    if (look === 'market') {
      rim(skin.accent, 0.022, sign.z);
      // round crest above the sign, like a sunburst
      const crest = new THREE.CylinderGeometry(0.2, 0.2, 0.03, 28, 1, false, Math.PI / 2, Math.PI);
      put('paint', skin.accent, crest, [0, TOP - 0.02, sign.z - 0.012], [Math.PI / 2, 0, 0], [1.4, 1, 0.52]);
      put('paint', '#ffd21c', new THREE.CylinderGeometry(0.2, 0.2, 0.03, 28, 1, false, Math.PI / 2, Math.PI), [0, TOP - 0.02, sign.z - 0.006], [Math.PI / 2, 0, 0], [1.24, 1, 0.42]);
      // sun rays inside the crest
      const rays = 13, at = (i) => { const t = (Math.PI * i) / rays; return [Math.cos(t) * 0.226, TOP - 0.018 + Math.sin(t) * 0.074, sign.z + 0.0105]; };
      for (let i = 0; i < rays; i++) {
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute([0, TOP - 0.018, sign.z + 0.0105, ...at(i), ...at(i + 1)], 3));
        g.computeVertexNormals();
        put('paint', i % 2 ? '#fff3b8' : '#f4720b', g);
      }
    } else if (look === 'big') {
      rim('#ffd43a', 0.024, sign.z);
      // a pair of bear ears peeping over the sign
      for (const s of [-1, 1]) for (const [r, color, dz] of [[0.105, '#c98a4b', -0.012], [0.062, '#f3d7ac', -0.002]]) {
        put('paint', color, new THREE.CylinderGeometry(r, r, 0.03, lo ? 16 : 30), [s * sign.w * 0.36, TOP + 0.022, sign.z + dz], [Math.PI / 2, 0, 0]);
      }
    } else if (look === 'cloud') {
      rim('#ffffff', 0.024, sign.z);
      // a bank of clouds along the top of the sign
      [0.05, 0.075, 0.095, 0.07, 0.1, 0.07, 0.095, 0.075, 0.05].forEach((r, i) => {
        put('paint', '#ffffff', new THREE.CylinderGeometry(r, r, 0.03, lo ? 14 : 28), [(i - 4) * sign.w * 0.112, TOP - 0.03, sign.z - 0.012 - (i % 2) * 0.004], [Math.PI / 2, 0, 0]);
      });
    } else if (look === 'neon') {
      rim('#ff7dbd', 0.02, sign.z);
      for (const [dy, color] of [[0.02, '#ff58b0'], [0.038, '#58e6ff']]) {
        put('glow', color, new THREE.CylinderGeometry(0.0055, 0.0055, sign.w - 0.06, 6), [0, TOP + dy, FACE - 0.02], [0, 0, Math.PI / 2]);
        for (const s of [-1, 1]) put('glow', color, new THREE.CylinderGeometry(0.0055, 0.0055, 2 * PZ - 0.06, 6), [s * (PX - 0.01), TOP + dy, 0], [Math.PI / 2, 0, 0]);
      }
    } else {
      rim('#e0a83c', 0.024, sign.z, 'metal');
      // temple roof with upswept corners
      const W = sign.w / 2 + 0.07, n = 14;
      const lift = (x) => 0.075 * Math.abs(x / W) ** 3;
      const rows = [[FACE + 0.12, 0.012], [FACE + 0.02, 0.05], [0.12, 0.125], [-0.12, 0.125], [-FACE - 0.03, 0.03]];
      const pos = [], idx = [], under = [];
      rows.forEach(([z, y]) => { for (let i = 0; i <= n; i++) { const x = -W + (2 * W * i) / n; pos.push(x, TOP + y + lift(x), z); } });
      for (let j = 0; j + 1 < rows.length; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i, b = a + n + 1; idx.push(a, a + 1, b, a + 1, b + 1, b); under.push(a, b, a + 1, a + 1, b, b + 1); }
      for (const [faces, color] of [[idx, '#b5321f'], [under, '#4a1512']]) {
        const roof = new THREE.BufferGeometry();
        roof.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); roof.setIndex(faces);
        const flat = roof.toNonIndexed(); flat.computeVertexNormals(); roof.dispose();
        put('paint', color, flat);
      }
      // tile ribs with round gold ends, and a gold eave
      for (let i = 0; i <= 18; i++) {
        const x = -W + 0.02 + ((2 * W - 0.04) * i) / 18, y = TOP + 0.033 + lift(x);
        put('paint', '#d5492c', new THREE.CylinderGeometry(0.011, 0.011, 0.128, 5, 1, true), [x, y + 0.004, FACE + 0.068], [Math.PI / 2 + 0.37, 0, 0]);
        put('metal', '#efbf55', new THREE.CylinderGeometry(0.014, 0.014, 0.008, lo ? 5 : 8), [x, TOP + 0.014 + lift(x), FACE + 0.128], [Math.PI / 2, 0, 0]);
      }
      for (let i = 0; i < n; i++) {
        const x0 = -W + (2 * W * i) / n, x1 = x0 + (2 * W) / n, dy = lift(x1) - lift(x0);
        put('metal', '#dda43a', new THREE.BoxGeometry(Math.hypot(x1 - x0, dy) + 0.003, 0.014, 0.012), [(x0 + x1) / 2, TOP - 0.002 + (lift(x0) + lift(x1)) / 2, FACE + 0.118], [0, 0, Math.atan2(dy, x1 - x0)]);
      }
      for (const s of [-1, 1]) put('metal', '#efbf55', new THREE.TorusGeometry(0.022, 0.007, lo ? 3 : 5, lo ? 7 : 12, 4.4), [s * (W - 0.002), TOP + 0.1, FACE + 0.118], [0, s < 0 ? Math.PI : 0, 0]);
      // gold studs down the red posts
      for (const sx of [-1, 1]) for (let i = 0; i < 6; i++) put('metal', '#efbf55', new THREE.SphereGeometry(0.011, lo ? 5 : 8, lo ? 2 : 4, 0, Math.PI * 2, 0, Math.PI / 2), [sx * PX, -0.2 - i * 0.1, FACE], [Math.PI / 2, 0, 0]);
    }
    return bins;
  }

  // --- materials -------------------------------------------------------------
  const keep = (x) => { own.push(x); return x; };
  const tex = (canvas) => keep(texture(canvas));
  const paint = keep(new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.42, clearcoat: 0.5, clearcoatRoughness: 0.18 }));
  const metal = keep(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.28, metalness: 0.92 }));
  const glow = keep(new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }));
  const signMat = keep(new THREE.MeshBasicMaterial({ map: tex(signArt[look](machine, pics, skin)), toneMapped: false }));
  const frontMat = keep(new THREE.MeshStandardMaterial({ map: tex(bodyArt(machine, skin, pics, false)), roughness: 0.38 }));
  const sideMat = keep(new THREE.MeshStandardMaterial({ map: tex(bodyArt(machine, skin, pics, true)), roughness: 0.38 }));
  const foil = keep(foilMaterial(skin));
  const felt = keep(feltMaterial(skin.felt));
  own.push(felt.map);
  const glass = keep(new THREE.MeshBasicMaterial({ map: tex(streaks().image), transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));

  const bodyTop = -0.08, bodyLow = foot + 0.05;
  const bodyH = bodyTop - bodyLow, bodyY = (bodyTop + bodyLow) / 2;
  const list = [];
  const full = solids(false), light = solids(true);
  const shell = (mat, geos, opts = {}) => list.push({ mat, geo: geos.length === 1 && !geos[0].index ? geos[0] : merge(geos), ...opts });
  for (const [name, mat] of [['paint', paint], ['metal', metal], ['glow', glow]]) list.push({ mat, geo: merge(...full[name]), far: merge(...light[name]) });
  shell(signMat, [
    xform(plane(sign.w - 0.018, sign.h - 0.02), [0, sign.y, sign.z + 0.004]),
    ...[-1, 1].map((s) => xform(plane(2 * PZ - POST, 0.206, [0.02, 0.02, 0.98, 0.98]), [s * (PX + POST / 2 - 0.012), H + 0.143, 0], [0, (s * Math.PI) / 2, 0])),
  ]);
  shell(frontMat, [
    xform(plane(2 * PX - POST, bodyH), [0, bodyY, PZ + 0.008]),
    // the same print, cropped, covers the top of the control box
    xform(plane(box.w - 0.03, boxD - 0.024, [0.0, 0.62, 1, 0.98]), [box.x, box.top + 0.0015, boxZ + 0.002], [-Math.PI / 2, 0, 0]),
  ]);
  shell(sideMat, [-1, 1].map((s) => xform(plane(2 * PZ - POST, bodyH), [s * (PX + 0.012), bodyY, 0], [0, (s * Math.PI) / 2, 0])));
  // film on the back wall and on the left one, which is also a calm backdrop for the side view
  shell(foil, [
    xform(plane(2 * halfW + 0.03, H + 0.03), [0, H / 2, -halfD - 0.003]),
    xform(plane(2 * halfD + 0.02, H + 0.03), [-halfW - 0.002, H / 2, 0], [0, Math.PI / 2, 0]),
  ], { receive: true });
  const bed = [
    [chute.maxX, halfW + 0.02, -halfD - 0.01, halfD + 0.03],
    [-halfW - 0.02, chute.maxX, -halfD - 0.01, chute.minZ],
  ].map(([x0, x1, z0, z1]) => xform(plane(x1 - x0, z1 - z0, [x0, -z1, x1, -z0]), [(x0 + x1) / 2, 0, (z0 + z1) / 2], [-Math.PI / 2, 0, 0]));
  if (machine.step) {
    const { h, z } = machine.step, w = 2 * halfW + 0.04, z0 = -halfD - 0.01;
    bed.push(xform(plane(w, z - z0, [-w / 2, -z, w / 2, -z0]), [0, h, (z + z0) / 2], [-Math.PI / 2, 0, 0]), xform(plane(w, h, [-w / 2, -z - h, w / 2, -z]), [0, h / 2, z]));
  }
  shell(felt, bed, { receive: true });
  shell(glass, [
    xform(plane(2 * halfW, H), [0, H / 2, halfD + 0.003]),
    xform(plane(2 * halfD, H), [halfW + 0.003, H / 2, 0], [0, Math.PI / 2, 0]),
  ], { order: 6 });

  // the pit fades into the dark
  const pitGeo = (() => {
    const a = chute.minX - 0.02, b = chute.maxX, c = chute.minZ, d = chute.maxZ + 0.03;
    const corners = [[a, d], [b, d], [b, c], [a, c]];
    const pos = [], col = [], idx = [];
    const light = new THREE.Color(skin.pit), dark = new THREE.Color('#0d0707');
    const levels = [[0, light], [-0.05, light.clone().lerp(dark, 0.5)], [-0.14, light.clone().lerp(dark, 0.9)], [-0.32, dark]];
    corners.forEach(([x, z], i) => {
      const [x2, z2] = corners[(i + 1) % 4];
      for (let j = 0; j + 1 < levels.length; j++) {
        const k = pos.length / 3, [y, tone] = levels[j], [y2, tone2] = levels[j + 1];
        pos.push(x, y, z, x2, y, z2, x2, y2, z2, x, y2, z);
        for (const q of [tone, tone, tone2, tone2]) col.push(q.r, q.g, q.b);
        idx.push(k, k + 1, k + 2, k, k + 2, k + 3);
      }
    });
    const k = pos.length / 3;
    corners.forEach(([x, z]) => { pos.push(x, -0.32, z); col.push(dark.r, dark.g, dark.b); });
    idx.push(k, k + 1, k + 2, k, k + 2, k + 3);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx); g.computeVertexNormals();
    return g;
  })();
  list.push({ mat: keep(new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide })), geo: pitGeo });

  // --- parts only the machine being played has ---------------------------------
  const extras = new THREE.Group();
  const mesh = (geo, mat, order = 0) => { const m = new THREE.Mesh(geo, mat); m.renderOrder = order; own.push(geo); extras.add(m); return m; };


  // clear walls round the chute, bright along the cut edges like real acrylic
  const wallH = machine.wall, t = chute.wall;
  const panes = merge([
    xform(new THREE.BoxGeometry(t, wallH - 0.002, hd), [chute.maxX, wallH / 2 + 0.002, hz]),
    xform(new THREE.BoxGeometry(hw, wallH - 0.002, t), [hx, wallH / 2 + 0.002, chute.minZ]),
  ]);
  mesh(panes, keep(new THREE.MeshStandardMaterial({ color: '#dff4fb', transparent: true, opacity: 0.2, roughness: 0.06, depthWrite: false })), 4);
  const edges = merge([
    xform(new THREE.BoxGeometry(t + 0.001, 0.005, hd), [chute.maxX, wallH, hz]),
    xform(new THREE.BoxGeometry(hw, 0.005, t + 0.001), [hx, wallH, chute.minZ]),
    xform(new THREE.BoxGeometry(t + 0.001, wallH, 0.004), [chute.maxX, wallH / 2, chute.maxZ - 0.002]),
    xform(new THREE.BoxGeometry(t + 0.001, wallH, t + 0.001), [chute.maxX, wallH / 2, chute.minZ]),
  ]);
  mesh(edges, keep(new THREE.MeshBasicMaterial({ color: '#e9fcff', transparent: true, opacity: 0.86, toneMapped: false })), 5);

  // stickers: guaranteed price on the back wall, coin plate, prize door
  const prints = keep(new THREE.MeshStandardMaterial({ roughness: 0.5, map: tex(paper(512, 512, (c) => {
    c.drawImage(noticeArt(machine, skin), 0, 0, 256, 192);
    c.drawImage(coinArt(skin), 0, 200, 256, 128);
    c.drawImage(exitArt(skin), 256, 0, 256, 192);
  })) }));
  const at = (x, y, w, h) => [x / 512, 1 - (y + h) / 512, (x + w) / 512, 1 - y / 512];
  list.push({ mat: prints, geo: merge([
    xform(plane(0.15, 0.1125, at(0, 0, 256, 192)), [0.28, H - 0.2, -halfD + 0.002]),
    xform(plane(0.2, 0.1, at(0, 200, 256, 128)), [box.x, box.top - 0.13, box.front + 0.001]),
    xform(plane(0.21, 0.17, at(256, 0, 256, 192)), [-0.275, -0.32, PZ + 0.012]),
  ]) });

  // joystick
  const stick = new THREE.Group();
  stick.position.set(-0.045, box.top + 0.006, boxZ + 0.012);
  const stickGeo = (list2) => { const g = merge(list2.map((q) => q[0]), list2.map((q) => q[1])); own.push(g); return g; };
  const base = new THREE.Mesh(stickGeo([
    [xform(new THREE.CylinderGeometry(0.036, 0.04, 0.007, 24), [0, 0.003, 0]), '#22252b'],
    [xform(new THREE.SphereGeometry(0.022, 16, 6, 0, Math.PI * 2, 0, Math.PI / 2), [0, 0.006, 0], [0, 0, 0], [1, 0.7, 1]), '#2f3440'],
  ]), paint);
  base.position.copy(stick.position);
  extras.add(base);
  const lever = new THREE.Mesh(stickGeo([
    [xform(new THREE.CylinderGeometry(0.0055, 0.0055, 0.08, 10), [0, 0.045, 0]), '#d6dade'],
    [xform(new THREE.SphereGeometry(0.021, 20, 14), [0, 0.092, 0]), skin.knob],
  ]), paint);
  stick.add(lever);
  extras.add(stick);

  // drop button in a chrome ring
  const button = new THREE.Group();
  button.position.set(0.3, box.top + 0.004, boxZ + 0.012);
  const ring = new THREE.Mesh(stickGeo([[xform(new THREE.CylinderGeometry(0.039, 0.043, 0.012, 28), [0, 0.004, 0]), '#d9dde0'], [xform(new THREE.CylinderGeometry(0.031, 0.031, 0.003, 24), [0, 0.0095, 0]), '#33363c']]), paint);
  ring.position.copy(button.position);
  extras.add(ring);
  const capMat = keep(new THREE.MeshStandardMaterial({ color: skin.button, roughness: 0.25, emissive: skin.button, emissiveIntensity: 0.35 }));
  const capGeo = xform(new THREE.SphereGeometry(0.03, 24, 8, 0, Math.PI * 2, 0, Math.PI / 2), [0, 0.008, 0], [0, 0, 0], [1, 0.52, 1]);
  own.push(capGeo);
  button.add(new THREE.Mesh(capGeo, capMat));
  extras.add(button);

  // LED counter
  const ledCanvas = paper(512, 118, () => {});
  const ledCtx = ledCanvas.getContext('2d');
  const ledTex = tex(ledCanvas);
  const ledMat = keep(new THREE.MeshBasicMaterial({ map: ledTex, toneMapped: false }));
  mesh(plane(0.344, 0.0793), ledMat).position.set(0.215, -0.052, FACE + 0.0292);
  let ledKey = '';
  function setSpent(spent, ceiling) {
    const key = `${spent}|${ceiling}`;
    if (key === ledKey) return;
    ledKey = key;
    drawLed(ledCtx, 512, 118, spent, ceiling, spent >= ceiling);
    ledTex.needsUpdate = true;
  }
  setSpent(0, machine.ceiling);

  // marquee bulbs round the sign
  const spots = [];
  const nx = look === 'king' ? 0 : 15;
  for (let i = 0; i < nx; i++) spots.push([-sign.w / 2 + 0.02 + ((sign.w - 0.04) * i) / (nx - 1), sign.y + sign.h / 2]);
  for (let i = 1; i < 5 && nx; i++) spots.push([sign.w / 2, sign.y + sign.h / 2 - (sign.h * i) / 5]);
  for (let i = nx - 1; i >= 0; i--) spots.push([-sign.w / 2 + 0.02 + ((sign.w - 0.04) * i) / (nx - 1), sign.y - sign.h / 2]);
  for (let i = 4; i >= 1 && nx; i--) spots.push([-sign.w / 2, sign.y + sign.h / 2 - (sign.h * i) / 5]);
  if (!nx) for (let i = 0; i < 12; i++) spots.push([-sign.w / 2 + 0.04 + ((sign.w - 0.08) * i) / 11, sign.y - sign.h / 2]);
  const bulbGeo = new THREE.SphereGeometry(0.0085, 8, 6);
  own.push(bulbGeo);
  const bulbs = new THREE.InstancedMesh(bulbGeo, keep(new THREE.MeshBasicMaterial({ toneMapped: false })), spots.length);
  const m4 = new THREE.Matrix4();
  spots.forEach(([x, y], i) => bulbs.setMatrixAt(i, m4.makeTranslation(x, y, sign.z + 0.016)));
  extras.add(bulbs);
  own.push(bulbs);
  const lit = new THREE.Color(skin.bulb), dim = new THREE.Color(skin.bulb).multiplyScalar(0.42), white = new THREE.Color('#ffffff');
  let chase = -1, chaseKey = '';
  function update(time, party) {
    // slow blink when idle, a running chase when something was won
    const speed = party > 0 ? 14 : 1.4;
    chase = Math.floor(time * speed);
    const key = `${chase}|${party > 0}`;
    if (key === chaseKey) return;
    chaseKey = key;
    for (let i = 0; i < spots.length; i++) bulbs.setColorAt(i, party > 0 ? ((i + chase) % 4 < 2 ? white : dim) : (i + chase) % 3 ? lit : dim);
    bulbs.instanceColor.needsUpdate = true;
    glow.color.setScalar(party > 0 && chase % 2 ? 0.62 : 1);
  }
  update(0, 0);

  const group = new THREE.Group();
  for (const { mat, geo, order = 0, receive } of list) {
    const m = new THREE.Mesh(geo, mat);
    m.renderOrder = order;
    m.receiveShadow = !!receive;
    group.add(m);
  }
  group.add(extras);

  return {
    group, skin, height: H, top: TOP, shell: list, update, setSpent,
    setStick(x, z) { lever.rotation.set(z * 0.42, 0, -x * 0.42); },
    setPressed(on) { button.position.y = box.top + (on ? -0.004 : 0.004); capMat.emissiveIntensity = on ? 0.9 : 0.35; },
    dispose() { for (const { geo, far } of list) { geo.dispose(); far?.dispose(); } for (const x of own) x.dispose(); },
  };
}
