import * as THREE from 'three';
import { CABINET, CAMERA_VIEWS } from './config.js';
import { CLAW_GEOM } from './physics.js';

// Procedural high-DPI canvas texture helpers
function makeMarqueeTexture() {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 256;
  const ctx = c.getContext('2d');

  // Glossy neon arcade gradient backdrop
  const bg = ctx.createLinearGradient(0, 0, 1024, 256);
  bg.addColorStop(0, '#ff1e8e');
  bg.addColorStop(0.5, '#7c3aed');
  bg.addColorStop(1, '#06b6d4');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 1024, 256);

  // Subtle diagonal arcade stripes
  ctx.save();
  ctx.globalAlpha = 0.14;
  ctx.fillStyle = '#ffffff';
  for (let x = -256; x < 1280; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + 28, 0);
    ctx.lineTo(x - 100, 256);
    ctx.lineTo(x - 128, 256);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // Inner neon border
  ctx.strokeStyle = '#fef08a';
  ctx.lineWidth = 10;
  ctx.strokeRect(18, 18, 988, 220);

  // Star accents
  ctx.fillStyle = '#fef08a';
  ctx.font = 'bold 58px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('★', 95, 118);
  ctx.fillText('★', 929, 118);

  // Main English title
  ctx.shadowColor = '#00e5ff';
  ctx.shadowBlur = 24;
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 84px system-ui, -apple-system, sans-serif';
  ctx.fillText('UFO CATCHER DX', 512, 108);

  // Katakana subtitle
  ctx.shadowColor = '#ff3b9a';
  ctx.shadowBlur = 14;
  ctx.fillStyle = '#fef08a';
  ctx.font = 'bold 34px system-ui, sans-serif';
  ctx.fillText('ユーフォーキャッチャー  •  ¥100 / 1 PLAY', 512, 188);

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
    // Authentic BIG Japanese Namco Arcade Plushie (plump velvet fabric, stubby arms/feet, sparkle eyes, paper prize tag!)
    const r = spec.radius || 0.18;
    const bodyMat = new THREE.MeshStandardMaterial({
      color: spec.color,
      roughness: 0.92,
      metalness: 0.0,
    });
    const accentMat = new THREE.MeshStandardMaterial({
      color: spec.accent,
      roughness: 0.94,
      metalness: 0.0,
    });
    const eyeMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.12, metalness: 0.1 });
    const glintMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });
    const blushMat = new THREE.MeshStandardMaterial({ color: '#fb7185', roughness: 0.85 });
    const beakMat = new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.55 });
    const bowtieMat = new THREE.MeshStandardMaterial({ color: '#ef4444', roughness: 0.6 });

    // Plump huggable plush belly body
    const body = new THREE.Mesh(new THREE.SphereGeometry(r, 22, 18), bodyMat);
    body.scale.set(1.04, 0.98, 1.02);
    body.position.set(0, -0.02, 0);
    body.castShadow = true;
    body.receiveShadow = true;
    root.add(body);

    // Soft pastel belly patch
    const belly = new THREE.Mesh(new THREE.SphereGeometry(r * 0.68, 16, 12), accentMat);
    belly.scale.set(0.95, 0.95, 0.68);
    belly.position.set(0, -0.02, r * 0.52);
    root.add(belly);

    // Little stubby plush arms & sitting feet (gives unmistakable BIG arcade plush silhouette!)
    for (const s of [-1, 1]) {
      const arm = new THREE.Mesh(new THREE.SphereGeometry(r * 0.28, 12, 10), bodyMat);
      arm.scale.set(spec.species === 'penguin' ? 0.55 : 0.9, 1.15, 0.85);
      arm.position.set(s * r * 0.88, 0.06, r * 0.22);
      arm.rotation.z = s * 0.55;
      arm.castShadow = true;
      root.add(arm);

      const foot = new THREE.Mesh(
        new THREE.SphereGeometry(r * 0.30, 12, 10),
        spec.species === 'penguin' ? beakMat : accentMat
      );
      foot.scale.set(0.95, 0.65, 1.25);
      foot.position.set(s * r * 0.46, -r * 0.72, r * 0.46);
      foot.castShadow = true;
      root.add(foot);
    }

    // Fluffy tail on back
    const tail = new THREE.Mesh(new THREE.SphereGeometry(r * 0.26, 10, 8), accentMat);
    tail.position.set(0, -r * 0.35, -r * 0.88);
    root.add(tail);

    // Oversized kawaii plush head
    const headR = r * 0.78;
    const head = new THREE.Mesh(new THREE.SphereGeometry(headR, 22, 18), bodyMat);
    head.scale.set(1.06, 0.96, 1.0);
    head.position.set(0, r * 1.12, 0.02);
    head.castShadow = true;
    head.receiveShadow = true;
    root.add(head);

    // Species-specific cute face details
    if (spec.species === 'penguin') {
      const beak = new THREE.Mesh(new THREE.ConeGeometry(headR * 0.22, headR * 0.34, 12), beakMat);
      beak.rotation.x = Math.PI / 2;
      beak.position.set(0, r * 1.04, 0.02 + headR * 0.96);
      root.add(beak);
    } else {
      const muzzle = new THREE.Mesh(new THREE.SphereGeometry(headR * 0.44, 14, 10), accentMat);
      muzzle.scale.set(1.1, 0.85, 0.75);
      muzzle.position.set(0, r * 1.03, 0.02 + headR * 0.78);
      root.add(muzzle);

      const nose = new THREE.Mesh(new THREE.SphereGeometry(headR * 0.11, 10, 8), eyeMat);
      nose.scale.set(1.2, 0.8, 0.8);
      nose.position.set(0, r * 1.09, 0.02 + headR * 1.06);
      root.add(nose);
    }

    if (spec.species === 'bear') {
      // Cute red arcade plush bowtie on Caramel Kuma!
      for (const s of [-1, 1]) {
        const bow = new THREE.Mesh(new THREE.ConeGeometry(r * 0.16, r * 0.26, 8), bowtieMat);
        bow.rotation.z = s * Math.PI / 2;
        bow.position.set(s * r * 0.14, r * 0.42, r * 0.68);
        root.add(bow);
      }
    }

    // Glossy button eyes with cute white anime sparkle glints & rosy cheeks
    for (const s of [-1, 1]) {
      const eyeY = spec.species === 'frog' ? r * 1.54 : r * 1.20;
      const eyeZ = spec.species === 'frog' ? 0.02 + headR * 0.62 : 0.02 + headR * 0.88;
      const eye = new THREE.Mesh(new THREE.SphereGeometry(headR * 0.14, 12, 10), eyeMat);
      eye.position.set(s * headR * 0.40, eyeY, eyeZ);
      root.add(eye);

      const glint = new THREE.Mesh(new THREE.SphereGeometry(headR * 0.048, 8, 6), glintMat);
      glint.position.set(s * headR * 0.40 + 0.008, eyeY + 0.01, eyeZ + headR * 0.11);
      root.add(glint);

      const blush = new THREE.Mesh(new THREE.SphereGeometry(headR * 0.14, 10, 8), blushMat);
      blush.scale.set(1.3, 0.65, 0.45);
      blush.position.set(s * headR * 0.58, r * 1.06, 0.02 + headR * 0.78);
      root.add(blush);
    }

    // Species-styled ears
    const earY = spec.species === 'bunny' ? r * 1.92 : r * 1.72;
    const earR = spec.species === 'bunny' ? r * 0.30 : r * 0.28;
    for (const s of [-1, 1]) {
      if (spec.species === 'shiba') {
        const ear = new THREE.Mesh(new THREE.ConeGeometry(earR * 0.85, earR * 1.8, 12), bodyMat);
        ear.position.set(s * r * 0.52, earY, 0.01);
        ear.rotation.z = -s * 0.24;
        ear.castShadow = true;
        root.add(ear);
      } else if (spec.species !== 'penguin') {
        const ear = new THREE.Mesh(new THREE.SphereGeometry(earR, 14, 12), bodyMat);
        if (spec.species === 'bunny') {
          ear.scale.set(0.68, 1.85, 0.58);
          ear.rotation.z = -s * 0.18;
        }
        ear.position.set(s * r * 0.52, earY, 0.01);
        ear.castShadow = true;
        root.add(ear);
      }
    }

    // Iconic Japanese Namco / Banpresto dangling white paper arcade prize tag!
    const tagMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.065, 0.088, 0.008),
      new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.4 })
    );
    tagMesh.position.set(r * 0.74, r * 1.48, 0.05);
    tagMesh.rotation.z = -0.32;
    tagMesh.rotation.y = 0.25;
    root.add(tagMesh);
    const tagStripe = new THREE.Mesh(
      new THREE.BoxGeometry(0.055, 0.018, 0.01),
      new THREE.MeshBasicMaterial({ color: '#ff2e93' })
    );
    tagStripe.position.set(r * 0.74, r * 1.505, 0.05);
    tagStripe.rotation.z = -0.32;
    tagStripe.rotation.y = 0.25;
    root.add(tagStripe);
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
  scene.background = new THREE.Color('#0c1224');
  scene.fog = new THREE.Fog('#0c1224', 10.5, 24);
  scene.environment = makeStudioEnvTexture(renderer);

  const camera = new THREE.PerspectiveCamera(42, window.innerWidth / window.innerHeight, 0.1, 45);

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

  // 3D Arcade Button 1 (Pink) & Button 2 (Cyan) mounted flush on sloped consoleDeck
  const btn1Base = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.115, 0.035, 20), darkMetalMat);
  btn1Base.position.set(-0.33, 0.09, 0.03);
  consoleDeck.add(btn1Base);
  const btn1Cap = new THREE.Mesh(
    new THREE.CylinderGeometry(0.085, 0.088, 0.048, 20),
    new THREE.MeshStandardMaterial({
      color: '#ff2e93',
      emissive: '#ff2e93',
      emissiveIntensity: 0.55,
      roughness: 0.2,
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
      color: '#00d4ff',
      emissive: '#00d4ff',
      emissiveIntensity: 0.55,
      roughness: 0.2,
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

  // Interior vertical LED light bars along the front-left & front-right inner corners
  const ledBarMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    emissive: '#ffffff',
    emissiveIntensity: 1.5,
  });
  const ledStripMeshes = [];
  for (const sx of [-1, 1]) {
    // Overhead ceiling LED bar
    const topBar = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.03, depth - 0.18), ledBarMat);
    topBar.position.set(sx * (halfW - 0.12), height - 0.02, 0);
    cabinetGroup.add(topBar);
    ledStripMeshes.push(topBar);

    // Corner vertical LED accent bar
    const vertBar = new THREE.Mesh(new THREE.BoxGeometry(0.028, height - 0.16, 0.028), ledBarMat);
    vertBar.position.set(sx * (halfW - 0.02), height / 2, halfD - 0.02);
    cabinetGroup.add(vertBar);
    ledStripMeshes.push(vertBar);
  }

  // Clear Glass Front & Side Panels with subtle diagonal arcade glass reflection streaks for real 3D glass depth!
  const glassTex = makeGlassReflectionTexture();
  const glassMat = new THREE.MeshBasicMaterial({
    map: glassTex,
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
  });

  const frontGlass = new THREE.Mesh(new THREE.PlaneGeometry(width, height), glassMat);
  frontGlass.position.set(0, height / 2, halfD + 0.02);
  frontGlass.renderOrder = 4;
  cabinetGroup.add(frontGlass);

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

  // Retractable Cable / Telescoping Rod connecting carriage to claw head
  const cableMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.013, 0.013, 1.0, 10),
    chromeMat
  );
  scene.add(cableMesh);

  // --- 3D Claw Assembly (1:1 synced with cannon-es clawHead & prongs!) ---
  const clawHeadGroup = new THREE.Group();
  scene.add(clawHeadGroup);

  // Glossy UFO Dome Head
  const ufoDome = new THREE.Mesh(
    new THREE.CylinderGeometry(CLAW_GEOM.headRadius * 0.85, CLAW_GEOM.headRadius, CLAW_GEOM.headHeight, 24),
    whiteGlossMat
  );
  ufoDome.castShadow = true;
  clawHeadGroup.add(ufoDome);

  // Glowing neon collar ring on UFO head
  const ufoRingMat = new THREE.MeshStandardMaterial({
    color: '#00e5ff',
    emissive: '#00e5ff',
    emissiveIntensity: 1.1,
    roughness: 0.2,
  });
  const ufoRing = new THREE.Mesh(new THREE.TorusGeometry(CLAW_GEOM.headRadius * 0.96, 0.015, 10, 24), ufoRingMat);
  ufoRing.rotation.x = Math.PI / 2;
  ufoRing.position.y = 0.01;
  clawHeadGroup.add(ufoRing);

  // Shoulder hinge pins
  for (const s of [-1, 1]) {
    const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.11, 12), chromeMat);
    pin.rotation.x = Math.PI / 2;
    pin.position.set(s * CLAW_GEOM.pivotOffsetX, CLAW_GEOM.pivotOffsetY, 0);
    clawHeadGroup.add(pin);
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

  function buildProngVisual(side) {
    // Sleek realistic Japanese Namco Clena / SEGA curved stainless-steel C-blade arms + silicone grip tip sleeves!
    const group = new THREE.Group();
    const steelBladeMat = new THREE.MeshStandardMaterial({
      color: '#f1f5f9',
      roughness: 0.14,
      metalness: 0.92,
    });
    const rubberTipMat = new THREE.MeshStandardMaterial({
      color: '#ff2e93',
      roughness: 0.62,
      metalness: 0.04,
    });

    CLAW_GEOM.segments.forEach((seg, idx) => {
      const isTip = idx === CLAW_GEOM.segments.length - 1;
      if (isTip) {
        // Rounded translucent-style silicone rubber grip sleeve on the curved steel tip
        const tipMesh = new THREE.Mesh(
          new THREE.BoxGeometry(seg.hx * 2, seg.hy * 1.9, seg.hz * 1.95),
          rubberTipMat
        );
        tipMesh.position.set(side * seg.cx, seg.cy, 0);
        tipMesh.rotation.z = side * seg.rotZ;
        tipMesh.castShadow = true;
        group.add(tipMesh);
      } else {
        // Slender gleaming stainless-steel flat curved crane arm blade
        const blade = new THREE.Mesh(
          new THREE.BoxGeometry(seg.hx * 1.85, seg.hy * 2.04, seg.hz * 1.8),
          steelBladeMat
        );
        blade.position.set(side * seg.cx, seg.cy, 0);
        blade.rotation.z = side * seg.rotZ;
        blade.castShadow = true;
        group.add(blade);
      }
    });

    // Sleek curved chrome knuckle pin at arm bend
    const elbow = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.068, 12), chromeMat);
    elbow.rotation.x = Math.PI / 2;
    elbow.position.set(side * 0.21, 0.01, 0);
    group.add(elbow);

    scene.add(group);
    return group;
  }

  const leftProngMesh = buildProngVisual(-1);
  const rightProngMesh = buildProngVisual(+1);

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

  function update(dt, physics) {
    elapsed += dt;

    // Smoothly interpolate locked camera between Front View and Side View
    const targetPreset = cameraPresets[activeView];
    const camLerp = 1 - Math.exp(-8.5 * dt);
    currentCamPos.lerp(targetPreset.pos, camLerp);
    currentLookAt.lerp(targetPreset.lookAt, camLerp);
    camera.position.copy(currentCamPos);
    camera.lookAt(currentLookAt);

    // Sync claw & overhead gantry visuals 1:1 from physics
    const { head, leftProng, rightProng } = physics.getClawBodies();
    const gantryTarget = physics.getGantryTarget();

    // Bridge tracks claw Z smoothly; carriage tracks claw X smoothly
    const gx = THREE.MathUtils.lerp(carriageGroup.position.x, gantryTarget.x, 1 - Math.exp(-16 * dt));
    const gz = THREE.MathUtils.lerp(gantryBridge.position.z, gantryTarget.z, 1 - Math.exp(-16 * dt));
    gantryBridge.position.z = gz;
    carriageGroup.position.set(gx, railY - 0.02, gz);

    // Sync claw head & hinged prongs 1:1 with physics bodies
    clawHeadGroup.position.set(head.position.x, head.position.y, head.position.z);
    clawHeadGroup.quaternion.set(head.quaternion.x, head.quaternion.y, head.quaternion.z, head.quaternion.w);

    leftProngMesh.position.set(leftProng.position.x, leftProng.position.y, leftProng.position.z);
    leftProngMesh.quaternion.set(
      leftProng.quaternion.x,
      leftProng.quaternion.y,
      leftProng.quaternion.z,
      leftProng.quaternion.w
    );

    rightProngMesh.position.set(rightProng.position.x, rightProng.position.y, rightProng.position.z);
    rightProngMesh.quaternion.set(
      rightProng.quaternion.x,
      rightProng.quaternion.y,
      rightProng.quaternion.z,
      rightProng.quaternion.w
    );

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

  function resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
  }

  window.addEventListener('resize', resize);

  return {
    scene,
    camera,
    renderer,
    update,
    resize,
    setCameraView,
    getCameraView: () => activeView,
    triggerWinCelebration,
    setButtonVisualState,
    mountPrizeShowcase,
    unmountPrizeShowcase,
    isCelebrating: () => celebrationTimer > 0,
  };
}
