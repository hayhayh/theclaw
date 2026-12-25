// Fabric shader for plushies: sheen, fleece grain, sewn patches and embroidered faces,
// optional shell fur and cheap squash against the floor and claw tips.
import * as THREE from 'three';
import { CABINET, CLAW_GEOM } from '../config.js';

export const MAX_MARKS = 32;
export const clawTips = { value: [new THREE.Vector3(0, -9, 0), new THREE.Vector3(0, -9, 0), new THREE.Vector3(0, -9, 0)] };

const vertexCommon = `
attribute vec3 mpos;
varying vec3 vM;
varying float vShell;
#ifdef PLUSH_FUR
uniform float uShells;
uniform float uFurLen;
#endif
#ifdef PLUSH_SQUASH
uniform vec3 uTips[3];
#endif
`;

const projectVertex = `
vM = mpos;
vShell = 0.0;
#ifdef PLUSH_FUR
  vShell = (float(gl_InstanceID) + 1.0) / uShells;
  transformed += objectNormal * uFurLen * vShell;
  transformed.y -= uFurLen * 0.45 * vShell * vShell;
#endif
vec4 mvPosition = vec4(transformed, 1.0);
#ifdef USE_INSTANCING
  mvPosition = instanceMatrix * mvPosition;
#endif
#ifdef PLUSH_SQUASH
  vec4 wp = modelMatrix * mvPosition;
  vec3 wn = normalize(mat3(modelMatrix) * objectNormal);
  float low = 0.016 - wp.y;
  // only the playfield bed, never a prize already falling down the chute
  if (low > 0.0 && low < 0.07 && !(wp.x < ${CABINET.chute.maxX.toFixed(3)} && wp.z > ${CABINET.chute.minZ.toFixed(3)})) {
    wp.y += low * 0.72;
    wp.xz += wn.xz * low * 0.55;
  }
  for (int i = 0; i < 3; i++) {
    float t = 1.0 - clamp(distance(wp.xyz, uTips[i]) / ${(0.54 * CLAW_GEOM.headRadius).toFixed(3)}, 0.0, 1.0);
    wp.xyz -= wn * t * t * ${(0.16 * CLAW_GEOM.headRadius).toFixed(3)};
  }
  mvPosition = viewMatrix * wp;
#else
  mvPosition = modelViewMatrix * mvPosition;
#endif
gl_Position = projectionMatrix * mvPosition;
`;

const fragmentCommon = `
varying vec3 vM;
varying float vShell;
uniform vec3 uBase;
uniform float uDim;
uniform float uRough;
uniform float uGrain;
uniform float uTex;
uniform int uMarkN;
uniform vec4 uMarkA[${MAX_MARKS}];
uniform vec4 uMarkB[${MAX_MARKS}];
uniform vec4 uMarkC[${MAX_MARKS}];
uniform vec4 uMarkD[${MAX_MARKS}];
uniform vec4 uSeam[2];

float pHash(vec3 p) {
  p = fract(p * 0.3183099 + 0.1);
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}
float pNoise(vec3 x) {
  vec3 i = floor(x), f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(pHash(i), pHash(i + vec3(1,0,0)), f.x), mix(pHash(i + vec3(0,1,0)), pHash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(pHash(i + vec3(0,0,1)), pHash(i + vec3(1,0,1)), f.x), mix(pHash(i + vec3(0,1,1)), pHash(i + vec3(1,1,1)), f.x), f.y), f.z);
}
`;

const paint = `
float pxm = length(fwidth(vM)) + 1e-5;
// pattern space: stitches, fleece and fur strands grow with the toy
vec3 vT = vM * uTex;
float pxt = pxm * uTex;
vec3 fab = uBase;
float pRough = uRough;
float pBare = 0.0;
float pHeight = 0.0;
float pGlow = 0.0;
for (int i = 0; i < ${MAX_MARKS}; i++) {
  if (i >= uMarkN) break;
  vec3 d = vM - uMarkA[i].xyz;
  vec3 U = uMarkB[i].xyz;
  vec3 V = uMarkC[i].xyz;
  float su = length(U), sv = length(V);
  float u = dot(d, U), v = dot(d, V);
  float w = dot(d, cross(U, V) / (su * sv)) * uMarkD[i].w;
  if (abs(w) > 1.0) continue;
  int type = int(uMarkA[i].w + 0.5);
  float aux = uMarkC[i].w;
  vec3 col = uMarkD[i].rgb;
  float aa = pxm * max(su, sv);
  float q = sqrt(u * u + v * v);
  if (type == 0) {
    q = sqrt(q * q + w * w);
    if (q > 1.5) continue;
    fab = mix(fab, col, 1.0 - smoothstep(1.0 - aa, 1.0 + aa, q));
    float edge = abs(q - 1.0) / min(su, sv);
    edge *= uTex;
    if (aux > 0.5 && edge < 0.012) {
      float groove = 1.0 - smoothstep(0.0, 0.006, edge);
      float dash = step(0.42, fract((vT.x + vT.y * 1.3 + vT.z * 0.7) * 95.0));
      fab *= 1.0 - 0.2 * groove * dash;
      pHeight -= groove * 0.0022 / uTex;
    }
    continue;
  }
  if (type == 3) {
    fab = mix(fab, col, (1.0 - smoothstep(0.25, 1.0, q)) * 0.8);
    continue;
  }
  float m = 0.0;
  if (type == 2) {
    float span = uMarkB[i].w;
    float ang = atan(u, -v);
    float dist = abs(ang) < span ? abs(q - 1.0) : distance(vec2(abs(u), v), vec2(sin(span), -cos(span)));
    m = 1.0 - smoothstep(aux - aa, aux + aa, dist);
    if (dist < aux * 1.4) pBare = 1.0;
  } else if (type == 5) {
    float dist = length(vec2((u - clamp(u, -1.0, 1.0)) * aux, v));
    m = 1.0 - smoothstep(1.0 - aa, 1.0 + aa, dist);
    if (dist < 2.0) pBare = 1.0;
  } else {
    m = 1.0 - smoothstep(1.0 - aa, 1.0 + aa, q);
    if (q < 1.3) pBare = 1.0;
  }
  if (m <= 0.0) continue;
  float thread = sin((u * 0.35 / su + v / sv) * 1500.0) * clamp(1.0 - pxm * 260.0, 0.0, 1.0);
  fab = mix(fab, col * (1.0 + 0.16 * thread), m);
  pRough = mix(pRough, 0.42, m);
  // a soft raised pad of thread, wide enough not to sparkle
  pHeight += (type == 2 || type == 5 ? m : 1.0 - smoothstep(0.55, 1.2, q)) * 0.0012 + m * thread * 0.0002;
  if (type == 4) pGlow = max(pGlow, m);
}
for (int i = 0; i < 2; i++) {
  if (dot(uSeam[i].xyz, uSeam[i].xyz) < 0.5) continue;
  float s = abs(dot(vM, uSeam[i].xyz) - uSeam[i].w) * uTex;
  if (s < 0.012 && pBare < 0.5) {
    float groove = 1.0 - smoothstep(0.001, 0.006, s);
    float dash = step(0.4, fract((vT.y + vT.z) * 80.0));
    fab *= 1.0 - 0.17 * groove * dash;
    pHeight -= groove * 0.0018 / uTex;
  }
}
// soft mottling and fibre grain of minky fleece
float fine = clamp(1.0 - pxt * 150.0, 0.0, 1.0);
float mottle = pNoise(vT * 34.0) - 0.5;
float grain = pNoise(vT * 155.0) - 0.5;
float soft = 1.0 - pBare;
fab *= 1.0 + soft * uGrain * (mottle * 0.11 + grain * 0.13 * fine);
pHeight += soft * uGrain * (mottle * 0.0026 + grain * 0.0016 * fine) / uTex;
#ifdef PLUSH_FUR
  if (pBare > 0.5) discard;
  float density = 240.0;
  // break up the grid so strands do not line up
  vec3 cellP = vT * density + vec3(pNoise(vT * 90.0), pNoise(vT * 90.0 + 7.3), pNoise(vT * 90.0 + 13.1)) * 1.4;
  float fade = clamp(pxt * density - 0.7, 0.0, 1.0);
  vec3 cell = floor(cellP);
  float strand = pHash(cell);
  vec3 f = fract(cellP) - 0.5 - (vec3(pHash(cell + 3.1), pHash(cell + 5.7), pHash(cell + 9.2)) - 0.5) * 0.4;
  float hard = step(vShell * 0.8, strand) * (1.0 - smoothstep(0.3, 0.8 - vShell * 0.3, length(f)));
  float cover = mix(hard, (1.0 - vShell) * 0.5, fade);
  if (cover < 0.1) discard;
  diffuseColor.a = cover;
  fab *= 0.9 + 0.1 * vShell + (strand - 0.5) * 0.04 * (1.0 - fade);
#endif
diffuseColor.rgb = fab * uDim;
`;

const bump = `
{
  vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition);
  vec3 r1 = cross(sy, normal), r2 = cross(normal, sx);
  float det = dot(sx, r1) * faceDirection;
  vec3 grad = sign(det) * (dFdx(pHeight) * r1 + dFdy(pHeight) * r2);
  normal = normalize(abs(det) * normal - grad);
}
`;

function packMarks(marks) {
  const A = [], B = [], C = [], D = [];
  for (let i = 0; i < MAX_MARKS; i++) {
    const m = marks[i];
    A.push(new THREE.Vector4());
    B.push(new THREE.Vector4(1, 0, 0, 0));
    C.push(new THREE.Vector4(0, 1, 0, 0));
    D.push(new THREE.Vector4());
    if (!m) continue;
    A[i].set(m.c[0], m.c[1], m.c[2], m.type);
    B[i].set(m.U[0], m.U[1], m.U[2], m.span || 0);
    C[i].set(m.V[0], m.V[1], m.V[2], m.aux || 0);
    const col = new THREE.Color(m.color);
    D[i].set(col.r, col.g, col.b, 1 / m.depth);
  }
  return { A, B, C, D };
}

const lookUniforms = new WeakMap();

function uniformsFor(look) {
  let u = lookUniforms.get(look);
  if (!u) {
    const p = packMarks(look.marks);
    const seams = [0, 1].map((i) => {
      const s = look.seams[i];
      return s ? new THREE.Vector4(s.n[0], s.n[1], s.n[2], s.o) : new THREE.Vector4();
    });
    u = {
      uBase: { value: new THREE.Color(look.base) },
      uRough: { value: look.rough ?? 0.93 },
      uGrain: { value: look.metalness ? 0.2 : 1 },
      // 0.21 is the radius the pattern sizes were drawn for
      uTex: { value: 0.21 / (look.r || 0.21) },
      uMarkN: { value: Math.min(look.marks.length, MAX_MARKS) },
      uMarkA: { value: p.A },
      uMarkB: { value: p.B },
      uMarkC: { value: p.C },
      uMarkD: { value: p.D },
      uSeam: { value: seams },
    };
    lookUniforms.set(look, u);
  }
  return u;
}

export function createPlushMaterial(look, { fur = 0, squash = false, dim = 1 } = {}) {
  const mat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    roughness: 0.93,
    metalness: look.metalness ?? 0,
    sheen: look.metalness ? 0.4 : fur ? 0 : 0.6,
    sheenRoughness: 0.7,
    sheenColor: new THREE.Color(0.17, 0.17, 0.17),
    specularIntensity: look.metalness ? 1 : 0.25,
  });
  if (fur) mat.alphaToCoverage = true;
  const own = {
    ...uniformsFor(look),
    uDim: { value: dim },
    uShells: { value: Math.max(1, fur) },
    uFurLen: { value: look.furLen ?? 0.048 * (look.r || 0.21) },
    uTips: clawTips,
  };
  const defines = `${fur ? '#define PLUSH_FUR\n' : ''}${squash ? '#define PLUSH_SQUASH\n' : ''}`;
  mat.customProgramCacheKey = () => `plush-${fur ? 1 : 0}-${squash ? 1 : 0}`;
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, own);
    shader.vertexShader = defines + vertexCommon + shader.vertexShader.replace('#include <project_vertex>', projectVertex);
    shader.fragmentShader = defines + fragmentCommon + shader.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>\n${paint}`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = pRough;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${bump}`)
      .replace('#include <emissivemap_fragment>', `
        float rim = 1.0 - abs(dot(normal, normalize(vViewPosition)));
        #ifdef PLUSH_FUR
          rim = 0.0;
        #endif
        totalEmissiveRadiance += diffuseColor.rgb * (0.04 + 0.09 * rim * rim) + vec3(pGlow * 0.75);`)
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
        #ifdef USE_SHEEN
          material.sheenColor *= mix(diffuseColor.rgb, vec3(1.0), 0.35);
        #endif`);
  };
  return mat;
}
