// Builds plush meshes (with geometry and materials cached per prize).
import * as THREE from 'three';
import { getPlushShape } from '../plushShapes.js';
import { createField, polygonise, reach } from './sdf.js';
import { designPlush } from './species.js';
import { createBend, createBendDepthMaterial, createPlushMaterial } from './plushMaterial.js';
import { merge, trimKit, xform } from './util.js';

export const isPlush = (spec) => spec?.type === 'plushie' || spec?.type === 'golden';

const NO_SHAPE = { com: [0, 0, 0], core: [], parts: [] };
const SHELL_CELL = 0.115;
const DISPLAY_CELL = 0.23;
const designs = new Map();
const geometries = new Map();
const materials = new Map();
let tagAssets = null;

function designFor(spec) {
  const r = spec.radius || 0.17;
  const shape = spec.type === 'golden' ? getPlushShape(spec) ?? NO_SHAPE : getPlushShape(spec);
  const key = `${spec.type}|${spec.shapeVariant}|${spec.color}|${spec.accent}|${r}|${JSON.stringify(shape)}`;
  let d = designs.get(key);
  if (!d) {
    d = designPlush(spec, shape, r);
    d.key = key;
    d.r = r;
    d.com = shape.com;
    d.shape = shape;
    if (shape.parts.some((p) => p.solid)) d.bend = createBend(shape);
    designs.set(key, d);
  }
  return d;
}

// Geometry in group-local space; `mpos` keeps model space for the fabric shader and
// `trim` (rgb, kind) marks the vertices of sewn-on accessories.
function mesh(prims, grooves, origin, cell, lump, limit, trims = []) {
  const skin = polygonise(createField(prims, grooves, lump, limit), prims, cell);
  const geo = withTrim(skin, trims, limit);
  geo.setAttribute('mpos', geo.attributes.position.clone());
  geo.translate(-origin[0], -origin[1], -origin[2]);
  geo.computeBoundingSphere();
  return geo;
}

// accessories may not stand further than this off the colliders either
const TRIM_REACH = 0.028;

function tuck(v, i, limit) {
  const x = v[i], y = v[i + 1], z = v[i + 2];
  const over = reach(limit, x, y, z) - TRIM_REACH;
  if (over <= 0) return;
  const e = 0.004;
  const g = [
    reach(limit, x + e, y, z) - reach(limit, x - e, y, z),
    reach(limit, x, y + e, z) - reach(limit, x, y - e, z),
    reach(limit, x, y, z + e) - reach(limit, x, y, z - e),
  ];
  const l = Math.hypot(...g) || 1;
  for (let a = 0; a < 3; a++) v[i + a] -= (g[a] / l) * over;
}

function withTrim(skin, trims, limit) {
  const pos = [...skin.attributes.position.array];
  const nor = [...skin.attributes.normal.array];
  const trim = new Array((pos.length / 3) * 4).fill(0);
  const index = [...skin.index.array];
  const color = new THREE.Color();
  for (const t of trims) {
    const base = pos.length / 3;
    const count = t.geo.attributes.position.count;
    color.set(t.color);
    for (const v of t.geo.attributes.position.array) pos.push(v);
    for (const v of t.geo.attributes.normal.array) nor.push(v);
    for (let i = 0; i < count; i++) trim.push(color.r, color.g, color.b, t.kind);
    for (const i of t.geo.index.array) index.push(i + base);
    t.geo.dispose();
  }
  if (limit) for (let i = skin.attributes.position.count * 3; i < pos.length; i += 3) tuck(pos, i, limit);
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  out.setAttribute('trim', new THREE.Float32BufferAttribute(trim, 4));
  out.setIndex(index);
  skin.dispose();
  return out;
}

// accessories are built again for each level of detail
function trimsFor(d, lo) {
  if (!d.dress) return [];
  const kit = trimKit(lo);
  d.dress(kit);
  return kit.list;
}

// `dressed` is false for the fur shell meshes, which must not grow over the hardware
function piecesFor(d, cell, dressed = true) {
  const key = `${d.key}|${cell}|${dressed ? 1 : 0}`;
  let g = geometries.get(key);
  if (!g) {
    const trims = dressed ? trimsFor(d, cell > d.r * 0.15) : [];
    g = [{ key: null, origin: d.com, geo: mesh(d.prims, d.grooves, d.com, cell, d.lump, d.limit, trims) }];
    for (const part of d.parts) {
      const src = d.shape.parts.find((p) => p.key === part.key);
      g.push({ key: part.key, origin: src.pivot, geo: mesh(part.prims, [], src.pivot, cell, d.lump, part.limit) });
    }
    geometries.set(key, g);
  }
  return g;
}

function materialFor(d, opts) {
  const key = `${d.key}|${opts.fur || 0}|${opts.squash ? 1 : 0}|${opts.dim ?? 1}|${opts.bend ? 1 : 0}`;
  let m = materials.get(key);
  if (!m) {
    m = createPlushMaterial(d, opts);
    materials.set(key, m);
  }
  return m;
}

function paperTag(d) {
  if (!tagAssets) {
    const geo = merge(
      [
        xform(new THREE.BoxGeometry(0.045, 0.062, 0.004), [0, -0.038, 0]),
        xform(new THREE.BoxGeometry(0.047, 0.016, 0.006), [0, -0.022, 0]),
        xform(new THREE.CylinderGeometry(0.0022, 0.0022, 0.03, 5), [0, 0.004, 0]),
      ],
      ['#fffdf6', '#e8334c', '#f4d35e']
    );
    tagAssets = { geo, mat: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55 }) };
  }
  const tag = new THREE.Mesh(tagAssets.geo, tagAssets.mat);
  const { p, n } = d.tag;
  tag.position.set(p[0] - d.com[0] + n[0] * 0.008, p[1] - d.com[1] + n[1] * 0.008 + 0.01, p[2] - d.com[2] + n[2] * 0.008);
  tag.rotation.set(0, Math.atan2(n[0], n[2]), -0.3);
  tag.scale.setScalar(d.r / 0.21);
  return tag;
}

// smooth velvet needs fewer triangles than fur, which leaves room for its hardware
const cellFor = (d, factor) => d.r * factor * (d.cellScale ?? 1);

/**
 * Plush as separate groups: `root` (torso, origin = centre of mass) and one group per floppy
 * part (origin = pivot). rest[i] is each part's pivot relative to the torso origin.
 * With `bends`, a jointed body also returns `bend(pieces)`, which bends its one skin to the pieces' poses.
 */
export function buildPlush(spec, { fur = 0, squash = false, dim = 1, coarse = false, cell = 0.072, bends = false } = {}) {
  const d = designFor(spec);
  const bend = bends ? d.bend : null;
  const pieces = piecesFor(d, coarse ? d.r * 0.15 : cellFor(d, cell));
  const shellCount = Math.min(fur, d.maxFur ?? fur);
  // the fur shells blur any faceting, so they can use a much coarser mesh
  const under = shellCount ? piecesFor(d, d.r * SHELL_CELL, false) : null;
  const make = (piece, i, bend) => {
    const mat = materialFor(d, { squash, dim, bend });
    const furMat = shellCount ? materialFor(d, { fur: shellCount, squash, bend }) : null;
    const group = new THREE.Group();
    const skin = new THREE.Mesh(piece.geo, mat);
    skin.castShadow = true;
    skin.receiveShadow = true;
    if (bend) skin.customDepthMaterial = bend.depth ??= createBendDepthMaterial(bend);
    group.add(skin);
    if (furMat) {
      const shells = new THREE.InstancedMesh(under[i].geo, furMat, shellCount);
      shells.receiveShadow = true;
      shells.raycast = () => {};
      shells.renderOrder = 1;
      group.add(shells);
    }
    return group;
  };
  // limbs hang from the body as before: only its own skin bends
  const root = make(pieces[0], 0, bend);
  const tag = paperTag(d);
  root.add(tag);
  const parts = pieces.slice(1).map((piece, i) => ({
    key: piece.key,
    group: make(piece, i + 1, null),
    rest: new THREE.Vector3(...piece.origin).sub(new THREE.Vector3(...d.com)),
  }));
  return { root, parts, bend: bend && bender(d, root, tag) };
}

// Sets the bend from the pieces' poses in the world, once the root has its own. A piece without a pose stays at rest
function bender(d, root, tag) {
  const { pieces, uniforms } = d.bend;
  const rest = pieces.map((p) => new THREE.Matrix4().makeTranslation(...p.origin.map((v, i) => d.com[i] - v)));
  const holder = pieces.findIndex((p) => (d.tag.p[p.axis] - p.pivot[p.axis]) * p.side > 0);
  if (holder >= 0) {
    // the tag is sewn to that piece
    const sewn = new THREE.Group();
    sewn.matrixAutoUpdate = false;
    sewn.matrix = uniforms.uBend.value[holder];
    root.add(sewn.add(tag));
  }
  const toRoot = new THREE.Matrix4();
  const p = new THREE.Vector3();
  const q = new THREE.Quaternion();
  const one = new THREE.Vector3(1, 1, 1);
  return (live) => {
    root.updateMatrix();
    toRoot.copy(root.matrix).invert();
    pieces.forEach((piece, i) => {
      const m = uniforms.uBend.value[i];
      const body = live?.find((x) => x.key === piece.key)?.body;
      if (!body) return m.identity();
      m.compose(p.copy(body.position), q.copy(body.quaternion), one).premultiply(toRoot).multiply(rest[i]);
    });
  };
}

/** One geometry with the limbs at rest plus its material, for cheap instanced display copies. */
export function displayPlush(spec, dim = 0.93) {
  const d = designFor(spec);
  const cell = cellFor(d, DISPLAY_CELL);
  const key = `${d.key}|display`;
  let geo = geometries.get(key)?.[0]?.geo;
  if (!geo) {
    const list = piecesFor(d, cell).map((piece) => {
      const g = piece.geo.clone();
      g.translate(piece.origin[0] - d.com[0], piece.origin[1] - d.com[1], piece.origin[2] - d.com[2]);
      return g;
    });
    geo = joinIndexed(list);
    geometries.set(key, [{ geo }]);
    // the coarse per-piece meshes are only an intermediate step
    geometries.get(`${d.key}|${cell}|1`)?.forEach((p) => p.geo.dispose());
    geometries.delete(`${d.key}|${cell}|1`);
  }
  return { geometry: geo, material: materialFor(d, { dim }) };
}

/** Meshing is the slow part, so it can be done ahead of time, one mesh per step. */
export function prebuildSteps(spec, cell) {
  return [
    () => piecesFor(designFor(spec), cellFor(designFor(spec), cell)),
    () => (designFor(spec).maxFur === 0 ? null : piecesFor(designFor(spec), designFor(spec).r * SHELL_CELL, false)),
    () => displayPlush(spec),
  ];
}

function joinIndexed(list) {
  const out = new THREE.BufferGeometry();
  for (const [name, size] of [['position', 3], ['normal', 3], ['mpos', 3], ['trim', 4]]) {
    const data = [];
    for (const g of list) for (const v of g.attributes[name].array) data.push(v);
    out.setAttribute(name, new THREE.Float32BufferAttribute(data, size));
  }
  const index = [];
  let base = 0;
  for (const g of list) {
    for (const i of g.index.array) index.push(i + base);
    base += g.attributes.position.count;
    g.dispose();
  }
  out.setIndex(index);
  out.computeBoundingBox();
  out.computeBoundingSphere();
  return out;
}

/** Free GPU copies (they upload again if reused); the built data stays cached. */
export function releaseGpu() {
  for (const list of geometries.values()) for (const p of list) p.geo.dispose();
}
