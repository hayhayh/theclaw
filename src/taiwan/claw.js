// The gantry, the claw on its cable, and the black coiled wire that trails beside it.
import * as THREE from 'three';
import { merge, xform } from '../scene/util.js';
import { clawOf, CLAWS, ROOM } from './config.js';


// A tube whose centre line is rewritten every frame
function rope(count, sides, radius, material) {
  const pos = new Float32Array(count * sides * 3), nor = new Float32Array(count * sides * 3);
  const idx = [];
  for (let i = 0; i + 1 < count; i++) for (let k = 0; k < sides; k++) {
    const a = i * sides + k, b = i * sides + ((k + 1) % sides);
    idx.push(a, a + sides, b, b, a + sides, b + sides);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setIndex(idx);
  const mesh = new THREE.Mesh(geo, material);
  mesh.frustumCulled = false;
  mesh.castShadow = true;
  const points = Array.from({ length: count }, () => new THREE.Vector3());
  const t = new THREE.Vector3(), u = new THREE.Vector3(1, 0, 0), v = new THREE.Vector3();
  return {
    mesh, points,
    commit() {
      u.set(1, 0, 0.01);
      for (let i = 0; i < count; i++) {
        t.subVectors(points[Math.min(count - 1, i + 1)], points[Math.max(0, i - 1)]).normalize();
        u.addScaledVector(t, -u.dot(t)).normalize();
        v.crossVectors(t, u);
        for (let k = 0; k < sides; k++) {
          const a = (k / sides) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), o = (i * sides + k) * 3;
          const nx = u.x * c + v.x * s, ny = u.y * c + v.y * s, nz = u.z * c + v.z * s;
          nor[o] = nx; nor[o + 1] = ny; nor[o + 2] = nz;
          pos[o] = points[i].x + nx * radius; pos[o + 1] = points[i].y + ny * radius; pos[o + 2] = points[i].z + nz * radius;
        }
      }
      geo.attributes.position.needsUpdate = geo.attributes.normal.needsUpdate = true;
    },
  };
}

// Flat steel strip bent along the arm's centre line, softened at the corners
function armGeometry(CLAW, lo = false) {
  const line = CLAW.arm.map((s) => s.a).concat([CLAW.arm.at(-1).b]).map(([x, y]) => new THREE.Vector3(x, y, 0));
  const steel = new THREE.CatmullRomCurve3(line, false, 'centripetal');
  const tip = new THREE.CatmullRomCurve3([steel.getPoint(0.7), steel.getPoint(0.8), steel.getPoint(0.9), line.at(-1).clone().addScaledVector(line.at(-1).clone().sub(line.at(-2)).normalize(), 0.004)]);
  const geos = [], colors = [];
  geos.push(new THREE.TubeGeometry(steel, lo ? 7 : 16, 0.0043, lo ? 4 : 7, false).scale(1, 1, 1.75)); colors.push('#dfe4e8');
  // white silicone sleeve and its rounded end
  geos.push(new THREE.TubeGeometry(tip, lo ? 2 : 7, 0.0068, lo ? 4 : 8, false).scale(1, 1, 1.75)); colors.push('#ffffff');
  const end = tip.getPoint(1), start = tip.getPoint(0);
  geos.push(xform(new THREE.SphereGeometry(0.0069, lo ? 5 : 10, lo ? 3 : 6), [end.x, end.y, 0], [0, 0, 0], [1, 1, 1.75])); colors.push('#ffffff');
  if (!lo) geos.push(xform(new THREE.TorusGeometry(0.0064, 0.0014, 5, 12), [start.x, start.y, 0], [Math.PI / 2, 0, 0], [1, 1.75, 1])); if (!lo) colors.push('#e9edf0');
  // hinge pin
  geos.push(xform(new THREE.CylinderGeometry(0.0058, 0.0058, 0.02, lo ? 5 : 10), [0, 0, 0], [Math.PI / 2, 0, 0])); colors.push('#70777e');
  return merge(geos, colors);
}

function headGeometry(CLAW, accent, lo = false) {
  const round = lo ? 10 : 28;
  const R = CLAW.headRadius, h = CLAW.headHalf;
  const g = [], c = [];
  const add = (color, geo, pos, rot) => { g.push(xform(geo, pos, rot)); c.push(color); };
  add('#e3e7ea', new THREE.CylinderGeometry(R * 0.96, R * 0.96, h * 1.25, round), [0, 0.004, 0]);
  add(accent, new THREE.CylinderGeometry(R, R, 0.014, round), [0, 0.012, 0]);
  add('#c4cacf', new THREE.CylinderGeometry(R * 0.72, R * 0.97, 0.008, round), [0, h * 0.72, 0]);
  add('#2b2e33', new THREE.CylinderGeometry(R * 0.5, R * 0.66, 0.01, 20), [0, h * 0.98, 0]);
  add('#c4cacf', new THREE.CylinderGeometry(R * 1.06, R * 0.9, 0.012, round), [0, -h * 0.72, 0]);
  add('#8b9299', new THREE.CylinderGeometry(R * 0.42, R * 0.34, 0.026, 16), [0, -h - 0.008, 0]);
  add('#e3e7ea', new THREE.SphereGeometry(R * 0.36, 14, 6, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), [0, -h - 0.02, 0]);
  // eyelet the cable is tied to
  add('#aeb5bb', new THREE.TorusGeometry(0.007, 0.0022, 6, 14), [0, CLAW.attachY - 0.006, 0]);
  add('#aeb5bb', new THREE.CylinderGeometry(0.004, 0.006, 0.014, 8), [0, h + 0.006, 0]);
  for (const yaw of CLAW.yaws) {
    add('#c4cacf', new THREE.BoxGeometry(0.018, 0.012, 0.016), [Math.cos(yaw) * CLAW.pinRadius * 0.86, CLAW.pinY, -Math.sin(yaw) * CLAW.pinRadius * 0.86], [0, yaw, 0]);
  }
  return merge(g, c);
}

export function createClaw() {
  const group = new THREE.Group();
  const own = [];
  const keep = (x) => { own.push(x); return x; };
  const steel = keep(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.26, metalness: 0.62 }));
  const matte = keep(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.15 }));
  const black = keep(new THREE.MeshStandardMaterial({ color: '#17171a', roughness: 0.45 }));
  const wire = keep(new THREE.MeshStandardMaterial({ color: '#4c5157', roughness: 0.4, metalness: 0.5 }));

  let CLAW = CLAWS.short;
  let headGeo = headGeometry(CLAW, '#d8232a');
  const head = new THREE.Mesh(headGeo, steel);
  let armGeo = armGeometry(CLAW);
  const arms = CLAW.yaws.map(() => new THREE.Mesh(armGeo, steel));
  for (const m of [head, ...arms]) { m.castShadow = true; m.receiveShadow = false; group.add(m); }

  // rails along the sides, a beam that slides on them, and the carriage on the beam
  const span = ROOM.halfW - 0.02;
  const rails = new THREE.Mesh(keep(merge([-1, 1].flatMap((s) => [
    xform(new THREE.BoxGeometry(0.018, 0.02, 2 * ROOM.halfD - 0.02), [s * span, 0.026, 0]),
  ]), ['#c9ced3', '#c9ced3'])), matte);
  const beam = new THREE.Mesh(keep(merge([
    xform(new THREE.BoxGeometry(2 * span, 0.014, 0.012), [0, 0.026, -0.024]),
    xform(new THREE.BoxGeometry(2 * span, 0.014, 0.012), [0, 0.026, 0.024]),
    ...[-1, 1].map((s) => xform(new THREE.BoxGeometry(0.03, 0.026, 0.074), [s * span, 0.026, 0])),
  ], ['#aeb4ba', '#aeb4ba', '#2a2c31', '#2a2c31'])), matte);
  // the tilted plate under the carriage is what stops the swing and throws the claw
  const carriage = new THREE.Mesh(keep(merge([
    xform(new THREE.BoxGeometry(0.084, 0.036, 0.074), [0, 0.03, 0]),
    xform(new THREE.CylinderGeometry(0.016, 0.016, 0.05, 14), [0.022, 0.052, 0], [Math.PI / 2, 0, 0]),
    xform(new THREE.CylinderGeometry(0.009, 0.011, 0.02, 12), [0, 0.004, 0]),
    xform(new THREE.BoxGeometry(0.07, 0.003, 0.062), [0, -0.008, 0], [0, 0, 0.14]),
  ], ['#2f3238', '#c0392b', '#c9ced3', '#e6eaed'])), matte);
  group.add(rails, beam, carriage);

  const cable = rope(22, 6, 0.0021, wire);
  const COILS = 30, PER = 9, coil = rope(COILS * PER + 1, 4, 0.0017, black);
  group.add(cable.mesh, coil.mesh);

  // hanging middle of the coiled wire, with a little lag of its own
  const mid = new THREE.Vector3(), midV = new THREE.Vector3(), want = new THREE.Vector3();
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  const side = new THREE.Vector3(), n1 = new THREE.Vector3(), n2 = new THREE.Vector3(), tan = new THREE.Vector3(), p = new THREE.Vector3();
  let sag = 0, fresh = true;

  function bezier(out, t, from, c1, c2, to) {
    const k = 1 - t;
    return out.set(0, 0, 0).addScaledVector(from, k * k * k).addScaledVector(c1, 3 * k * k * t).addScaledVector(c2, 3 * k * t * t).addScaledVector(to, t * t * t);
  }

  const lift = new THREE.Vector3(), c1 = new THREE.Vector3(), c2 = new THREE.Vector3(), top = new THREE.Vector3(), foot = new THREE.Vector3();
  function sync(state, dt) {
    const { cart, railY } = state;
    rails.position.y = railY;
    beam.position.set(0, railY, cart.z);
    carriage.position.set(cart.x, railY, cart.z);
    head.position.copy(state.head.position);
    head.quaternion.copy(state.head.quaternion);
    arms.forEach((m, i) => { m.position.copy(state.arms[i].position); m.quaternion.copy(state.arms[i].quaternion); });

    // main cable: straight under load, bowed out sideways when it goes slack
    a.set(cart.x, railY - 0.004, cart.z);
    b.set(0, CLAW.attachY, 0).applyQuaternion(head.quaternion).add(head.position);
    const d = a.distanceTo(b);
    const loose = state.tension > 0 ? 0 : Math.max(0, state.cable - d);
    const aim = Math.sqrt(0.375 * d * loose);
    sag += (aim - sag) * Math.min(1, dt * (aim > sag ? 18 : 30));
    if (state.tension > 6) sag = 0;
    side.set(0.8, 0, 0.6);
    const N = cable.points.length;
    for (let i = 0; i < N; i++) {
      const t = i / (N - 1);
      cable.points[i].lerpVectors(a, b, t).addScaledVector(side, sag * 4 * t * (1 - t) * (0.55 + 0.9 * t));
      cable.points[i].y -= sag * 0.7 * Math.sin(Math.PI * t) * t;
    }
    cable.commit();

    // coiled wire: from the back of the carriage, down in a loop, up into the head
    top.set(cart.x + 0.034, railY + 0.004, cart.z - 0.028);
    foot.set(0.016, CLAW.headHalf + 0.004, -0.012).applyQuaternion(head.quaternion).add(head.position);
    const gap = top.distanceTo(foot);
    const droop = Math.max(0.015, 0.2 - gap * 0.34);
    want.lerpVectors(top, foot, 0.5);
    want.x += 0.03 + droop * 0.62; want.y -= droop * 0.75; want.z -= 0.012;
    if (fresh || mid.distanceToSquared(want) > 0.25) { mid.copy(want); midV.set(0, 0, 0); fresh = false; }
    for (let left = Math.min(dt, 0.05); left > 0; left -= 0.008) {
      const h = Math.min(left, 0.008);
      midV.addScaledVector(want, 130 * h).addScaledVector(mid, -130 * h).multiplyScalar(1 - 6.5 * h);
      mid.addScaledVector(midV, h);
    }
    // control points that pass the curve through the hanging middle
    lift.lerpVectors(top, foot, 0.5);
    c.subVectors(mid, lift).multiplyScalar(4 / 3);
    c1.lerpVectors(top, foot, 0.12).add(c); c2.lerpVectors(top, foot, 0.88).add(c);
    const M = coil.points.length;
    n1.set(0, 0, 1);
    for (let i = 0; i < M; i++) {
      const t = i / (M - 1);
      bezier(p, t, top, c1, c2, foot);
      bezier(tan, Math.min(1, t + 0.01), top, c1, c2, foot).sub(bezier(n2, Math.max(0, t - 0.01), top, c1, c2, foot)).normalize();
      n1.addScaledVector(tan, -n1.dot(tan)).normalize();
      n2.crossVectors(tan, n1);
      const w = (i / PER) * Math.PI * 2, r = 0.0062 * Math.min(1, Math.min(t, 1 - t) * 14);
      coil.points[i].copy(p).addScaledVector(n1, Math.cos(w) * r).addScaledVector(n2, Math.sin(w) * r);
    }
    coil.commit();
  }

  // a parked claw on its cable, in one mesh, for the machines nobody is playing
  function stillLife({ railY }) {
    const y = railY - 0.018 - CLAW.attachY;
    const parts = [headGeometry(CLAW, '#d8232a', true).translate(0, y, 0)];
    for (const yaw of CLAW.yaws) {
      const g = armGeometry(CLAW, true).applyMatrix4(new THREE.Matrix4().makeRotationZ(CLAW.open).premultiply(new THREE.Matrix4().makeRotationY(yaw)));
      parts.push(g.translate(Math.cos(yaw) * CLAW.pinRadius, y + CLAW.pinY, -Math.sin(yaw) * CLAW.pinRadius));
    }
    parts.push(new THREE.CylinderGeometry(0.0025, 0.0025, 0.03, 4).translate(0, railY - 0.01, 0));
    parts.push(new THREE.BoxGeometry(0.084, 0.036, 0.074).translate(0, railY + 0.03, 0));
    parts.push(new THREE.BoxGeometry(2 * span, 0.014, 0.06).translate(0, railY + 0.026, 0));
    parts.push(new THREE.TorusGeometry(0.06, 0.005, 4, 16).scale(0.8, 1.3, 1).translate(0.055, railY - 0.08, -0.01));
    const shades = ['', '', '', '', '#4c5157', '#2f3238', '#aeb4ba', '#17171a'];
    const flat = parts.map((g, i) => {
      if (g.attributes.color) return g;
      const n = g.toNonIndexed(), col = new THREE.Color(shades[i]);
      n.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: n.attributes.position.count }, () => col.toArray()).flat(), 3));
      return n;
    });
    const out = new THREE.BufferGeometry();
    for (const name of ['position', 'normal', 'color']) out.setAttribute(name, new THREE.Float32BufferAttribute(flat.flatMap((g) => Array.from(g.attributes[name].array)), 3));
    flat.forEach((g) => g.dispose());
    return { geometry: out, material: matte };
  }

  return {
    group, sync, stillLife,
    setMachine(machine, color) {
      CLAW = clawOf(machine);
      headGeo.dispose(); headGeo = headGeometry(CLAW, color); head.geometry = headGeo;
      armGeo.dispose(); armGeo = armGeometry(CLAW); for (const m of arms) m.geometry = armGeo;
    },
    reset() { fresh = true; sag = 0; },
    dispose() { headGeo.dispose(); armGeo.dispose(); for (const x of own) x.dispose(); for (const r of [cable, coil]) r.mesh.geometry.dispose(); },
  };
}
