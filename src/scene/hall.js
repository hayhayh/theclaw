// The arcade around our cabinet: bright but muted, so the prize stays the most colourful thing.
import * as THREE from 'three';
import { canvasTexture, merge, xform, rng } from './util.js';

const FLOOR_Y = -1.35;

// Flat colours with one baked light direction, so the whole hall needs no lighting.
function shaded(geos, colors) {
  const g = merge(geos, colors);
  const n = g.attributes.normal, c = g.attributes.color;
  for (let i = 0; i < n.count; i++) {
    const k = 0.8 + 0.2 * Math.max(0, n.getY(i) * 0.8 + n.getZ(i) * 0.6) - 0.05 * Math.abs(n.getX(i));
    c.setXYZ(i, c.getX(i) * k, c.getY(i) * k, c.getZ(i) * k);
  }
  return g;
}

const box = (w, h, d, x, y, z) => xform(new THREE.BoxGeometry(w, h, d), [x, y, z]);

function machineGeometry() {
  const parts = [
    [box(1.6, 1.3, 1.1, 0, -0.7, 0), '#e9e5de'],
    [box(1.62, 0.12, 1.12, 0, -1.29, 0), '#8d8a88'],
    [box(0.62, 0.42, 0.02, -0.38, -0.78, 0.555), '#a7a4a2'],
    [box(1.6, 0.4, 1.1, 0, 2.12, 0), '#e9e5de'],
    [box(1.48, 1.9, 0.02, 0, 0.93, -0.5), '#dedad3'],
    [box(1.5, 0.03, 0.34, 0, 0.62, -0.33), '#cfccc7'],
    [box(1.5, 0.03, 0.34, 0, 1.24, -0.33), '#cfccc7'],
    [box(1.48, 0.1, 1.0, 0, 0.0, 0), '#dedad3'],
    [box(1.4, 0.03, 0.05, 0, 1.9, 0.45), '#ffffff'],
  ];
  for (const x of [-0.77, 0.77]) {
    for (const z of [-0.52, 0.52]) parts.push([box(0.06, 2.0, 0.06, x, 0.96, z), '#c4c0b9']);
  }
  return shaded(parts.map((p) => p[0]), parts.map((p) => p[1]));
}

// --- neighbouring prizes: flat cards that turn toward the camera ----------
// Painted in light greys, so each machine can tint its own prize colour.

const KINDS = 4;

function plushAtlas() {
  return canvasTexture(128 * KINDS, 160, (c) => {
    const ball = (x, y, rx, ry = rx, rot = 0, tone = 214) => {
      c.save();
      c.translate(x, y);
      c.rotate(rot);
      c.scale(rx, ry);
      const g = c.createRadialGradient(-0.35, -0.4, 0.1, 0, 0, 1);
      const rgb = (v) => `rgb(${v},${v},${v})`;
      g.addColorStop(0, rgb(Math.min(255, tone + 34)));
      g.addColorStop(0.6, rgb(tone));
      g.addColorStop(1, rgb(tone - 40));
      c.fillStyle = g;
      c.beginPath();
      c.arc(0, 0, 1, 0, Math.PI * 2);
      c.fill();
      c.restore();
    };
    const dot = (x, y, r, fill) => {
      c.fillStyle = fill;
      c.beginPath();
      c.arc(x, y, r, 0, Math.PI * 2);
      c.fill();
    };
    const eyes = (y, gap) => {
      for (const s of [-1, 1]) {
        dot(64 + s * gap, y, 5, '#3b302e');
        dot(64 + s * gap + 1.5, y - 1.5, 1.6, '#ffffff');
      }
    };
    for (let kind = 0; kind < KINDS; kind++) {
      c.save();
      c.translate(kind * 128, 0);
      c.fillStyle = 'rgba(60,45,40,0.32)';
      c.beginPath();
      c.ellipse(64, 150, 50, 8, 0, 0, Math.PI * 2);
      c.fill();
      if (kind === 3) {
        // penguin: one egg shape with flippers
        for (const s of [-1, 1]) ball(64 + s * 45, 102, 12, 28, -s * 0.45, 196);
        ball(64, 88, 46, 60);
        ball(64, 100, 33, 42, 0, 242);
        for (const s of [-1, 1]) ball(64 + s * 20, 146, 17, 8, 0, 190);
        eyes(66, 17);
        c.fillStyle = '#d9a066';
        c.beginPath();
        c.ellipse(64, 79, 10, 6, 0, 0, Math.PI * 2);
        c.fill();
      } else {
        for (const s of [-1, 1]) {
          if (kind === 0) {
            ball(64 + s * 30, 30, 18);
            dot(64 + s * 30, 31, 8, '#f4f4f4');
          } else if (kind === 1) {
            ball(64 + s * 19, 31, 13, 30, s * 0.18);
            ball(64 + s * 19, 33, 6, 21, s * 0.18, 238);
          } else {
            c.fillStyle = 'rgb(196,196,196)';
            c.beginPath();
            c.moveTo(64 + s * 40, 58);
            c.lineTo(64 + s * 34, 16);
            c.lineTo(64 + s * 6, 34);
            c.fill();
          }
        }
        ball(64, 114, 36, 34);
        ball(64, 119, 22, 22, 0, 236);
        for (const s of [-1, 1]) {
          ball(64 + s * 38, 108, 11, 21, s * 0.6, 204);
          ball(64 + s * 27, 138, 18, 13);
          dot(64 + s * 27, 138, 6, '#f2f2f2');
        }
        ball(64, 62, 39, 35);
        ball(64, 75, 17, 12, 0, 244);
        eyes(61, 17);
        dot(64, 71, 4, '#3b302e');
      }
      c.restore();
    }
  });
}

/** Cards of [x, y (bottom), z, width, kind], tinted per card. */
function cardGeometry(cards) {
  const position = [], offset = [], uv = [], color = [], index = [];
  const col = new THREE.Color();
  cards.forEach(({ at, w, kind, tone }, i) => {
    const h = w * 1.25;
    col.set(tone);
    for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
      position.push(at.x, at.y, at.z);
      offset.push((u - 0.5) * w, v * h);
      uv.push((kind + u) / KINDS, v);
      color.push(col.r, col.g, col.b);
    }
    const k = i * 4;
    index.push(k, k + 1, k + 2, k, k + 2, k + 3);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('offset', new THREE.Float32BufferAttribute(offset, 2));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  g.setIndex(index);
  return g;
}

function cardMaterial() {
  const mat = new THREE.MeshBasicMaterial({ map: plushAtlas(), vertexColors: true, alphaTest: 0.06, transparent: true });
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = 'attribute vec2 offset;\n' + shader.vertexShader.replace(
      '#include <project_vertex>',
      `vec4 centre = modelMatrix * vec4(position, 1.0);
       vec3 toEye = cameraPosition - centre.xyz;
       vec3 across = normalize(vec3(toEye.z, 0.0, -toEye.x));
       centre.xyz += across * offset.x + vec3(0.0, offset.y, 0.0);
       vec4 mvPosition = viewMatrix * centre;
       gl_Position = projectionMatrix * mvPosition;`
    );
  };
  return mat;
}

const SIGNS = ['ぬいぐるみ', 'PLUSH ZONE', 'クレーンゲーム', 'BIG PRIZE'];

function signAtlas() {
  return canvasTexture(512, 512, (c) => {
    SIGNS.forEach((text, i) => {
      const y = i * 128;
      c.fillStyle = i % 2 ? '#8f8a88' : '#f6f2ea';
      c.fillRect(0, y, 512, 128);
      c.strokeStyle = i % 2 ? '#f6f2ea' : '#8f8a88';
      c.lineWidth = 6;
      c.strokeRect(12, y + 12, 488, 104);
      c.fillStyle = i % 2 ? '#f6f2ea' : '#6f6a69';
      c.font = '800 60px system-ui, sans-serif';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(text, 256, y + 66, 460);
    });
  });
}

function signGeometry(w, h, row, pos, rotY = 0) {
  const g = new THREE.PlaneGeometry(w, h);
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - (row + 1 - uv.getY(i)) / 4);
  return xform(g, pos, [0, rotY, 0]);
}

export function createHall(scene) {
  const rand = rng(99);
  const add = (mesh) => {
    mesh.matrixAutoUpdate = false;
    mesh.updateMatrix();
    scene.add(mesh);
    return mesh;
  };

  scene.background = canvasTexture(4, 256, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#cfc9c4');
    g.addColorStop(0.45, '#e6e1da');
    g.addColorStop(1, '#d6d1ca');
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
  });

  const floorTex = canvasTexture(
    128,
    128,
    (c) => {
      c.fillStyle = '#dcd7cf';
      c.fillRect(0, 0, 128, 128);
      c.fillStyle = '#c6c1ba';
      c.fillRect(0, 0, 64, 64);
      c.fillRect(64, 64, 64, 64);
    },
    { repeat: [20, 20] }
  );
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(30, 30), new THREE.MeshBasicMaterial({ map: floorTex }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = FLOOR_Y;
  add(floor);

  const aoTex = canvasTexture(128, 128, (c) => {
    const g = c.createRadialGradient(64, 64, 20, 64, 64, 64);
    g.addColorStop(0, 'rgba(45,35,30,0.5)');
    g.addColorStop(0.7, 'rgba(45,35,30,0.25)');
    g.addColorStop(1, 'rgba(45,35,30,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, 128, 128);
  });
  const ao = new THREE.Mesh(
    new THREE.PlaneGeometry(4.2, 3.3),
    new THREE.MeshBasicMaterial({ map: aoTex, transparent: true, depthWrite: false })
  );
  ao.rotation.x = -Math.PI / 2;
  ao.position.y = FLOOR_Y + 0.005;
  add(ao);

  const walls = shaded(
    [
      box(16, 5.6, 0.1, 0, 1.45, -6.6),
      box(0.1, 5.6, 14, -6.9, 1.45, 0),
      box(16, 0.18, 0.14, 0, 2.95, -6.54),
      box(0.14, 0.18, 14, -6.84, 2.95, 0),
    ],
    ['#e4dfd8', '#e4dfd8', '#b9b4af', '#b9b4af']
  );
  const vertexMat = new THREE.MeshBasicMaterial({ vertexColors: true });
  add(new THREE.Mesh(walls, vertexMat));

  // rows of neighbouring machines: back aisle, left aisle, and one on each side of ours
  const row = [];
  for (let i = -3; i <= 3; i++) row.push([i * 1.75, -4.3, 0]);
  for (let i = 0; i < 4; i++) row.push([-4.7, -2.3 + i * 1.75, Math.PI / 2]);
  // hidden in side views, where they would block or clutter the cabinet
  const beside = [[-2.72, -0.65, 0], [2.72, -0.65, 0]];

  const cabGeo = machineGeometry();
  const trimGeo = merge([
    box(1.52, 0.24, 0.02, 0, 2.12, 0.56),
    box(1.62, 0.07, 0.03, 0, -0.1, 0.55),
  ]);
  const backGeo = xform(new THREE.PlaneGeometry(1.46, 1.88), [0, 0.93, -0.47]);
  const shadowGeo = xform(new THREE.PlaneGeometry(2.5, 2.0), [0, FLOOR_Y + 0.008, 0.08], [-Math.PI / 2, 0, 0]);
  const cardMat = cardMaterial();
  const trimTones = ['#b57f80', '#6f93ac', '#b39a5c', '#927fab'];
  const prizeTones = ['#d39aa0', '#8daac1', '#ccae7c', '#93b197', '#ab9bbd', '#c2987c'];
  const dummy = new THREE.Object3D();
  const col = new THREE.Color();
  const white = new THREE.Color('#ffffff');

  function machines(list, first = 2) {
    const group = new THREE.Group();
    const cabs = new THREE.InstancedMesh(cabGeo, vertexMat, list.length);
    const trims = new THREE.InstancedMesh(trimGeo, new THREE.MeshBasicMaterial(), list.length);
    const backs = new THREE.InstancedMesh(backGeo, new THREE.MeshBasicMaterial(), list.length);
    const shadows = new THREE.InstancedMesh(shadowGeo, shadowMat, list.length);
    const cards = [];
    list.forEach(([x, z, ry], i) => {
      dummy.position.set(x, 0, z);
      dummy.rotation.set(0, ry, 0);
      dummy.updateMatrix();
      for (const mesh of [cabs, trims, backs, shadows]) mesh.setMatrixAt(i, dummy.matrix);
      // each neighbour features one prize in one colour, like a real shop
      const pick = i * 5 + first;
      const tone = prizeTones[pick % prizeTones.length];
      trims.setColorAt(i, col.set(trimTones[i % trimTones.length]));
      backs.setColorAt(i, col.set(tone).lerp(white, 0.72));
      for (let k = 0; k < 9; k++) {
        const shelf = Math.floor(k / 3);
        const local = new THREE.Vector3(
          -0.46 + (k % 3) * 0.46 + (rand() - 0.5) * 0.05,
          [0.04, 0.625, 1.245][shelf],
          shelf ? -0.3 : 0.05
        );
        cards.push({ at: local.applyMatrix4(dummy.matrix), w: shelf ? 0.42 : 0.47, kind: (i + 1) % KINDS, tone });
      }
    });
    const prizes = new THREE.Mesh(cardGeometry(cards), cardMat);
    prizes.frustumCulled = false;
    prizes.renderOrder = -1;
    group.add(cabs, trims, backs, shadows, prizes);
    scene.add(group);
    return group;
  }
  const shadowMat = new THREE.MeshBasicMaterial({ map: aoTex, transparent: true, depthWrite: false });
  machines(row);
  const neighbours = machines(beside, 1);

  const signTex = signAtlas();
  const signs = [];
  // one clean row on the far wall, clear of our marquee and of each other
  for (let i = -2; i <= 2; i++) signs.push(signGeometry(1.9, 0.48, (i + 6) % 4, [i * 2.35, 3.45, -6.5]));
  // and over the outer machines of the back row
  for (const i of [-3, 3]) signs.push(signGeometry(1.4, 0.34, (i + 3) % 4, [i * 1.75, 2.62, -4.1]));
  for (let i = 0; i < 4; i++) signs.push(signGeometry(1.4, 0.34, (i + 1) % 4, [-4.45, 2.62, -2.3 + i * 1.75], Math.PI / 2));
  add(new THREE.Mesh(merge(signs), new THREE.MeshBasicMaterial({ map: signTex, side: THREE.DoubleSide })));

  const lamps = [];
  for (let x = -5; x <= 5; x += 2.5) {
    for (const z of [-4, -1.5, 1]) lamps.push(box(1.2, 0.04, 0.22, x, 4.1, z));
  }
  add(new THREE.Mesh(merge(lamps), new THREE.MeshBasicMaterial({ color: '#fffaf0' })));

  return { neighbours };
}
