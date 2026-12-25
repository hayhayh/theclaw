import * as THREE from 'three';

export function rng(seed = 1) {
  let s = seed % 2147483647 || 1;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

export function canvasTexture(w, h, draw, { repeat, srgb = true } = {}) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const tex = new THREE.CanvasTexture(c);
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  if (repeat) {
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeat[0], repeat[1]);
  }
  tex.anisotropy = 4;
  return tex;
}

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();

export function xform(geo, pos = [0, 0, 0], rot = [0, 0, 0], scale = [1, 1, 1]) {
  _q.setFromEuler(_e.set(rot[0], rot[1], rot[2]));
  _m.compose(new THREE.Vector3(...pos), _q, new THREE.Vector3(...scale));
  return geo.applyMatrix4(_m);
}

// Merge geometries into one non-indexed buffer. `colors` (optional) bakes a flat colour per input.
export function merge(geos, colors) {
  const flat = geos.map((g) => (g.index ? g.toNonIndexed() : g));
  const total = flat.reduce((n, g) => n + g.attributes.position.count, 0);
  const pos = new Float32Array(total * 3);
  const nor = new Float32Array(total * 3);
  const uv = new Float32Array(total * 2);
  const col = colors ? new Float32Array(total * 3) : null;
  const tmp = new THREE.Color();
  let o = 0;
  flat.forEach((g, i) => {
    const n = g.attributes.position.count;
    pos.set(g.attributes.position.array, o * 3);
    nor.set(g.attributes.normal.array, o * 3);
    if (g.attributes.uv) uv.set(g.attributes.uv.array, o * 2);
    if (col) {
      tmp.set(colors[i] ?? '#ffffff');
      for (let k = 0; k < n; k++) tmp.toArray(col, (o + k) * 3);
    }
    o += n;
  });
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  if (col) out.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geos.forEach((g) => g.dispose());
  flat.forEach((g) => g.dispose());
  return out;
}

// Collects static geometry by material so each material costs one draw call.
export function createBatch() {
  const buckets = new Map();
  return {
    add(mat, geo, pos, rot, scale) {
      if (!buckets.has(mat)) buckets.set(mat, []);
      buckets.get(mat).push(xform(geo, pos, rot, scale));
    },
    build(parent, { cast = false, receive = false } = {}) {
      const meshes = new Map();
      for (const [mat, list] of buckets) {
        const mesh = new THREE.Mesh(merge(list), mat);
        mesh.castShadow = cast;
        mesh.receiveShadow = receive;
        if (mat.transparent) mesh.renderOrder = 3;
        parent.add(mesh);
        meshes.set(mat, mesh);
      }
      buckets.clear();
      return meshes;
    },
  };
}
