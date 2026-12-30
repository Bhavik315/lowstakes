// Builds one skinned cartoon body from a "look". Bones are plain Object3Ds so a ragdoll can drive them directly.
import { THREE, V, M, Builder, paint, clamp, smooth, bevelBox } from './core.js';

export const B = { hips: 0, chest: 1, head: 2, aLU: 3, aLL: 4, aRU: 5, aRL: 6, lLU: 7, lLL: 8, lRU: 9, lRL: 10, eyes: 11, lids: 12, browL: 13, browR: 14, mouth: 15, hair: 16 };
// rest offsets from parent; +Z is forward, +X is the character's left
const REST = [
  [-1, 0, .78, 0], [0, 0, .20, 0], [1, 0, .42, 0],
  [1, .27, .27, 0], [3, 0, -.27, 0], [1, -.27, .27, 0], [5, 0, -.27, 0],
  [0, .12, -.05, 0], [7, 0, -.335, 0], [0, -.12, -.05, 0], [9, 0, -.335, 0],
  [2, 0, .27, .255], [2, 0, .378, .20], [2, .115, .40, .285], [2, -.115, .40, .285], [2, 0, .095, .30], [2, 0, .42, -.10],
];
export const skinMat = paint('skin', { roughness: .78 });
const lerp3 = (a, b, t) => a + (b - a) * t;
let U = null;
const unit = (c) => (U ??= {})[c] ??= { ball: new THREE.SphereGeometry(1, c ? 13 : 20, c ? 9 : 14), low: new THREE.SphereGeometry(1, c ? 7 : 10, c ? 5 : 8), cyl: new THREE.CylinderGeometry(1, 1, 1, 16, 1), torus: new THREE.TorusGeometry(1, .16, 8, 20), cone: new THREE.ConeGeometry(1, 1, 8, 1) };

function lathe(pts, seg = 20) { return new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0], p[1])), seg); }
function tube(r0, r1, len, seg = 14, rings = 8) { // hangs down from y=0, rounded ends
  const p = [[0.001, r0 * .9]];
  for (let i = 1; i <= 3; i++) { const a = i / 3 * Math.PI / 2; p.push([Math.sin(a) * r0, Math.cos(a) * r0 * .9]); }
  for (let i = 1; i <= rings; i++) { const t = i / rings; p.push([r0 + (r1 - r0) * t, -len * t]); }
  for (let i = 1; i <= 3; i++) { const a = i / 3 * Math.PI / 2; p.push([Math.max(.001, Math.cos(a) * r1), -len - Math.sin(a) * r1 * .9]); }
  return lathe(p.reverse(), seg);
}

export function makeBody(look, crowd = false) {
  const u = unit(crowd ? 1 : 0), b = new Builder(true), W = look.w ?? 1, fat = clamp((W - 1) * 1.6, 0, 1);
  const skin = look.skin, sole = '#f6f1e6', dark = new THREE.Color(skin).multiplyScalar(.72).getStyle();
  // world rest positions, for authoring in one space
  const at = REST.map(r => V(r[1], r[2], r[3])); REST.forEach((r, i) => { if (r[0] >= 0) at[i].add(at[r[0]]); });
  const HS = 1.24 * (look.headScale ?? 1), Hp = at[2].clone(), headS = M(0, Hp.y * (1 - HS), 0, 0, 0, 0, HS), headI = headS.clone().invert();
  for (let i = 11; i < 17; i++) at[i].applyMatrix4(headS);
  const shW = .238 * (0.80 + .26 * W); at[3].x = shW; at[5].x = -shW; at[4].x = shW; at[6].x = -shW;
  const tv = V();
  const add = (g, c, bone, m, o = {}) => {
    if (bone === 2 || bone > 10) { m = headS.clone().multiply(m); if (o.tint) { const f = o.tint; o = { ...o, tint: (v, k) => f(tv.copy(v).applyMatrix4(headI), k) }; } }
    b.add(g, c, { bone, m, ...o });
  };

  // torso: one egg, blended hips to chest
  const hipY = at[0].y, bw = v => { const t = smooth(hipY - .02, hipY + .26, v.y); return [[0, 1 - t], [1, t]]; };
  const r = (a) => a * W, belly = .235 + fat * .06, top = look.topColor, long = look.top === 'kurta' ? .30 : 0;
  const prof = [[.001, -.16], [.13, -.155], [.215, -.10], [.232, 0], [belly, .12], [belly * .985, .24], [.232, .36], [.205, .45], [.15, .515], [.085, .55], [.001, .56]].map(p => [r(p[0]), p[1]]);
  const dense = []; prof.forEach((p, i) => { if (i) for (let k = 1; k < 4; k++) dense.push([prof[i - 1][0] + (p[0] - prof[i - 1][0]) * k / 4, prof[i - 1][1] + (p[1] - prof[i - 1][1]) * k / 4]); dense.push(p); });
  const torso = lathe(dense, 26);
  const tint = (v, c) => { if (v.y < hipY - .075 && !long) c.set(look.bottom); else if (look.stripes && ((v.y * 13 | 0) % 2)) c.set(look.topTrim); };
  b.add(torso, look.top === 'vest' ? '#f7f4ea' : top, { m: M(0, hipY, 0, 0, 0, 0, 1, 1, .80 + fat * .16), w: bw, tint });
  if (look.top === 'vest') for (const s of [1, -1]) add(u.ball, skin, 1, M(s * .19 * W, hipY + .43, 0, 0, 0, s * -.5, .10, .075, .12));
  if (long) { const sk = []; for (let i = 0; i <= 14; i++) { const t = i / 14; sk.push([r(.236 + .085 * Math.sin(t * 1.4)), .06 - t * .47]); } sk.push([r(.22), -.41]); sk.reverse();
    b.add(lathe(sk, 28), top, { m: M(0, hipY, 0, 0, 0, 0, 1, 1, .86 + fat * .12), bone: 0, tint: (v, c) => { if (v.y < hipY - .345) c.set(look.topTrim); } }); }
  if (look.top === 'kurta') add(u.cyl, look.topTrim, 1, M(0, hipY + .37, .165 * W + fat * .03, -.18, 0, 0, .022, .2, .012));
  if (look.top === 'hoodie') { add(u.torus, top, 1, M(0, hipY + .50, -.045, 1.25, 0, 0, .155, .165, .27)); add(u.ball, look.topTrim, 0, M(0, hipY + .06, .20 * W, 0, 0, 0, .12 * W, .06, .03)); for (const s of [1, -1]) add(u.cyl, look.topTrim, 1, M(s * .05, hipY + .40, .185 * W, -.2, 0, 0, .009, .13, .009)); }
  if (look.top === 'jacket' || look.top === 'shirt') {
    const g = new THREE.LatheGeometry(prof.slice(3, 10).map(p => new THREE.Vector2(p[0] * 1.07 + .008, p[1])), 24, .42, Math.PI * 2 - .84);
    b.add(g, top, { m: M(0, hipY, 0, 0, 0, 0, 1, 1, .80 + fat * .16), w: bw });
    b.add(torso, look.topTrim, { m: M(0, hipY, 0, 0, 0, 0, 1.005, 1, (.80 + fat * .16) * 1.005), w: bw, tint });
    for (const s of [1, -1]) add(u.ball, top, 1, M(s * .075, hipY + .50, .085 * W, .5, 0, s * .6, .085, .03, .05));
  }
  if (look.top === 'puffer') {
    b.add(torso, look.topTrim, { m: M(0, hipY, 0, 0, 0, 0, 1, 1, .80 + fat * .16), w: bw, tint });
    const sc = .84 + fat * .16;
    for (let i = 0; i < 6; i++) { const t = i / 5, y = hipY - .045 + t * .47, R = r(.262 - Math.max(0, t - .55) * .16), g = new THREE.TorusGeometry(R - .035, .056, 10, 30, Math.PI * 2 - (t > .55 ? .5 + (t - .55) * 1.1 : .06)); b.add(g, top, { m: M(0, y, 0, Math.PI / 2, 0, Math.PI / 2 + (t > .55 ? .25 + (t - .55) * .55 : .03), 1, sc, .92), w: bw, gloss: .34 }); }
    add(u.torus, top, 1, M(0, hipY + .50, -.028, 1.22, 0, 0, .165, .15, .42), { gloss: .34 });
    add(u.cyl, '#8b8b93', 1, M(0, hipY + .13, .238 * W, -.02, 0, 0, .008, .34, .006), { gloss: .8 });
  }
  if (look.chain) add(u.torus, '#ffcf3f', 1, M(0, hipY + .42, .05, 1.0, 0, 0, .13, .16, .10), { gloss: 1 });
  if (look.scarf) { add(u.torus, look.scarf, 1, M(0, hipY + .52, 0, 1.45, 0, 0, .15, .15, .34)); add(u.ball, look.scarf, 1, M(.12, hipY + .28, .17, -.15, 0, .15, .055, .24, .03)); add(u.ball, look.scarf, 1, M(-.17, hipY + .3, -.17, .2, 0, 0, .06, .27, .03)); }

  // limbs
  const armR = .076 * (.8 + .25 * W), legR = .104 * (.82 + .2 * W);
  for (const [up, lo, s] of [[3, 4, 1], [5, 6, -1]]) {
    const P = at[up], el = P.y - .27, w = v => { const t = smooth(el + .055, el - .055, v.y); return [[up, 1 - t], [lo, t]]; };
    const sleeve = look.top === 'hoodie' || look.top === 'jacket' || look.top === 'kurta' || look.top === 'puffer', bare = look.top === 'vest';
    b.add(tube(armR * 1.1, armR * .82, .47), skin, { m: M(P.x, P.y, 0), w });
    if (!bare) b.add(tube(armR * 1.28, armR * (sleeve ? 1.2 : 1.42), sleeve ? .40 : .19, 14, sleeve ? 20 : 12), top, { m: M(P.x, P.y, 0), w: sleeve ? w : undefined, bone: up, tint: (v, c) => { if (v.y < P.y - (sleeve ? .385 : .165) && look.topTrim) c.set(look.topTrim); } });
    add(u.ball, skin, lo, M(P.x, P.y - .555, .008, 0, 0, 0, .080, .095, .092)); add(u.ball, skin, lo, M(P.x - s * .055, P.y - .53, .062, .5, 0, -s * .3, .032, .056, .034));
    if (look.top === 'puffer') for (let i = 0; i < 6; i++) b.add(u.torus, top, { m: M(P.x, P.y - .02 - i * .073, 0, 1.571, 0, 0, armR * 1.02, armR * 1.02, armR * 2.6), w, gloss: .34 });
    if (look.watch && s > 0) add(u.cyl, look.watch, lo, M(P.x, P.y - .455, 0, 0, 0, 0, armR * 1.02, .035, armR * 1.02), { gloss: .8 });
  }
  for (const [up, lo, s] of [[7, 8, 1], [9, 10, -1]]) {
    const P = at[up], kn = P.y - .335, w = v => { const t = smooth(kn + .07, kn - .07, v.y); return [[up, 1 - t], [lo, t]]; };
    b.add(tube(legR * 1.12, legR * .88, .60, 14, 9), look.shorts ? skin : look.bottom, { m: M(P.x, P.y, 0), w });
    if (look.shorts) b.add(tube(legR * 1.28, legR * 1.25, .30, 14, 4), look.bottom, { m: M(P.x, P.y, 0), bone: up });
    const fy = .045; // shoe
    add(u.ball, look.shoes, lo, M(P.x, fy + .045, .055, 0, 0, 0, .108, .090, .185), { tint: (v, c) => { if (v.y < fy) c.set(look.sandals ? '#3b2a20' : sole); } });
    if (look.sandals) add(u.ball, skin, lo, M(P.x, fy + .06, .06, 0, 0, 0, .092, .072, .155));
  }

  // head
  const H = at[2], hy = H.y + .24, add2 = (g, c, bone, x, y, z, ...m) => add(g, c, bone, M(x, hy + y, z, ...m));
  add(u.cyl, dark, 1, M(0, H.y - .02, 0, 0, 0, 0, .075, .16, .075));
  const hg = u.ball.clone(), hp = hg.attributes.position;
  for (let i = 0; i < hp.count; i++) { const x = hp.getX(i), y = hp.getY(i), z = hp.getZ(i), jaw = smooth(.1, -.8, y); hp.setXYZ(i, x * (1 - jaw * .16 + fat * jaw * .22), y * (y < 0 ? .98 : 1.02), z * (1 - jaw * .08) + jaw * .05); }
  hg.computeVertexNormals();
  add(hg, skin, 2, M(0, hy, 0, 0, 0, 0, .275, .295, .265), { tint: (v, c) => { const q = Math.hypot(Math.abs(v.x) - .15, v.y - hy + .07, v.z - .2); if (q < .1) c.lerp(new THREE.Color('#e2563c'), .28 * (1 - q / .1)); } });
  for (const s of [1, -1]) add(u.ball, skin, 2, M(s * .272, hy + .0, -.01, 0, s * .4, 0, .035, .068, .05));
  add2(u.ball, new THREE.Color(skin).lerp(new THREE.Color('#d9573a'), .18).getStyle(), 2, 0, -.03, .275, 0, 0, 0, .042, .04, .045);
  for (const s of [1, -1]) {
    const m = M(s * .098, hy + .045, .218, 0, s * .22, 0, .073, .088, .05);
    add(u.ball, '#fffdf6', 2, m, { gloss: .75 });
    add(u.ball, '#1a0f0b', B.eyes, M(s * .092, hy + .045, .262, 0, s * .22, 0, .034, .043, .014), { gloss: 1 });
    add(u.low, '#ffffff', B.eyes, M(s * .092 + .012, hy + .062, .274, 0, 0, 0, .011, .012, .005), { gloss: 1 });
    const lid = new THREE.SphereGeometry(1, 16, 10), lp = lid.attributes.position; // boxy ellipsoid that slides down like a shutter
    for (let i = 0; i < lp.count; i++) { const f = x => Math.sign(x) * Math.abs(x) ** .8; lp.setXYZ(i, f(lp.getX(i)), f(lp.getY(i)), lp.getZ(i)); }
    add(lid, new THREE.Color(skin).multiplyScalar(.86).getStyle(), B.lids, M(s * .098, hy + .045, .221, 0, s * .22, 0, .079, .094, .054));
    add(u.ball, look.hairColor, s > 0 ? B.browL : B.browR, M(s * .10, hy + .165, .243, 0, s * .25, 0, .062 * (look.browBig ?? 1), .017 * (look.browBig ?? 1), .02));
    if (look.lashes) for (let k = -1; k < 2; k++) add(u.cone, '#1a0f0b', B.lids, M(s * (.098 + k * .035 + .02), hy + .105 - Math.abs(k) * .012, .262, 1.1, 0, -s * (.4 + k * .3), .006, .04, .006));
  }
  // mouth: a half-moon that scales open, shut, or flips into a frown
  const mg = new THREE.CircleGeometry(1, 20, Math.PI, Math.PI), my = hy - .115;
  const curve = (sx, sy, z) => { const g = mg.clone(), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i) * sx; p.setXYZ(i, x, p.getY(i) * sy, z - x * x * 1.5); } return g; };
  add(curve(.095, .085, .272), '#4a0f16', B.mouth, M(0, my, 0)); add(curve(.052, .035, .276), '#e8627a', B.mouth, M(0, my - .043, 0));
  const tg = new THREE.PlaneGeometry(.15, .022, 6, 1), tp = tg.attributes.position; for (let i = 0; i < tp.count; i++) { const x = tp.getX(i); tp.setZ(i, .277 - x * x * 1.5); } add(tg, '#fffdf4', B.mouth, M(0, my - .012, 0));

  // hair
  const hc = look.hairColor, cap = (t, tilt, s = 1.06) => add(new THREE.SphereGeometry(1, 20, 10, 0, Math.PI * 2, 0, t), hc, 2, M(0, hy + .015, -.012, tilt, 0, 0, .275 * s, .295 * s, .272 * s));
  const tuft = (x, y, z, r, rx = 0, rz = 0, bone = B.hair, sy = 1) => add(u.low, hc, bone, M(x, hy + y, z, rx, 0, rz, r, r * sy, r));
  const spike = (x, y, z, r, h, rx, rz, bone = B.hair) => add(u.cone, hc, bone, M(x, hy + y, z, rx, 0, rz, r, h, r));
  if (look.hair === 'messy') { cap(1.55, -.42); for (let i = 0; i < 9; i++) { const a = i / 9 * 6.28; spike(Math.cos(a) * .15, .29 + (i % 3) * .025, Math.sin(a) * .13 + .02, .085, .19, Math.sin(a) * .95, -Math.cos(a) * .95); } for (let i = -2; i < 3; i++) spike(i * .075, .20, .235, .055, .16, 2.5 + (i % 2) * .15, i * .22 + .2); }
  if (look.hair === 'spiky') { cap(1.45, -.42); for (let i = 0; i < 12; i++) { const a = i / 12 * 6.28, q = i % 2 ? .17 : .07; spike(Math.cos(a) * q, .35 - q * .35, Math.sin(a) * q - .01, .075, .27, Math.sin(a) * q * 4, -Math.cos(a) * q * 4); } }
  if (look.hair === 'short') { cap(1.52, -.45, 1.045); tuft(.05, .27, .13, .11, 0, 0, B.hair, .6); tuft(-.07, .27, .12, .1, 0, 0, B.hair, .6); }
  if (look.hair === 'side') { cap(1.5, -.4, 1.05); for (let i = 0; i < 6; i++) tuft(-.16 + i * .062, .275 + Math.sin(i * .6) * .045, .13 - i * .005, .092, 0, -.4, B.hair, .8); tuft(.19, .20, .13, .07); }
  if (look.hair === 'sweep') { cap(1.62, -.40, 1.10); // thick top falling across the forehead
    for (let i = 0; i < 9; i++) { const t = i / 8, x = lerp3(-.205, .20, t); add(u.ball, hc, B.hair, M(x, hy + .235 + Math.sin(t * 3.1) * .035, .165 - Math.abs(t - .45) * .09, .55, -.25, -.62 + t * .5, .062, .125, .075)); }
    for (let i = 0; i < 6; i++) { const t = i / 5; add(u.ball, hc, B.hair, M(lerp3(-.17, .17, t), hy + .325 - Math.abs(t - .5) * .08, .03, .3, 0, -.8 + t * .7, .075, .09, .15)); }
    for (let i = 0; i < 5; i++) { const t = i / 4; add(u.cone, hc, B.hair, M(lerp3(-.13, .15, t), hy + .175, .262 - Math.abs(t - .5) * .07, 2.75, 0, .75 - t * .35, .045, .15, .03)); }
    for (const q of [1, -1]) add(u.ball, hc, 2, M(q * .262, hy + .115, .035, 0, 0, q * .06, .042, .12, .10)); }
  if (look.hair === 'curly') { cap(1.5, -.4); for (let i = 0; i < 26; i++) { const a = i * 2.4, q = Math.sqrt(i / 26) * .25; tuft(Math.cos(a) * q, .345 - q * q * 3.0, Math.sin(a) * q - .03, .088); } }
  if (look.hair === 'long' || look.hair === 'bun') { cap(1.6, -.36, 1.07); for (const s of [1, -1]) add(u.ball, hc, 2, M(s * .125, hy + .185, .125, .25, s * .35, -s * .62, .165, .07, .13));
    if (look.hair === 'long') { add(u.ball, hc, B.hair, M(0, hy - .16, -.19, .12, 0, 0, .25, .42, .115)); for (const s of [1, -1]) add(u.ball, hc, B.hair, M(s * .225, hy - .12, -.06, 0, 0, s * .06, .062, .31, .10)); }
    else add(u.ball, hc, B.hair, M(0, hy + .30, -.16, 0, 0, 0, .13, .12, .13)); }
  if (look.hair === 'bald') for (const s of [1, -1]) add(u.ball, hc, 2, M(s * .235, hy + .02, -.08, 0, 0, 0, .055, .11, .14));
  if (look.beard === 'full') { const g = new THREE.SphereGeometry(1, 22, 14, 0, Math.PI, 1.45, 1.5), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const lim = -.20 + Math.abs(p.getX(i)) ** 3 * .42; if (p.getY(i) > lim) p.setY(i, lim); } g.computeVertexNormals(); add(g, hc, 2, M(0, hy - .005, .012, 0, 0, 0, .285 * (1 + fat * .12), .312, .277)); }
  if (look.tache || look.beard === 'full') for (const s of [1, -1]) add(u.ball, look.tacheColor ?? hc, 2, M(s * .052, hy - .083, .272, 0, s * .3, s * -.28, .062 * (look.tache ?? 1), .02 * (look.tache ?? 1), .025));
  if (look.glasses === 'shades') { for (const s of [1, -1]) add(u.ball, '#101014', 2, M(s * .10, hy + .045, .272, 0, s * .22, 0, .092, .066, .022), { gloss: 1 }); add(u.cyl, '#101014', 2, M(0, hy + .065, .288, 0, 0, 1.57, .011, .07, .011)); for (const s of [1, -1]) add(u.cyl, '#101014', 2, M(s * .225, hy + .06, .13, 1.57, 0, s * -.22, .009, .28, .009)); }
  if (look.glasses === 'square') for (const s of [1, -1]) { const X = s * .108, Z = .287, R = s * .2, f = look.frame ?? '#141216', bar = (dx, dy, w, h) => add(bevelBox(1, 1, 1, .18), f, 2, M(X + dx * Math.cos(R), hy + .035 + dy, Z - dx * Math.sin(R), 0, R, 0, w, h, .018), { gloss: .6 });
    bar(0, .078, .205, .026); bar(0, -.078, .195, .014); bar(.097, 0, .016, .165); bar(-.097, 0, .016, .165); }
  if (look.glasses === 'round' || look.glasses === 'square') { if (look.glasses === 'round') for (const s of [1, -1]) add(u.torus, look.frame ?? '#20160f', 2, M(s * .10, hy + .045, .283, 0, s * .22, 0, .088, look.glasses === 'square' ? .068 : .088, .06)); add(u.cyl, look.frame ?? '#20160f', 2, M(0, hy + .06, .295, 0, 0, 1.57, .009, .04, .009)); for (const s of [1, -1]) add(u.cyl, look.frame ?? '#20160f', 2, M(s * .225, hy + .05, .13, 1.57, 0, s * -.22, .008, .3, .008)); }
  if (look.buds) for (const s of [1, -1]) { add(u.ball, '#fbfbfd', 2, M(s * .292, hy + .0, .035, 0, 0, 0, .026, .026, .026), { gloss: .8 }); add(u.cyl, '#fbfbfd', 2, M(s * .296, hy - .045, .045, .12, 0, 0, .012, .085, .012), { gloss: .8 }); }
  if (look.cap) { add(new THREE.SphereGeometry(1, 20, 8, 0, 6.283, 0, 1.5), look.cap, 2, M(0, hy + .05, -.01, -.12, 0, 0, .30, .29, .295)); add(u.cyl, look.cap, 2, M(0, hy + .085, .27, .16, 0, 0, .19, .022, .17)); }
  if (look.bindi) add(u.low, '#d0112b', 2, M(0, hy + .15, .262, 0, 0, 0, .016, .016, .006));
  if (look.halo) add(u.torus, '#ffcf3f', 2, M(0, hy + .45, 0, 1.4, 0, 0, .2), { gloss: 1 });

  // skeleton
  const bones = REST.map((q, i) => { const o = new THREE.Bone(); const p = at[i].clone(); if (q[0] >= 0) p.sub(at[q[0]]); o.position.copy(p); o.userData.rest = p.clone(); return o; });
  REST.forEach((q, i) => { if (q[0] >= 0) bones[q[0]].add(bones[i]); });
  const inv = at.map(p => new THREE.Matrix4().makeTranslation(-p.x, -p.y, -p.z));
  const root = new THREE.Object3D(); root.add(bones[0]);
  const mesh = new THREE.SkinnedMesh(b.build(), skinMat);
  mesh.bindMode = 'detached'; mesh.bind(new THREE.Skeleton(bones, inv), new THREE.Matrix4());
  mesh.castShadow = true; mesh.receiveShadow = true; mesh.boundingSphere = new THREE.Sphere(V(), 2); mesh.matrixAutoUpdate = false;
  return { mesh, bones, root, look, W, armR, legR, parent: REST.map(q => q[0]) };
}
