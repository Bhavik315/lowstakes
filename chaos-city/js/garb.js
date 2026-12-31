// The wardrobe. Clothes are grown from each body at load time: a shell lifted off the torso, a skirt lofted around the hull of
// the legs, plus turbans, caps, beards and moustaches. They share the body's skeleton, so they move exactly as it does.
import { THREE, V } from './core.js';
import { sky } from './render.js';
import { lamps } from './mat.js';
import { B } from './human.js';
const lin = c => new THREE.Color(c), sm = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
const ARM = new Set([B.armL, B.armR]), FORE = new Set([B.foreL, B.foreR]), TOR = new Set([B.spine, B.chest, B.clavL, B.clavR, B.neck]), FACE = new Set([B.head, B.jaw, B.lipL, B.lipR, B.browL, B.browR]), LEG = new Set([B.hips, B.thighL, B.thighR, B.shinL, B.shinR]);
export const STYLE = { kurta: 0, vest: 1, sherwani: 2, saree: 3, salwar: 4, lungi: 5, none: 6 };

// what we need to know about a body, worked out once
function study(src) {
  if (src.study) return src.study; const g = src.g, P = g.attributes.position.array, N = P.length / 3, nA = g.attributes.normal, si = g.attributes.skinIndex.array, sw = g.attributes.skinWeight.array, mt = g.attributes.mat, bone = new Uint8Array(N), mat = new Uint8Array(N), nr = new Float32Array(N * 3), at = new Map();
  for (let i = 0; i < N; i++) { let b = 0; for (let k = 1; k < 4; k++) if (sw[i * 4 + k] > sw[i * 4 + b]) b = k; bone[i] = si[i * 4 + b]; mat[i] = Math.round(mt.getX(i)); const key = Math.round(P[i * 3] * 4000) + ',' + Math.round(P[i * 3 + 1] * 4000) + ',' + Math.round(P[i * 3 + 2] * 4000); let a = at.get(key); if (!a) at.set(key, a = [0, 0, 0, []]); a[0] += nA.getX(i); a[1] += nA.getY(i); a[2] += nA.getZ(i); a[3].push(i); }
  for (const a of at.values()) { const l = Math.hypot(a[0], a[1], a[2]) || 1; for (const i of a[3]) { nr[i * 3] = a[0] / l; nr[i * 3 + 1] = a[1] / l; nr[i * 3 + 2] = a[2] / l; } }
  const H = src.h.bones.map(b => b.h); let top = -9, w = 0, zf = -9, zb = 9; const brow = H[B.browL][1];
  for (let i = 0; i < N; i++) if (mat[i] === 0 && FACE.has(bone[i])) { const y = P[i * 3 + 1]; if (y > top) top = y; if (Math.abs(y - brow - .015) < .02) { w = Math.max(w, Math.abs(P[i * 3])); zf = Math.max(zf, P[i * 3 + 2]); zb = Math.min(zb, P[i * 3 + 2]); } }
  const surf = (x, y, r = .013) => { let z = -9; for (let i = 0; i < N; i++) if (mat[i] === 0 && FACE.has(bone[i]) && Math.abs(P[i * 3] - x) < r && Math.abs(P[i * 3 + 1] - y) < r) z = Math.max(z, P[i * 3 + 2]); return z < -1 ? H[B.lipL][2] : z; };
  return src.study = { P, N, bone, mat, nr, si, sw, H, top, w, zf, zb, brow, surf };
}

class Geo { // little mesh builder: position, normal, skin and gb = region, along, around, edge
  constructor() { this.p = []; this.n = []; this.s = []; this.w = []; this.g = []; this.i = []; this.hi = []; this.lo = []; }
  v(p, n, s, w, g) { this.p.push(...p); this.n.push(...n); this.s.push(...s); this.w.push(...w); this.g.push(...g); return this.p.length / 3 - 1; }
  grid(nu, nv, f, wrap) { const o = this.p.length / 3; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const r = f(i / nu, j / nv); this.v(r.p, [0, 0, 0], r.s, r.w, r.g); } const at = (i, j) => o + j * (nu + 1) + i;
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) this.i.push(at(i, j), at(i, j + 1), at(i + 1, j), at(i + 1, j), at(i, j + 1), at(i + 1, j + 1));
    const P = this.p, q = k => [P[k * 3], P[k * 3 + 1], P[k * 3 + 2]]; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const a = q(at(wrap ? (i + nu - 1) % nu : Math.max(0, i - 1), j)), b = q(at(wrap ? (i + 1) % nu : Math.min(nu, i + 1), j)), c = q(at(i, Math.max(0, j - 1))), d = q(at(i, Math.min(nv, j + 1))); const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [d[0] - c[0], d[1] - c[1], d[2] - c[2]]; const m = [v[1] * u[2] - v[2] * u[1], v[2] * u[0] - v[0] * u[2], v[0] * u[1] - v[1] * u[0]], l = Math.hypot(...m) || 1, k = at(i, j) * 3; this.n[k] = m[0] / l; this.n[k + 1] = m[1] / l; this.n[k + 2] = m[2] / l; } }
  build() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('skinIndex', new THREE.Uint8BufferAttribute(this.s, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(this.w, 4)); g.setAttribute('gb', new THREE.Float32BufferAttribute(this.g, 4)); g.setIndex([...this.i, ...this.hi]); g.computeBoundingSphere(); const l = g.clone(); l.setIndex([...this.i, ...this.lo]); return [g, l]; }
}
const HEAD = [[B.head, 0, 0, 0], [1, 0, 0, 0]];

function shell(G2, S, { sleeve, off = .015 }) {
  const map = new Map(), sk = S.H[B.armL][1], want = i => { const b = S.bone[i], y = S.P[i * 3 + 1]; if (S.mat[i] > 1 && S.mat[i] !== 7) return false; if (TOR.has(b)) { if (S.mat[i] !== 0) return y < sk + .045 || Math.abs(S.P[i * 3]) > .075; if (b === B.neck) return false; return Math.abs(S.P[i * 3]) > .085 || y < sk - .085; } if (b === B.hips) return S.mat[i] !== 0 && y > S.H[B.hips][1] - .07; if (ARM.has(b)) { if (sleeve > .9) return true; const h = S.H[b], e = S.H[b === B.armL ? B.foreL : B.foreR], x = S.P[i * 3], t = ((x - h[0]) * (e[0] - h[0]) + (y - h[1]) * (e[1] - h[1])) / ((e[0] - h[0]) ** 2 + (e[1] - h[1]) ** 2); return t < sleeve * 1.4; } if (FORE.has(b)) return sleeve > .9; return false; };
  const put = i => { let k = map.get(i); if (k !== undefined) return k; const b = S.bone[i], p = [S.P[i * 3], S.P[i * 3 + 1], S.P[i * 3 + 2]], arm = ARM.has(b) || FORE.has(b); let e = 1; if (FORE.has(b)) { const w = S.H[b === B.foreL ? B.handL : B.handR]; e = Math.hypot(p[0] - w[0], p[1] - w[1], p[2] - w[2]); }
    const o = off + (FORE.has(b) ? .010 * sm(.25, .03, e) : 0) + (b === B.hips || b === B.spine ? .006 : 0), n = [S.nr[i * 3], S.nr[i * 3 + 1], S.nr[i * 3 + 2]]; for (let a = 0; a < 3; a++) p[a] += n[a] * o; k = G2.v(p, n, [...S.si.slice(i * 4, i * 4 + 4)], [...S.sw.slice(i * 4, i * 4 + 4)].map(x => x / 255), [0, arm ? 1 : 0, 0, e]); map.set(i, k); return k; };
  const add = (src, out) => { for (let t = 0; t < src.length; t += 3) { const a = src[t], b = src[t + 1], c = src[t + 2]; if (want(a) && want(b) && want(c)) out.push(put(a), put(b), put(c)); } }; add(S.full, G2.hi); add(S.low, G2.lo);
}
function hull(S, y, K) { // convex outline of the body at this height
  let cz = 0, n = 0; const pts = []; for (let i = 0; i < S.N; i++) { const b = S.bone[i]; if (!(LEG.has(b) || b === B.spine || b === B.chest) || Math.abs(S.P[i * 3 + 1] - y) > .035) continue; pts.push(S.P[i * 3], S.P[i * 3 + 2]); cz += S.P[i * 3 + 2]; n++; } if (!n) return null; cz /= n;
  const h = []; for (let k = 0; k < K; k++) { const a = k / K * Math.PI * 2, s = Math.sin(a), c = Math.cos(a); let m = 0; for (let i = 0; i < pts.length; i += 2) m = Math.max(m, pts[i] * s + (pts[i + 1] - cz) * c); h.push(m); } return { cz, h };
}
function skirt(G2, S, { from = .03, hem, flare = .05, gap = .018 }) {
  const K = 24, rows = Math.max(4, Math.round((S.H[B.hips][1] + from - hem) / .085)), y0 = S.H[B.hips][1] + from, hipY = S.H[B.thighL][1], kn = S.H[B.shinL][1], R = []; let last = null;
  for (let j = 0; j <= rows; j++) { const t = j / rows, y = y0 + (hem - y0) * t, u = hull(S, y, K) ?? last?.u ?? hull(S, S.H[B.hips][1], K), h = u.h.map((v, k) => { let q = (v + u.h[(k + 1) % K] * .5 + u.h[(k + K - 1) % K] * .5) / 2; q = Math.max(q, v) + gap + flare * t * t; if (last) q = Math.max(q, last.h[k] - .012); return q; }); last = { u, h, cz: last ? last.cz * .6 + u.cz * .4 : u.cz, y }; R.push(last); }
  G2.grid(K, rows, (a, t) => { const r = R[Math.round(t * rows)], k = Math.round(a * K) % K, q = r.h[k], d = (r.h[(k + 1) % K] - r.h[(k + K - 1) % K]) / (4 * Math.PI / K), an = k / K * Math.PI * 2, s = Math.sin(an), c = Math.cos(an), x = q * s + d * c, z = r.cz + q * c - d * s; const L = sm(hipY + .05, hipY - .16, r.y), l = sm(-.075, .075, x), sh = sm(kn + .10, kn - .12, r.y) * .85;
    let w = [1 - L, L * l, L * (1 - l), 0], si = [B.hips, B.thighL, B.thighR, 0]; if (sh > 0) { si = x > 0 ? [B.thighL, B.shinL, B.thighR, B.shinR] : [B.thighR, B.shinR, B.thighL, B.shinL]; const m = x > 0 ? l : 1 - l; w = [m * (1 - sh), m * sh, (1 - m) * (1 - sh), (1 - m) * sh]; }
    return { p: [x, r.y, z], s: si, w, g: [1, t, a, r.y - hem] }; }, true);
}
function turban(G2, S, k = 1) { const cz = (S.zf + S.zb) / 2 - .004, rx = S.w + .014, rz = (S.zf - S.zb) / 2 + .016;
  G2.grid(26, 9, (a, t) => { const an = a * Math.PI * 2, s = Math.sin(an), c = Math.cos(an), fr = Math.max(0, c), lo = S.brow + .012 + .026 * fr ** 4 - .030 * (1 - fr), hi = S.top + .040 * k + .012 * fr, e = t * Math.PI / 2, bulge = 1.02 + .15 * k * Math.sin(Math.min(1, t * 1.5) * Math.PI * .75), r = t === 1 ? 0 : Math.cos(e) ** .55 * bulge, pk = 1 + .07 * fr ** 4 * Math.sin(t * 2.6); return { p: [s * rx * r, lo + (hi - lo) * Math.sin(e) ** .8, cz + c * rz * r * pk], s: HEAD[0], w: HEAD[1], g: [2, t, a, 0] }; }, true); }
function topi(G2, S) { const cz = (S.zf + S.zb) / 2 - .004, rx = S.w + .012, rz = (S.zf - S.zb) / 2 + .014; G2.grid(22, 6, (a, t) => { const an = a * Math.PI * 2, s = Math.sin(an), c = Math.cos(an), lo = S.brow + .046, hi = S.top + .045 + .012 * Math.abs(c), q = t < .8 ? t / .8 : 1, pin = t < .8 ? 1 - .45 * q : .55 * (1 - (t - .8) / .2 * .98); return { p: [s * rx * pin, lo + (hi - lo) * q - (t > .8 ? (t - .8) * .07 : 0), cz + c * rz * (1 + .05 * q) * (t > .8 ? 1 - (t - .8) * .25 : 1)], s: HEAD[0], w: HEAD[1], g: [5, t, a, 0] }; }, true); }
function tash(G2, S, k = 1) { const L = S.H[B.lipL], y0 = L[1] + .0105, len = .036 * k; for (const d of [1, -1]) { const pt = u => { const x = .001 + u * len, y = y0 - .004 * Math.sin(u * Math.PI) + (k > 1.1 ? .020 * sm(.55, 1, u) * k : -.004 * u); return [d * x, y, S.surf(d * Math.min(x, .036), Math.min(y, y0), .009) + .0035 - (x > .036 ? (x - .036) * .9 : 0)]; };
  G2.grid(9, 5, (a, b) => { const c = pt(a), r = (.0072 * k * Math.sin(Math.min(1, a * 2.6 + .35) * Math.PI / 2) * (1 - a * a * .82)), an = (b - .5) * Math.PI * d; return { p: [c[0], c[1] + Math.sin(an) * r * d, c[2] + Math.cos(an) * r * .75 - .002], s: HEAD[0], w: HEAD[1], g: [3, a, b, 0] }; }); } }
function beard(G2, S) { const lip = S.H[B.lipL], map = new Map(), idx = S.full, ear = S.brow - .01, ok = i => { if (S.mat[i] !== 0 || !FACE.has(S.bone[i])) return false; const x = Math.abs(S.P[i * 3]), y = S.P[i * 3 + 1], z = S.P[i * 3 + 2]; if (z < (S.zf + S.zb) / 2 - .012) return false; const m = Math.hypot(x / .026, (y - lip[1] + .001) / .0125); if (m < 1) return false; const edge = lip[1] + .006 + Math.max(0, x - .030) * 1.9; return y < Math.min(edge, ear); };
  const put = i => { let k = map.get(i); if (k !== undefined) return k; const y = S.P[i * 3 + 1], o = .005 + .016 * sm(lip[1], lip[1] - .045, y); const n = [S.nr[i * 3], S.nr[i * 3 + 1], S.nr[i * 3 + 2]]; k = G2.v([S.P[i * 3] + n[0] * o, y + n[1] * o - .010 * sm(lip[1] - .02, lip[1] - .05, y), S.P[i * 3 + 2] + n[2] * o], n, [...S.si.slice(i * 4, i * 4 + 4)], [...S.sw.slice(i * 4, i * 4 + 4)].map(x => x / 255), [3, .5, .5, 1]); map.set(i, k); return k; };
  for (let t = 0; t < idx.length; t += 3) if (ok(idx[t]) && ok(idx[t + 1]) && ok(idx[t + 2])) G2.i.push(put(idx[t]), put(idx[t + 1]), put(idx[t + 2])); }
function bindi(G2, S) { const y = S.brow + .004, z = S.surf(0, y, .008) + .0012, r = .0052; G2.grid(8, 2, (a, t) => ({ p: [Math.sin(a * 6.283) * r * t, y + Math.cos(a * 6.283) * r * t, z - t * .0012], s: HEAD[0], w: HEAD[1], g: [4, 0, 0, 0] })); }
function pallu(G2, S) { const y0 = S.H[B.armL][1] + .035, y1 = S.H[B.thighL][1] - .22; const back = y => { let z = 9; for (let i = 0; i < S.N; i++) if ((TOR.has(S.bone[i]) || S.bone[i] === B.hips) && Math.abs(S.P[i * 3 + 1] - y) < .03 && S.P[i * 3] > .0 && S.P[i * 3] < .16) z = Math.min(z, S.P[i * 3 + 2]); return z > 8 ? null : z; }; let prev = -.1; const zs = Array.from({ length: 9 }, (_, j) => { const z = back(y0 + (y1 - y0) * j / 8); prev = z === null || j > 4 ? prev - .004 : Math.min(z, prev + .03); return prev; });
  G2.grid(6, 8, (a, t) => { const j = Math.round(t * 8), y = y0 + (y1 - y0) * t, c = sm(.45, .8, t); return { p: [.015 + a * .155, y, zs[j] - .026 - .010 * Math.sin(a * 9)], s: [B.chest, B.hips, B.clavL, 0], w: [(1 - c) * .8, c, (1 - c) * .2, 0], g: [7, t, a, y - y1] }; }); }

const geos = new Map();
function geometry(src, o) {
  const key = [src.id, o.style, o.hat, o.tash, o.beard, o.bindi].join(); if (geos.has(key)) return geos.get(key); const S = study(src), G2 = new Geo(); S.low ??= src.g.userData.low?.array ?? src.g.index.array; S.full ??= src.g.index.array; const kn = S.H[B.shinL][1], an = S.H[B.footL][1];
  const st = o.style; if (st === 'kurta' || st === 'vest' || st === 'sherwani') { shell(G2, S, { sleeve: 1 }); skirt(G2, S, { hem: kn + (st === 'sherwani' ? -.03 : .09), flare: .045 }); }
  else if (st === 'salwar') { shell(G2, S, { sleeve: o.short ? .45 : 1 }); skirt(G2, S, { from: .06, hem: kn - .02, flare: .10, gap: .022 }); }
  else if (st === 'saree') { shell(G2, S, { sleeve: .5 }); skirt(G2, S, { from: .11, hem: an + .012, flare: .07, gap: .022 }); pallu(G2, S); }
  else if (st === 'lungi') skirt(G2, S, { from: .05, hem: an + .09, flare: .05, gap: .02 });
  if (o.hat === 'turban') turban(G2, S); if (o.hat === 'safa') turban(G2, S, 1.3); if (o.hat === 'topi') topi(G2, S); if (o.tash) tash(G2, S, o.tash); if (o.beard) beard(G2, S); if (o.bindi) bindi(G2, S);
  const g = G2.build(); geos.set(key, g); return g;
}
function material(o, S) {
  const m = new THREE.MeshStandardMaterial({ roughness: .86, side: THREE.DoubleSide }), u = { c1: { value: lin(o.c1 ?? '#fff') }, c2: { value: lin(o.c2 ?? '#c9992e') }, c3: { value: lin(o.c3 ?? '#a33') }, ch: { value: lin(o.hair ?? '#0d0b0a') }, st: { value: STYLE[o.style] ?? 6 }, pr: { value: o.print ?? 0 }, cy: { value: S.H[B.chest][1] }, ct: { value: lin(o.hc ?? o.c2 ?? '#d98a1c') } };
  m.onBeforeCompile = s => { Object.assign(s.uniforms, u); s.uniforms.uFill = sky.fill; lamps(s);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 gb; varying vec4 vG; varying vec3 vR,vN0;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvG=gb; vR=position; vN0=normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec4 vG; varying vec3 vR,vN0; uniform vec3 uFill,c1,c2,c3,ch,ct; uniform float st,pr,cy;
float bl(float a,float w){ return smoothstep(w,w*.6,abs(a)); }
float motif(vec2 p){ vec2 i=floor(p),f=fract(p)-.5; if(mod(i.y,2.)>.5){ f.x=fract(p.x+.5)-.5; } float a=atan(f.y,f.x),r=length(f); return max(smoothstep(.05,.0,r-.15-.09*abs(cos(a*2.)))*smoothstep(.05,.09,abs(r-.10)),smoothstep(.06,.03,r)); }`)
      .replace('#include <map_fragment>', `float rg=floor(vG.x+.5); vec3 q=vec3(vR.x,vR.y-cy,vR.z); vec3 c=c1; float met=0.;
float ar=step(.5,vG.y)*step(rg,.5); vec2 tp=vec2(abs(vN0.x)>abs(vN0.z)?q.z:q.x,q.y)*22.; if(ar>.5) tp=vec2(q.z+q.y*.35,(abs(q.x)-q.y)*.72)*22.;
float mo=pr<.5?0.:pr<1.5?motif(tp):pr<2.5?step(.5,fract(tp.x*.5))*.55:pr<3.5?max(step(.72,fract(tp.x*.55)),step(.72,fract(tp.y*.55)))*.7:motif(tp*.6)*.9;
if(rg==0.){
 if(st<.5||st>1.5&&st<2.5){ c=mix(c,c2,mo*.85); if(ar<.5&&q.z>.02&&q.y>-.12){ float k=bl(q.x,.017); c=mix(c,c2,k); float b=step(abs(q.x),.005)*step(fract(q.y*14.),.16); c=mix(c,vec3(.9),b); } if(st>1.5) met=max(mo,bl(q.x,.017)*step(0.,q.z))*.7; }
 else if(st<1.5){ if(ar<.5){ c=c2*(.85+.3*h21(floor(vR.xy*380.))); if(q.z>.0) c=mix(c,c1*.9,bl(q.x,.006)); if(q.z>.0) c=mix(c,vec3(.75,.7,.55),step(length(vec2(q.x+.016,mod(q.y,.085)-.042)),.0055)); } }
 else if(st<3.5){ c=c3; vec2 p=q.xy-vec2(.115,.27); float d=dot(p,vec2(.823,-.568)); float w=q.z>.0?.105:0.; if(q.z>.0&&abs(d)<w){ c=mix(c1,c2,mo*.8); float ed=smoothstep(w-.024,w-.018,abs(d)); c=mix(c,c2,ed); met=ed*.6; c*=.86+.14*sin(d*150.); } if(q.y<-.05&&ar<.5) c=mix(c1,c2,mo*.8); if(ar>.5){ c=c3; met=0.; } }
 else if(st<4.5){ c=mix(c1,c2,mo*.8); float yy=.045+q.x*q.x*13.; float dd=(q.y-yy)/sqrt(1.+pow(q.x*26.,2.)); if(ar<.5&&(q.z>.0&&abs(dd)<.036||q.z<=.0&&abs(q.y-.22)<.045)){ c=c3*(.85+.15*sin(q.x*190.)); c=mix(c,c2,smoothstep(.026,.030,abs(dd))); } }
 if(ar>.5&&(st<2.6||st>3.5)&&vG.w<.052){ c=mix(c,c2,.9); if(st>1.5) met=.6; }
}
if(rg==1.){ c=mix(c1,c2,mo*(st>4.5?1.:.85)); if(st>1.5&&st<2.5) met=mo*.7; float hm=st>2.5&&st<3.5?.075:st>4.5?.0:.032; float e=smoothstep(hm+.004,hm-.004,vG.w); vec3 bc=mix(c2,c1,motif(vec2(vG.z*46.,vG.w*18.))*.7); if(!(st>.5&&st<1.5)&&st<4.5){ c=mix(c,bc,e); met=max(met,e*.6); }
 if(st>.5&&st<1.5&&vG.y<.12) c=c2; if(st>2.5&&st<3.5){ float f=smoothstep(.12,.0,abs(fract(vG.z+.5)-.5)); c*=1.-.42*f*(.5+.5*sin(vG.z*420.)); } c*=.90+.10*sin(vG.z*75.+vG.y*3.); if(!gl_FrontFacing) c*=.45; }
if(rg==7.){ c=mix(c1,c2,mo*.8); float e=max(smoothstep(.10,.07,vG.w),smoothstep(.40,.44,abs(vG.z-.5))); c=mix(c,c2,e); met=e*.6; c*=.85+.15*sin(vG.z*44.); }
if(rg==2.){ float w=vG.z<.5?vG.z:1.-vG.z; float f=fract(vG.y*7.-w*3.2); c=ct*(.62+.45*smoothstep(0.,.35,f)*smoothstep(1.,.75,f)+.1); }
if(rg==3.) c=ch*(.7+.6*h21(floor(vR.xy*vec2(900.,260.)))); if(rg==4.) c=vec3(.55,.01,.02); if(rg==5.) c=vec3(.86,.85,.80)*(.9+.1*step(.12,vG.y));
c*=.93+.09*vn(vR.xy*vec2(38.,16.)+vR.z*20.);
diffuseColor.rgb=c;`)
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=met*.55;').replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(rg==3.?.6:(st>2.5&&st<3.5?.62:.88),.38,met);')
      .replace('#include <opaque_fragment>', 'float fr=pow(1.-saturate(abs(dot(normal,normalize(vViewPosition)))),3.); outgoingLight+=diffuseColor.rgb*(uFill*(.35+.65*saturate(abs(dot(normal,normalize(vViewPosition)))))+fr*.22*irradiance);\n#include <opaque_fragment>'); };
  m.customProgramCacheKey = () => 'garb2'; return m;
}
export function dress(person, o) {
  const src = person.b.src, S = study(src), g = geometry(src, o); if (!g[0].index.count) return; const m = person.garb = new THREE.SkinnedMesh(g[1], material(o, S)); m.lods = g; m.bindMode = 'detached'; m.bind(person.mesh.skeleton, new THREE.Matrix4()); m.castShadow = m.receiveShadow = true; m.matrixAutoUpdate = false; m.boundingSphere = person.mesh.boundingSphere; person.mesh.add(m);
  const u = person.mesh.material.userData.u; if (u && person.mesh.material !== src.mat) { u.bald.value = o.hat === 'turban' || o.hat === 'safa' ? 1 : 0; if (o.legs) { u.legS.value = src.id === 'f2' || src.id === 'f4' ? S.H[B.footL][1] + .03 : 9; u.legC.value.set(o.legs); u.legY.value = S.H[B.hips][1] + (o.style === 'none' ? -.0 : .02); } }
}

// ---------- what people actually wear ----------
const pk = a => a[Math.random() * a.length | 0], HUE = ['#c2185b', '#e65100', '#00838f', '#6a1b9a', '#2e7d32', '#c62828', '#f9a825', '#1565c0', '#ad1457', '#00695c', '#ef6c00', '#4527a0'], GOLD = '#d9a520', PALE = ['#e9e2d0', '#ebebe6', '#dfcfac', '#cfe0ea', '#f3d9a4', '#dbe8c9'], TURB = ['#e65100', '#c62828', '#283593', '#f9a825', '#ad1457', '#00695c', '#111418', '#6a1b9a', '#d9d4c6'];
const other = c => pk(HUE.filter(x => x !== c)), GREY = ['#0d0b0a', '#0d0b0a', '#17110d', '#8d8a85', '#c9c6c0'];
export const LOOKS = {
  kurta: () => { const c = Math.random() < .5 ? pk(PALE) : pk(HUE); return { style: 'kurta', c1: c, c2: PALE.includes(c) ? pk(['#b8860b', '#7a1f1f', '#2d4a6a']) : GOLD, print: pk([0, 0, 0, 1, 2]), legs: '#efe9dc' }; },
  vest: () => ({ style: 'vest', c1: pk(PALE), c2: pk(['#7a2e1d', '#23395b', '#2b2b2e', '#8a5a1f', '#3f5a36', '#c8641c']), legs: '#efe9dc' }),
  sherwani: () => ({ style: 'sherwani', c1: pk(['#7b1230', '#f0e2c0', '#1b2a5e', '#0f4d3a', '#8e1b1b']), c2: GOLD, print: 1, legs: '#e9dcc0', hat: 'safa', hc: pk(['#c2185b', '#e65100', '#b71c1c', '#d9a520']) }),
  lungi: () => ({ style: 'lungi', c1: pk(['#1d4e89', '#7a1f2b', '#1f5d43', '#efe9dc', '#4a2c6a']), c2: pk(['#e8e2d0', '#d9a520', '#111827']), print: 3 }),
  saree: () => { const c = pk(HUE), d = other(c); return { style: 'saree', c1: c, c2: Math.random() < .6 ? GOLD : d, c3: d, print: pk([0, 1, 4, 4]), bindi: 1 }; },
  salwar: () => { const c = pk([...HUE, ...PALE]), d = other(c); return { style: 'salwar', c1: c, c2: pk([GOLD, '#fff3d6', d]), c3: d, print: pk([0, 1, 1, 4]), legs: d, bindi: Math.random() < .5 }; },
};
const LADY = new Set(['f1', 'f2', 'f3', 'f4']), OLD = new Set(['m3', 'm5', 'm6']);
export function outfit(model, want) {
  if (model === 'mihir') return null; if (model === 'cop') return { style: 'none', tash: pk([1, 1.35, 1.6]) };
  let [name, ...ex] = (want ?? '').split('+'); if (LADY.has(model) !== (name === 'saree' || name === 'salwar') && LOOKS[name]) name = LADY.has(model) ? 'saree' : 'kurta'; const r = Math.random(); let o;
  if (LADY.has(model)) o = LOOKS[LOOKS[name] ? name : model === 'f3' ? (r < .8 ? 'saree' : 'salwar') : model === 'f4' ? (r < .55 ? 'saree' : 'salwar') : r < .34 ? 'salwar' : r < .62 ? 'saree' : 'x']?.() ?? { style: 'none', bindi: 0 };
  else { o = LOOKS[LOOKS[name] ? name : name === 'plain' ? 'x' : OLD.has(model) ? (r < .42 ? 'kurta' : r < .66 ? 'vest' : r < .84 ? 'lungi' : 'x') : (r < .30 ? 'kurta' : r < .38 ? 'vest' : r < .44 ? 'lungi' : 'x')]?.() ?? { style: 'none' };
    const old = OLD.has(model); o.hair ??= model === 'm6' ? '#b9b6b0' : pk(GREY.slice(0, old ? 5 : 3)); if (Math.random() < (old ? .75 : .3)) o.tash = pk(old ? [1, 1.2, 1.5] : [1, 1]); if (Math.random() < .14 && !o.hat) { o.hat = 'turban'; o.hc = pk(TURB); o.beard = 1; o.tash = 1.2; } else if (old && Math.random() < .16 && !o.hat) o.hat = 'topi'; }
  for (const e of ex) { if (e === 'turban') { o.hat = 'turban'; o.hc = pk(TURB); o.beard = 1; o.tash = 1.2; } if (e === 'topi') o.hat = 'topi'; if (e === 'tash') o.tash = 1.5; if (e === 'safa') { o.hat = 'safa'; o.hc = pk(TURB); } if (e === 'bare') { o.hat = o.tash = o.beard = undefined; } }
  return o;
}
