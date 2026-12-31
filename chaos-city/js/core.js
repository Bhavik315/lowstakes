// Shared context and small helpers used by every module.
import * as THREE from 'three';
export { THREE };

export const G = {           // the one mutable game context
  R: null, world: null, scene: null, camera: null, renderer: null,
  people: [], vehicles: [], props: [], cows: [], player: null,
  time: 0, dt: 0, timeScale: 1, targetScale: 1, scaleHold: 0,
  mode: 'load', chaos: 0, combo: 0, comboT: 0, heat: 0, input: null,
};

export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
export const lerp = (a, b, t) => a + (b - a) * t;
export const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
export const smooth = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
export const wrap = a => { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; };
export const dampAngle = (a, b, k, dt) => a + wrap(b - a) * (1 - Math.exp(-k * dt));
export const rand = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a);
export const pick = a => a[Math.random() * a.length | 0];
export const dist2 = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

let seed = 7;
export const srand = s => { seed = s; };
export const sr = (a = 1, b) => { seed = (seed * 16807) % 2147483647; const r = (seed - 1) / 2147483646; return b === undefined ? r * a : a + r * (b - a); };
export const spick = a => a[sr(a.length) | 0];

// collision groups: membership in the high 16 bits, filter in the low 16
export const L = { STATIC: 1, PROP: 2, CHAR: 4, RAG: 8, VEH: 16, PROJ: 32 };
export const groups = (m, f) => ((m << 16) | f) >>> 0;
export const CG = {
  static: groups(L.STATIC, 0xffff),
  prop: groups(L.PROP, L.STATIC | L.PROP | L.CHAR | L.RAG | L.VEH),
  char: groups(L.CHAR, L.STATIC | L.PROP | L.CHAR | L.VEH),
  rag: groups(L.RAG, L.STATIC | L.PROP | L.VEH | L.RAG),
  veh: groups(L.VEH, L.STATIC | L.PROP | L.CHAR | L.RAG | L.VEH),
  held: groups(L.PROP, 0),
  raySolid: groups(0xffff, L.STATIC | L.VEH),
  rayStatic: groups(0xffff, L.STATIC),
  rayGround: groups(0xffff, L.STATIC | L.VEH | L.PROP),
};

// Collects geometry with flat vertex colours (and optional bone weights) and merges it into one mesh.
const _c = new THREE.Color(), _v = V(), _n = V(), _nm = new THREE.Matrix3();
export class Builder {
  constructor(skinned = false) { this.p = []; this.n = []; this.c = []; this.g = []; this.i = []; this.si = []; this.sw = []; this.skinned = skinned; }
  // opt: m (Matrix4), color, gloss 0..1, bone (index) or w(v)->[[bone,weight],...], tint(v,color)
  add(geo, color, opt = {}) {
    const pos = geo.attributes.position, nor = geo.attributes.normal, base = this.p.length / 3;
    _c.set(color); const cr = _c.r, cg = _c.g, cb = _c.b;
    if (opt.m) _nm.getNormalMatrix(opt.m);
    for (let k = 0; k < pos.count; k++) {
      _v.fromBufferAttribute(pos, k); _n.fromBufferAttribute(nor, k);
      if (opt.m) { _v.applyMatrix4(opt.m); _n.applyMatrix3(_nm).normalize(); }
      this.p.push(_v.x, _v.y, _v.z); this.n.push(_n.x, _n.y, _n.z);
      _c.setRGB(cr, cg, cb); if (opt.tint) opt.tint(_v, _c, _n);
      this.c.push(_c.r, _c.g, _c.b); this.g.push(opt.gloss ?? 0);
      if (this.skinned) {
        const w = opt.w ? opt.w(_v) : [[opt.bone ?? 0, 1]];
        for (let q = 0; q < 4; q++) { this.si.push(w[q]?.[0] ?? 0); this.sw.push(w[q]?.[1] ?? 0); }
      }
    }
    const flip = opt.m && opt.m.determinant() < 0;
    if (geo.index) { const ix = geo.index.array; for (let k = 0; k < ix.length; k += 3) flip ? this.i.push(base + ix[k], base + ix[k + 2], base + ix[k + 1]) : this.i.push(base + ix[k], base + ix[k + 1], base + ix[k + 2]); }
    else for (let k = 0; k < pos.count; k += 3) flip ? this.i.push(base + k, base + k + 2, base + k + 1) : this.i.push(base + k, base + k + 1, base + k + 2);
    return this;
  }
  get empty() { return !this.p.length; }
  build() {
    const g = new THREE.BufferGeometry(), f = (a, n) => new THREE.Float32BufferAttribute(a, n);
    g.setAttribute('position', f(this.p, 3)); g.setAttribute('normal', f(this.n, 3));
    g.setAttribute('color', f(this.c, 3)); g.setAttribute('gloss', f(this.g, 1));
    if (this.skinned) { g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(this.si, 4)); g.setAttribute('skinWeight', f(this.sw, 4)); }
    g.setIndex(this.p.length / 3 > 65535 ? new THREE.Uint32BufferAttribute(this.i, 1) : new THREE.Uint16BufferAttribute(this.i, 1));
    g.computeBoundingSphere(); return g;
  }
}

const _q = new THREE.Quaternion(), _e = new THREE.Euler();
export const M = (x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) =>
  new THREE.Matrix4().compose(V(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz)), V(sx, sy, sz));

// Box with softened edges: cheap, and it catches light like a real object.
const boxCache = new Map();
export function bevelBox(w, h, d, b = 0.04) {
  b = Math.min(b, w / 2.01, h / 2.01, d / 2.01);
  const key = [w, h, d, b].map(x => x.toFixed(3)).join(); if (boxCache.has(key)) return boxCache.get(key);
  const p = [], n = [], ix = [], X = w / 2, Y = h / 2, Z = d / 2;
  const quad = (a, bb, c, dd) => { const o = p.length / 3, N = V().subVectors(bb, a).cross(V().subVectors(c, a)).normalize(); if (N.dot(V().addVectors(a, c)) < 0) { [bb, dd] = [dd, bb]; N.negate(); } for (const q of [a, bb, c, dd]) { p.push(q.x, q.y, q.z); n.push(N.x, N.y, N.z); } ix.push(o, o + 1, o + 2, o, o + 2, o + 3); };
  const tri = (a, bb, c) => { const o = p.length / 3, N = V().subVectors(bb, a).cross(V().subVectors(c, a)).normalize(); if (N.dot(a) < 0) { [bb, c] = [c, bb]; N.negate(); } for (const q of [a, bb, c]) { p.push(q.x, q.y, q.z); n.push(N.x, N.y, N.z); } ix.push(o, o + 1, o + 2); };
  const x = X - b, y = Y - b, z = Z - b;
  for (const s of [-1, 1]) {
    quad(V(s * X, -y, -z), V(s * X, y, -z), V(s * X, y, z), V(s * X, -y, z));
    quad(V(-x, s * Y, -z), V(x, s * Y, -z), V(x, s * Y, z), V(-x, s * Y, z));
    quad(V(-x, -y, s * Z), V(x, -y, s * Z), V(x, y, s * Z), V(-x, y, s * Z));
    for (const t of [-1, 1]) {
      quad(V(s * X, t * y, -z), V(s * X, t * y, z), V(s * x, t * Y, z), V(s * x, t * Y, -z));
      quad(V(s * X, -y, t * z), V(s * X, y, t * z), V(s * x, y, t * Z), V(s * x, -y, t * Z));
      quad(V(-x, s * Y, t * z), V(x, s * Y, t * z), V(x, s * y, t * Z), V(-x, s * y, t * Z));
      for (const u of [-1, 1]) tri(V(s * X, t * y, u * z), V(s * x, t * Y, u * z), V(s * x, t * y, u * Z));
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setIndex(ix);
  boxCache.set(key, g); return g;
}

// One lit, vertex-coloured material family. `kind` adds painted-plaster grime (city) or a soft skin rim (people).
export function paint(kind = '', o = {}) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0, ...o });
  m.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float gloss; varying float vGloss; varying vec3 vWP;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvGloss=gloss; vec4 wpp=vec4(transformed,1.);\n#ifdef USE_INSTANCING\nwpp=instanceMatrix*wpp;\n#endif\nvWP=(modelMatrix*wpp).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying float vGloss; varying vec3 vWP;
float h21(vec2 p){p=fract(p*vec2(123.34,345.45));p+=dot(p,p+34.345);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,.12,vGloss);')
      .replace('#include <color_fragment>', '#include <color_fragment>\n' + (kind === 'city' ? `
float u=vWP.x+vWP.z*.83; float g1=vn(vec2(u*.35,vWP.y*.4)); float st=vn(vec2(u*2.7,vWP.y*.18)); float fine=vn(vec2(u,vWP.y)*7.);
diffuseColor.rgb*=mix(1.,.80+.28*g1,.7)*mix(1.,.86+.2*st,.6*(1.-vGloss))*(.965+.07*fine);
diffuseColor.rgb*=mix(.70,1.,smoothstep(-.2,2.6,vWP.y));` : ''))
      .replace('#include <opaque_fragment>', (kind === 'skin' ? `
float fr=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),3.);
outgoingLight+=diffuseColor.rgb*vec3(1.,.72,.5)*fr*.55;` : '') + '\n#include <opaque_fragment>');
  };
  m.customProgramCacheKey = () => 'paint' + kind;
  return m;
}
