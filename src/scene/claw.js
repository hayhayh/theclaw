// Three-arm claw unit: moulded white head, rigid telescoping drop rod, steel arms with soft tips.
import * as THREE from 'three';
import { CABINET, CLAW_GEOM } from '../config.js';
import { canvasTexture, createBatch } from './util.js';

const UP = new THREE.Vector3(0, 1, 0);
// the head and hardware were drawn for a 0.14 head radius
const S = CLAW_GEOM.headRadius / 0.14;

// Outline of the arm taken straight from the collider segments.
function armPoints() {
  const ends = CLAW_GEOM.segments.map((s) => {
    const ax = -Math.sin(s.rotZ) * s.hy, ay = Math.cos(s.rotZ) * s.hy;
    return [new THREE.Vector3(s.cx + ax, s.cy + ay, 0), new THREE.Vector3(s.cx - ax, s.cy - ay, 0)];
  });
  const pts = [new THREE.Vector3(0, CLAW_GEOM.prongPivotLocalY, 0)];
  ends.forEach(([top, bottom], i) => {
    pts.push(top.clone().lerp(bottom, 0.5));
    const next = ends[i + 1];
    pts.push(next ? bottom.clone().lerp(next[0], 0.5) : bottom);
  });
  return pts;
}

export function createClaw(parent, mats) {
  const { shell, accent, chrome, gun, ink } = mats;
  const group = new THREE.Group();
  parent.add(group);

  // head
  const head = new THREE.Group();
  group.add(head);
  const shellGroup = new THREE.Group();
  shellGroup.scale.setScalar(S);
  head.add(shellGroup);
  const profile = [
    [0.001, -0.068], [0.075, -0.066], [0.105, -0.055], [0.128, -0.03], [0.14, 0.008], [0.138, 0.048],
    [0.122, 0.078], [0.092, 0.095], [0.05, 0.102], [0.001, 0.104],
  ].map(([x, y]) => new THREE.Vector2(x, y));
  const batch = createBatch();
  batch.add(shell, new THREE.LatheGeometry(profile, 36));
  batch.add(accent, new THREE.TorusGeometry(0.138, 0.008, 8, 36), [0, 0.004, 0], [Math.PI / 2, 0, 0]);
  batch.add(gun, new THREE.CylinderGeometry(0.07, 0.06, 0.02, 24), [0, -0.073, 0]);
  batch.add(chrome, new THREE.CylinderGeometry(0.043, 0.05, 0.035, 16), [0, 0.115, 0]);
  for (const s of [-1, 1]) {
    batch.add(gun, new THREE.SphereGeometry(0.036, 16, 10), [s * 0.128, 0.035, 0], [0, 0, 0], [0.4, 0.72, 1.35]);
  }
  batch.build(shellGroup, { cast: true });
  const plateTex = canvasTexture(256, 112, (c, w, h) => {
    c.fillStyle = '#24262d';
    // pill shape without roundRect, which older Safari lacks
    c.beginPath();
    c.arc(42, h / 2, h / 2 - 2, Math.PI / 2, -Math.PI / 2);
    c.arc(w - 42, h / 2, h / 2 - 2, -Math.PI / 2, Math.PI / 2);
    c.fill();
    c.fillStyle = '#f4f0e8';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.font = '800 34px system-ui, sans-serif';
    c.fillText('PLUSH', w / 2, 38);
    c.fillText('CATCHER DX', w / 2, 76, w - 30);
  });
  const plate = new THREE.Mesh(
    new THREE.CylinderGeometry(0.1415, 0.1415, 0.056, 24, 1, true, -0.62, 1.24),
    new THREE.MeshStandardMaterial({ map: plateTex, transparent: true, roughness: 0.3 })
  );
  plate.position.y = 0.038;
  shellGroup.add(plate);

  // telescoping rod: three nested tubes between carriage and head
  const tubes = [0.033, 0.026, 0.02].map((r) => r * S).map((radius, i) => {
    const t = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, 1, 14), i === 1 ? gun : chrome);
    t.castShadow = true;
    group.add(t);
    return t;
  });
  const collars = [0.037, 0.03].map((r) => r * S).map((radius) => {
    const c = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, 0.022 * S, 14), ink);
    group.add(c);
    return c;
  });

  // arms share geometry between all prongs
  const pts = armPoints();
  const curve = new THREE.CatmullRomCurve3(pts);
  const armGeo = new THREE.TubeGeometry(curve, 36, 0.0125 * S, 10, false);
  armGeo.scale(1, 1, 1.9);
  const tipPts = [0.8, 0.9, 1].map((t) => curve.getPoint(t));
  const tipBatch = createBatch();
  tipBatch.add(accent, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(tipPts), 10, 0.019 * S, 12, false), [0, 0, 0], [0, 0, 0], [1, 1, 1.5]);
  tipBatch.add(accent, new THREE.SphereGeometry(0.019 * S, 12, 10), tipPts[2].toArray(), [0, 0, 0], [1, 1, 1.5]);
  tipBatch.add(chrome, new THREE.CylinderGeometry(0.019 * S, 0.019 * S, 0.07 * S, 12), pts[0].toArray(), [Math.PI / 2, 0, 0]);
  const tipHolder = new THREE.Group();
  const tipMeshes = tipBatch.build(tipHolder);
  const tipLocal = tipPts[2].clone();

  const prongs = [];
  let knuckles = null;
  let knuckleKey = '';

  function makeProng() {
    const g = new THREE.Group();
    const arm = new THREE.Mesh(armGeo, chrome);
    arm.castShadow = true;
    g.add(arm);
    for (const [mat, mesh] of tipMeshes) {
      const m = new THREE.Mesh(mesh.geometry, mat);
      m.castShadow = true;
      g.add(m);
    }
    group.add(g);
    return g;
  }

  function syncKnuckles(yaws) {
    const key = yaws.join();
    if (key === knuckleKey) return;
    knuckleKey = key;
    if (knuckles) {
      head.remove(knuckles);
      knuckles.traverse((o) => o.geometry?.dispose());
    }
    knuckles = new THREE.Group();
    const b = createBatch();
    for (const yaw of yaws) {
      const q = new THREE.Quaternion().setFromAxisAngle(UP, yaw);
      const at = new THREE.Vector3(CLAW_GEOM.pivotOffsetX * 0.72, CLAW_GEOM.pivotOffsetY - 0.012 * S, 0).applyQuaternion(q);
      b.add(shell, new THREE.BoxGeometry(CLAW_GEOM.pivotOffsetX * 0.7, 0.032 * S, 0.05 * S), at.toArray(), [0, yaw, 0]);
    }
    b.build(knuckles, { cast: true });
    head.add(knuckles);
  }

  const top = new THREE.Vector3();
  const bottom = new THREE.Vector3();
  const dir = new THREE.Vector3();

  /** pose: { x, z } gantry, head {p, q}, prongs [{p, q}], yaws. p and q are cannon or plain objects. */
  function sync(gx, gz, headP, headQ, prongPoses, yaws, tips) {
    head.position.copy(headP);
    head.quaternion.set(headQ.x, headQ.y, headQ.z, headQ.w);

    while (prongs.length < prongPoses.length) prongs.push(makeProng());
    while (prongs.length > prongPoses.length) group.remove(prongs.pop());
    syncKnuckles(yaws ?? []);
    for (let i = 0; i < 3; i++) tips?.[i].set(0, -9, 0);
    prongPoses.forEach((pose, i) => {
      prongs[i].position.copy(pose.position);
      prongs[i].quaternion.set(pose.quaternion.x, pose.quaternion.y, pose.quaternion.z, pose.quaternion.w);
      if (tips && i < 3) tips[i].copy(tipLocal).applyQuaternion(prongs[i].quaternion).add(prongs[i].position);
    });

    top.set(gx, CABINET.gantry.railY - 0.09, gz);
    // straight down, even while the head tilts
    bottom.set(gx, head.position.y + 0.115 * S, gz);
    dir.copy(bottom).sub(top);
    const len = Math.max(0.03, dir.length());
    dir.normalize();
    const seg = len / 3;
    tubes.forEach((t, i) => {
      t.position.copy(top).addScaledVector(dir, seg * (i + 0.5));
      t.scale.y = seg + 0.012;
      t.quaternion.setFromUnitVectors(UP, dir);
    });
    collars.forEach((c, i) => {
      c.position.copy(top).addScaledVector(dir, seg * (i + 1));
      c.quaternion.setFromUnitVectors(UP, dir);
    });
  }

  return { group, head, sync };
}
