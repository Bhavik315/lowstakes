// The wedding procession. It has a permit for one lane and is using all of them.
import { THREE, G, V, rand, dist2, clamp, Builder } from './core.js';
import { paint } from './mat.js';
import { person } from './brains.js';
import { dholMesh, wear } from './jobs2.js';
const PATH = [[0, -62], [0, -109], [-6, -116], [-52, -116], [-58, -110], [-58, -64], [-52, -58], [-6, -58]].map(p => V(p[0], 0, p[1])), LEN = PATH.map((p, i) => dist2(p, PATH[(i + 1) % PATH.length])), SUM = LEN.reduce((a, b) => a + b);
const along = d => { d = ((d % SUM) + SUM) % SUM; let i = 0; while (d > LEN[i]) d -= LEN[i++]; const a = PATH[i], b = PATH[(i + 1) % PATH.length], k = d / LEN[i]; return { p: a.clone().lerp(b, k), yaw: Math.atan2(b.x - a.x, b.z - a.z) }; };
// role, metres ahead of the groom, metres to the side
const CREW = [['dhol', 5.6, -1.1], ['dhol', 5.6, 1.1], ['dance', 3.9, -1.9], ['dance', 3.7, 0], ['dance', 3.9, 1.9], ['groom', 0, 0], ['aunt', 1.6, -1.7], ['aunt', 1.6, 1.8], ['dance', -1.8, .7], ['uncle', -1.7, -1.1]];
let d = 20, go = 0, t = 3, crew = [], shade = null, lost = 0;
export function baraat() {
  const low = G.quality === 'low'; G.baraat = { pos: V(0, 0, -62) }; crew = CREW.slice(0, low ? 8 : 10).map(([role, f, s], i) => { const q = along(d + f), x = q.p.x + Math.cos(q.yaw) * s, z = q.p.z - Math.sin(q.yaw) * s, m = role === 'aunt' ? ['f3', 'f2'][i % 2] : role === 'dhol' ? ['m1', 'm4'][i % 2] : role === 'groom' ? 'm4' : role === 'uncle' ? 'm6' : ['m3', 'f1', 'm5', 'm1'][i % 4];
    const w = { role, f, s, i }; const p = w.p = person(m, x, z, { per: role === 'uncle' ? 'punj' : undefined, garb: role === 'groom' ? 'sherwani' : role === 'dhol' ? 'kurta+safa' : role === 'uncle' ? 'vest+turban' : m[0] === 'f' ? 'saree' : 'sherwani', brain: { mode: 'custom', keep: 1, think: b => step(w, b) } }); p.barati = 1; if (role === 'dhol') wear(p, 'chest', dholMesh()); return w; });
  const b = new Builder(); for (let i = 0; i < 12; i++) { const g = new THREE.SphereGeometry(1, 3, 6, i / 12 * Math.PI * 2, Math.PI / 6, 0, 1.15); b.add(g, i % 2 ? '#c2185b' : '#f0b429', { m: new THREE.Matrix4().makeScale(1.05, .62, 1.05), gloss: .4 }); } b.add(new THREE.CylinderGeometry(.018, .018, 1.7, 8), '#d9a520', { m: new THREE.Matrix4().makeTranslation(0, -.25, 0), gloss: .7 }); b.add(new THREE.SphereGeometry(.05, 10, 8), '#d9a520', { m: new THREE.Matrix4().makeTranslation(0, .66, 0), gloss: .7 }); for (let i = 0; i < 24; i++) { const a = i / 24 * 6.283; b.add(new THREE.SphereGeometry(.026, 6, 5), '#f6c21c', { m: new THREE.Matrix4().makeTranslation(Math.sin(a) * .95, .22 - (i % 2) * .06, Math.cos(a) * .95) }); }
  const mat = paint(); mat.side = THREE.DoubleSide; shade = new THREE.Mesh(b.build(), mat); shade.castShadow = true; G.scene.add(shade); G.dynamic.push(shade);
}
function step(w, b) {
  const p = w.p, q = along(d + w.f), x = q.p.x + Math.cos(q.yaw) * w.s, z = q.p.z - Math.sin(q.yaw) * w.s, dx = x - p.pos.x, dz = z - p.pos.z, e = Math.hypot(dx, dz);
  if (e > .45 && (go || e > 1.4)) { const v = clamp(e * 1.6, .7, e > 3 ? 4.6 : 1.7); p.move.set(dx / e * v, 0, dz / e * v); p.faceYaw = e > 2.5 ? null : q.yaw; } else { p.move.set(0, 0, 0); p.faceYaw = w.role === 'dance' && w.f > 2 ? q.yaw + Math.PI : q.yaw; }
  p.idle = w.role === 'dhol' ? 'drum' : e > 2.5 ? null : w.role === 'aunt' ? 'clap' : w.role === 'groom' ? (go ? null : 'cheer') : 'dance'; const pl = G.player; p.lookAt = dist2(pl.pos, p.pos) < 5 ? pl.headPos : null;
}
export function baraatTick(dt) {
  if (!crew.length) return; if ((t -= dt) <= 0) { go = go ? 0 : 1; t = go ? rand(5, 8) : rand(7, 11); } const g = crew.find(w => w.role === 'groom'), ok = crew.filter(w => !w.p.gone && !w.p.down && w.p.brain?.mode === 'custom');
  if (go && !G.mission) d += dt * 1.15; if (g && !g.p.gone) { G.baraat.pos.copy(g.p.pos); const h = g.p.headPos; shade.visible = g.p.far < 120 && !g.p.down; shade.position.set(h.x + .12, h.y + .42 + Math.sin(G.time * 5) * .03, h.z); shade.rotation.set(Math.sin(G.time * 2.4) * .08, G.time * .7, Math.sin(G.time * 5) * .06); }
  // scattered? they regroup once nobody is looking
  if (ok.length < crew.length) { lost += dt; if (lost > 25 && g && dist2(G.player.pos, G.baraat.pos) > 60) { lost = 0; for (const w of crew) if (!w.p.gone) G.removePerson(w.p); G.scene.remove(shade); crew = []; d += 40; baraat(); } } else lost = 0;
}
