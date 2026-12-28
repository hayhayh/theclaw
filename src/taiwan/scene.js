// The picture of Taiwan mode: camera, light, the machine in its shop, the pile of plush and the claw.
import * as THREE from 'three';
import { canvasTexture, rng } from '../scene/util.js';
import { createShelf } from '../scene/shelf.js';
import { createCabinet, OUTER, SKINS } from './cabinet.js';
import { createClaw } from './claw.js';
import { MACHINES, ON_FLOOR, ROOM, clawOf, roomOf } from './config.js';
import { FACING, farPlush, makePlush, plushSteps } from './plush.js';
import { createShop } from './shop.js';

const { halfW, halfD } = ROOM;
const clamp = THREE.MathUtils.clamp;
const ease = (t) => t * t * (3 - 2 * t);
const tick = () => new Promise((r) => setTimeout(r, 0));

// neutral white shop with long tube lights, for chrome, paint and film to mirror
function environment(renderer) {
  const eq = canvasTexture(256, 128, (c) => {
    const g = c.createLinearGradient(0, 0, 0, 128);
    g.addColorStop(0, '#dfe3e8'); g.addColorStop(0.42, '#f1efea'); g.addColorStop(0.56, '#a7a29b'); g.addColorStop(1, '#77716b');
    c.fillStyle = g; c.fillRect(0, 0, 256, 128);
    c.fillStyle = '#ffffff';
    for (const [x, y, w, h] of [[20, 14, 84, 7], [146, 14, 88, 7], [40, 32, 60, 5], [160, 32, 60, 5], [0, 50, 18, 18], [118, 50, 22, 18]]) c.fillRect(x, y, w, h);
    c.fillStyle = '#2f2d30';
    for (const [x, w] of [[28, 10], [92, 7], [150, 12], [214, 8]]) c.fillRect(x, 48, w, 40);
  });
  eq.mapping = THREE.EquirectangularReflectionMapping;
  const pmrem = new THREE.PMREMGenerator(renderer);
  const rt = pmrem.fromEquirectangular(eq);
  eq.dispose();
  pmrem.dispose();
  return rt;
}

export function createTaiwanScene(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1;
  renderer.info.autoReset = false;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#e9e6df');
  const env = environment(renderer);
  scene.environment = env.texture;
  scene.environmentIntensity = 0.46;
  scene.add(new THREE.HemisphereLight('#ffffff', '#cbbfb4', 0.5));
  // the lamp hangs straight above, so the claw's shadow falls right where it will land: from the front it is the best clue to depth
  const lamp = new THREE.DirectionalLight('#fffaf2', 2.8);
  lamp.position.set(0, 2.2, 0.005);
  lamp.castShadow = true;
  lamp.shadow.mapSize.set(1024, 1024);
  Object.assign(lamp.shadow.camera, { left: -0.46, right: 0.46, top: 0.46, bottom: -0.46, near: 0.8, far: 2.7 });
  lamp.shadow.camera.updateProjectionMatrix();
  lamp.shadow.radius = 3.2;
  lamp.shadow.bias = -0.0008;
  lamp.shadow.normalBias = 0.004;
  scene.add(lamp, lamp.target);
  // light from the shop front, so faces turned to the player are not in the dark
  const front = new THREE.DirectionalLight('#ffffff', 1.9);
  scene.add(front);

  const claw = createClaw();
  scene.add(claw.group);

  // --- machine and shop -------------------------------------------------------
  let machine = MACHINES[0];
  let cabinet = null, shop = null;
  let pics = {};
  let ready = false;
  let stick = [0, 0], pressed = false, money = [0, null];

  function setMachine(next) {
    machine = next;
    if (cabinet) { scene.remove(cabinet.group, shop.group); shop.dispose(); cabinet.dispose(); }
    cabinet = createCabinet(machine, { pics });
    claw.setMachine(machine, cabinet.skin.accent);
    shop = createShop(cabinet, machine, claw.stillLife(machine));
    if (ready) shop.stock();
    scene.add(cabinet.group, shop.group);
    scene.background.set(cabinet.skin.sky);
    claw.reset();
    cabinet.setStick(...stick);
    cabinet.setPressed(pressed);
    money[1] = machine.ceiling;
    cabinet.setSpent(...money);
    solve();
    cam.fresh = true;
  }

  // --- plush --------------------------------------------------------------------
  const toys = new Map();
  let frameNo = 0;

  // The pile throws its shadow from coarse copies, one draw per species, instead of from the fine meshes
  const ghost = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, depthFunc: THREE.NeverDepth });
  const casters = new Map(), MOST = 48; // of one plush in a machine
  const pose4 = new THREE.Matrix4(), spin4 = new THREE.Quaternion(), unit = new THREE.Vector3(1, 1, 1);
  function castPile(prizes) {
    for (const c of casters.values()) c.count = 0;
    for (const { spec, body } of prizes) {
      let c = casters.get(spec.key);
      if (!c) {
        c = new THREE.InstancedMesh(farPlush(spec).geometry, ghost, MOST);
        c.castShadow = true;
        c.frustumCulled = false;
        c.count = 0;
        casters.set(spec.key, c);
        scene.add(c);
      }
      if (c.count < MOST) c.setMatrixAt(c.count++, pose4.compose(body.position, spin4.copy(body.quaternion), unit));
    }
    for (const c of casters.values()) { c.visible = c.count > 0; c.instanceMatrix.needsUpdate = true; }
  }

  // A red arrow over the plush a hint is going for, drawn over everything so that the pile cannot hide it
  const arrow = new THREE.Group();
  let marked = null;
  for (const [color, grow, order] of [['#ffffff', 0.006, 20], ['#e2352b', 0, 21]]) {
    const mat = new THREE.MeshBasicMaterial({ color, depthTest: false, depthWrite: false, toneMapped: false, transparent: true });
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.03 + grow * 1.8, 0.042 + grow * 3, 20), mat), shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.012 + grow, 0.012 + grow, 0.045 + grow, 16), mat);
    tip.rotation.x = Math.PI; tip.position.y = 0.021; shaft.position.y = 0.062;
    for (const part of [tip, shaft]) { part.renderOrder = order; arrow.add(part); }
  }
  arrow.visible = false;
  scene.add(arrow);

  function sync(physics) {
    frameNo++;
    arrow.visible = false;
    for (const prize of physics.getPrizes()) {
      const key = `${prize.id}|${prize.spec.key}`;
      let toy = toys.get(key);
      if (!toy) {
        toy = { mesh: makePlush(prize.spec), seen: 0 };
        toys.set(key, toy);
        scene.add(toy.mesh);
      }
      toy.seen = frameNo;
      toy.mesh.position.copy(prize.body.position);
      toy.mesh.quaternion.copy(prize.body.quaternion);
      if (prize.id === marked) {
        prize.body.updateAABB();
        arrow.position.copy(prize.body.position).setY(prize.body.aabb.upperBound.y + 0.02 + (calm?.matches ? 0 : 0.008 * Math.sin(frameNo / 12)));
        arrow.scale.setScalar(prize.spec.scale ? 1.4 : 1);
        arrow.visible = true;
      }
    }
    castPile(physics.getPrizes());
    for (const [key, toy] of toys) if (toy.seen !== frameNo) { scene.remove(toy.mesh); toys.delete(key); }
    const state = physics.getClaw();
    lastClaw = state;
    claw.sync(state, lastDt);
  }

  // --- camera ---------------------------------------------------------------------
  const camera = new THREE.PerspectiveCamera(30, 1, 0.3, 14);
  const probe = new THREE.PerspectiveCamera();
  const v = new THREE.Vector3();
  let view = 'front';
  let closeUp = false;
  let insets = { top: 0, bottom: 0 };
  let W = 1, H = 1;
  let lastClaw = null, lastDt = 1 / 60;
  const cam = { lean: 0, turn: 0, frames: {}, now: { s: 1, cx: 0, cy: 0 }, push: 0, fresh: true };

  // one path for both views: turn 0 stands in front, turn 1 at the right side
  function place(target, turn) {
    const h = cabinet.height, a = ease(turn) * Math.PI / 2;
    const dist = 2.75;
    target.position.set(Math.sin(a) * dist, h + 0.45 - 0.17 * turn, Math.cos(a) * dist);
    target.lookAt(0, h * 0.42, 0);
    target.updateMatrixWorld();
  }

  // Screen frame { s: pixels per unit tangent, cx, cy: screen point of the optical axis }.
  // `points` must fit in the free area; `extra` may be shown above if there is room.
  function fit(points, extra, maxScale = Infinity) {
    // a wide window has height to spare for the header, the pile is large enough anyway
    if (extra.length && W > H * 1.15 && H - insets.top - insets.bottom > 420) points = points.concat(extra);
    let l = Infinity, r = -Infinity, lo = Infinity, hi = -Infinity, more = -Infinity;
    for (const [x, y, z] of points) {
      v.set(x, y, z).applyMatrix4(probe.matrixWorldInverse);
      l = Math.min(l, v.x / -v.z); r = Math.max(r, v.x / -v.z); lo = Math.min(lo, v.y / -v.z); hi = Math.max(hi, v.y / -v.z);
    }
    for (const [x, y, z] of extra) { v.set(x, y, z).applyMatrix4(probe.matrixWorldInverse); more = Math.max(more, v.y / -v.z); }
    more = Math.max(more, hi);
    const pad = 6, top = insets.top + pad, bottom = H - insets.bottom - pad;
    const free = Math.max(60, bottom - top);
    const s = Math.min((W - 2 * pad) / (r - l), free / (hi - lo), maxScale);
    // spare height shows the header first, then is shared above and below
    const tall = s * (hi - lo), withSign = Math.min(free, s * (more - lo));
    const spare = free - withSign;
    const cy = bottom - spare * 0.45 + s * lo;
    return { s, cx: W / 2 - (s * (l + r)) / 2, cy, tall, l, r, lo, hi };
  }

  function solve() {
    if (!cabinet) return;
    const h = cabinet.height, w = OUTER.halfW, d = OUTER.halfD;
    const box = (z, y) => [[-w, y, z], [w, y, z]];
    place(probe, 0);
    probe.updateMatrixWorld();
    cam.frames.front = fit([...box(d, machine.railY - 0.05), ...box(d, -0.02), [0, machine.railY + 0.015, 0], [0, machine.railY + 0.015, -0.2]], box(d + 0.04, cabinet.top + 0.02));
    place(probe, 1);
    cam.frames.side = fit([[w, machine.railY - 0.03, -d], [w, machine.railY - 0.03, d], [0, machine.railY + 0.015, 0], [w, -0.03, -d], [w, -0.03, d + 0.02]], [[w, cabinet.top + 0.02, d], [w, cabinet.top + 0.02, -d]]);
  }

  function clawPoints() {
    const p = lastClaw.head.position, out = [];
    const under = 0.0, { chute } = roomOf(machine);
    for (const dx of [-0.13, 0.13]) for (const dz of [-0.13, 0.13]) {
      out.push([p.x + dx, p.y + 0.09, p.z + dz], [lastClaw.cart.x + dx, under, lastClaw.cart.z + dz]);
    }
    for (const x of [chute.minX - 0.02, chute.maxX + 0.02]) for (const z of [chute.minZ - 0.02, chute.maxZ + 0.02]) out.push([x, 0, z], [x, machine.wall, z]);
    return out;
  }

  // Zoom enlarges the same picture and keeps the claw and the pile under it in the free area
  const LEAN = 0.3; // rad per metre of carriage travel
  const MAX_ZOOM = 2.4, ZOOM_STEP = 1.35;
  const zoom = { front: 1, side: 1 };
  function setZoom(level) {
    const z = clamp(Number(level) || 1, 1, MAX_ZOOM);
    zoom[view] = z < 1.05 ? 1 : z;
    return zoom[view];
  }
  function zoomed(base, edge) {
    const s = base.s * zoom[view], p = lastClaw.head.position;
    place(probe, cam.turn);
    v.set(p.x, (p.y - 0.12 + 0.08) / 2, p.z).applyMatrix4(probe.matrixWorldInverse);
    const top = insets.top, bottom = H - insets.bottom;
    const inside = (want, lo, hi) => (lo > hi ? (lo + hi) / 2 : clamp(want, lo, hi));
    return {
      s,
      cx: inside(W / 2 + (s * v.x) / v.z, W - s * edge.r - 6, 6 - s * edge.l),
      cy: inside((top + bottom) / 2 - (s * v.y) / v.z, bottom + s * edge.lo - 6, top + s * edge.hi + 6),
    };
  }

  function frameCamera(dt) {
    const goal = view === 'side' ? 1 : 0;
    if (cam.fresh) cam.turn = goal;
    cam.turn += clamp(goal - cam.turn, -dt / 0.7, dt / 0.7);
    const k = ease(cam.turn);
    const { front: f, side: s } = cam.frames;
    const base = { s: f.s + (s.s - f.s) * k, cx: f.cx + (s.cx - f.cx) * k, cy: f.cy + (s.cy - f.cy) * k };
    place(camera, cam.turn);
    // Like a player's head, the camera leans a little after the carriage: near plush slide past far ones, which shows depth
    const { cart } = lastClaw ?? {}, side = view === 'side';
    cam.lean += ((cart && !calm?.matches ? (side ? -cart.z : cart.x) * LEAN : 0) - cam.lean) * (1 - Math.exp(-dt * 2.2));
    camera.position.applyAxisAngle(camera.up, cam.lean);
    camera.lookAt(0, cabinet.height * 0.42, 0);
    camera.updateMatrixWorld();
    // the shop-front light comes from the player's side
    front.position.copy(camera.position).applyAxisAngle(camera.up, 0.3);
    const settled = cam.turn === goal;
    let want = base;
    if (zoom[view] > 1 && lastClaw) want = zoomed(base, view === 'side' ? s : f);
    else if (closeUp && settled && lastClaw) {
      place(probe, cam.turn);
      const near = fit(clawPoints(), [], base.s * 1.2);
      if (near.s > base.s) want = near;
    }
    const n = cam.now;
    const ratio = cam.fresh ? 1 : 1 - Math.exp(-dt * (settled ? 3.2 : 14));
    for (const key of ['s', 'cx', 'cy']) n[key] += (want[key] - n[key]) * ratio;
    cam.fresh = false;
    camera.aspect = W / H;
    camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(H / 2 / n.s));
    camera.setViewOffset(W, H, W / 2 - n.cx, H / 2 - n.cy, W, H);
    camera.updateProjectionMatrix();
  }

  // --- the other view, small, while aiming --------------------------------------
  let inset = null;
  const spy = new THREE.PerspectiveCamera(20, 1, 0.3, 14);
  function drawInset() {
    if (!inset) return;
    const { left, top, width, height } = inset, h = machine.railY, side = view === 'front', far = 4;
    const lo = -0.03, hi = h + 0.03, across = side ? OUTER.halfD : OUTER.halfW;
    spy.aspect = width / height;
    spy.fov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.max((hi - lo) / 2, across / spy.aspect) / (far - 0.3)));
    spy.position.set(side ? far : 0, (hi + lo) / 2 + 0.35, side ? 0 : far);
    spy.lookAt(0, (hi + lo) / 2, 0);
    spy.updateProjectionMatrix();
    renderer.setViewport(left, H - top - height, width, height);
    renderer.setScissor(left, H - top - height, width, height);
    renderer.setScissorTest(true);
    renderer.shadowMap.autoUpdate = false;
    renderer.render(scene, spy);
    renderer.shadowMap.autoUpdate = true;
    renderer.setScissorTest(false);
    renderer.setViewport(0, 0, W, H);
  }

  function resize() {
    W = Math.max(1, canvas.clientWidth || window.innerWidth);
    H = Math.max(1, canvas.clientHeight || window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(W, H, false);
    solve();
    cam.fresh = true;
  }

  // --- confetti ---------------------------------------------------------------------
  const calm = window.matchMedia?.('(prefers-reduced-motion: reduce)');
  const BITS = 150;
  const bits = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.02, 0.013), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, toneMapped: false }), BITS);
  bits.frustumCulled = false;
  bits.visible = false;
  scene.add(bits);
  const fly = [];
  let party = 0;
  const dummy = new THREE.Object3D(), tone = new THREE.Color();

  function celebrate(level = 1) {
    party = 1.4 + level * 0.8;
    if (calm?.matches) return;
    const r = rng(1 + Math.floor(performance.now()));
    const colors = ['#ffd21c', '#ff3b30', '#ffffff', '#2fb7e8', '#ff6fb0', '#43c463'];
    const side = view === 'side';
    fly.length = 0;
    for (let i = 0; i < Math.min(BITS, 50 * level); i++) {
      const left = i % 2 ? 1 : -1;
      const along = left * (0.3 + r() * 0.16), out = 0.5 + r() * 0.15;
      const va = -left * (0.1 + r() * 0.55), vo = 0.05 + r() * 0.3;
      fly.push({ p: side ? new THREE.Vector3(out, 0, along) : new THREE.Vector3(along, 0, out), v: side ? new THREE.Vector3(vo, 1.9 + r() * 1.1, va) : new THREE.Vector3(va, 1.9 + r() * 1.1, vo), spin: r() * 9 + 4, turn: r() * 6, wait: r() * 0.25 });
      bits.setColorAt(i, tone.set(colors[i % colors.length]));
    }
    bits.count = fly.length;
    bits.instanceColor.needsUpdate = true;
    bits.visible = true;
  }

  function moveBits(dt) {
    if (!bits.visible) return;
    let alive = false;
    fly.forEach((b, i) => {
      b.wait -= dt;
      if (b.wait <= 0) {
        b.v.y -= 2.6 * dt;
        b.v.multiplyScalar(1 - 1.1 * dt);
        b.p.addScaledVector(b.v, dt);
        b.turn += b.spin * dt;
      }
      if (b.p.y > -0.9) alive = true;
      dummy.position.copy(b.p);
      dummy.rotation.set(b.turn, b.turn * 0.7, b.turn * 0.4);
      dummy.scale.setScalar(b.wait > 0 ? 0 : 1);
      dummy.updateMatrix();
      bits.setMatrixAt(i, dummy.matrix);
    });
    bits.instanceMatrix.needsUpdate = true;
    if (!alive) bits.visible = false;
  }

  // --- portraits: thumbnails, body artwork and the turning prize on the win card ---------
  const studio = new THREE.Scene();
  studio.environment = env.texture;
  studio.environmentIntensity = 0.7;
  studio.add(new THREE.HemisphereLight('#ffffff', '#d8c9bd', 1.1));
  const key = new THREE.DirectionalLight('#ffffff', 2);
  key.position.set(-0.5, 1.2, 1.4);
  studio.add(key);
  const lens = new THREE.PerspectiveCamera(22, 1, 0.05, 5);
  const plinth = new THREE.Group();
  studio.add(plinth);
  let posed = null;

  function pose(spec) {
    if (posed === spec) return;
    posed = spec;
    plinth.clear();
    const mesh = makePlush(spec);
    mesh.receiveShadow = false;
    const c = mesh.geometry.boundingSphere;
    mesh.position.copy(c.center).multiplyScalar(-1);
    plinth.add(mesh);
    // long toys are turned toward the camera, so they need less room than their full length
    const far = (c.radius * (FACING[spec.of ?? spec.key] ? 0.9 : 1.04)) / Math.sin(THREE.MathUtils.degToRad(11));
    lens.position.set(0, far * 0.2, far * 0.98);
    lens.lookAt(0, 0, 0);
  }

  // Draws into the corner of the main canvas and copies it out; the next frame paints over it
  function portrait(spec, turn, target, px, transparent = true) {
    pose(spec);
    plinth.rotation.set(0, turn, 0);
    const ratio = renderer.getPixelRatio();
    const size = Math.min(px, renderer.domElement.width, renderer.domElement.height);
    renderer.setScissorTest(true);
    renderer.setViewport(0, 0, size / ratio, size / ratio);
    renderer.setScissor(0, 0, size / ratio, size / ratio);
    renderer.setClearColor('#000000', transparent ? 0 : 1);
    renderer.render(studio, lens);
    const c = target.getContext('2d');
    c.clearRect(0, 0, target.width, target.height);
    c.drawImage(renderer.domElement, 0, renderer.domElement.height - size, size, size, 0, 0, target.width, target.height);
    renderer.setScissorTest(false);
    renderer.setViewport(0, 0, W, H);
  }
  const sheet = (px) => Object.assign(document.createElement('canvas'), { width: px, height: px });
  const thumbs = new Map();

  function thumbnail(spec) {
    let url = thumbs.get(spec.key);
    if (!url) {
      const c = sheet(192);
      portrait(spec, FACING[spec.of ?? spec.key] ?? 0, c, 192);
      url = c.toDataURL('image/png');
      thumbs.set(spec.key, url);
      if (ready) render();
    }
    return url;
  }

  // The same shelf as on the Japanese machines. These plush are modelled small, so they are blown up to its scale
  const shelfToy = (mesh, spec) => {
    const inner = new THREE.Group(), outer = new THREE.Group();
    mesh.rotation.y = FACING[spec.of ?? spec.key] ?? 0;
    inner.add(mesh);
    inner.scale.setScalar(4);
    return outer.add(inner);
  };
  const shelf = createShelf({
    environment: () => env.texture,
    prize: ({ spec }) => shelfToy(makePlush(spec), spec),
    silhouette: ({ spec }) => shelfToy(new THREE.Mesh(farPlush(spec).geometry, new THREE.MeshBasicMaterial({ color: new THREE.Color('#c4b6a4'), toneMapped: false })), spec),
  });

  let show = null;
  function showcase(spec, element) {
    clearShowcase();
    if (!spec || !element) return;
    const c = sheet(8);
    c.className = 'tw-showcase';
    Object.assign(c.style, { display: 'block', width: '100%', height: '100%', objectFit: 'contain', pointerEvents: 'none' });
    element.appendChild(c);
    show = { spec, element, canvas: c, turn: FACING[spec.of ?? spec.key] ?? 0, time: 0, px: 0 };
  }
  function clearShowcase() {
    show?.canvas.remove();
    show = null;
  }
  function drawShowcase() {
    if (!show) return;
    const ratio = renderer.getPixelRatio();
    const px = Math.round(clamp(Math.min(show.element.clientWidth || 160, show.element.clientHeight || 160), 40, 420) * ratio);
    if (px !== show.px) { show.canvas.width = show.canvas.height = px; show.px = px; }
    // sways from side to side with the face to the player, or turns right round
    const home = FACING[show.spec.of ?? show.spec.key] ?? 0;
    portrait(show.spec, calm?.matches ? home : home + show.time * 1.1, show.canvas, px);
  }

  async function prebuild(onProgress = () => {}) {
    const steps = plushSteps();
    let since = performance.now();
    for (let i = 0; i < steps.length; i++) {
      steps[i]();
      if (performance.now() - since > 24) { onProgress((i + 1) / (steps.length + 3)); await tick(); since = performance.now(); }
    }
    // the toys also star in the artwork printed on the machines
    const next = {};
    for (const spec of ON_FLOOR) { next[spec.key] = sheet(320); portrait(spec, FACING[spec.of ?? spec.key] ?? 0, next[spec.key], 320); }
    pics = next;
    ready = true;
    setMachine(machine);
    render();
    onProgress(1);
  }

  // --- frame ------------------------------------------------------------------------
  let time = 0;
  function update(dt) {
    dt = clamp(dt, 0, 0.1);
    lastDt = dt || lastDt;
    time += dt;
    party = Math.max(0, party - dt);
    cabinet.update(time, party);
    moveBits(dt);
    if (show) show.time += dt;
    shelf.update(dt, time);
    frameCamera(dt);
  }

  function render() {
    if (cam.fresh) frameCamera(0);
    renderer.info.reset();
    drawShowcase();
    renderer.render(scene, camera);
    drawInset();
  }

  resize();
  setMachine(machine);

  return {
    mountShelf: shelf.mount, unmountShelf: shelf.unmount,
    prebuild, setMachine, sync, update, render, resize, celebrate, showcase, clearShowcase, thumbnail,
    setStick(x, z) { stick = [x, z]; cabinet.setStick(x, z); },
    /** Puts the arrow over one plush, by its id, or takes it away. */
    mark(id) { marked = id ?? null; },
    setPressed(on) { pressed = !!on; cabinet.setPressed(pressed); },
    setSpent(spent, ceiling = machine.ceiling) { money = [spent, ceiling]; cabinet.setSpent(spent, ceiling); },
    setView(next) { view = next === 'side' ? 'side' : 'front'; },
    getView: () => view,
    setZoom,
    getZoom: () => zoom[view],
    stepZoom: (by) => setZoom(zoom[view] * ZOOM_STEP ** by),
    maxZoom: MAX_ZOOM,
    /** Where on the canvas to draw the other view: { left, top, width, height } in CSS pixels, or null. */
    setInset(rect) { inset = rect; },
    setCloseUp(on) { closeUp = !!on; },
    setInsets({ top = insets.top, bottom = insets.bottom } = {}) {
      if (top === insets.top && bottom === insets.bottom) return;
      insets = { top, bottom };
      solve();
    },
    /** For tests: size of the last frame. */
    stats: () => ({ triangles: renderer.info.render.triangles, calls: renderer.info.render.calls }),
    dispose() {
      clearShowcase();
      for (const toy of toys.values()) scene.remove(toy.mesh);
      toys.clear();
      for (const c of casters.values()) c.dispose();
      shop.dispose(); cabinet.dispose(); claw.dispose();
      bits.geometry.dispose(); bits.material.dispose(); bits.dispose();
      lamp.shadow.map?.dispose();
      env.dispose();
      renderer.dispose();
    },
  };
}
