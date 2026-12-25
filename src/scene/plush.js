// Builds plush meshes (with geometry and materials cached per prize).
import * as THREE from 'three';
import { getPlushShape } from '../plushShapes.js';
import { createField, polygonise } from './sdf.js';
import { designPlush } from './species.js';
import { createPlushMaterial } from './plushMaterial.js';
import { merge, xform } from './util.js';

export const isPlush = (spec) => spec?.type === 'plushie' || spec?.type === 'golden';

const NO_SHAPE = { com: [0, 0, 0], core: [], parts: [] };
const SHELL_CELL = 0.115;
const DISPLAY_CELL = 0.21;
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
    designs.set(key, d);
  }
  return d;
}

// Geometry in group-local space; `mpos` keeps model space for the fabric shader.
function mesh(prims, grooves, origin, cell) {
  const geo = polygonise(createField(prims, grooves), prims, cell);
  geo.setAttribute('mpos', geo.attributes.position.clone());
  geo.translate(-origin[0], -origin[1], -origin[2]);
  geo.computeBoundingSphere();
  return geo;
}

function piecesFor(d, cell) {
  const key = `${d.key}|${cell}`;
  let g = geometries.get(key);
  if (!g) {
    g = [{ key: null, origin: d.com, geo: mesh(d.prims, d.grooves, d.com, cell) }];
    for (const part of d.parts) {
      const src = d.shape.parts.find((p) => p.key === part.key);
      g.push({ key: part.key, origin: src.pivot, geo: mesh(part.prims, [], src.pivot, cell) });
    }
    geometries.set(key, g);
  }
  return g;
}

function materialFor(d, opts) {
  const key = `${d.key}|${opts.fur || 0}|${opts.squash ? 1 : 0}|${opts.dim ?? 1}`;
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

/**
 * Plush as separate groups: `root` (torso, origin = centre of mass) and one group per floppy
 * part (origin = pivot). rest[i] is each part's pivot relative to the torso origin.
 */
export function buildPlush(spec, { fur = 0, squash = false, dim = 1, coarse = false, cell = 0.072 } = {}) {
  const d = designFor(spec);
  const pieces = piecesFor(d, d.r * (coarse ? 0.15 : cell));
  // the fur shells blur any faceting, so they can use a much coarser mesh
  const under = fur && !d.metalness ? piecesFor(d, d.r * SHELL_CELL) : null;
  const mat = materialFor(d, { squash, dim });
  const furMat = fur && !d.metalness ? materialFor(d, { fur, squash }) : null;
  const make = (piece, i) => {
    const group = new THREE.Group();
    const skin = new THREE.Mesh(piece.geo, mat);
    skin.castShadow = true;
    skin.receiveShadow = true;
    group.add(skin);
    if (furMat) {
      const shells = new THREE.InstancedMesh(under[i].geo, furMat, fur);
      shells.receiveShadow = true;
      shells.raycast = () => {};
      shells.renderOrder = 1;
      group.add(shells);
    }
    return group;
  };
  const root = make(pieces[0], 0);
  root.add(paperTag(d));
  const parts = pieces.slice(1).map((piece, i) => ({
    key: piece.key,
    group: make(piece, i + 1),
    rest: new THREE.Vector3(...piece.origin).sub(new THREE.Vector3(...d.com)),
  }));
  return { root, parts };
}

/** One geometry with the limbs at rest plus its material, for cheap instanced display copies. */
export function displayPlush(spec, dim = 0.93) {
  const d = designFor(spec);
  const cell = d.r * DISPLAY_CELL;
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
    geometries.get(`${d.key}|${cell}`)?.forEach((p) => p.geo.dispose());
    geometries.delete(`${d.key}|${cell}`);
  }
  return { geometry: geo, material: materialFor(d, { dim }) };
}

/** Meshing is the slow part, so it can be done ahead of time, one mesh per step. */
export function prebuildSteps(spec, cell) {
  return [
    () => piecesFor(designFor(spec), designFor(spec).r * cell),
    () => piecesFor(designFor(spec), designFor(spec).r * SHELL_CELL),
    () => displayPlush(spec),
  ];
}

function joinIndexed(list) {
  const out = new THREE.BufferGeometry();
  for (const name of ['position', 'normal', 'mpos']) {
    const data = [];
    for (const g of list) for (const v of g.attributes[name].array) data.push(v);
    out.setAttribute(name, new THREE.Float32BufferAttribute(data, 3));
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
