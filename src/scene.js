import * as THREE from 'three';
import { CABINET, CAMERA_VIEWS, STATES } from './config.js';
import { CLAW_GEOM } from './physics.js';

// Procedural high-DPI canvas texture helpers

// Soft fuzzy plush fleece bump + subtle mottled color grain (makes plushies look fuzzy & tactile, NOT smooth plastic!)
let cachedFleeceBump = null;
function getFleeceBumpTexture() {
  if (cachedFleeceBump) return cachedFleeceBump;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 256, 256);
  // Deterministic soft fleece fiber mottling
  let seed = 1337;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < 6500; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    const v = Math.floor(96 + rand() * 88);
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(x, y, 2.2, 2.2);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  cachedFleeceBump = tex;
  return tex;
}

function makeFleeceColorTexture(baseHex) {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 128, 128);
  let seed = baseHex.split('').reduce((a, ch) => a * 31 + ch.charCodeAt(0), 7);
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < 2400; i++) {
    const x = rand() * 128;
    const y = rand() * 128;
    const light = rand() > 0.5;
    ctx.fillStyle = light ? 'rgba(255,255,255,0.065)' : 'rgba(20,12,8,0.065)';
    ctx.fillRect(x, y, 2, 2);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeClawFaceplateTexture() {
  // Authentic SEGA UFO Catcher front smoked-window nameplate on the chunky white claw head
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 160;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, 160);
  g.addColorStop(0, '#334155');
  g.addColorStop(0.5, '#1e293b');
  g.addColorStop(1, '#0f172a');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 160);

  // Subtle metallic bevel
  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 8;
  ctx.strokeRect(6, 6, 244, 148);

  // Crisp Japanese arcade UFO CATCHER head logo
  ctx.fillStyle = '#e2e8f0';
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('UFO CATCHER', 128, 54);
  ctx.fillStyle = '#38bdf8';
  ctx.font = '900 34px system-ui, sans-serif';
  ctx.fillText('TRIPLE DX', 128, 102);
  ctx.fillStyle = '#f472b6';
  ctx.fillRect(46, 118, 164, 6);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeFrontGlassStickersTexture() {
  // Authentic Tokyo arcade stickers along the bottom edge of the front glass (like ref.jpg!)
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 1024, 256);

  // Left-center blue/white arcade info card ("1 PLAY ¥100 / UFO CATCHER")
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.fillRect(280, 142, 180, 88);
  ctx.fillStyle = '#0284c7';
  ctx.fillRect(280, 142, 180, 28);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 17px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('¥100 / 1 PLAY', 370, 162);
  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 16px system-ui, sans-serif';
  ctx.fillText('UFO CATCHER', 370, 194);
  ctx.fillStyle = '#64748b';
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.fillText('景品獲得ゲーム', 370, 218);

  // Authentic pink-red Japanese limit tag ("おひとり様 1個まで" like in ref.jpg!)
  ctx.save();
  ctx.translate(540, 180);
  ctx.rotate(-0.07);
  ctx.fillStyle = '#fff1f2';
  ctx.fillRect(-46, -54, 92, 108);
  ctx.strokeStyle = '#e11d48';
  ctx.lineWidth = 5;
  ctx.strokeRect(-46, -54, 92, 108);
  ctx.fillStyle = '#e11d48';
  ctx.fillRect(-46, -54, 92, 26);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.fillText('おひとり様', 0, -37);
  ctx.fillStyle = '#be123c';
  ctx.font = '900 26px system-ui, sans-serif';
  ctx.fillText('1個まで', 0, 8);
  ctx.fillStyle = '#475569';
  ctx.font = 'bold 11px system-ui, sans-serif';
  ctx.fillText('THANK YOU!', 0, 36);
  ctx.restore();

  // Right-side arcade promo badge
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.fillRect(670, 146, 170, 82);
  ctx.fillStyle = '#ec4899';
  ctx.fillRect(670, 146, 170, 26);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.fillText('★ BIG PLUSH ★', 755, 165);
  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.fillText('ボタン①②で操作', 755, 196);
  ctx.fillStyle = '#64748b';
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.fillText('TOKYO ARCADE', 755, 217);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeArcadeBackdropTexture() {
  // Warm Tokyo Game Center blurred neon bokeh background (replaces flat dark CGI void!)
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, 512);
  g.addColorStop(0, '#1e1b4b');
  g.addColorStop(0.45, '#17153b');
  g.addColorStop(1, '#0b0e1c');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 512);

  // Soft warm Tokyo arcade bokeh lights
  const bokehs = [
    [60, 110, 55, 'rgba(244, 114, 182, 0.25)'],
    [180, 80, 70, 'rgba(56, 189, 248, 0.20)'],
    [340, 120, 62, 'rgba(250, 204, 21, 0.18)'],
    [450, 95, 58, 'rgba(236, 72, 153, 0.24)'],
    [95, 260, 48, 'rgba(251, 146, 60, 0.16)'],
    [410, 250, 52, 'rgba(34, 211, 238, 0.18)'],
    [250, 200, 90, 'rgba(168, 85, 247, 0.14)'],
  ];
  for (const [x, y, r, col] of bokehs) {
    const rg = ctx.createRadialGradient(x, y, 2, x, y, r);
    rg.addColorStop(0, col);
    rg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeMarqueeTexture() {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 256;
  const ctx = c.getContext('2d');

  // Authentic Tokyo UFO Catcher Triple Twin style crisp transparent/bright backlit header!
  const bg = ctx.createLinearGradient(0, 0, 1024, 0);
  bg.addColorStop(0, '#ec4899');
  bg.addColorStop(0.5, '#f43f5e');
  bg.addColorStop(1, '#0ea5e9');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 1024, 256);

  // Bright backlit white gloss panel center
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.fillRect(28, 22, 968, 212);

  // Diagonal vibrant yellow/cyan Sega-style color slash on right
  ctx.fillStyle = '#06b6d4';
  ctx.beginPath();
  ctx.moveTo(680, 22);
  ctx.lineTo(996, 22);
  ctx.lineTo(996, 234);
  ctx.lineTo(630, 234);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#facc15';
  ctx.beginPath();
  ctx.moveTo(810, 22);
  ctx.lineTo(996, 22);
  ctx.lineTo(996, 234);
  ctx.lineTo(770, 234);
  ctx.closePath();
  ctx.fill();

  // Crisp red-pink "UFO CATCHER" top label (exact ref.jpg typography vibe!)
  ctx.fillStyle = '#e11d48';
  ctx.font = '900 40px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('UFO CATCHER', 475, 68);

  // Big outlined "TRIPLE DX" / "TOKYO PLUSH" display lettering
  ctx.lineWidth = 8;
  ctx.strokeStyle = '#db2777';
  ctx.font = '900 92px system-ui, -apple-system, sans-serif';
  ctx.strokeText('TRIPLE', 395, 152);
  ctx.fillStyle = '#ffffff';
  ctx.fillText('TRIPLE', 395, 152);

  ctx.fillStyle = '#ffffff';
  ctx.font = '900 88px system-ui, -apple-system, sans-serif';
  ctx.fillText('DX', 775, 148);

  // Subtle Japanese katakana subtitle
  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.fillText('ユーフォーキャッチャー  •  ¥100 / 1 PLAY', 420, 212);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makePlayfieldFloorTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');

  // Authentic Namco Clena high-contrast pastel checker/stripe mat for unmistakable Z-depth perspective!
  const tile = 64;
  for (let y = 0; y < 512; y += tile) {
    for (let x = 0; x < 512; x += tile) {
      const even = ((x / tile) + (y / tile)) % 2 === 0;
      ctx.fillStyle = even ? '#e2e8f0' : '#cbd5e1';
      ctx.fillRect(x, y, tile, tile);
    }
  }

  // Crisp perspective guide lines & subtle anti-slip dots
  ctx.strokeStyle = 'rgba(100, 116, 139, 0.35)';
  ctx.lineWidth = 2;
  for (let i = 0; i <= 512; i += tile) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 512);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(512, i);
    ctx.stroke();
  }

  ctx.fillStyle = 'rgba(71, 85, 105, 0.32)';
  for (let x = 32; x < 512; x += tile) {
    for (let y = 32; y < 512; y += tile) {
      ctx.beginPath();
      ctx.arc(x, y, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2.5, 2.0);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeMoundStageTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');

  // Authentic Namco pastel pink & cream striped plushie pillow-stage fabric
  ctx.fillStyle = '#fbcfe8';
  ctx.fillRect(0, 0, 512, 512);

  ctx.fillStyle = '#fdf2f8';
  for (let x = 0; x < 512; x += 64) {
    ctx.fillRect(x, 0, 32, 512);
  }

  // Subtle quilted diamond stitching lines for real depth & tactile plushie mat look
  ctx.strokeStyle = 'rgba(219, 39, 119, 0.16)';
  ctx.lineWidth = 2;
  for (let i = -512; i < 1024; i += 48) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 512, 512);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(i + 512, 0);
    ctx.lineTo(i, 512);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeGlassReflectionTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 512, 512);

  // Subtle diagonal arcade glass specular streaks (gives real 3D glass plane depth!)
  const drawStreak = (x0, w, alpha) => {
    const g = ctx.createLinearGradient(x0, 0, x0 + w, 0);
    g.addColorStop(0, 'rgba(255,255,255,0)');
    g.addColorStop(0.5, `rgba(224,242,254,${alpha})`);
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(x0, 0);
    ctx.lineTo(x0 + w, 0);
    ctx.lineTo(x0 + w - 180, 512);
    ctx.lineTo(x0 - 180, 512);
    ctx.closePath();
    ctx.fill();
  };
  drawStreak(110, 58, 0.16);
  drawStreak(205, 24, 0.11);
  drawStreak(430, 44, 0.10);

  // Faint cyan glass edge tint around perimeter
  ctx.strokeStyle = 'rgba(186, 230, 253, 0.22)';
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, 502, 502);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeBackPanelTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');

  // Richer soft-lit Japanese arcade backdrop with subtle depth shading (darker than bright floor!)
  const g = ctx.createLinearGradient(0, 0, 0, 512);
  g.addColorStop(0, '#c7d2fe');
  g.addColorStop(0.45, '#e0e7ff');
  g.addColorStop(0.85, '#dbeafe');
  g.addColorStop(1, '#94a3b8'); // grounded ambient-occlusion shadow along the floor seam!
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 512);

  // Decorative pastel Namco arcade circles
  ctx.fillStyle = 'rgba(236, 72, 153, 0.13)';
  ctx.beginPath();
  ctx.arc(120, 150, 95, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(6, 182, 212, 0.14)';
  ctx.beginPath();
  ctx.arc(390, 220, 115, 0, Math.PI * 2);
  ctx.fill();

  // Horizontal height alignment bands
  ctx.strokeStyle = 'rgba(100, 116, 139, 0.24)';
  ctx.lineWidth = 2;
  for (let y = 64; y < 512; y += 64) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(512, y);
    ctx.stroke();
  }

  // Soft interior corner ambient occlusion vignette (makes the 3D box depth pop!)
  const leftAO = ctx.createLinearGradient(0, 0, 72, 0);
  leftAO.addColorStop(0, 'rgba(15, 23, 42, 0.32)');
  leftAO.addColorStop(1, 'rgba(15, 23, 42, 0)');
  ctx.fillStyle = leftAO;
  ctx.fillRect(0, 0, 72, 512);

  const rightAO = ctx.createLinearGradient(512, 0, 440, 0);
  rightAO.addColorStop(0, 'rgba(15, 23, 42, 0.32)');
  rightAO.addColorStop(1, 'rgba(15, 23, 42, 0)');
  ctx.fillStyle = rightAO;
  ctx.fillRect(440, 0, 72, 512);

  const topAO = ctx.createLinearGradient(0, 0, 0, 58);
  topAO.addColorStop(0, 'rgba(15, 23, 42, 0.28)');
  topAO.addColorStop(1, 'rgba(15, 23, 42, 0)');
  ctx.fillStyle = topAO;
  ctx.fillRect(0, 0, 512, 58);

  // Subtle watermark
  ctx.fillStyle = 'rgba(219, 39, 119, 0.18)';
  ctx.font = '900 42px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('★ NAMCO STYLE ★', 256, 116);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeFigureBoxTexture(spec) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');

  // Vibrant anime figure box gradient
  const g = ctx.createLinearGradient(0, 0, 256, 256);
  g.addColorStop(0, spec.color);
  g.addColorStop(1, spec.accent);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);

  // White packaging window frame
  ctx.fillStyle = 'rgba(255,255,255,0.94)';
  ctx.fillRect(16, 16, 224, 154);

  // Distinct stylized anime character emblem per figure box
  ctx.save();
  ctx.translate(128, 92);
  if (spec.id === 'box-mecha') {
    // Stylized Mecha Robo head with V-fin antenna & glowing cyan visor
    ctx.fillStyle = '#1e3a8a';
    ctx.fillRect(-38, -32, 76, 62);
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(-28, -10, 56, 18);
    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    ctx.moveTo(0, -30);
    ctx.lineTo(-42, -52);
    ctx.lineTo(-30, -34);
    ctx.lineTo(0, -18);
    ctx.lineTo(30, -34);
    ctx.lineTo(42, -52);
    ctx.closePath();
    ctx.fill();
  } else if (spec.id === 'box-sakura') {
    // Stylized Sakura Idol ribbon & starlight blossom
    ctx.fillStyle = '#fbcfe8';
    ctx.beginPath();
    ctx.arc(0, 0, 48, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ec4899';
    for (let i = 0; i < 5; i++) {
      const a = (i * Math.PI * 2) / 5 - Math.PI / 2;
      ctx.beginPath();
      ctx.ellipse(Math.cos(a) * 22, Math.sin(a) * 22, 16, 10, a, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.arc(0, 0, 12, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // Stylized Cyber Kitsune fox mask with neon pink markings
    ctx.fillStyle = '#312e81';
    ctx.beginPath();
    ctx.moveTo(-40, -12);
    ctx.lineTo(-34, -52);
    ctx.lineTo(-8, -22);
    ctx.lineTo(8, -22);
    ctx.lineTo(34, -52);
    ctx.lineTo(40, -12);
    ctx.lineTo(0, 44);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#f472b6';
    ctx.beginPath();
    ctx.moveTo(-26, -6);
    ctx.lineTo(-8, 2);
    ctx.lineTo(-22, 8);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(26, -6);
    ctx.lineTo(8, 2);
    ctx.lineTo(22, 8);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // Crisp border
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 6;
  ctx.strokeRect(10, 10, 236, 236);

  // Prize title strip at bottom
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(16, 178, 224, 62);
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.fillText(spec.name.toUpperCase(), 128, 200);
  ctx.fillStyle = '#fde047';
  ctx.font = 'bold 16px system-ui, sans-serif';
  ctx.fillText(spec.jpName || 'FIGURE', 128, 224);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeStudioEnvTexture(renderer) {
  // Lightweight procedural studio softbox equirectangular env map for gleaming gold & chrome!
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d');

  const g = ctx.createLinearGradient(0, 0, 0, 128);
  g.addColorStop(0, '#ffffff');
  g.addColorStop(0.28, '#e0f2fe');
  g.addColorStop(0.52, '#334155');
  g.addColorStop(0.75, '#1e293b');
  g.addColorStop(1, '#0f172a');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 128);

  // Bright overhead white LED softboxes + pink/cyan arcade neon accents
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(24, 8, 92, 24);
  ctx.fillRect(140, 8, 92, 24);
  ctx.fillStyle = '#ff5db1';
  ctx.fillRect(10, 44, 34, 24);
  ctx.fillStyle = '#38e8ff';
  ctx.fillRect(212, 44, 34, 24);
  ctx.fillStyle = '#fef08a';
  ctx.fillRect(104, 34, 48, 16);

  const eqTex = new THREE.CanvasTexture(c);
  eqTex.mapping = THREE.EquirectangularReflectionMapping;
  eqTex.colorSpace = THREE.SRGBColorSpace;

  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const envRT = pmrem.fromEquirectangular(eqTex);
  eqTex.dispose();
  pmrem.dispose();
  return envRT.texture;
}

export function buildPrizeMesh(spec) {
  const root = new THREE.Group();

  if (spec.type === 'box') {
    const [w, h, d] = spec.dims;
    const [ox, oy, oz] = spec.comOffset || [0.05, -0.02, 0];
    const tex = makeFigureBoxTexture(spec);
    const mat = new THREE.MeshStandardMaterial({
      map: tex,
      roughness: 0.32,
      metalness: 0.08,
    });
    const boxMesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    // Match the exact shape offset used in physics.js so visuals align 1:1 with the collider!
    boxMesh.position.set(-ox, -oy, -oz);
    boxMesh.castShadow = true;
    boxMesh.receiveShadow = true;
    root.add(boxMesh);
  } else if (spec.type === 'plushie') {
    // Authentic Tokyo Arcade Fuzzy Fleece BIG Plushies — 5 distinct 3D shapes matching physics 1:1!
    const r = spec.radius || 0.17;
    const variant = spec.shapeVariant || 'seated-arms';
    const fleeceBump = getFleeceBumpTexture();
    const bodyMat = new THREE.MeshStandardMaterial({
      map: makeFleeceColorTexture(spec.color),
      bumpMap: fleeceBump,
      bumpScale: 0.018,
      roughness: 0.96,
      metalness: 0.0,
    });
    const accentMat = new THREE.MeshStandardMaterial({
      map: makeFleeceColorTexture(spec.accent),
      bumpMap: fleeceBump,
      bumpScale: 0.016,
      roughness: 0.96,
      metalness: 0.0,
    });
    const innerEarMat = new THREE.MeshStandardMaterial({ color: '#4a2e20', roughness: 0.92 });
    const innerPinkMat = new THREE.MeshStandardMaterial({ color: '#f9a8d4', roughness: 0.92 });
    const eyeMat = new THREE.MeshStandardMaterial({ color: '#140c08', roughness: 0.25, metalness: 0.05 });
    const glintMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });
    const blushMat = new THREE.MeshStandardMaterial({ color: '#f472b6', roughness: 0.92 });
    const pawPadMat = new THREE.MeshStandardMaterial({ color: '#d6a27a', roughness: 0.94 });
    const beakMat = new THREE.MeshStandardMaterial({ color: '#f59e0b', roughness: 0.72 });
    const bowtieMat = new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.75 });

    const addArcadeTag = (x, y, z) => {
      const tagMesh = new THREE.Mesh(
        new THREE.BoxGeometry(0.068, 0.092, 0.008),
        new THREE.MeshStandardMaterial({ color: '#fffdf7', roughness: 0.45 })
      );
      tagMesh.position.set(x, y, z);
      tagMesh.rotation.z = -0.32;
      tagMesh.rotation.y = 0.25;
      root.add(tagMesh);
      const tagStripe = new THREE.Mesh(
        new THREE.BoxGeometry(0.058, 0.020, 0.01),
        new THREE.MeshBasicMaterial({ color: '#dc2626' })
      );
      tagStripe.position.set(x, y + 0.028, z);
      tagStripe.rotation.z = -0.32;
      tagStripe.rotation.y = 0.25;
      root.add(tagStripe);
    };

    if (variant === 'pillow') {
      // 1) LONG HORIZONTAL LOUNGING SHIBA BOLSTER PILLOW (matches 3 spine spheres + +X raised head 1:1!)
      const bolster = new THREE.Mesh(new THREE.CapsuleGeometry(r * 0.98, r * 2.25, 12, 20), bodyMat);
      bolster.rotation.z = Math.PI / 2;
      bolster.scale.set(0.95, 1.0, 1.04);
      bolster.castShadow = true;
      bolster.receiveShadow = true;
      root.add(bolster);

      // Cream underbelly strip
      const underBelly = new THREE.Mesh(new THREE.CapsuleGeometry(r * 0.72, r * 1.9, 8, 14), accentMat);
      underBelly.rotation.z = Math.PI / 2;
      underBelly.position.set(0, -r * 0.34, 0);
      root.add(underBelly);

      // Four cute lounging stubby paws tucked at corners
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          const paw = new THREE.Mesh(new THREE.SphereGeometry(r * 0.30, 10, 8), accentMat);
          paw.scale.set(1.25, 0.65, 0.85);
          paw.position.set(sx * r * 1.15, -r * 0.66, sz * r * 0.76);
          paw.castShadow = true;
          root.add(paw);
        }
      }

      // Curled fluffy Shiba tail at the -X back end
      const tail = new THREE.Mesh(new THREE.TorusGeometry(r * 0.34, r * 0.16, 10, 16, Math.PI * 1.45), accentMat);
      tail.position.set(-r * 1.95, r * 0.38, 0);
      tail.rotation.y = Math.PI / 2;
      tail.rotation.x = 0.4;
      tail.castShadow = true;
      root.add(tail);

      // Slightly raised Shiba head at +X front end (matches head collider at (+1.65r, +0.55r, 0)!)
      const headR = r * 0.88;
      const head = new THREE.Mesh(new THREE.SphereGeometry(headR, 20, 16), bodyMat);
      head.position.set(r * 1.65, r * 0.55, 0);
      head.scale.set(1.06, 0.94, 1.04);
      head.castShadow = true;
      root.add(head);

      // Cream cheeks & snout facing +X
      const snout = new THREE.Mesh(new THREE.SphereGeometry(headR * 0.48, 14, 10), accentMat);
      snout.scale.set(0.95, 0.78, 1.15);
      snout.position.set(r * 1.65 + headR * 0.72, r * 0.42, 0);
      root.add(snout);

      const nose = new THREE.Mesh(new THREE.SphereGeometry(headR * 0.12, 10, 8), eyeMat);
      nose.position.set(r * 1.65 + headR * 1.12, r * 0.48, 0);
      root.add(nose);

      for (const sz of [-1, 1]) {
        const eye = new THREE.Mesh(new THREE.SphereGeometry(headR * 0.15, 10, 8), eyeMat);
        eye.position.set(r * 1.65 + headR * 0.76, r * 0.66, sz * headR * 0.42);
        root.add(eye);
        const glint = new THREE.Mesh(new THREE.SphereGeometry(headR * 0.055, 8, 6), glintMat);
        glint.position.set(r * 1.65 + headR * 0.87, r * 0.70, sz * headR * 0.42);
        root.add(glint);
        const blush = new THREE.Mesh(new THREE.SphereGeometry(headR * 0.14, 8, 6), blushMat);
        blush.scale.set(0.5, 0.6, 1.25);
        blush.position.set(r * 1.65 + headR * 0.68, r * 0.48, sz * headR * 0.62);
        root.add(blush);

        // Perky triangular Shiba ears matching ear colliders at (+1.52r, +1.32r, ±0.44r)
        const ear = new THREE.Mesh(new THREE.ConeGeometry(r * 0.28, r * 0.68, 10), bodyMat);
        ear.position.set(r * 1.52, r * 1.32, sz * r * 0.44);
        ear.rotation.x = sz * 0.26;
        ear.castShadow = true;
        root.add(ear);
        const inner = new THREE.Mesh(new THREE.ConeGeometry(r * 0.15, r * 0.44, 8), innerEarMat);
        inner.position.set(r * 1.58, r * 1.29, sz * r * 0.44);
        inner.rotation.x = sz * 0.26;
        root.add(inner);
      }
      addArcadeTag(r * 0.55, r * 0.92, r * 0.78);
    } else if (variant === 'mochi') {
      // 2) WIDE FLAT SQUAT FROG MOCHI CUSHION WITH BIG PROTRUDING TOP EYES!
      const cushion = new THREE.Mesh(new THREE.SphereGeometry(r * 1.48, 24, 18), bodyMat);
      cushion.scale.set(1.28, 0.68, 1.18);
      cushion.position.set(0, -0.01, 0);
      cushion.castShadow = true;
      cushion.receiveShadow = true;
      root.add(cushion);

      // Soft matcha-cream front bib/belly
      const bib = new THREE.Mesh(new THREE.SphereGeometry(r * 1.18, 18, 14), accentMat);
      bib.scale.set(1.12, 0.52, 0.85);
      bib.position.set(0, -r * 0.18, r * 0.56);
      root.add(bib);

      // Wide happy frog smile arc on front face
      const smile = new THREE.Mesh(new THREE.TorusGeometry(r * 0.46, r * 0.045, 8, 18, Math.PI), eyeMat);
      smile.rotation.z = Math.PI;
      smile.position.set(0, r * 0.12, r * 1.56);
      root.add(smile);

      // Stubby wide cushion feet tucked on sides
      for (const s of [-1, 1]) {
        const foot = new THREE.Mesh(new THREE.SphereGeometry(r * 0.36, 12, 10), bodyMat);
        foot.scale.set(1.2, 0.55, 1.0);
        foot.position.set(s * r * 1.38, -r * 0.48, r * 0.42);
        foot.castShadow = true;
        root.add(foot);

        const cheek = new THREE.Mesh(new THREE.SphereGeometry(r * 0.22, 10, 8), blushMat);
        cheek.scale.set(1.25, 0.6, 0.45);
        cheek.position.set(s * r * 0.98, r * 0.08, r * 1.36);
        root.add(cheek);

        // HUGE protruding bulbous top frog eyes matching physics eye spheres at (±0.68r, +0.98r, +0.42r)!
        const eyeDome = new THREE.Mesh(new THREE.SphereGeometry(r * 0.48, 18, 14), bodyMat);
        eyeDome.position.set(s * r * 0.68, r * 0.96, r * 0.42);
        eyeDome.castShadow = true;
        root.add(eyeDome);

        const eyeWhite = new THREE.Mesh(new THREE.SphereGeometry(r * 0.36, 14, 12), accentMat);
        eyeWhite.position.set(s * r * 0.68, r * 0.96, r * 0.60);
        root.add(eyeWhite);

        const pupil = new THREE.Mesh(new THREE.SphereGeometry(r * 0.19, 12, 10), eyeMat);
        pupil.position.set(s * r * 0.68, r * 0.96, r * 0.85);
        root.add(pupil);

        const glint = new THREE.Mesh(new THREE.SphereGeometry(r * 0.07, 8, 6), glintMat);
        glint.position.set(s * r * 0.68 + 0.015, r * 1.03, r * 0.99);
        root.add(glint);
      }
      addArcadeTag(r * 1.36, r * 0.48, r * 0.15);
    } else if (variant === 'tall-ears') {
      // 3) TALL SLENDER UPRIGHT BUNNY WITH EXTRA-LONG HOOKABLE PROTRUDING EARS!
      const body = new THREE.Mesh(new THREE.SphereGeometry(r * 0.92, 22, 18), bodyMat);
      body.scale.set(0.95, 1.05, 0.95);
      body.position.set(0, -0.04, 0);
      body.castShadow = true;
      body.receiveShadow = true;
      root.add(body);

      const belly = new THREE.Mesh(new THREE.SphereGeometry(r * 0.64, 16, 12), accentMat);
      belly.scale.set(0.92, 0.96, 0.72);
      belly.position.set(0, -0.04, r * 0.56);
      root.add(belly);

      const headR = r * 0.78;
      const head = new THREE.Mesh(new THREE.SphereGeometry(headR, 22, 18), bodyMat);
      head.scale.set(1.06, 0.96, 0.98);
      head.position.set(0, r * 1.15, 0.01);
      head.castShadow = true;
      root.add(head);

      const muzzle = new THREE.Mesh(new THREE.SphereGeometry(headR * 0.40, 12, 10), accentMat);
      muzzle.scale.set(1.15, 0.82, 0.72);
      muzzle.position.set(0, r * 1.05, 0.01 + headR * 0.78);
      root.add(muzzle);

      const nose = new THREE.Mesh(new THREE.SphereGeometry(headR * 0.11, 10, 8), blushMat);
      nose.position.set(0, r * 1.10, 0.01 + headR * 1.04);
      root.add(nose);

      // Fluffy white cotton-ball bunny tail
      const tail = new THREE.Mesh(new THREE.SphereGeometry(r * 0.36, 12, 10), accentMat);
      tail.position.set(0, -r * 0.32, -r * 0.85);
      tail.castShadow = true;
      root.add(tail);

      for (const s of [-1, 1]) {
        const arm = new THREE.Mesh(new THREE.SphereGeometry(r * 0.28, 12, 10), bodyMat);
        arm.scale.set(0.85, 1.25, 0.85);
        arm.position.set(s * r * 0.82, r * 0.12, r * 0.24);
        arm.rotation.z = s * 0.42;
        arm.castShadow = true;
        root.add(arm);

        const foot = new THREE.Mesh(new THREE.SphereGeometry(r * 0.30, 12, 10), accentMat);
        foot.scale.set(0.9, 0.7, 1.25);
        foot.position.set(s * r * 0.44, -r * 0.72, r * 0.42);
        root.add(foot);

        const eye = new THREE.Mesh(new THREE.SphereGeometry(headR * 0.16, 12, 10), eyeMat);
        eye.scale.set(0.82, 1.24, 0.65);
        eye.position.set(s * headR * 0.42, r * 1.22, 0.01 + headR * 0.88);
        root.add(eye);
        const glint = new THREE.Mesh(new THREE.SphereGeometry(headR * 0.055, 8, 6), glintMat);
        glint.position.set(s * headR * 0.42 + 0.006, r * 1.26, 0.01 + headR * 0.97);
        root.add(glint);
        const blush = new THREE.Mesh(new THREE.SphereGeometry(headR * 0.14, 10, 8), blushMat);
        blush.scale.set(1.3, 0.6, 0.4);
        blush.position.set(s * headR * 0.60, r * 1.07, 0.01 + headR * 0.78);
        root.add(blush);

        // Extra-long protruding upright bunny ears matching the 4 ear collider spheres up to y = 2.52r!
        const ear = new THREE.Mesh(new THREE.CapsuleGeometry(r * 0.25, r * 0.92, 10, 14), bodyMat);
        ear.position.set(s * r * 0.66, r * 2.24, 0.01);
        ear.rotation.z = -s * 0.28;
        ear.scale.set(1.0, 1.0, 0.62);
        ear.castShadow = true;
        root.add(ear);

        const inner = new THREE.Mesh(new THREE.CapsuleGeometry(r * 0.13, r * 0.70, 8, 10), innerPinkMat);
        inner.position.set(s * r * 0.66, r * 2.22, 0.08);
        inner.rotation.z = -s * 0.28;
        inner.scale.set(1.0, 1.0, 0.42);
        root.add(inner);
      }
      addArcadeTag(r * 0.74, r * 1.50, 0.05);
    } else if (variant === 'pear-wings') {
      // 4) CHUBBY ROUND EGG/PEAR PENGUIN WITH WIDE PROTRUDING FLIPPER WINGS!
      const body = new THREE.Mesh(new THREE.SphereGeometry(r * 1.02, 22, 18), bodyMat);
      body.scale.set(1.04, 1.04, 1.02);
      body.position.set(0, -0.04, 0);
      body.castShadow = true;
      body.receiveShadow = true;
      root.add(body);

      const headR = r * 0.78;
      const head = new THREE.Mesh(new THREE.SphereGeometry(headR, 22, 18), bodyMat);
      head.scale.set(1.05, 0.94, 0.98);
      head.position.set(0, r * 0.96, 0.01);
      head.castShadow = true;
      root.add(head);

      // Big oval snow-white penguin tummy & face mask
      const belly = new THREE.Mesh(new THREE.SphereGeometry(r * 0.84, 18, 14), accentMat);
      belly.scale.set(0.92, 1.12, 0.68);
      belly.position.set(0, r * 0.08, r * 0.56);
      root.add(belly);

      const faceWhite = new THREE.Mesh(new THREE.SphereGeometry(headR * 0.74, 16, 12), accentMat);
      faceWhite.scale.set(1.04, 0.88, 0.65);
      faceWhite.position.set(0, r * 0.92, 0.01 + headR * 0.56);
      root.add(faceWhite);

      const beak = new THREE.Mesh(new THREE.ConeGeometry(headR * 0.24, headR * 0.38, 12), beakMat);
      beak.rotation.x = Math.PI / 2;
      beak.position.set(0, r * 0.90, 0.01 + headR * 1.04);
      root.add(beak);

      for (const s of [-1, 1]) {
        // Wide protruding flipper wings matching physics wing spheres at (±1.24r, +0.14r, 0.02)!
        const wing = new THREE.Mesh(new THREE.SphereGeometry(r * 0.48, 14, 12), bodyMat);
        wing.scale.set(1.28, 0.68, 0.74);
        wing.position.set(s * r * 1.24, r * 0.14, 0.02);
        wing.rotation.z = -s * 0.34;
        wing.castShadow = true;
        root.add(wing);

        const foot = new THREE.Mesh(new THREE.SphereGeometry(r * 0.30, 12, 10), beakMat);
        foot.scale.set(1.15, 0.48, 1.35);
        foot.position.set(s * r * 0.44, -r * 0.84, r * 0.48);
        foot.castShadow = true;
        root.add(foot);

        const eye = new THREE.Mesh(new THREE.SphereGeometry(headR * 0.15, 12, 10), eyeMat);
        eye.scale.set(0.85, 1.18, 0.65);
        eye.position.set(s * headR * 0.42, r * 1.05, 0.01 + headR * 0.90);
        root.add(eye);
        const glint = new THREE.Mesh(new THREE.SphereGeometry(headR * 0.055, 8, 6), glintMat);
        glint.position.set(s * headR * 0.42 + 0.006, r * 1.09, 0.01 + headR * 0.99);
        root.add(glint);
        const blush = new THREE.Mesh(new THREE.SphereGeometry(headR * 0.14, 10, 8), blushMat);
        blush.scale.set(1.25, 0.55, 0.4);
        blush.position.set(s * headR * 0.60, r * 0.89, 0.01 + headR * 0.82);
        root.add(blush);
      }
      addArcadeTag(r * 0.78, r * 1.36, 0.05);
    } else {
      // 5) 'seated-arms': CLASSIC SEATED TEDDY BEAR WITH OUTSTRETCHED ARMS & FORWARD FEET!
      const body = new THREE.Mesh(new THREE.SphereGeometry(r * 0.95, 22, 18), bodyMat);
      body.scale.set(1.02, 0.96, 1.02);
      body.position.set(0, -0.02, 0);
      body.castShadow = true;
      body.receiveShadow = true;
      root.add(body);

      const belly = new THREE.Mesh(new THREE.SphereGeometry(r * 0.66, 16, 12), accentMat);
      belly.scale.set(0.95, 0.95, 0.68);
      belly.position.set(0, -0.02, r * 0.50);
      root.add(belly);

      // Fluffy cream neck ruff
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const puff = new THREE.Mesh(new THREE.SphereGeometry(r * 0.24, 10, 8), accentMat);
        puff.position.set(Math.cos(a) * r * 0.54, r * 0.48, Math.sin(a) * r * 0.50);
        puff.scale.set(1.15, 0.85, 1.05);
        puff.castShadow = true;
        root.add(puff);
      }

      const headR = r * 0.78;
      const head = new THREE.Mesh(new THREE.SphereGeometry(headR, 22, 18), bodyMat);
      head.scale.set(1.08, 0.95, 1.0);
      head.position.set(0, r * 1.12, 0.01);
      head.castShadow = true;
      root.add(head);

      const muzzle = new THREE.Mesh(new THREE.SphereGeometry(headR * 0.42, 14, 10), accentMat);
      muzzle.scale.set(1.12, 0.82, 0.72);
      muzzle.position.set(0, r * 1.02, 0.01 + headR * 0.78);
      root.add(muzzle);

      const nose = new THREE.Mesh(new THREE.SphereGeometry(headR * 0.11, 10, 8), eyeMat);
      nose.scale.set(1.25, 0.78, 0.75);
      nose.position.set(0, r * 1.08, 0.01 + headR * 1.05);
      root.add(nose);

      const mouth = new THREE.Mesh(new THREE.SphereGeometry(headR * 0.12, 10, 8), blushMat);
      mouth.scale.set(1.1, 0.9, 0.45);
      mouth.position.set(0, r * 0.94, 0.01 + headR * 0.96);
      root.add(mouth);

      // Red teddy bowtie
      for (const s of [-1, 1]) {
        const bow = new THREE.Mesh(new THREE.ConeGeometry(r * 0.15, r * 0.24, 8), bowtieMat);
        bow.rotation.z = s * Math.PI / 2;
        bow.position.set(s * r * 0.13, r * 0.46, r * 0.72);
        root.add(bow);

        // Outstretched teddy arms matching arm colliders at (±1.15r, +0.25r, +0.30r)!
        const arm = new THREE.Mesh(new THREE.SphereGeometry(r * 0.38, 12, 10), bodyMat);
        arm.scale.set(1.25, 0.82, 0.86);
        arm.position.set(s * r * 1.15, r * 0.25, r * 0.30);
        arm.rotation.z = s * 0.22;
        arm.castShadow = true;
        root.add(arm);

        // Forward seated bear feet with stitched paw pads matching foot colliders at (±0.58r, -0.62r, +0.85r)!
        const foot = new THREE.Mesh(new THREE.SphereGeometry(r * 0.38, 12, 10), bodyMat);
        foot.scale.set(0.95, 0.82, 1.25);
        foot.position.set(s * r * 0.58, -r * 0.62, r * 0.85);
        foot.castShadow = true;
        root.add(foot);

        const pad = new THREE.Mesh(new THREE.SphereGeometry(r * 0.19, 8, 6), pawPadMat);
        pad.scale.set(1.0, 0.95, 0.35);
        pad.position.set(s * r * 0.58, -r * 0.62, r * 1.28);
        root.add(pad);

        // Round teddy bear ears matching ear colliders at (±0.52r, +1.72r, 0)
        const ear = new THREE.Mesh(new THREE.SphereGeometry(r * 0.28, 14, 12), bodyMat);
        ear.position.set(s * r * 0.52, r * 1.72, 0);
        ear.castShadow = true;
        root.add(ear);

        const eye = new THREE.Mesh(new THREE.SphereGeometry(headR * 0.155, 12, 10), eyeMat);
        eye.scale.set(0.82, 1.22, 0.65);
        eye.position.set(s * headR * 0.42, r * 1.20, 0.01 + headR * 0.89);
        root.add(eye);
        const glint = new THREE.Mesh(new THREE.SphereGeometry(headR * 0.055, 8, 6), glintMat);
        glint.position.set(s * headR * 0.42 + 0.006, r * 1.24, 0.01 + headR * 0.98);
        root.add(glint);
        const blush = new THREE.Mesh(new THREE.SphereGeometry(headR * 0.14, 10, 8), blushMat);
        blush.scale.set(1.3, 0.6, 0.4);
        blush.position.set(s * headR * 0.60, r * 1.05, 0.01 + headR * 0.78);
        root.add(blush);
      }

      const tail = new THREE.Mesh(new THREE.SphereGeometry(r * 0.30, 12, 10), accentMat);
      tail.position.set(0, -r * 0.28, -r * 0.92);
      root.add(tail);
      addArcadeTag(r * 0.74, r * 1.48, 0.05);
    }
  } else if (spec.type === 'capsule') {
    const r = spec.radius || 0.145;
    // Two-tone Japanese gachapon capsule (glossy colored bottom + frosted clear top + seam ring)
    const topHalf = new THREE.Mesh(
      new THREE.SphereGeometry(r, 24, 16, 0, Math.PI * 2, 0, Math.PI / 2),
      new THREE.MeshPhysicalMaterial({
        color: spec.accent,
        roughness: 0.12,
        metalness: 0.05,
        clearcoat: 1.0,
        transparent: true,
        opacity: 0.82,
      })
    );
    topHalf.castShadow = true;
    root.add(topHalf);

    const bottomHalf = new THREE.Mesh(
      new THREE.SphereGeometry(r, 24, 16, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2),
      new THREE.MeshPhysicalMaterial({
        color: spec.color,
        roughness: 0.15,
        metalness: 0.1,
        clearcoat: 1.0,
      })
    );
    bottomHalf.castShadow = true;
    bottomHalf.receiveShadow = true;
    root.add(bottomHalf);

    // Inner mystery toy star visible inside top dome!
    const innerToy = new THREE.Mesh(
      new THREE.OctahedronGeometry(r * 0.42, 0),
      new THREE.MeshStandardMaterial({
        color: '#facc15',
        emissive: '#f59e0b',
        emissiveIntensity: 0.25,
        roughness: 0.25,
      })
    );
    root.add(innerToy);

    // White plastic equatorial seam band
    const seam = new THREE.Mesh(
      new THREE.TorusGeometry(r * 0.99, 0.011, 8, 24),
      new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.3 })
    );
    seam.rotation.x = Math.PI / 2;
    root.add(seam);
  } else if (spec.type === 'golden') {
    const r = spec.radius || 0.15;
    const goldMat = new THREE.MeshStandardMaterial({
      color: '#ffd700',
      emissive: '#b45309',
      emissiveIntensity: 0.28,
      roughness: 0.16,
      metalness: 0.92,
    });
    const redCollarMat = new THREE.MeshStandardMaterial({
      color: '#dc2626',
      roughness: 0.35,
      metalness: 0.1,
    });
    const eyeMat = new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.15 });

    // Golden Maneki-Neko (Lucky Cat) body + head + ears + red collar + gold bell + raised paw!
    const body = new THREE.Mesh(new THREE.SphereGeometry(r * 0.95, 22, 18), goldMat);
    body.position.set(0, -0.04, 0);
    body.castShadow = true;
    body.receiveShadow = true;
    root.add(body);

    const head = new THREE.Mesh(new THREE.SphereGeometry(r * 0.76, 22, 18), goldMat);
    head.position.set(0, r * 1.05, 0);
    head.castShadow = true;
    root.add(head);

    // Red lucky collar + bell
    const collar = new THREE.Mesh(new THREE.TorusGeometry(r * 0.64, 0.022, 10, 24), redCollarMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.set(0, r * 0.45, 0);
    root.add(collar);

    const bell = new THREE.Mesh(new THREE.SphereGeometry(r * 0.18, 12, 10), goldMat);
    bell.position.set(0, r * 0.36, r * 0.65);
    root.add(bell);

    // Cat ears
    for (const s of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(r * 0.26, r * 0.44, 12), goldMat);
      ear.position.set(s * r * 0.52, r * 1.65, 0);
      ear.rotation.z = -s * 0.22;
      ear.castShadow = true;
      root.add(ear);

      const eye = new THREE.Mesh(new THREE.SphereGeometry(r * 0.09, 10, 8), eyeMat);
      eye.position.set(s * r * 0.30, r * 1.12, r * 0.67);
      root.add(eye);
    }

    // Raised beckoning paw
    const paw = new THREE.Mesh(new THREE.SphereGeometry(r * 0.26, 12, 10), goldMat);
    paw.scale.set(0.85, 1.4, 0.85);
    paw.position.set(r * 0.78, r * 0.75, r * 0.28);
    paw.rotation.z = -0.35;
    root.add(paw);

    // Subtle gleaming golden sparkle halo around the Ultra Rare prize!
    const sparkleGroup = new THREE.Group();
    sparkleGroup.name = 'goldenSparkles';
    const haloRing = new THREE.Mesh(
      new THREE.TorusGeometry(r * 1.15, 0.008, 8, 28),
      new THREE.MeshBasicMaterial({ color: '#fef08a', transparent: true, opacity: 0.65 })
    );
    haloRing.rotation.x = Math.PI / 2;
    haloRing.position.y = r * 0.35;
    sparkleGroup.add(haloRing);
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      const mote = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.022, 0),
        new THREE.MeshBasicMaterial({ color: '#fef9c3' })
      );
      mote.position.set(Math.cos(a) * r * 1.25, r * (0.5 + 0.35 * (i % 2)), Math.sin(a) * r * 1.25);
      sparkleGroup.add(mote);
    }
    root.add(sparkleGroup);
  }

  return root;
}

export function createArcadeScene(canvas) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;

  const scene = new THREE.Scene();
  scene.background = makeArcadeBackdropTexture();
  scene.fog = new THREE.Fog('#12152d', 11.5, 26);
  scene.environment = makeStudioEnvTexture(renderer);

  const camera = new THREE.PerspectiveCamera(42, window.innerWidth / window.innerHeight, 0.1, 45);

  function applyResponsiveFov() {
    const aspect = window.innerWidth / Math.max(1, window.innerHeight);
    // On portrait phones (e.g. iPhone SE 375x667, aspect ~0.56), widen vertical FOV so the full
    // cabinet width & 3-prong claw stay comfortably inside the viewport!
    camera.aspect = aspect;
    camera.fov = aspect < 0.85
      ? THREE.MathUtils.clamp(42 + (0.85 - aspect) * 44, 42, 57)
      : 42;
    camera.updateProjectionMatrix();
  }
  applyResponsiveFov();

  // Locked camera view presets (NO free-orbit controls!)
  // Slightly elevated natural player eye-level (~10° downward look) reveals real 3D floor perspective,
  // stacked plushie depth, recessed drop chute, AND makes prizes appear larger & clearer!
  const cameraPresets = {
    [CAMERA_VIEWS.FRONT]: {
      pos: new THREE.Vector3(0.0, 1.80, 5.55),
      lookAt: new THREE.Vector3(0.0, 0.90, 0.0),
    },
    [CAMERA_VIEWS.SIDE]: {
      pos: new THREE.Vector3(6.00, 1.72, 0.0),
      lookAt: new THREE.Vector3(0.0, 0.92, 0.0),
    },
  };

  let activeView = CAMERA_VIEWS.FRONT;
  const currentCamPos = cameraPresets[CAMERA_VIEWS.FRONT].pos.clone();
  const currentLookAt = cameraPresets[CAMERA_VIEWS.FRONT].lookAt.clone();
  camera.position.copy(currentCamPos);
  camera.lookAt(currentLookAt);

  // --- High-Contrast Interior Studio Lighting (Rich Contact Shadows & True 3D Depth!) ---
  // Keep ambient bounce modest so directional shadows ground every plushie solidly onto the stage!
  const hemiLight = new THREE.HemisphereLight('#f8fafc', '#1e293b', 0.36);
  scene.add(hemiLight);

  // Strong overhead interior LED key spotlight casting crisp soft shadows onto floor & stacked plushies
  const interiorKeyLight = new THREE.DirectionalLight('#ffffff', 2.35);
  interiorKeyLight.position.set(0.55, 3.4, 1.35);
  interiorKeyLight.castShadow = true;
  interiorKeyLight.shadow.mapSize.set(1024, 1024);
  interiorKeyLight.shadow.camera.near = 0.6;
  interiorKeyLight.shadow.camera.far = 6.5;
  interiorKeyLight.shadow.camera.left = -1.45;
  interiorKeyLight.shadow.camera.right = 1.45;
  interiorKeyLight.shadow.camera.top = 1.45;
  interiorKeyLight.shadow.camera.bottom = -1.45;
  interiorKeyLight.shadow.bias = -0.0006;
  interiorKeyLight.shadow.normalBias = 0.015;
  scene.add(interiorKeyLight);

  // Controlled interior LED strip point lights (switch to vivid rainbow flash on WIN!)
  const ledLeft = new THREE.PointLight('#fff7ed', 0.85, 4.6, 1.8);
  ledLeft.position.set(-0.82, 2.00, 0.25);
  scene.add(ledLeft);

  const ledRight = new THREE.PointLight('#e0f2fe', 0.85, 4.6, 1.8);
  ledRight.position.set(0.82, 2.00, 0.25);
  scene.add(ledRight);

  const ledFrontFill = new THREE.PointLight('#e0f2fe', 0.35, 5.0, 2.0);
  ledFrontFill.position.set(0.0, 1.55, 2.4);
  scene.add(ledFrontFill);

  const ledSideFill = new THREE.PointLight('#fce7f3', 0.32, 5.0, 2.0);
  ledSideFill.position.set(2.5, 1.55, 0.0);
  scene.add(ledSideFill);

  // Arcade room backdrop atmosphere (grounded Japanese game center ambiance)
  const roomFloor = new THREE.Mesh(
    new THREE.PlaneGeometry(32, 32),
    new THREE.MeshStandardMaterial({ color: '#0e1528', roughness: 0.42, metalness: 0.35 })
  );
  roomFloor.rotation.x = -Math.PI / 2;
  roomFloor.position.y = -1.35;
  scene.add(roomFloor);

  // Subtle floor grid & cabinet ground shadow pad
  const floorGrid = new THREE.GridHelper(24, 24, '#1e3a5f', '#152238');
  floorGrid.position.y = -1.345;
  scene.add(floorGrid);

  const groundShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(3.4, 2.7),
    new THREE.MeshBasicMaterial({ color: '#030712', transparent: true, opacity: 0.65 })
  );
  groundShadow.rotation.x = -Math.PI / 2;
  groundShadow.position.set(0, -1.342, 0);
  scene.add(groundShadow);

  // Flanking dimmed neighbor arcade cabinets positioned in the background aisle & left side,
  // keeping the entire +X right aisle 100% unobstructed for Side View!
  const neighborBodyMat = new THREE.MeshStandardMaterial({ color: '#141d33', roughness: 0.5, metalness: 0.2 });
  for (const [nx, nz, accent] of [
    [-3.45, -0.35, '#ff2e93'],
    [-6.10, -0.55, '#8b5cf6'],
    [-3.10, -4.40, '#00d4ff'],
    [0.00, -4.40, '#ff2e93'],
    [3.10, -4.40, '#8b5cf6'],
    [6.10, -4.40, '#00d4ff'],
  ]) {
    const nb = new THREE.Group();
    const nbBox = new THREE.Mesh(new THREE.BoxGeometry(2.1, 3.85, 1.7), neighborBodyMat);
    nbBox.position.set(0, 0.58, 0);
    nb.add(nbBox);
    const nbSign = new THREE.Mesh(
      new THREE.BoxGeometry(1.9, 0.34, 0.06),
      new THREE.MeshBasicMaterial({ color: accent, transparent: true, opacity: 0.55 })
    );
    nbSign.position.set(0, 2.28, 0.86);
    nb.add(nbSign);
    const nbTrim = new THREE.Mesh(
      new THREE.BoxGeometry(1.95, 0.05, 0.05),
      new THREE.MeshBasicMaterial({ color: accent, transparent: true, opacity: 0.35 })
    );
    nbTrim.position.set(0, -0.15, 0.86);
    nb.add(nbTrim);
    nb.position.set(nx, 0, nz);
    scene.add(nb);
  }

  // --- Glossy Japanese UFO Catcher Cabinet ---
  const cabinetGroup = new THREE.Group();
  scene.add(cabinetGroup);

  const { width, depth, height, halfW, halfD, chute } = CABINET;
  const whiteGlossMat = new THREE.MeshStandardMaterial({
    color: '#f8fafc',
    roughness: 0.18,
    metalness: 0.06,
  });
  const pinkAccentMat = new THREE.MeshStandardMaterial({
    color: '#ff2e93',
    roughness: 0.20,
    metalness: 0.14,
  });
  const cyanAccentMat = new THREE.MeshStandardMaterial({
    color: '#00d4ff',
    roughness: 0.20,
    metalness: 0.14,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: '#e2e8f0',
    roughness: 0.16,
    metalness: 0.90,
  });
  const darkMetalMat = new THREE.MeshStandardMaterial({
    color: '#1e293b',
    roughness: 0.42,
    metalness: 0.65,
  });

  // Lower cabinet pedestal base constructed around the recessed drop chute pit.
  // Offset cutouts 0.035m outward from the dark chute pit liner to eliminate any coplanar Z-fighting!
  const baseH = 1.32;
  const outerW = width + 0.24;
  const outerD = depth + 0.24;
  const pitDepth = chute.depth;
  const zfGap = 0.035;

  // Lower solid pedestal below the chute floor (Y from -1.35 to -pitDepth - 0.03)
  const lowerBaseH = baseH - pitDepth;
  const lowerBase = new THREE.Mesh(
    new THREE.BoxGeometry(outerW, lowerBaseH, outerD),
    whiteGlossMat
  );
  lowerBase.position.set(0, -pitDepth - 0.03 - lowerBaseH / 2, 0);
  cabinetGroup.add(lowerBase);

  // Upper pedestal right block (starts at chute.maxX + zfGap so zero overlap with chuteRightWall!)
  const upperRightStart = chute.maxX + zfGap;
  const upperRightW = outerW / 2 - upperRightStart;
  const upperRight = new THREE.Mesh(
    new THREE.BoxGeometry(upperRightW, pitDepth, outerD),
    whiteGlossMat
  );
  upperRight.position.set(upperRightStart + upperRightW / 2, -pitDepth / 2 - 0.03, 0);
  cabinetGroup.add(upperRight);

  // Upper pedestal back-left block (ends at chute.minZ - zfGap so zero overlap with chuteBackWall!)
  const upperBackLeftW = upperRightStart - (-outerW / 2);
  const upperBackLeftEndZ = chute.minZ - zfGap;
  const upperBackLeftD = upperBackLeftEndZ - (-outerD / 2);
  const upperBackLeft = new THREE.Mesh(
    new THREE.BoxGeometry(upperBackLeftW, pitDepth, upperBackLeftD),
    whiteGlossMat
  );
  upperBackLeft.position.set(
    -outerW / 2 + upperBackLeftW / 2,
    -pitDepth / 2 - 0.03,
    -outerD / 2 + upperBackLeftD / 2
  );
  cabinetGroup.add(upperBackLeft);

  // Thin outer left & front skirts offset outward by zfGap from chute pit walls
  const leftSkirtW = 0.12 - zfGap;
  const leftSkirt = new THREE.Mesh(
    new THREE.BoxGeometry(leftSkirtW, pitDepth, outerD / 2 - upperBackLeftEndZ),
    whiteGlossMat
  );
  leftSkirt.position.set(-outerW / 2 + leftSkirtW / 2, -pitDepth / 2 - 0.03, (upperBackLeftEndZ + outerD / 2) / 2);
  cabinetGroup.add(leftSkirt);

  const frontSkirtD = 0.12 - zfGap;
  const frontSkirt = new THREE.Mesh(
    new THREE.BoxGeometry(upperRightStart - (-outerW / 2), pitDepth, frontSkirtD),
    whiteGlossMat
  );
  frontSkirt.position.set((-outerW / 2 + upperRightStart) / 2, -pitDepth / 2 - 0.03, outerD / 2 - frontSkirtD / 2);
  cabinetGroup.add(frontSkirt);

  // Pink & cyan glossy cabinet exterior perimeter trim stripes (don't cross chute interior!)
  const frontStripe = new THREE.Mesh(new THREE.BoxGeometry(outerW + 0.02, 0.14, 0.04), pinkAccentMat);
  frontStripe.position.set(0, -0.14, outerD / 2 + 0.01);
  cabinetGroup.add(frontStripe);
  const rightStripe = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.14, outerD + 0.02), pinkAccentMat);
  rightStripe.position.set(outerW / 2 + 0.01, -0.14, 0);
  cabinetGroup.add(rightStripe);
  const leftStripe = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.14, outerD + 0.02), pinkAccentMat);
  leftStripe.position.set(-outerW / 2 - 0.01, -0.14, 0);
  cabinetGroup.add(leftStripe);

  const stripe2 = new THREE.Mesh(
    new THREE.BoxGeometry(outerW + 0.02, 0.07, outerD + 0.02),
    cyanAccentMat
  );
  stripe2.position.set(0, -1.24, 0);
  cabinetGroup.add(stripe2);

  // Prize pickup window on front-left of lower base (below recessed drop chute)
  const pickupDoor = new THREE.Mesh(
    new THREE.BoxGeometry(0.72, 0.52, 0.08),
    new THREE.MeshPhysicalMaterial({
      color: '#0f172a',
      roughness: 0.2,
      metalness: 0.3,
      clearcoat: 0.8,
    })
  );
  pickupDoor.position.set(chute.centerX, -0.78, halfD + 0.11);
  cabinetGroup.add(pickupDoor);

  const pickupFrame = new THREE.Mesh(
    new THREE.BoxGeometry(0.78, 0.58, 0.04),
    cyanAccentMat
  );
  pickupFrame.position.set(chute.centerX, -0.78, halfD + 0.105);
  cabinetGroup.add(pickupFrame);

  // 3D Control Console Deck protruding on front-right with flush-mounted sloped 3D Button 1 & Button 2!
  const consoleDeck = new THREE.Group();
  consoleDeck.position.set(0.45, -0.15, halfD + 0.24);
  consoleDeck.rotation.x = 0.16;
  cabinetGroup.add(consoleDeck);

  const consoleDeckBox = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.16, 0.42), whiteGlossMat);
  consoleDeck.add(consoleDeckBox);

  // Coin slot bezel flush on sloped deck
  const coinSlot = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.05, 0.12), chromeMat);
  coinSlot.position.set(0.50, 0.095, 0.02);
  consoleDeck.add(coinSlot);

  // 3D Arcade Button 1 (Sanwa Vermilion Red) & Button 2 (Sanwa Cobalt Blue) mounted flush on sloped consoleDeck
  const btn1Base = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.115, 0.035, 20), darkMetalMat);
  btn1Base.position.set(-0.33, 0.09, 0.03);
  consoleDeck.add(btn1Base);
  const btn1Cap = new THREE.Mesh(
    new THREE.CylinderGeometry(0.085, 0.088, 0.048, 20),
    new THREE.MeshStandardMaterial({
      color: '#dc2626',
      emissive: '#dc2626',
      emissiveIntensity: 0.45,
      roughness: 0.22,
    })
  );
  btn1Cap.position.set(-0.33, 0.122, 0.03);
  consoleDeck.add(btn1Cap);

  const btn2Base = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.115, 0.035, 20), darkMetalMat);
  btn2Base.position.set(0.03, 0.09, 0.03);
  consoleDeck.add(btn2Base);
  const btn2Cap = new THREE.Mesh(
    new THREE.CylinderGeometry(0.085, 0.088, 0.048, 20),
    new THREE.MeshStandardMaterial({
      color: '#0284c7',
      emissive: '#0284c7',
      emissiveIntensity: 0.45,
      roughness: 0.22,
    })
  );
  btn2Cap.position.set(0.03, 0.122, 0.03);
  consoleDeck.add(btn2Cap);

  // --- Playfield L-shaped Floor & Recessed Chute Pit ---
  const floorTex = makePlayfieldFloorTexture();
  const floorMat = new THREE.MeshStandardMaterial({
    map: floorTex,
    roughness: 0.62,
    metalness: 0.04,
  });

  // Right slab
  const rightSlabW = halfW - chute.maxX;
  const rightFloorMesh = new THREE.Mesh(new THREE.BoxGeometry(rightSlabW, 0.08, depth), floorMat);
  rightFloorMesh.position.set(chute.maxX + rightSlabW / 2, -0.04, 0);
  rightFloorMesh.receiveShadow = true;
  cabinetGroup.add(rightFloorMesh);

  // Back-left slab
  const backLeftW = chute.maxX - (-halfW);
  const backLeftD = chute.minZ - (-halfD);
  const backLeftFloorMesh = new THREE.Mesh(new THREE.BoxGeometry(backLeftW, 0.08, backLeftD), floorMat);
  backLeftFloorMesh.position.set(-halfW + backLeftW / 2, -0.04, -halfD + backLeftD / 2);
  backLeftFloorMesh.receiveShadow = true;
  cabinetGroup.add(backLeftFloorMesh);

  // Recessed chute pit visual interior (all 4 walls darkened + glowing IR win sensor strip!)
  const chuteW = chute.maxX - chute.minX;
  const chuteD = chute.maxZ - chute.minZ;
  const chutePitMat = new THREE.MeshStandardMaterial({ color: '#090d1a', roughness: 0.5, metalness: 0.25 });

  const chuteFloorMesh = new THREE.Mesh(new THREE.BoxGeometry(chuteW, 0.04, chuteD), chutePitMat);
  chuteFloorMesh.position.set(chute.centerX, -chute.depth, chute.centerZ);
  chuteFloorMesh.receiveShadow = true;
  cabinetGroup.add(chuteFloorMesh);

  const chuteRightWall = new THREE.Mesh(new THREE.BoxGeometry(0.02, chute.depth, chuteD), chutePitMat);
  chuteRightWall.position.set(chute.maxX - 0.008, -chute.depth / 2 - 0.002, chute.centerZ);
  cabinetGroup.add(chuteRightWall);

  const chuteLeftWall = new THREE.Mesh(new THREE.BoxGeometry(0.02, chute.depth, chuteD), chutePitMat);
  chuteLeftWall.position.set(chute.minX + 0.008, -chute.depth / 2 - 0.002, chute.centerZ);
  cabinetGroup.add(chuteLeftWall);

  const chuteBackWall = new THREE.Mesh(new THREE.BoxGeometry(chuteW, chute.depth, 0.02), chutePitMat);
  chuteBackWall.position.set(chute.centerX, -chute.depth / 2 - 0.002, chute.minZ + 0.008);
  cabinetGroup.add(chuteBackWall);

  const chuteFrontWall = new THREE.Mesh(new THREE.BoxGeometry(chuteW, chute.depth, 0.02), chutePitMat);
  chuteFrontWall.position.set(chute.centerX, -chute.depth / 2 - 0.002, chute.maxZ - 0.008);
  cabinetGroup.add(chuteFrontWall);

  // Glowing IR sensor ring inside chute at sensorY
  const sensorMat = new THREE.MeshStandardMaterial({
    color: '#22d3ee',
    emissive: '#06b6d4',
    emissiveIntensity: 1.8,
    roughness: 0.2,
  });
  const sensorStripR = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.022, chuteD - 0.04), sensorMat);
  sensorStripR.position.set(chute.maxX - 0.01, chute.sensorY, chute.centerZ);
  cabinetGroup.add(sensorStripR);
  const sensorStripB = new THREE.Mesh(new THREE.BoxGeometry(chuteW - 0.04, 0.022, 0.016), sensorMat);
  sensorStripB.position.set(chute.centerX, chute.sensorY, chute.minZ + 0.01);
  cabinetGroup.add(sensorStripB);

  // Clear Acrylic Barrier Lip surrounding the recessed drop chute
  // (Uses sleek specular transparency without heavy secondary transmission render pass for smooth 60fps!)
  const acrylicMat = new THREE.MeshPhysicalMaterial({
    color: '#bae6fd',
    roughness: 0.06,
    metalness: 0.08,
    transparent: true,
    opacity: 0.34,
    clearcoat: 1.0,
    depthWrite: false,
  });
  const acrylicEdgeMat = new THREE.MeshStandardMaterial({
    color: '#38bdf8',
    emissive: '#0284c7',
    emissiveIntensity: 0.55,
    roughness: 0.2,
  });

  const bH = chute.barrierHeight;
  const bT = chute.barrierThickness;
  const lipRight = new THREE.Mesh(new THREE.BoxGeometry(bT, bH, chuteD + bT), acrylicMat);
  lipRight.position.set(chute.maxX, bH / 2, chute.centerZ);
  lipRight.renderOrder = 2;
  cabinetGroup.add(lipRight);
  const lipRightTop = new THREE.Mesh(new THREE.BoxGeometry(bT + 0.006, 0.014, chuteD + bT), acrylicEdgeMat);
  lipRightTop.position.set(chute.maxX, bH, chute.centerZ);
  cabinetGroup.add(lipRightTop);

  const lipBack = new THREE.Mesh(new THREE.BoxGeometry(chuteW + bT, bH, bT), acrylicMat);
  lipBack.position.set(chute.centerX, bH / 2, chute.minZ);
  lipBack.renderOrder = 2;
  cabinetGroup.add(lipBack);
  const lipBackTop = new THREE.Mesh(new THREE.BoxGeometry(chuteW + bT, 0.014, bT + 0.006), acrylicEdgeMat);
  lipBackTop.position.set(chute.centerX, bH, chute.minZ);
  cabinetGroup.add(lipBackTop);

  // Subtle pastel beveled perimeter deck trim matching the sloped physics bumper rails
  const trimRailMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.3, metalness: 0.1 });
  const rightRailTrim = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.035, depth), trimRailMat);
  rightRailTrim.position.set(halfW - 0.05, 0.04, 0);
  rightRailTrim.rotation.z = 0.68;
  cabinetGroup.add(rightRailTrim);

  const frontRightTrimW = halfW - chute.maxX;
  const frontRightTrim = new THREE.Mesh(new THREE.BoxGeometry(frontRightTrimW, 0.035, 0.18), trimRailMat);
  frontRightTrim.position.set(chute.maxX + frontRightTrimW / 2, 0.045, halfD - 0.06);
  frontRightTrim.rotation.x = -0.68;
  cabinetGroup.add(frontRightTrim);

  const backTrim = new THREE.Mesh(new THREE.BoxGeometry(width, 0.035, 0.16), trimRailMat);
  backTrim.position.set(0, 0.04, -halfD + 0.05);
  backTrim.rotation.x = 0.68;
  cabinetGroup.add(backTrim);

  // Namco Clena style gently sloped pastel plushie display stage matching CABINET.mound 1:1!
  if (CABINET.mound) {
    const m = CABINET.mound;
    const moundGroup = new THREE.Group();
    moundGroup.position.set(m.centerX, m.centerY, m.centerZ);
    const qx = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), m.tiltX);
    const qz = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), m.tiltZ);
    moundGroup.quaternion.copy(qx.multiply(qz));

    const moundDeck = new THREE.Mesh(
      new THREE.BoxGeometry(m.width, m.height, m.depth),
      new THREE.MeshStandardMaterial({ map: makeMoundStageTexture(), roughness: 0.78, metalness: 0.02 })
    );
    moundDeck.castShadow = true;
    moundDeck.receiveShadow = true;
    moundGroup.add(moundDeck);

    // Glossy pink/white Namco stage trim along the front & left edges of the plushie riser
    const stageTrimMat = new THREE.MeshStandardMaterial({ color: '#ec4899', roughness: 0.28 });
    const trimFront = new THREE.Mesh(new THREE.BoxGeometry(m.width + 0.01, 0.032, 0.026), stageTrimMat);
    trimFront.position.set(0, m.height / 2 - 0.012, m.depth / 2);
    moundGroup.add(trimFront);
    const trimLeft = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.032, m.depth + 0.01), stageTrimMat);
    trimLeft.position.set(-m.width / 2, m.height / 2 - 0.012, 0);
    moundGroup.add(trimLeft);

    cabinetGroup.add(moundGroup);
  }

  // --- Authentic Tokyo UFO Catcher Pearl-White Plastic Cushion Ball Bed (like ref.jpg!) ---
  // ~240 glossy frosted translucent pearl-white balls blanketing the L-shaped playfield around the drop chute!
  {
    const ballR = 0.052;
    const ballGeo = new THREE.SphereGeometry(ballR, 10, 8);
    const ballMat = new THREE.MeshStandardMaterial({
      color: '#f8fafc',
      roughness: 0.22,
      metalness: 0.06,
      transparent: true,
      opacity: 0.88,
    });
    const ballPositions = [];
    let bSeed = 4242;
    const bRand = () => {
      bSeed = (bSeed * 16807) % 2147483647;
      return (bSeed - 1) / 2147483646;
    };
    for (let x = -halfW + 0.09; x <= halfW - 0.09; x += 0.118) {
      for (let z = -halfD + 0.12; z <= halfD - 0.09; z += 0.118) {
        // Leave front-left drop chute pit completely open!
        if (x < chute.maxX + 0.06 && z > chute.minZ - 0.06) continue;
        const jx = (bRand() - 0.5) * 0.036;
        const jz = (bRand() - 0.5) * 0.036;
        const yBase = ballR * 0.62 + bRand() * 0.018;
        ballPositions.push([x + jx, yBase, z + jz]);
        // Second cushion layer along edges & front glass so it looks deep and lush like ref.jpg!
        if (z > 0.42 || x > 0.72 || z < -0.52) {
          if (bRand() > 0.35) {
            ballPositions.push([x + jx * 0.6, yBase + ballR * 1.15, z + jz * 0.6]);
          }
        }
      }
    }
    const ballInst = new THREE.InstancedMesh(ballGeo, ballMat, ballPositions.length);
    ballInst.receiveShadow = true;
    const dummy = new THREE.Object3D();
    const tint = new THREE.Color();
    ballPositions.forEach(([bx, by, bz], idx) => {
      dummy.position.set(bx, by, bz);
      const sc = 0.92 + ((idx * 17) % 10) * 0.018;
      dummy.scale.setScalar(sc);
      dummy.updateMatrix();
      ballInst.setMatrixAt(idx, dummy.matrix);
      // Subtle pearl-white / warm-white / ice-pink variation like real plastic pit balls
      const palette = ['#ffffff', '#f1f5f9', '#fef2f2', '#f0f9ff'];
      tint.set(palette[idx % palette.length]);
      ballInst.setColorAt(idx, tint);
    });
    ballInst.instanceMatrix.needsUpdate = true;
    if (ballInst.instanceColor) ballInst.instanceColor.needsUpdate = true;
    cabinetGroup.add(ballInst);
  }

  // --- Wall-to-Wall Tiered Back Display Shelves Packed with Showcase Plushies (Exact ref.jpg Tokyo Vibe!!) ---
  {
    const shelfGroup = new THREE.Group();
    const shelfAcrylicMat = new THREE.MeshStandardMaterial({
      color: '#e2e8f0',
      roughness: 0.15,
      metalness: 0.1,
      transparent: true,
      opacity: 0.45,
    });
    const shelfRailMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.25, metalness: 0.8 });

    // 3 stacked showcase tiers against the back wall (z = -0.82, safely behind the playable area!)
    const shelfHeights = [0.22, 0.78, 1.34];
    const leftShowcaseSpec = {
      type: 'plushie',
      species: 'bear',
      shapeVariant: 'seated-arms',
      color: '#c68b59',
      accent: '#f5e6cc',
      radius: 0.145,
    };
    const rightShowcaseSpec = {
      type: 'plushie',
      species: 'penguin',
      shapeVariant: 'pear-wings',
      color: '#5b9bd5',
      accent: '#f0f6fc',
      radius: 0.145,
    };

    for (const sy of shelfHeights) {
      // Clear acrylic shelf plank + front chrome guard bar
      const plank = new THREE.Mesh(new THREE.BoxGeometry(width - 0.08, 0.022, 0.30), shelfAcrylicMat);
      plank.position.set(0, sy, -halfD + 0.15);
      shelfGroup.add(plank);

      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, width - 0.08, 8), shelfRailMat);
      bar.rotation.z = Math.PI / 2;
      bar.position.set(0, sy + 0.12, -halfD + 0.29);
      shelfGroup.add(bar);

      // 6 showcase plushies lined shoulder-to-shoulder across each shelf (warm caramel left, cool sky-blue right!)
      for (let i = 0; i < 6; i++) {
        const px = -0.92 + i * 0.368;
        const spec = i < 3 ? leftShowcaseSpec : rightShowcaseSpec;
        const decoPlush = buildPrizeMesh(spec);
        // Slightly dimmer decorative showcase depth so active playable prizes in front pop cleanly!
        decoPlush.scale.setScalar(0.92);
        decoPlush.position.set(px, sy + 0.16, -halfD + 0.14);
        decoPlush.rotation.y = (i < 3 ? 0.12 : -0.12) + ((i % 2) - 0.5) * 0.08;
        shelfGroup.add(decoPlush);
      }
    }
    cabinetGroup.add(shelfGroup);
  }

  // Interior brushed-aluminum bottom depth guide rails with Z-distance ticks along left & right walls
  // (gives unmistakable real-world cabinet Z-depth perspective!)
  const depthRailMat = new THREE.MeshStandardMaterial({ color: '#94a3b8', roughness: 0.35, metalness: 0.75 });
  for (const sx of [-1, 1]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.025, depth - 0.06), depthRailMat);
    rail.position.set(sx * (halfW - 0.015), 0.014, 0);
    cabinetGroup.add(rail);
    for (let z = -0.6; z <= 0.61; z += 0.3) {
      const tick = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.045, 0.016), pinkAccentMat);
      tick.position.set(sx * (halfW - 0.016), 0.026, z);
      cabinetGroup.add(tick);
    }
  }

  // --- Back Wall, Corner Pillars, Glass Panels, Overhead Marquee & LED Strips ---
  const backPanel = new THREE.Mesh(
    new THREE.BoxGeometry(width + 0.08, height + 0.08, 0.06),
    new THREE.MeshStandardMaterial({ map: makeBackPanelTexture(), roughness: 0.45 })
  );
  backPanel.position.set(0, height / 2, -halfD - 0.04);
  backPanel.receiveShadow = true;
  cabinetGroup.add(backPanel);

  // 4 sleek glossy corner pillars (slim profile so Side View is unobstructed!)
  const pillarGeo = new THREE.BoxGeometry(0.075, height + 0.14, 0.075);
  const pillarCoords = [
    [-halfW - 0.03, -halfD - 0.03],
    [halfW + 0.03, -halfD - 0.03],
    [-halfW - 0.03, halfD + 0.03],
    [halfW + 0.03, halfD + 0.03],
  ];
  for (const [px, pz] of pillarCoords) {
    const pillar = new THREE.Mesh(pillarGeo, whiteGlossMat);
    pillar.position.set(px, height / 2 + 0.02, pz);
    cabinetGroup.add(pillar);
  }

  // Interior vertical LED diode strips lining the left, right & top cabinet frames (just like ref.jpg!)
  const ledBarMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    emissive: '#ffffff',
    emissiveIntensity: 1.7,
  });
  const ledStripMeshes = [];
  const diodeGeo = new THREE.SphereGeometry(0.015, 6, 6);
  for (const sx of [-1, 1]) {
    const topBar = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.03, depth - 0.18), ledBarMat);
    topBar.position.set(sx * (halfW - 0.12), height - 0.02, 0);
    cabinetGroup.add(topBar);
    ledStripMeshes.push(topBar);

    const vertBar = new THREE.Mesh(new THREE.BoxGeometry(0.024, height - 0.10, 0.024), ledBarMat);
    vertBar.position.set(sx * (halfW - 0.02), height / 2, halfD - 0.02);
    cabinetGroup.add(vertBar);
    ledStripMeshes.push(vertBar);

    // Individual bright white/pink LED diode dots climbing the left & right front vertical frames!
    for (let y = 0.08; y < height; y += 0.115) {
      const diode = new THREE.Mesh(diodeGeo, ledBarMat);
      diode.position.set(sx * (halfW + 0.015), y, halfD + 0.055);
      cabinetGroup.add(diode);
    }
  }

  // Clear Glass Front & Side Panels with subtle diagonal arcade glass reflection streaks + Tokyo arcade bottom stickers!
  const glassTex = makeGlassReflectionTexture();
  const glassMat = new THREE.MeshBasicMaterial({
    map: glassTex,
    transparent: true,
    opacity: 0.45,
    depthWrite: false,
  });

  const frontGlass = new THREE.Mesh(new THREE.PlaneGeometry(width, height), glassMat);
  frontGlass.position.set(0, height / 2, halfD + 0.02);
  frontGlass.renderOrder = 4;
  cabinetGroup.add(frontGlass);

  // Authentic Japanese arcade decals ("おひとり様 1個まで", "¥100 / 1 PLAY") on bottom edge of front glass!
  const stickerMat = new THREE.MeshBasicMaterial({
    map: makeFrontGlassStickersTexture(),
    transparent: true,
    depthWrite: false,
  });
  const frontStickers = new THREE.Mesh(new THREE.PlaneGeometry(width, 0.62), stickerMat);
  frontStickers.position.set(0, 0.30, halfD + 0.028);
  frontStickers.renderOrder = 5;
  cabinetGroup.add(frontStickers);

  const rightGlass = new THREE.Mesh(new THREE.PlaneGeometry(depth, height), glassMat);
  rightGlass.rotation.y = Math.PI / 2;
  rightGlass.position.set(halfW + 0.02, height / 2, 0);
  rightGlass.renderOrder = 4;
  cabinetGroup.add(rightGlass);

  const leftGlass = new THREE.Mesh(new THREE.PlaneGeometry(depth, height), glassMat);
  leftGlass.rotation.y = -Math.PI / 2;
  leftGlass.position.set(-halfW - 0.02, height / 2, 0);
  leftGlass.renderOrder = 4;
  cabinetGroup.add(leftGlass);

  // Upper Canopy & Neon-Lit Marquee
  const canopy = new THREE.Mesh(
    new THREE.BoxGeometry(width + 0.24, 0.44, depth + 0.24),
    whiteGlossMat
  );
  canopy.position.set(0, height + 0.26, 0);
  cabinetGroup.add(canopy);

  const canopyPinkTrim = new THREE.Mesh(
    new THREE.BoxGeometry(width + 0.26, 0.08, depth + 0.26),
    pinkAccentMat
  );
  canopyPinkTrim.position.set(0, height + 0.48, 0);
  cabinetGroup.add(canopyPinkTrim);

  // Glowing Front Marquee Sign
  const marqueeTex = makeMarqueeTexture();
  const marqueeMat = new THREE.MeshStandardMaterial({
    map: marqueeTex,
    emissiveMap: marqueeTex,
    emissive: new THREE.Color('#ffffff'),
    emissiveIntensity: 0.78,
    roughness: 0.22,
  });
  const frontMarquee = new THREE.Mesh(new THREE.PlaneGeometry(width + 0.04, 0.36), marqueeMat);
  frontMarquee.position.set(0, height + 0.26, halfD + 0.125);
  cabinetGroup.add(frontMarquee);

  // Right Side Marquee Sign (looks awesome in Side View!)
  const sideMarquee = new THREE.Mesh(new THREE.PlaneGeometry(depth + 0.04, 0.36), marqueeMat);
  sideMarquee.rotation.y = Math.PI / 2;
  sideMarquee.position.set(halfW + 0.125, height + 0.26, 0);
  cabinetGroup.add(sideMarquee);

  // Animated Marquee Chase Bulbs along front top edge
  const chaseBulbs = [];
  const bulbGeo = new THREE.SphereGeometry(0.026, 10, 8);
  for (let i = 0; i < 11; i++) {
    const t = i / 10;
    const mat = new THREE.MeshStandardMaterial({
      color: '#fef08a',
      emissive: '#fef08a',
      emissiveIntensity: 1.0,
    });
    const bulb = new THREE.Mesh(bulbGeo, mat);
    bulb.position.set(-halfW + t * width, height + 0.06, halfD + 0.13);
    cabinetGroup.add(bulb);
    chaseBulbs.push(bulb);
  }

  // --- Overhead X/Z Rail Gantry & Sliding Carriage ---
  const railY = CABINET.gantry.railY;
  // Two fixed Z-rails on left & right interior walls
  for (const sx of [-1, 1]) {
    const sideRail = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, depth - 0.12, 12), chromeMat);
    sideRail.rotation.x = Math.PI / 2;
    sideRail.position.set(sx * (halfW - 0.08), railY, 0);
    cabinetGroup.add(sideRail);
  }

  // Moving X-bridge spanning across X, sliding along Z!
  const gantryBridge = new THREE.Group();
  gantryBridge.position.set(0, railY, CABINET.gantry.homeZ);
  cabinetGroup.add(gantryBridge);

  for (const dz of [-0.045, 0.045]) {
    const bridgeBar = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, width - 0.16, 12), chromeMat);
    bridgeBar.rotation.z = Math.PI / 2;
    bridgeBar.position.set(0, 0, dz);
    gantryBridge.add(bridgeBar);
  }
  for (const sx of [-1, 1]) {
    const endTruck = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.18), cyanAccentMat);
    endTruck.position.set(sx * (halfW - 0.08), 0, 0);
    gantryBridge.add(endTruck);
  }

  // Sliding Carriage riding along X on the bridge
  const carriageGroup = new THREE.Group();
  carriageGroup.position.set(CABINET.gantry.homeX, railY - 0.02, CABINET.gantry.homeZ);
  cabinetGroup.add(carriageGroup);

  const carriageBox = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.11, 0.22), pinkAccentMat);
  carriageBox.castShadow = true;
  carriageGroup.add(carriageBox);

  const carriageSpool = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.08, 16), chromeMat);
  carriageSpool.position.set(0, -0.06, 0);
  carriageGroup.add(carriageSpool);

  // Retractable Thick Chrome Telescoping Shaft connecting carriage to UFO head (like ref.jpg!)
  const cableMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.026, 0.026, 1.0, 14),
    chromeMat
  );
  scene.add(cableMesh);

  // --- Authentic Tokyo SEGA UFO Catcher Claw Assembly (1:1 synced with cannon-es clawHead & prongs!) ---
  const clawHeadGroup = new THREE.Group();
  scene.add(clawHeadGroup);

  // Iconic chunky glossy-white rounded-square UFO Catcher housing (like ref.jpg!)
  const ufoHousing = new THREE.Mesh(
    new THREE.BoxGeometry(0.28, 0.19, 0.21),
    whiteGlossMat
  );
  ufoHousing.position.y = 0.02;
  ufoHousing.castShadow = true;
  clawHeadGroup.add(ufoHousing);

  // Rounded glossy side caps on the UFO head
  for (const s of [-1, 1]) {
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.205, 16), whiteGlossMat);
    cap.rotation.x = Math.PI / 2;
    cap.position.set(s * 0.11, 0.02, 0);
    clawHeadGroup.add(cap);
  }

  // Front smoked-glass nameplate window ("UFO CATCHER TRIPLE DX")
  const faceplateMat = new THREE.MeshStandardMaterial({
    map: makeClawFaceplateTexture(),
    roughness: 0.18,
    metalness: 0.25,
  });
  const frontFaceplate = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.14), faceplateMat);
  frontFaceplate.position.set(0, 0.02, 0.107);
  clawHeadGroup.add(frontFaceplate);

  // Coiled white spiral power cord hugging the right side of the UFO head (iconic detail from ref.jpg!)
  for (let i = 0; i < 6; i++) {
    const coil = new THREE.Mesh(
      new THREE.TorusGeometry(0.022, 0.007, 8, 14),
      whiteGlossMat
    );
    coil.position.set(0.185, 0.08 - i * 0.028, 0);
    coil.rotation.y = Math.PI / 4;
    clawHeadGroup.add(coil);
  }

  // Subtle glowing accent ring around the lower hinge collar
  const ufoRingMat = new THREE.MeshStandardMaterial({
    color: '#00e5ff',
    emissive: '#00e5ff',
    emissiveIntensity: 0.9,
    roughness: 0.2,
  });
  const ufoRing = new THREE.Mesh(new THREE.TorusGeometry(0.10, 0.010, 8, 20), ufoRingMat);
  ufoRing.rotation.x = Math.PI / 2;
  ufoRing.position.y = -0.065;
  clawHeadGroup.add(ufoRing);

  // Dynamic shoulder chrome hinge pins (rebuilt automatically for 2-prong or 3-prong claw!)
  const shoulderPinsGroup = new THREE.Group();
  clawHeadGroup.add(shoulderPinsGroup);
  let lastPinCount = 0;

  function syncShoulderPins(prongYaws) {
    if (!Array.isArray(prongYaws) || prongYaws.length === lastPinCount) return;
    lastPinCount = prongYaws.length;
    while (shoulderPinsGroup.children.length > 0) {
      shoulderPinsGroup.remove(shoulderPinsGroup.children[0]);
    }
    for (const yaw of prongYaws) {
      const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.020, 0.020, 0.095, 12), chromeMat);
      pin.rotation.x = Math.PI / 2;
      const holder = new THREE.Group();
      holder.position.set(
        Math.cos(yaw) * CLAW_GEOM.pivotOffsetX,
        CLAW_GEOM.pivotOffsetY,
        -Math.sin(yaw) * CLAW_GEOM.pivotOffsetX
      );
      holder.rotation.y = yaw;
      holder.add(pin);
      shoulderPinsGroup.add(holder);
    }
  }

  // Crisp overhead LED floor drop-target spot directly under the claw (helps depth perception!)
  const floorIndicator = new THREE.Group();
  const targetGlowMat = new THREE.MeshBasicMaterial({
    color: '#00e5ff',
    transparent: true,
    opacity: 0.34,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const spotRing = new THREE.Mesh(new THREE.RingGeometry(0.065, 0.115, 28), targetGlowMat);
  spotRing.rotation.x = -Math.PI / 2;
  floorIndicator.add(spotRing);
  const spotDot = new THREE.Mesh(new THREE.CircleGeometry(0.024, 16), targetGlowMat);
  spotDot.rotation.x = -Math.PI / 2;
  floorIndicator.add(spotDot);
  floorIndicator.position.set(CABINET.gantry.homeX, 0.009, CABINET.gantry.homeZ);
  scene.add(floorIndicator);

  // 3D Win Celebration Confetti Burst pool (erupts from drop chute on PRIZE GET!)
  const CONFETTI_COLORS = ['#ff3b9a', '#00e5ff', '#facc15', '#4ade80', '#a855f7', '#ffffff'];
  const confettiPool = [];
  const confettiGeo = new THREE.PlaneGeometry(0.065, 0.04);
  for (let i = 0; i < 52; i++) {
    const mat = new THREE.MeshBasicMaterial({
      color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(confettiGeo, mat);
    mesh.visible = false;
    scene.add(mesh);
    confettiPool.push({
      mesh,
      vel: new THREE.Vector3(),
      rot: new THREE.Vector3(),
      life: 0,
    });
  }

  function spawnWinConfetti() {
    for (const c of confettiPool) {
      c.mesh.visible = true;
      c.mesh.position.set(
        chute.centerX + (Math.random() - 0.5) * 0.45,
        0.15 + Math.random() * 0.2,
        chute.centerZ + (Math.random() - 0.5) * 0.45
      );
      c.vel.set(
        (Math.random() - 0.5) * 2.4,
        2.6 + Math.random() * 2.1,
        (Math.random() - 0.5) * 2.2
      );
      c.rot.set(
        (Math.random() - 0.5) * 12,
        (Math.random() - 0.5) * 12,
        (Math.random() - 0.5) * 12
      );
      c.life = 2.6 + Math.random() * 1.1;
    }
  }

  function buildProngVisual() {
    // Authentic Tokyo UFO Catcher polished stainless-steel TUBULAR curved pipe arm (TubeGeometry!)
    // Built in unified local (+X outward, +Y up) prong frame so it aligns 1:1 with both 2-prong and 3-prong bodies!
    const group = new THREE.Group();
    const steelPipeMat = new THREE.MeshStandardMaterial({
      color: '#f8fafc',
      roughness: 0.12,
      metalness: 0.94,
    });
    const tipSleeveMat = new THREE.MeshStandardMaterial({
      color: '#e2e8f0',
      roughness: 0.45,
      metalness: 0.08,
      transparent: true,
      opacity: 0.88,
    });
    const tipCapMat = new THREE.MeshStandardMaterial({
      color: '#dc2626',
      roughness: 0.55,
      metalness: 0.05,
    });

    // Smooth curved stainless-steel tube following CLAW_GEOM SEGA Triple downward-tapered tips 1:1!
    const armCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, CLAW_GEOM.prongPivotLocalY, 0),
      new THREE.Vector3(0.112, 0.130, 0),
      new THREE.Vector3(0.198, 0.015, 0),
      new THREE.Vector3(0.168, -0.115, 0),
      new THREE.Vector3(0.122, -0.218, 0),
      new THREE.Vector3(0.088, -0.268, 0),
    ]);
    const tubeGeo = new THREE.TubeGeometry(armCurve, 22, 0.014, 10, false);
    const tubeMesh = new THREE.Mesh(tubeGeo, steelPipeMat);
    tubeMesh.castShadow = true;
    group.add(tubeMesh);

    // Clear frosted silicone grip tubing sleeve on the curved downward tip
    const tipCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.130, -0.202, 0),
      new THREE.Vector3(0.106, -0.242, 0),
      new THREE.Vector3(0.085, -0.272, 0),
    ]);
    const tipTube = new THREE.Mesh(new THREE.TubeGeometry(tipCurve, 10, 0.020, 10, false), tipSleeveMat);
    tipTube.castShadow = true;
    group.add(tipTube);

    // Small rounded red silicone end bumper tip
    const tipEnd = new THREE.Mesh(new THREE.SphereGeometry(0.022, 10, 8), tipCapMat);
    tipEnd.position.set(0.085, -0.272, 0);
    group.add(tipEnd);

    scene.add(group);
    return group;
  }

  const prongMeshes = [];
  function syncProngMeshes(prongBodies, prongYaws) {
    while (prongMeshes.length < prongBodies.length) {
      prongMeshes.push(buildProngVisual());
    }
    while (prongMeshes.length > prongBodies.length) {
      const removed = prongMeshes.pop();
      scene.remove(removed);
    }
    syncShoulderPins(prongYaws);
    for (let i = 0; i < prongBodies.length; i++) {
      const body = prongBodies[i];
      const mesh = prongMeshes[i];
      mesh.position.set(body.position.x, body.position.y, body.position.z);
      mesh.quaternion.set(body.quaternion.x, body.quaternion.y, body.quaternion.z, body.quaternion.w);
    }
  }

  // --- Prize Mesh Registry ---
  const prizeMeshes = new Map();
  let goldenSparkleRing = null;

  function syncPrizeMeshes(prizes) {
    const activeIds = new Set(prizes.map((p) => p.spec.id));

    // Remove meshes for prizes that were won or cleared
    for (const [id, mesh] of prizeMeshes.entries()) {
      if (!activeIds.has(id)) {
        scene.remove(mesh);
        prizeMeshes.delete(id);
      }
    }

    // Add missing & sync transforms 1:1 from cannon-es bodies
    for (const p of prizes) {
      let mesh = prizeMeshes.get(p.spec.id);
      if (!mesh) {
        mesh = buildPrizeMesh(p.spec);
        scene.add(mesh);
        prizeMeshes.set(p.spec.id, mesh);
        if (p.spec.type === 'golden') {
          goldenSparkleRing = mesh;
        }
      }
      mesh.position.set(p.body.position.x, p.body.position.y, p.body.position.z);
      mesh.quaternion.set(
        p.body.quaternion.x,
        p.body.quaternion.y,
        p.body.quaternion.z,
        p.body.quaternion.w
      );
    }
  }

  // Celebration LED & Chute Flash timers
  let celebrationTimer = 0;
  let elapsed = 0;

  function triggerWinCelebration(duration = 4.2) {
    celebrationTimer = duration;
    spawnWinConfetti();
  }

  function setCameraView(view) {
    if (cameraPresets[view]) {
      activeView = view;
    }
  }

  function setButtonVisualState({ btn1Pressed, btn2Pressed, btn1Enabled, btn2Enabled }) {
    btn1Cap.position.y = btn1Pressed ? 0.106 : 0.122;
    btn2Cap.position.y = btn2Pressed ? 0.106 : 0.122;
    btn1Cap.material.emissiveIntensity = btn1Pressed ? 1.5 : btn1Enabled ? 0.65 : 0.12;
    btn2Cap.material.emissiveIntensity = btn2Pressed ? 1.5 : btn2Enabled ? 0.65 : 0.12;
  }

  const desiredCamPos = new THREE.Vector3();
  const desiredLookAt = new THREE.Vector3();

  // Pre-play observation & zoom state + dynamic plushie-fall tracking state
  let inspectMode = 'wide'; // 'wide' | 'prizes' | 'claw'
  let zoomLevel = 0; // 0 (base) -> 1 (deep zoom)
  let focusedPrizeId = null;

  let trackedPrizeId = null;
  let trackedPrizeDropped = false;
  let postDropHoldTimer = 0;
  let trackedDropTotalTimer = 0;
  let lastMachineState = STATES.IDLE;

  const raycaster = new THREE.Raycaster();
  const pointerNdc = new THREE.Vector2();

  function clearZoomAndTracking() {
    inspectMode = 'wide';
    zoomLevel = 0;
    focusedPrizeId = null;
    trackedPrizeId = null;
    trackedPrizeDropped = false;
    postDropHoldTimer = 0;
    trackedDropTotalTimer = 0;
  }

  function setInspectMode(mode) {
    if (mode === 'wide' || mode === 'prizes' || mode === 'claw') {
      if (mode === 'wide') {
        clearZoomAndTracking();
      } else {
        // Explicit user inspect always overrides any lingering post-drop hold!
        trackedPrizeDropped = false;
        trackedPrizeId = null;
        inspectMode = mode;
        if (mode === 'claw') {
          focusedPrizeId = null;
        }
      }
    }
    return inspectMode;
  }

  function adjustZoom(delta) {
    // Explicit user zoom always breaks out of any lingering post-drop hold!
    trackedPrizeDropped = false;
    trackedPrizeId = null;
    zoomLevel = THREE.MathUtils.clamp(zoomLevel + delta * 0.24, 0, 1);
    if (zoomLevel > 0.08 && inspectMode === 'wide') {
      inspectMode = 'prizes';
    } else if (zoomLevel <= 0.04) {
      // Zooming all the way out ALWAYS resets cleanly to full wide view even if a prize was focused!
      zoomLevel = 0;
      focusedPrizeId = null;
      inspectMode = 'wide';
    }
    return zoomLevel;
  }

  function pickPrizeAtClientPoint(clientX, clientY, physics) {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointerNdc, camera);

    const targets = [];
    for (const [id, group] of prizeMeshes.entries()) {
      group.userData.prizeId = id;
      targets.push(group);
    }
    const hits = raycaster.intersectObjects(targets, true);
    if (hits.length > 0) {
      let obj = hits[0].object;
      while (obj && !obj.userData?.prizeId) obj = obj.parent;
      if (obj?.userData?.prizeId) {
        trackedPrizeDropped = false;
        trackedPrizeId = null;
        focusedPrizeId = obj.userData.prizeId;
        inspectMode = 'prizes';
        zoomLevel = Math.max(zoomLevel, 0.55);
        return physics.getPrizes().find((p) => p.spec.id === focusedPrizeId)?.spec ?? null;
      }
    }
    // Tapping empty space while zoomed in smoothly resets back to wide view!
    if (inspectMode !== 'wide' || zoomLevel > 0 || focusedPrizeId || trackedPrizeDropped) {
      clearZoomAndTracking();
    }
    return null;
  }

  function update(dt, physics, machineState = STATES.IDLE) {
    elapsed += dt;

    // Sync claw & overhead gantry visuals 1:1 from physics
    const { head, prongs: prongBodies, prongYaws } = physics.getClawBodies();
    const gantryTarget = physics.getGantryTarget();
    const prizesList = physics.getPrizes();

    // Detect state transitions for grab/fall camera tracking & auto-resetting pre-play inspect
    if (machineState !== lastMachineState) {
      if (machineState === STATES.MOVING_X) {
        inspectMode = 'wide';
        zoomLevel = 0;
        focusedPrizeId = null;
        trackedPrizeId = null;
        trackedPrizeDropped = false;
        postDropHoldTimer = 0;
      } else if (machineState === STATES.GRABBING) {
        // Lock onto the prize nearest the claw tips so we can follow it even if it falls off!
        const tipX = head.position.x;
        const tipY = head.position.y - 0.28;
        const tipZ = head.position.z;
        let bestId = null;
        let bestDist = 0.56;
        for (const p of prizesList) {
          const d = Math.hypot(
            p.body.position.x - tipX,
            p.body.position.y - tipY,
            p.body.position.z - tipZ
          );
          if (d < bestDist) {
            bestDist = d;
            bestId = p.spec.id;
          }
        }
        trackedPrizeId = bestId;
        trackedPrizeDropped = false;
        postDropHoldTimer = 0;
      } else if (machineState === STATES.IDLE && !trackedPrizeDropped) {
        trackedPrizeId = null;
      }
      lastMachineState = machineState;
    }

    // Track whether the grabbed plushie slipped out of the claw mid-lift/return!
    const trackedPrize = trackedPrizeId
      ? prizesList.find((p) => p.spec.id === trackedPrizeId) ?? null
      : null;

    if (
      trackedPrize &&
      (machineState === STATES.LIFTING || machineState === STATES.RETURNING || machineState === STATES.RELEASING)
    ) {
      const tipX = head.position.x;
      const tipY = head.position.y - 0.30;
      const tipZ = head.position.z;
      const distFromTips = Math.hypot(
        trackedPrize.body.position.x - tipX,
        trackedPrize.body.position.y - tipY,
        trackedPrize.body.position.z - tipZ
      );
      const fellBelowClaw = trackedPrize.body.position.y < tipY - 0.34 && trackedPrize.body.velocity.y < -0.22;
      if (!trackedPrizeDropped && (distFromTips > 0.56 || fellBelowClaw || machineState === STATES.RELEASING)) {
        trackedPrizeDropped = true;
        postDropHoldTimer = 1.45;
        trackedDropTotalTimer = 0;
      }
    }

    if (trackedPrizeDropped) {
      trackedDropTotalTimer += dt;
      // Hard cap (3.0s) guarantees camera NEVER gets stuck zoomed in if a plushie micro-jitters!
      if (!trackedPrize || trackedDropTotalTimer >= 3.0) {
        trackedPrizeDropped = false;
        trackedPrizeId = null;
        postDropHoldTimer = 0;
        trackedDropTotalTimer = 0;
      } else {
        const speed = Math.hypot(
          trackedPrize.body.velocity.x,
          trackedPrize.body.velocity.y,
          trackedPrize.body.velocity.z
        );
        if (speed < 0.18) {
          postDropHoldTimer = Math.max(0, postDropHoldTimer - dt);
        } else {
          postDropHoldTimer = Math.max(postDropHoldTimer, 0.9);
        }
        if (postDropHoldTimer <= 0 && machineState === STATES.IDLE) {
          trackedPrizeDropped = false;
          trackedPrizeId = null;
          trackedDropTotalTimer = 0;
        }
      }
    }

    // Determine locked Front/Side camera framing:
    // 1) Falling/tumbled plushie tracking (STAY ON PLUSHIE if it falls off!)
    // 2) Active grab/lift/return close-up tracking
    // 3) Pre-play observation zoom (WIDE / PRIZES / CLAW + wheel zoom + click-to-focus prize)
    const isActionPhase =
      machineState === STATES.GRABBING ||
      machineState === STATES.LIFTING ||
      machineState === STATES.RETURNING;

    let camSpeed = 7.2;

    if (trackedPrizeDropped && trackedPrize) {
      // Keep camera smoothly focused right on the falling & landing plushie!
      const px = THREE.MathUtils.clamp(trackedPrize.body.position.x, -0.95, 0.95);
      const py = THREE.MathUtils.clamp(trackedPrize.body.position.y, 0.18, 1.30);
      const pz = THREE.MathUtils.clamp(trackedPrize.body.position.z, -0.72, 0.72);
      desiredLookAt.set(px, py, pz);
      if (activeView === CAMERA_VIEWS.SIDE) {
        desiredCamPos.set(px + 2.65, py + 0.56, pz * 0.72);
      } else {
        desiredCamPos.set(px * 0.72, py + 0.58, pz + 2.55);
      }
      camSpeed = 5.4;
    } else if (isActionPhase) {
      // Zoomed-in close-up tracking claw tips + grabbed plushie!
      const fx = trackedPrize
        ? THREE.MathUtils.clamp((head.position.x + trackedPrize.body.position.x) * 0.5, -0.90, 0.90)
        : THREE.MathUtils.clamp(head.position.x, -0.90, 0.90);
      const fy = trackedPrize
        ? THREE.MathUtils.clamp((head.position.y - 0.18 + trackedPrize.body.position.y) * 0.5, 0.28, 1.38)
        : THREE.MathUtils.clamp(head.position.y - 0.18, 0.28, 1.38);
      const fz = trackedPrize
        ? THREE.MathUtils.clamp((head.position.z + trackedPrize.body.position.z) * 0.5, -0.68, 0.68)
        : THREE.MathUtils.clamp(head.position.z, -0.68, 0.68);
      desiredLookAt.set(fx, fy, fz);
      if (activeView === CAMERA_VIEWS.SIDE) {
        desiredCamPos.set(fx + 2.75, fy + 0.44, fz * 0.72);
      } else {
        desiredCamPos.set(fx * 0.74, fy + 0.48, fz + 2.60);
      }
      camSpeed = 5.5;
    } else if (machineState === STATES.IDLE && inspectMode === 'claw') {
      // Pre-play close-up inspection of the UFO claw head & curved 3-prong / 2-prong arms!
      const zAdj = zoomLevel * 0.55;
      const hx = head.position.x;
      const hy = head.position.y;
      const hz = head.position.z;
      desiredLookAt.set(hx, hy - 0.14, hz);
      if (activeView === CAMERA_VIEWS.SIDE) {
        desiredCamPos.set(hx + (1.88 - zAdj), hy + 0.04, hz * 0.85);
      } else {
        desiredCamPos.set(hx * 0.82, hy + 0.04, hz + (1.76 - zAdj));
      }
      camSpeed = 6.2;
    } else if (machineState === STATES.IDLE && (inspectMode === 'prizes' || zoomLevel > 0.02)) {
      // Pre-play zoomed-in strategy view of the plushie pile & chute lip (or specific clicked prize!)
      const focusPrize = focusedPrizeId
        ? prizesList.find((p) => p.spec.id === focusedPrizeId) ?? null
        : null;
      const t = inspectMode === 'prizes' ? Math.max(0.55, zoomLevel) : zoomLevel;
      if (focusPrize) {
        const px = THREE.MathUtils.clamp(focusPrize.body.position.x, -0.95, 0.95);
        const py = THREE.MathUtils.clamp(focusPrize.body.position.y, 0.18, 0.95);
        const pz = THREE.MathUtils.clamp(focusPrize.body.position.z, -0.72, 0.72);
        const dist = THREE.MathUtils.lerp(2.75, 1.65, t);
        desiredLookAt.set(px, py + 0.06, pz);
        if (activeView === CAMERA_VIEWS.SIDE) {
          desiredCamPos.set(px + dist, py + 0.52, pz * 0.75);
        } else {
          desiredCamPos.set(px * 0.75, py + 0.54, pz + dist);
        }
      } else {
        const base = cameraPresets[activeView];
        const closePos = activeView === CAMERA_VIEWS.SIDE
          ? new THREE.Vector3(2.85, 1.02, 0.04)
          : new THREE.Vector3(-0.04, 1.06, 2.62);
        const closeLook = new THREE.Vector3(-0.04, 0.34, 0.08);
        desiredCamPos.copy(base.pos).lerp(closePos, t);
        desiredLookAt.copy(base.lookAt).lerp(closeLook, t);
      }
      camSpeed = 6.4;
    } else {
      const targetPreset = cameraPresets[activeView];
      desiredCamPos.copy(targetPreset.pos);
      desiredLookAt.copy(targetPreset.lookAt);
    }

    const camLerp = 1 - Math.exp(-camSpeed * dt);
    currentCamPos.lerp(desiredCamPos, camLerp);
    currentLookAt.lerp(desiredLookAt, camLerp);
    camera.position.copy(currentCamPos);
    camera.lookAt(currentLookAt);

    // Bridge tracks claw Z smoothly; carriage tracks claw X smoothly
    const gx = THREE.MathUtils.lerp(carriageGroup.position.x, gantryTarget.x, 1 - Math.exp(-16 * dt));
    const gz = THREE.MathUtils.lerp(gantryBridge.position.z, gantryTarget.z, 1 - Math.exp(-16 * dt));
    gantryBridge.position.z = gz;
    carriageGroup.position.set(gx, railY - 0.02, gz);

    // Sync claw head & dynamic 2-prong or 3-prong arms 1:1 with physics bodies
    clawHeadGroup.position.set(head.position.x, head.position.y, head.position.z);
    clawHeadGroup.quaternion.set(head.quaternion.x, head.quaternion.y, head.quaternion.z, head.quaternion.w);
    syncProngMeshes(prongBodies, prongYaws);

    // Stretch retractable cable from carriage spool down to top of claw head
    const topAnchor = new THREE.Vector3(gx, railY - 0.06, gz);
    const botAnchor = new THREE.Vector3(head.position.x, head.position.y + CLAW_GEOM.headHeight / 2, head.position.z);
    const cableVec = botAnchor.clone().sub(topAnchor);
    const cableLen = Math.max(0.05, cableVec.length());
    cableMesh.position.copy(topAnchor).addScaledVector(cableVec, 0.5);
    cableMesh.scale.set(1, cableLen, 1);
    cableMesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), cableVec.normalize());

    // Position subtle drop indicator on floor (hide over drop chute opening)
    const overChute = head.position.x < chute.maxX && head.position.z > chute.minZ;
    floorIndicator.visible = !overChute;
    floorIndicator.position.set(head.position.x, 0.008, head.position.z);

    // Sync all prize meshes 1:1 with physics
    syncPrizeMeshes(physics.getPrizes());

    // Animate Golden Maneki-Neko sparkle halo
    if (goldenSparkleRing) {
      const sp = goldenSparkleRing.getObjectByName('goldenSparkles');
      if (sp) sp.rotation.y = elapsed * 1.8;
    }

    // Update 3D win confetti burst
    for (const c of confettiPool) {
      if (c.life <= 0) continue;
      c.life -= dt;
      if (c.life <= 0) {
        c.mesh.visible = false;
        continue;
      }
      c.vel.y -= 5.2 * dt;
      c.mesh.position.addScaledVector(c.vel, dt);
      c.mesh.rotation.x += c.rot.x * dt;
      c.mesh.rotation.y += c.rot.y * dt;
      c.mesh.rotation.z += c.rot.z * dt;
    }

    // Animate marquee chase bulbs
    for (let i = 0; i < chaseBulbs.length; i++) {
      const wave = Math.sin(elapsed * 8.0 - i * 0.75) * 0.5 + 0.5;
      if (celebrationTimer > 0) {
        const hue = (elapsed * 1.4 + i * 0.09) % 1;
        chaseBulbs[i].material.color.setHSL(hue, 1.0, 0.62);
        chaseBulbs[i].material.emissive.setHSL(hue, 1.0, 0.55);
        chaseBulbs[i].material.emissiveIntensity = 1.8;
      } else {
        chaseBulbs[i].material.color.set('#fef08a');
        chaseBulbs[i].material.emissive.set('#fef08a');
        chaseBulbs[i].material.emissiveIntensity = 0.35 + wave * 1.1;
      }
    }

    // Interior LEDs: crisp white normally, flashing rainbow lightshow on WIN!
    if (celebrationTimer > 0) {
      celebrationTimer = Math.max(0, celebrationTimer - dt);
      const h1 = (elapsed * 1.6) % 1;
      const h2 = (elapsed * 1.6 + 0.45) % 1;
      const pulse = 0.75 + 0.45 * Math.sin(elapsed * 22);
      ledLeft.color.setHSL(h1, 1.0, 0.58);
      ledRight.color.setHSL(h2, 1.0, 0.58);
      ledLeft.intensity = 2.8 * pulse;
      ledRight.intensity = 2.8 * pulse;
      ledBarMat.emissive.setHSL(h1, 1.0, 0.6);
      ledBarMat.emissiveIntensity = 2.6 * pulse;
      sensorMat.emissive.setHSL(h2, 1.0, 0.55);
      sensorMat.emissiveIntensity = 3.0;
      ufoRingMat.emissive.setHSL(h1, 1.0, 0.55);
    } else {
      ledLeft.color.set('#fff7ed');
      ledRight.color.set('#e0f2fe');
      ledLeft.intensity = 0.85;
      ledRight.intensity = 0.85;
      ledBarMat.emissive.set('#ffffff');
      ledBarMat.emissiveIntensity = 1.4;
      sensorMat.emissive.set('#06b6d4');
      sensorMat.emissiveIntensity = 1.3 + 0.35 * Math.sin(elapsed * 4.0);
      ufoRingMat.emissive.set('#00e5ff');
    }

    // Update live 3D zoomed-in prize showcase on the GET screen when active!
    if (showcaseState.active && showcaseState.renderer && showcaseState.prizeGroup) {
      showcaseState.prizeGroup.rotation.y += dt * 1.45;
      showcaseState.prizeGroup.position.y = Math.sin(elapsed * 3.4) * 0.035;
      showcaseState.renderer.render(showcaseState.scene, showcaseState.camera);
    }

    // Update live 3D Trophy Shelf display (group photo or zoomed-in single prize inspect!)
    if (shelfState.active && shelfState.renderer) {
      if (shelfState.mode === 'single' && shelfState.focusGroup) {
        shelfState.focusGroup.rotation.y += dt * 1.15;
        shelfState.focusGroup.position.y = Math.sin(elapsed * 2.8) * 0.028;
      } else if (shelfState.mode === 'group' && shelfState.groupRoot) {
        // Gentle subtle turntable sway so all prizes shimmer alive on the collector's shelf
        shelfState.groupRoot.rotation.y = Math.sin(elapsed * 0.65) * 0.07;
      }
      shelfState.renderer.render(shelfState.scene, shelfState.camera);
    }

    renderer.render(scene, camera);
  }

  // --- Live Zoomed-In 3D Prize Turntable Showcase for the "★ PRIZE GET!! ★" Celebration Screen ---
  const showcaseState = {
    active: false,
    renderer: null,
    scene: null,
    camera: null,
    prizeGroup: null,
    canvas: null,
  };

  function mountPrizeShowcase(prizeSpec, hostElement) {
    if (!prizeSpec || !hostElement) return false;
    try {
      if (!showcaseState.renderer) {
        const scCanvas = document.createElement('canvas');
        scCanvas.width = 180;
        scCanvas.height = 180;
        scCanvas.className = 'win-3d-canvas';

        const scRenderer = new THREE.WebGLRenderer({
          canvas: scCanvas,
          alpha: true,
          antialias: true,
        });
        scRenderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        scRenderer.setSize(180, 180, false);

        const scScene = new THREE.Scene();
        const scCam = new THREE.PerspectiveCamera(34, 1, 0.1, 10);
        scCam.position.set(0, 0.22, 1.12);
        scCam.lookAt(0, 0.04, 0);

        scScene.add(new THREE.HemisphereLight('#ffffff', '#475569', 1.15));
        const key = new THREE.DirectionalLight('#ffffff', 2.4);
        key.position.set(1.2, 2.2, 1.8);
        scScene.add(key);
        const rim = new THREE.DirectionalLight('#ff77c8', 1.2);
        rim.position.set(-1.4, 0.8, -1.2);
        scScene.add(rim);

        showcaseState.renderer = scRenderer;
        showcaseState.scene = scScene;
        showcaseState.camera = scCam;
        showcaseState.canvas = scCanvas;
      }

      if (showcaseState.prizeGroup) {
        showcaseState.scene.remove(showcaseState.prizeGroup);
        showcaseState.prizeGroup = null;
      }

      const prizeGroup = new THREE.Group();
      const mesh = buildPrizeMesh(prizeSpec);
      const box = new THREE.Box3().setFromObject(mesh);
      const center = box.getCenter(new THREE.Vector3());
      const size = box.getSize(new THREE.Vector3());
      const maxDim = Math.max(size.x, size.y, size.z, 0.25);
      const scale = 0.58 / maxDim;
      mesh.position.sub(center);
      const innerPivot = new THREE.Group();
      innerPivot.add(mesh);
      innerPivot.scale.setScalar(scale);
      prizeGroup.add(innerPivot);
      showcaseState.scene.add(prizeGroup);

      hostElement.replaceChildren(showcaseState.canvas);
      showcaseState.prizeGroup = prizeGroup;
      showcaseState.active = true;
      showcaseState.renderer.render(showcaseState.scene, showcaseState.camera);
      return true;
    } catch {
      return false;
    }
  }

  function unmountPrizeShowcase() {
    showcaseState.active = false;
    if (showcaseState.scene && showcaseState.prizeGroup) {
      showcaseState.scene.remove(showcaseState.prizeGroup);
      showcaseState.prizeGroup = null;
    }
  }

  // --- Live 3D Trophy Shelf Showcase (Group Photo of ALL Prizes + Click-to-Zoom Large 3D Inspect!) ---
  const shelfState = {
    active: false,
    mode: 'group',
    renderer: null,
    scene: null,
    camera: null,
    canvas: null,
    groupRoot: null,
    focusGroup: null,
  };

  function makeSilhouettePrizeMesh(spec) {
    const mesh = buildPrizeMesh(spec);
    const silMat = new THREE.MeshStandardMaterial({
      color: '#1e293b',
      roughness: 0.75,
      metalness: 0.15,
      transparent: true,
      opacity: 0.42,
    });
    mesh.traverse((child) => {
      if (child.isMesh) {
        child.material = silMat;
      }
    });
    return mesh;
  }

  function mountShelfShowcase(trophyShelf, hostElement, focusPrizeId = null) {
    if (!Array.isArray(trophyShelf) || !hostElement) return false;
    try {
      if (!shelfState.renderer) {
        const shCanvas = document.createElement('canvas');
        shCanvas.width = 780;
        shCanvas.height = 275;
        shCanvas.className = 'shelf-3d-canvas';

        const shRenderer = new THREE.WebGLRenderer({
          canvas: shCanvas,
          alpha: true,
          antialias: true,
        });
        shRenderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        shRenderer.setSize(780, 275, false);
        shRenderer.toneMapping = THREE.ACESFilmicToneMapping;
        shRenderer.toneMappingExposure = 1.18;

        const shScene = new THREE.Scene();
        shScene.environment = scene.environment;

        const shCam = new THREE.PerspectiveCamera(26, 780 / 275, 0.1, 20);
        shScene.add(new THREE.HemisphereLight('#ffffff', '#334155', 1.25));
        const key = new THREE.DirectionalLight('#fffaf0', 2.65);
        key.position.set(1.6, 3.0, 2.8);
        shScene.add(key);
        const rim = new THREE.DirectionalLight('#93c5fd', 0.95);
        rim.position.set(-2.0, 1.4, -1.6);
        shScene.add(rim);

        shelfState.renderer = shRenderer;
        shelfState.scene = shScene;
        shelfState.camera = shCam;
        shelfState.canvas = shCanvas;
      }

      if (shelfState.groupRoot) {
        shelfState.scene.remove(shelfState.groupRoot);
        shelfState.groupRoot = null;
      }
      if (shelfState.focusGroup) {
        shelfState.scene.remove(shelfState.focusGroup);
        shelfState.focusGroup = null;
      }

      const focusItem = focusPrizeId
        ? trophyShelf.find((item) => item.id === focusPrizeId && (item.won || (item.count ?? 0) > 0))
        : null;

      if (focusItem) {
        // HUGE CLOSE-UP 3D TURNTABLE INSPECT MODE when clicking any won prize on the shelf!
        shelfState.mode = 'single';
        shelfState.camera.fov = 26;
        shelfState.camera.position.set(0, 0.14, 1.24);
        shelfState.camera.lookAt(0, 0.02, 0);
        shelfState.camera.updateProjectionMatrix();

        const focusGroup = new THREE.Group();
        const mesh = buildPrizeMesh(focusItem);
        const box = new THREE.Box3().setFromObject(mesh);
        const center = box.getCenter(new THREE.Vector3());
        const size = box.getSize(new THREE.Vector3());
        const maxDim = Math.max(size.x, size.y, size.z, 0.25);
        // Scale generously so even tall-eared bunnies & wide pillows fit cleanly top-to-bottom without clipping!
        const scale = Math.min(0.46 / Math.max(size.y, 0.25), 0.72 / maxDim);
        mesh.position.sub(center);
        const inner = new THREE.Group();
        inner.add(mesh);
        inner.scale.setScalar(scale);
        inner.position.y = 0.04;
        focusGroup.add(inner);

        // Sleek collector turntable pedestal beneath the zoomed-in prize
        const disc = new THREE.Mesh(
          new THREE.CylinderGeometry(0.32, 0.36, 0.045, 32),
          new THREE.MeshStandardMaterial({ color: '#272c38', roughness: 0.28, metalness: 0.55 })
        );
        disc.position.y = -0.23;
        focusGroup.add(disc);
        const discRing = new THREE.Mesh(
          new THREE.TorusGeometry(0.33, 0.009, 8, 36),
          new THREE.MeshBasicMaterial({ color: focusItem.rarity === 'Ultra Rare' ? '#f59e0b' : '#38bdf8' })
        );
        discRing.rotation.x = Math.PI / 2;
        discRing.position.y = -0.208;
        focusGroup.add(discRing);

        shelfState.scene.add(focusGroup);
        shelfState.focusGroup = focusGroup;
      } else {
        // BIG ZOOMED-IN GROUP SHELF PHOTO — all 5 front & 5 back prizes framed cleanly without edge clipping!
        shelfState.mode = 'group';
        shelfState.camera.fov = 26;
        shelfState.camera.position.set(0, 0.44, 2.48);
        shelfState.camera.lookAt(0, 0.11, 0);
        shelfState.camera.updateProjectionMatrix();

        const groupRoot = new THREE.Group();
        const shelfWoodMat = new THREE.MeshStandardMaterial({
          color: '#2d3340',
          roughness: 0.34,
          metalness: 0.28,
        });
        const shelfTrimMat = new THREE.MeshStandardMaterial({
          color: '#d97706',
          roughness: 0.3,
          metalness: 0.5,
        });

        // Compact 2-tier museum collector shelf filling the camera frame
        const frontPlank = new THREE.Mesh(new THREE.BoxGeometry(2.72, 0.055, 0.58), shelfWoodMat);
        frontPlank.position.set(0, -0.24, 0.25);
        groupRoot.add(frontPlank);
        const frontStrip = new THREE.Mesh(new THREE.BoxGeometry(2.72, 0.014, 0.015), shelfTrimMat);
        frontStrip.position.set(0, -0.21, 0.54);
        groupRoot.add(frontStrip);

        const backPlank = new THREE.Mesh(new THREE.BoxGeometry(2.72, 0.055, 0.58), shelfWoodMat);
        backPlank.position.set(0, 0.15, -0.30);
        groupRoot.add(backPlank);
        const backStrip = new THREE.Mesh(new THREE.BoxGeometry(2.72, 0.014, 0.015), shelfTrimMat);
        backStrip.position.set(0, 0.18, -0.01);
        groupRoot.add(backStrip);

        // Arrange all prizes big & proud across 2 tight rows (5 front, 5 back)
        const halfCount = Math.ceil(trophyShelf.length / 2);
        trophyShelf.forEach((item, idx) => {
          const isBack = idx >= halfCount;
          const rowIdx = isBack ? idx - halfCount : idx;
          const rowTotal = isBack ? trophyShelf.length - halfCount : halfCount;
          const spanX = 2.02;
          const x = rowTotal > 1 ? -spanX / 2 + (rowIdx / (rowTotal - 1)) * spanX : 0;
          const baseY = isBack ? 0.18 : -0.21;
          const z = isBack ? -0.28 : 0.25;

          const won = Boolean(item.won || (item.count ?? 0) > 0);
          const mesh = won ? buildPrizeMesh(item) : makeSilhouettePrizeMesh(item);
          const box = new THREE.Box3().setFromObject(mesh);
          const size = box.getSize(new THREE.Vector3());
          const maxDim = Math.max(size.x, size.y, size.z, 0.25);
          const scale = 0.64 / maxDim;
          mesh.scale.setScalar(scale);

          // Rest each prize cleanly on top of its shelf plank!
          const scaledBox = new THREE.Box3().setFromObject(mesh);
          const center = scaledBox.getCenter(new THREE.Vector3());
          mesh.position.set(x - center.x, baseY - scaledBox.min.y, z - center.z);
          mesh.rotation.y = (idx % 2 === 0 ? 0.16 : -0.16);
          groupRoot.add(mesh);
        });

        shelfState.scene.add(groupRoot);
        shelfState.groupRoot = groupRoot;
      }

      hostElement.replaceChildren(shelfState.canvas);
      shelfState.active = true;
      shelfState.renderer.render(shelfState.scene, shelfState.camera);
      return true;
    } catch {
      return false;
    }
  }

  function unmountShelfShowcase() {
    shelfState.active = false;
    if (shelfState.scene && shelfState.groupRoot) {
      shelfState.scene.remove(shelfState.groupRoot);
      shelfState.groupRoot = null;
    }
    if (shelfState.scene && shelfState.focusGroup) {
      shelfState.scene.remove(shelfState.focusGroup);
      shelfState.focusGroup = null;
    }
  }

  function resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    applyResponsiveFov();
    renderer.setSize(w, h, false);
  }

  window.addEventListener('resize', resize);

  function renderReplayFrame(dt, frame, wonPrizeId = null) {
    if (!frame) return;
    elapsed += dt;

    // Sync gantry & claw head from recorded replay snapshot
    const gx = frame.gantry.x;
    const gz = frame.gantry.z;
    gantryBridge.position.z = gz;
    carriageGroup.position.set(gx, railY - 0.02, gz);

    const [hx, hy, hz] = frame.head.p;
    const [hqx, hqy, hqz, hqw] = frame.head.q;
    clawHeadGroup.position.set(hx, hy, hz);
    clawHeadGroup.quaternion.set(hqx, hqy, hqz, hqw);

    // Sync 2 or 3 prongs from replay snapshot
    const fakeBodies = frame.prongs.map((pr) => ({
      position: { x: pr.p[0], y: pr.p[1], z: pr.p[2] },
      quaternion: { x: pr.q[0], y: pr.q[1], z: pr.q[2], w: pr.q[3] },
    }));
    syncProngMeshes(fakeBodies, frame.prongYaws);

    // Stretch cable cleanly
    const topAnchor = new THREE.Vector3(gx, railY - 0.06, gz);
    const botAnchor = new THREE.Vector3(hx, hy + CLAW_GEOM.headHeight / 2, hz);
    const cableVec = botAnchor.clone().sub(topAnchor);
    const cableLen = Math.max(0.05, cableVec.length());
    cableMesh.position.copy(topAnchor).addScaledVector(cableVec, 0.5);
    cableMesh.scale.set(1, cableLen, 1);
    cableMesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), cableVec.normalize());

    // Sync all recorded prizes (including the won prize falling into the chute!)
    const fakePrizes = frame.prizes.map((pr) => ({
      spec: pr.spec,
      body: {
        position: { x: pr.p[0], y: pr.p[1], z: pr.p[2] },
        quaternion: { x: pr.q[0], y: pr.q[1], z: pr.q[2], w: pr.q[3] },
      },
    }));
    syncPrizeMeshes(fakePrizes);

    // Dramatic replay close-up tracking camera following the winning prize (and claw) in Front or Side view!
    const wonPr = wonPrizeId ? frame.prizes.find((p) => p.spec.id === wonPrizeId) : null;
    const fx = wonPr
      ? THREE.MathUtils.clamp((hx * 0.35 + wonPr.p[0] * 0.65), -0.95, 0.95)
      : THREE.MathUtils.clamp(hx, -0.90, 0.90);
    const fy = wonPr
      ? THREE.MathUtils.clamp((hy - 0.16) * 0.35 + wonPr.p[1] * 0.65, 0.15, 1.35)
      : THREE.MathUtils.clamp(hy - 0.18, 0.25, 1.35);
    const fz = wonPr
      ? THREE.MathUtils.clamp((hz * 0.35 + wonPr.p[2] * 0.65), -0.72, 0.72)
      : THREE.MathUtils.clamp(hz, -0.68, 0.68);
    desiredLookAt.set(fx, fy, fz);
    if (activeView === CAMERA_VIEWS.SIDE) {
      desiredCamPos.set(fx + 2.75, fy + 0.48, fz * 0.72);
    } else {
      desiredCamPos.set(fx * 0.72, fy + 0.50, fz + 2.65);
    }
    const camLerp = 1 - Math.exp(-6.0 * dt);
    currentCamPos.lerp(desiredCamPos, camLerp);
    currentLookAt.lerp(desiredLookAt, camLerp);
    camera.position.copy(currentCamPos);
    camera.lookAt(currentLookAt);

    // Update confetti if celebrating at end of replay
    for (const c of confettiPool) {
      if (c.life <= 0) continue;
      c.life -= dt;
      if (c.life <= 0) {
        c.mesh.visible = false;
        continue;
      }
      c.vel.y -= 5.2 * dt;
      c.mesh.position.addScaledVector(c.vel, dt);
      c.mesh.rotation.x += c.rot.x * dt;
      c.mesh.rotation.y += c.rot.y * dt;
      c.mesh.rotation.z += c.rot.z * dt;
    }

    renderer.render(scene, camera);
  }

  return {
    scene,
    camera,
    renderer,
    update,
    renderReplayFrame,
    resize,
    setCameraView,
    getCameraView: () => activeView,
    setInspectMode,
    getInspectMode: () => inspectMode,
    adjustZoom,
    getZoomLevel: () => zoomLevel,
    clearZoomAndTracking,
    pickPrizeAtClientPoint,
    getCameraFocusState: () => ({
      inspectMode,
      zoomLevel,
      focusedPrizeId,
      trackedPrizeId,
      trackedPrizeDropped,
    }),
    triggerWinCelebration,
    setButtonVisualState,
    mountPrizeShowcase,
    unmountPrizeShowcase,
    mountShelfShowcase,
    unmountShelfShowcase,
    isCelebrating: () => celebrationTimer > 0,
  };
}
