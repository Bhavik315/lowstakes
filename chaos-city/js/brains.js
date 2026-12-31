// The people of the town: what they do when nothing is happening, and what they do about you.
import { THREE, G, V, clamp, lerp, damp, wrap, rand, pick, dist2, CG } from './core.js';
import { Person } from './person.js';
import { W, blockC } from './world.js';
import { CAMPUS, onCampus } from './campus.js';
import { prop } from './props.js';
import { say } from './audio.js';
import { speak, duet, pairFor, DUETS, bodyFor, speaker, persona, me, voiceOf, wear } from './voices.js';
import { MOVES } from './person.js';

const E = 20.35, _v = V(), _d = V();
const FOLK = [['m1', 3], ['m2', 3], ['m4', 3], ['m5', 2], ['m3', 2.4], ['m6', 2], ['f1', 2.6], ['f2', 2.2], ['f3', 2.4], ['f4', 2.2]], UNCLE = new Set(['m3', 'm5', 'm6']), AUNTY = new Set(['f3']), LADY = new Set(['f1', 'f2', 'f3', 'f4']);
const CLOTH = ['#ffffff', '#ffffff', '#e8d2c0', '#c9d6e6', '#e6c9c4', '#cfe0cf', '#e8e0b8', '#d8c8e0', '#b9c4cc'];
const folk = () => { let s = rand(FOLK.reduce((a, f) => a + f[1], 0)); for (const [id, w] of FOLK) if ((s -= w) < 0) return id; return 'm1'; };
export const isUncle = p => UNCLE.has(p.model), isAunty = p => AUNTY.has(p.model);
export function bark(p, ev, o = {}) { return typeof ev === 'string' ? speak(p, ev, o) : 0; }

export const inView = (p, m = .35) => { const c = G.camera, e = c.matrixWorld.elements; _v.set(p.x - c.position.x, 0, p.z - c.position.z); const d = _v.length(); return d < 4 || (-(e[8] * _v.x + e[10] * _v.z) / d) > m; };
// Walk toward a point, sliding around whatever is in the way.
export function steer(p, x, z, sp, dt) {
  const b = p.brain, dx = x - p.pos.x, dz = z - p.pos.z, d = Math.hypot(dx, dz); if (d < .05) { p.move.set(0, 0, 0); return d; } let a = Math.atan2(dx, dz); b.ray = (b.ray ?? 0) - dt;
  if (b.ray <= 0) { b.ray = p.far < 40 ? .16 : .4; const free = q => !G.ray(_v.set(p.pos.x, p.pos.y + .55, p.pos.z), _d.set(Math.sin(q), 0, Math.cos(q)), Math.min(d, 1.5 + sp * .15), CG.raySolid); if (free(a)) { b.off = 0; b.side = 0; } else { let ok = 0; const s = b.side || (Math.random() < .5 ? 1 : -1); for (const o of [.5, 1, 1.5, 2.1]) { for (const g of [s, -s]) if (free(a + o * g)) { b.off = o * g; b.side = g; ok = 1; break; } if (ok) break; } if (!ok) b.off = Math.PI; b.ray = .28; } }
  a += b.off ?? 0; p.move.set(Math.sin(a) * sp, 0, Math.cos(a) * sp); return d;
}
const corner = (i, j, sx, sz) => V(blockC(i) + sx * E, .16, blockC(j) + sz * E);

export class Brain {
  constructor(p, o = {}) { this.p = p; p.brain = this; this.mode = o.mode ?? 'walk'; this.t = rand(2, 9); this.pace = rand(1.05, 1.6); this.home = o.home ?? null; this.keep = !!o.keep; this.nerve = rand(); this.o = o; this.lastMode = this.mode; if (this.mode === 'walk') this.start(); if (o.act) p.idle = o.act; }
  start() { const i = clamp(Math.round(this.p.pos.x / 58 + 1.5), 0, 3), j = clamp(Math.round(this.p.pos.z / 58 + 1.5), 0, 3), sx = this.p.pos.x < blockC(i) ? -1 : 1, sz = this.p.pos.z < blockC(j) ? -1 : 1; this.n = [i, j, sx, sz]; this.jx = rand(-.9, .9); this.jz = rand(-.9, .9); this.prev = null; }
  next() { const [i, j, sx, sz] = this.n, o = [[i, j, -sx, sz], [i, j, sx, -sz]]; if (Math.random() < .4) { if (i + sx >= 0 && i + sx < 4) o.push([i + sx, j, -sx, sz]); if (j + sz >= 0 && j + sz < 4) o.push([i, j + sz, sx, -sz]); } const k = o.filter(q => q + '' !== this.prev); this.prev = this.n + ''; this.n = pick(k.length ? k : o); this.jx = rand(-.9, .9); this.jz = rand(-.9, .9); }
  set(m, t = 5) { if (m !== this.mode) { this.p.idle = null; this.p.lookAt = null; this.p.faceYaw = null; } if (this.p.state === 'seat' && m !== 'seat') this.p.stand(); this.mode = m; this.t = t; }
  calm() { const p = this.p; p.baseFace = 'ok'; p.lookAt = null; if (this.home && dist2(p.pos, this.home) < 40) { this.set('home', 99); } else { this.home = null; this.start(); this.set('walk', rand(5, 14)); } }
  face(q) { this.p.faceYaw = Math.atan2(q.x - this.p.pos.x, q.z - this.p.pos.z); }
  scare(from, t = rand(4, 8), run = true) { const p = this.p; if (this.mode === 'cop' || this.mode === 'boss' || this.o.brave) return; this.from = V(from.x, 0, from.z); this.wind = this.land = 0; if (Math.random() < .5) speak(p, 'fear', { gap: 4 }); this.set(run ? 'flee' : 'cower', t); p.setFace('scared', t); if (Math.random() < .3) G.sfx('gasp', p.headPos, .45, { rate: LADY.has(p.model) ? 1.15 : .8, gap: .4 }); }
  hurt(by) {
    const p = this.p; this.wind = this.land = 0; if (by !== G.player || ['cop', 'boss', 'wrong', 'brawl'].includes(this.mode) || this.o.brave) return; if (this.mode === 'listen') this.mode = 'walk';
    if ((p.kos ?? 0) < 2 && (isUncle(p) || this.nerve > .4 && !LADY.has(p.model))) { const was = this.mode; this.set('fight', rand(12, 20)); p.baseFace = 'angry'; this.cd = rand(.5, 1.2); if (was !== 'fight') G.later(.7, () => { if (!p.gone && !p.down) speak(p, 'angry', { pr: 1 }); }); } else this.next2 = 'flee';
  }
  // trade blows: circle, warn, step in, swing
  brawl(dt, pd, dmg = 8) {
    const p = this.p, pl = G.player, to = Math.atan2(pl.pos.x - p.pos.x, pl.pos.z - p.pos.z); p.lookAt = pl.headPos; p.idle = null; p.faceYaw = to; p.guard = .4; const fx = Math.sin(to), fz = Math.cos(to);
    if (p.stun) { this.wind = this.land = 0; p.move.set(0, 0, 0); return; } if (pl.down || pl.invuln > 1) { this.wind = this.land = 0; this.cd = Math.max(this.cd ?? 0, .9); p.move.set(pd < 2.2 ? -fx * 1.4 : 0, 0, pd < 2.2 ? -fz * 1.4 : 0); return; }
    if (this.wind > 0) { this.wind -= dt; p.move.set(fx * (pd > 1.3 ? 2.4 : 0), 0, fz * (pd > 1.3 ? 2.4 : 0)); if (this.wind <= 0) { this.land = p.punch(this.k, () => pl.headPos); this.v = clamp((pd - MOVES[this.k].d) / this.land, 0, 7); G.sfx('whoosh', p.pos, .4); } return; }
    if (this.land > 0) { this.land -= dt; p.move.set(fx * this.v, 0, fz * this.v); if (this.land <= 0) { this.cd = rand(1, 2.2) * (this.o.slow ?? 1); this.tok = 0; if (pd < MOVES[this.k].d + .5 && pl.invuln <= 0 && !pl.vehicle) G.struck(p, dmg * (this.k === 2 ? 1.4 : 1), this.k); } return; }
    this.cd = (this.cd ?? .6) - dt; let busy = 0; for (const q of G.people) if (q !== p && q.brain?.tok) busy++; const go = this.cd < .25 && busy < 2, want = go ? 1.15 : 2.5 + (p.id % 3) * .45, e = pd - want, sd = (p.id % 2 ? 1 : -1) * (this.cd > .3 && pd < 5 ? .9 : 0);
    if (pd > 4.5) { p.faceYaw = null; steer(p, pl.pos.x, pl.pos.z, pd > 9 ? 5.8 : 4.6, dt); return; } const f = clamp(e * 2.2, -1.9, go ? 3.6 : 2.4); p.move.set(fx * f + fz * sd, 0, fz * f - fx * sd);
    if (go && this.cd < 0 && pd < 1.9) { this.k = pick([0, 0, 1, 2]); this.tok = 1; this.wind = this.o.quick ? .3 : .44; G.ui?.warn(p); p.setFace('shout', .8); }
  }
  think(dt) {
    const p = this.p, pl = G.player; if (p.state === 'held' || p.state === 'drive' || p.state === 'rag' || p.state === 'getup' || p.float > 0) { p.move.set(0, 0, 0); return; } this.t -= dt; if (this.next2) { this.next2 = 0; this.scare(pl.pos); }
    // get out of the road when something fast is coming
    if (p.far < 45 && this.mode !== 'boss' && (this.vT = (this.vT ?? rand(.2)) - dt) < 0) { this.vT = .18; for (const v of G.vehicles) { const sp = v.speed; if (sp < 6) continue; const dx = p.pos.x - v.pos.x, dz = p.pos.z - v.pos.z, f = v.fwd, a = dx * f.x + dz * f.z; if (a < 0 || a > sp * .95) continue; const s = dx * f.z - dz * f.x; if (Math.abs(s) < v.t.W / 2 + .7) { const g = Math.sign(s || 1); if (sp > 9 && a < sp * .42 && this.nerve < .6 && p.grounded) { p.launch(V(f.z * g * 6 + f.x * 1.5, 3.4, -f.x * g * 6 + f.z * 1.5), { dur: .7, spin: 2 }); G.sfx('scream', p.pos, .5, { gap: 1.2, rate: rand(.8, 1.2) }); if (v.driver === G.player || Math.random() < .3) speak(p, 'near', { pr: 1 }); } else { this.dodge = .7; this.dx = f.z * g; this.dz = -f.x * g; } break; } } }
    if (this.dodge > 0) { this.dodge -= dt; p.move.set(this.dx * 5, 0, this.dz * 5); return; }
    const pd = pl ? dist2(p.pos, pl.pos) : 99;
    switch (this.mode) {
      case 'walk': { const c = corner(...this.n), d = steer(p, c.x + this.jx, c.z + this.jz, this.pace, dt); if (d < 1.2) this.next(); if (this.t < 0) { this.t = rand(8, 20); if (Math.random() < .35) { this.set('stop', rand(3, 9)); p.idle = pick(['phone', 'phone', 'call', 'call', 'lean']); this.face(V(p.pos.x + rand(-1, 1), 0, p.pos.z + rand(-1, 1))); } } this.watch(pd); break; }
      case 'stop': p.move.set(0, 0, 0); if (this.t < 0) { this.set('walk', rand(6, 16)); } this.watch(pd); break;
      case 'home': { const h = this.home; if (Math.hypot(p.pos.x - h.x, p.pos.z - h.z) > .8) { steer(p, h.x, h.z, 1.5, dt); p.idle = null; } else { p.move.set(0, 0, 0); p.idle = this.o.act ?? null; if (this.o.yaw != null) p.faceYaw = this.o.yaw; } this.watch(pd); break; }
      case 'seat': p.move.set(0, 0, 0); this.watch(pd); break;
      case 'flee': { const a = Math.atan2(p.pos.x - this.from.x, p.pos.z - this.from.z) + Math.sin(this.p.id * 7) * .6; steer(p, p.pos.x + Math.sin(a) * 9, p.pos.z + Math.cos(a) * 9, 5.6, dt); if (p.idle !== null) p.idle = null; if (this.t < 0) this.calm(); break; }
      case 'cower': p.move.set(0, 0, 0); p.idle = 'cower'; if (this.t < 0) this.calm(); break;
      case 'film': { this.face(pl.pos); p.lookAt = pl.headPos; p.idle = 'phone'; if (pd < 3.2) steer(p, 2 * p.pos.x - pl.pos.x, 2 * p.pos.z - pl.pos.z, 1.5, dt); else if (pd > 13) steer(p, pl.pos.x, pl.pos.z, 2.2, dt); else p.move.set(0, 0, 0); if (this.t < 0) this.calm(); break; }
      case 'laugh': case 'cheer': p.move.set(0, 0, 0); this.face(this.from ?? pl.pos); p.idle = this.mode === 'cheer' ? 'cheer' : 'point'; p.setFace('happy', .3); if (this.t < 0) this.calm(); break;
      case 'fight': { this.tok = this.wind > 0 || this.land > 0 ? 1 : 0; if (onCampus(pl.pos) || pl.vehicle) { p.faceYaw = null; p.move.set(0, 0, 0); this.face(pl.pos); if (this.t < 0 || pd > 14) this.calm(); break; } this.brawl(dt, pd, 7); if (this.t < 0 && !this.tok || pd > 30) this.calm(); break; }
      case 'brawl': this.tok = this.wind > 0 || this.land > 0 ? 1 : 0; this.brawl(dt, pd, this.o.dmg ?? 7); break;
      case 'listen': p.move.set(0, 0, 0); this.face(pl.pos); p.lookAt = pl.headPos; p.idle = this.nerve > .6 ? 'phone' : 'lean'; if (this.t < 0) this.calm(); break;
      case 'dance': p.move.set(0, 0, 0); p.idle = 'dance'; p.setFace('happy', .3); if (this.t < 0) this.calm(); break;
      case 'pair': { p.move.set(0, 0, 0); const m = this.mate; if (!m || m.gone || m.down || m.brain?.mode !== 'pair') { this.mate = null; this.calm(); break; } this.face(m.pos); p.lookAt = pd < 3 ? pl.headPos : m.headPos; p.idle = p.act ? null : this.nerve > .5 ? 'lean' : null; if (!this.lead) break; if (this.talk) { if (this.talk() === false) { this.talk = null; this.wait = G.time + rand(14, 30); } } else if (pd < 13 && G.time > (this.wait ?? 0) && G.heat < 2) this.talk = duet(p, m, this.k); else if (Math.random() < dt * .25) pick([p, m]).play(pick(['explain', 'argue', 'shrug', 'point']), rand(1.4, 2.6)); if (this.t < 0 && !this.talk) this.t = 30; break; }
      case 'vendor': { const h = this.o.path; p.idle = null; const q = h[this.vi ??= 0]; if (steer(p, q.x, q.z, .95, dt) < 1) this.vi = (this.vi + 1) % h.length; break; }
      case 'angry': { // the most accurate weapon in the country
        if (onCampus(pl.pos)) { this.calm(); break; } p.lookAt = pl.headPos; p.baseFace = 'angry'; this.cd = (this.cd ?? rand(.2, 1.4)) - dt; if (pd > 12) steer(p, pl.pos.x, pl.pos.z, 4.4, dt); else if (pd < 4.5) steer(p, 2 * p.pos.x - pl.pos.x, 2 * p.pos.z - pl.pos.z, 2.6, dt); else { p.move.set(0, 0, 0); this.face(pl.pos); if (this.cd < 0) { this.cd = rand(1.7, 3.4); p.play('throw', .7); this.wind = .28; speak(p, 'angry', { gap: 4 }); } } if (this.wind > 0 && (this.wind -= dt) <= 0) throwChappal(p, pl); if (this.t < 0 || pd > 45) { if (G.heat >= 1 && pd < 45) this.t = 6; else this.calm(); } break; }
      case 'cop': { const near = pl.vehicle ? 3.2 : 1.55; if (onCampus(pl.pos)) { p.idle = 'call'; p.move.set(0, 0, 0); this.face(pl.pos); if (G.heat < 1 && pd > 30) this.gone = 1; break; } p.idle = null; this.tok = this.wind > 0 || this.land > 0 ? 1 : 0; if (pl.vehicle) { p.faceYaw = null; p.guard = 0; p.lookAt = pl.headPos; this.cd = (this.cd ?? .5) - dt; if (pd > near) steer(p, pl.pos.x, pl.pos.z, 6, dt); else { p.move.set(0, 0, 0); this.face(pl.pos); if (this.cd < 0) { this.cd = rand(1, 1.7); G.later(p.punch(2), () => { if (pl.vehicle && !p.down && dist2(p.pos, pl.pos) < 3.6 && Math.abs(pl.vehicle.speed) < 3) { G.sfx('metal', p.pos, .6); pl.vehicle.damage(5); } }); } } } else this.brawl(dt, pd, 11); if (Math.random() < dt * .3) speak(p, 'chase', { range: 34, gap: 5 }); if (G.heat < 1) { this.set('home', 9); this.home = V(p.pos.x + rand(-20, 20), 0, p.pos.z + rand(-20, 20)); this.gone = 1; } break; }
      case 'wrong': wrongGuy(this, dt, pd); break;
      case 'custom': this.o.think?.(this, dt, pd); break;
    }
  }
  watch(pd) { // notice the player, comment on it
    const p = this.p, pl = G.player; if (!pl || pd > 7 || p.act) { if (p.lookAt && pd > 9) p.lookAt = null; return; } if (pd < 4.5 && this.nerve > .3) p.lookAt = pl.headPos; else p.lookAt = null; if (this.said || pd > 4.5 || pl.vehicle) return; this.said = 1; if (G.mode === 'play') { if (this.o.lines) { const d = say(pick(this.o.lines), { who: p, pr: 0 }); if (d) p.play('explain', d); } else if (Math.random() < .75) { const d = speak(p, p.idle === 'call' ? 'chat' : Math.random() < .7 ? 'hi' : 'chat'); if (d && p.idle !== 'call') { p.play(pick(['explain', 'point', 'argue']), d); if (this.mode === 'walk') { this.set('stop', d + .4); this.face(pl.pos); } } } }
  }
}
export function throwChappal(p, at, big = 0) {
  if (p.down) return; const h = p.headPos, t = at.vehicle ? at.vehicle.pos.clone().setY(at.vehicle.pos.y + 1) : at.center, d = Math.max(1, h.distanceTo(t)), T = d / 15, v = at.vel, L = _v.set(t.x + v.x * T * .8 - h.x, t.y - h.y, t.z + v.z * T * .8 - h.z).clone(); const c = prop('chappal', h.x + L.x / d * .5, h.y, h.z + L.z / d * .5, { awake: 1, life: 6 }); c.by = p; c.thrown = 1.6; c.body.setLinvel({ x: L.x / T + rand(-.5, .5), y: L.y / T + 11 * T, z: L.z / T + rand(-.5, .5) }, true); c.body.setAngvel({ x: rand(-20, 20), y: 20, z: rand(-20, 20) }, true); G.sfx('whoosh', h, .6);
}
// He has never been right. He has never noticed.
const WRONG = ['w1', 'w2', 'w3', 'w4', 'w5', 'w6', 'w7', 'w8']; let wi = 0;
function wrongGuy(b, dt, pd) {
  const p = b.p, pl = G.player; if (G.mission || onCampus(pl.pos) || pd > 34 || G.heat > 1) { p.idle = null; if (b.home && dist2(p.pos, b.home) > 2) steer(p, b.home.x, b.home.z, 2, dt); else { p.move.set(0, 0, 0); p.idle = 'argue'; } return; }
  p.lookAt = pl.headPos; if (pd > 2.6) { p.idle = null; steer(p, pl.pos.x, pl.pos.z, pd > 8 ? 4.8 : 2.4, dt); } else { p.move.set(0, 0, 0); b.face(pl.pos); p.idle = 'argue'; } p.baseFace = 'shout';
  b.cd = (b.cd ?? 1) - dt; if (pd < 7 && b.cd < 0 && !pl.vehicle && !pl.down) { const d = say(WRONG[wi++ % 8], { who: p, pr: 2 }); if (d) { b.cd = d + rand(2.4, 4); G.annoy(17); } else b.cd = 1; }
}

// ---------- casting the crowd ----------
export function person(model, x, z, o = {}) { const per = o.per === undefined ? voiceOf(model) : o.per; const p = new Person(model, V(x, o.y ?? .2, z), { garb: o.garb ?? wear(per), cloth: o.cloth, kind: o.kind ?? 'ped', yaw: o.yaw ?? rand(6.28), face: o.face, name: o.name, low: true, style: o.style }); p.per = per ?? undefined; p.isLow = true; p.far = 30; G.people.push(p); if (o.brain !== null) new Brain(p, o.brain ?? {}); return p; }
G.removePerson = p => { if (!p || p.gone) return; const i = G.people.indexOf(p); if (i >= 0) G.people.splice(i, 1); if (p.held) G.drop?.(p); if (G.worn?.length) for (const m of [...G.worn]) if (m.owner === p) m.take(); p.dispose(); };
export function seatDriver(v) { if (v.type === 'scooter') { const n = Math.random() < .45 ? 1 : 0; for (let i = 0; i < n; i++) { const q = person(pick(['f1', 'f2', 'f3', 'm6', 'm2']), v.pos.x, v.pos.z, { brain: null }); v.ride(q, 0); q.npcDriver = v; } } const au = v.type === 'auto' ? pick(['auto1', 'auto2', 'auto3']) : undefined; const p = person(v.cop ? 'cop' : au ? pick(['m1', 'm3', 'm4']) : pick(['m1', 'm3', 'm4', 'm5', 'm6', 'f1', 'f4']), v.pos.x, v.pos.z, { brain: null, per: au, cloth: au && '#c9a468', kind: v.cop ? 'cop' : 'ped' }); v.enter(p); p.npcDriver = v; return p; }
export function settle(k = 1) { // people with a place to be
  const at = k => W.spots[k], pl = at('plaza'), we = at('wedding'), ma = at('market'), pa = at('park');
  for (const [i, k] of [[0, 0], [1, 2], [2, 5]]) for (const s of [0, 1]) { const a = k * .785 + .2, c = V(pl.x + Math.cos(a) * 13, 0, pl.z + Math.sin(a) * 13), q = V(c.x + (s ? .6 : -.6) * Math.sin(a), 0, c.z - (s ? .6 : -.6) * Math.cos(a)); person(folk(), q.x, q.z, { brain: { mode: 'home', home: q, act: s ? 'argue' : 'explain', keep: 1, yaw: Math.atan2(c.x - q.x, c.z - q.z) }, cloth: pick(CLOTH) }); }
  for (let i = 0, n = 8 + 6 * k | 0; i < n; i++) { const o = i < 8 ? 0 : 1, a = o ? (i - 8) / (n - 8) * 6.283 + .3 : i / 8 * 6.283, h = V(we.x + Math.cos(a) * (o ? 7.2 : 4.2), 0, we.z - 4 + Math.sin(a) * (o ? 5.6 : 3.4)); person(folk(), h.x, h.z, { brain: { mode: 'home', home: h, act: 'dance', keep: 1, lines: ['u8', 'a3'] }, garb: 'sherwani' }); }
  for (let i = 0, n = 6 + 12 * k | 0; i < n; i++) { let h; for (let t = 0; t < 20; t++) { h = V(ma.x + rand(-18, 18), 0, ma.z + rand(-17, 17)); if (!W.solids.some(s => h.x > s[0] - .5 && h.x < s[2] + .5 && h.z > s[1] - .5 && h.z < s[3] + .5) && !G.people.some(q => dist2(q.pos, h) < 1.2)) break; } person(folk(), h.x, h.z, { brain: { mode: 'home', home: h, act: pick(['explain', 'argue', 'phone', 'call', 'point', 'shrug']), keep: 1, lines: ['u8', 'g1'] }, cloth: pick(CLOTH) }); }
  const S = [...(W.seats ?? [])].filter((s, i) => i % 3 === 1 && s[1] > -119); for (const [x, z, r] of S.slice(0, 6)) { const p = person(folk(), x, z, { brain: { mode: 'seat', keep: 1 }, cloth: pick(CLOTH) }); p.sit(x, .72, z + 0, r); }
  // school: staff only, everybody grown up, nobody gets hurt in here
  for (const [m, x, z, act, yaw, lines, c] of [['f4', 3.5, -138, 'explain', Math.PI * 0 + .3, ['t4', 't2'], '#ffffff'], ['m5', -3.4, -137.4, 'phone', 0, ['t3', 't4']], ['f1', 9, -141, 'call', .4, ['t2'], '#cfe0ff'], ['m1', -20, -240, 'cheer', 2, ['t5']], ['m4', -26, -262, 'clap', .5, ['t5']], ['f3', -20, -160, 'explain', 1.4, ['t3']], ['m2', 38, -262, 'lean', -1.2, ['t5'], '#ffb9a0'], ['f2', 34, -270, 'phone', .4, ['t3']]]) { const h = V(x, 0, z); const p = person(m, x, z, { cloth: c, garb: m[0] === 'f' && m !== 'f1' ? 'saree' : m === 'f1' ? 'salwar' : 'plain+bare', yaw, brain: { mode: 'home', home: h, act, yaw, lines, keep: 1, brave: 1 } }); p.school = 1; }
  const h = V(pl.x + 13, 0, pl.z + 14), w = G.wrong = person('m2', h.x, h.z, { cloth: '#ff7a5c', name: 'Loud guy', garb: 'plain+tash', brain: { mode: 'wrong', home: h, keep: 1 } }); w.kind = 'wrong';
}
const blocked = (x, z, m = .4) => W.solids.some(q => x > q[0] - m && x < q[2] + m && z > q[1] - m && z < q[3] + m);
const spotFor = (near, far, any) => { const f = G.focus; for (let k = 0; k < 26; k++) { const i = Math.random() * 4 | 0, j = Math.random() * 4 | 0, s = Math.random() * 4 | 0, a = rand(-19, 19), x = blockC(i) + [a, E, a, -E][s], z = blockC(j) + [E, a, -E, a][s], d = Math.hypot(x - f.x, z - f.z); if (d < near || d > far) continue; if (!any && d < 62 && inView({ x, z }, .2)) continue; if (blocked(x, z)) continue; return V(x, .2, z); } return null; };
const add = (m, x, z, b, o = {}) => person(m, x, z, { cloth: pick(CLOTH), brain: b, ...o });
export function pairAt(x, z, k, o = {}) { k ??= Math.random() * DUETS | 0; const P = pairFor(k), a = rand(6.28), m = P.map(q => bodyFor(q) ?? 'm6'), dx = Math.cos(a) * .48, dz = Math.sin(a) * .48; const p = add(m[0], x - dx, z - dz, { mode: 'pair', ...o }, { per: P[0] }), q = add(m[1] ?? folk(), x + dx, z + dz, { mode: 'pair', ...o }, P[1] ? { per: P[1] } : {}); p.per = P[0]; q.per = P[1] ?? null; p.brain.mate = q; q.brain.mate = p; p.brain.lead = 1; p.brain.k = k; p.brain.t = q.brain.t = 60; return [p, q]; }
let crowdT = 0;
export function crowdTick(dt, fill) {
  crowdT -= dt; if (crowdT > 0 && !fill) return; crowdT = .22; const f = G.focus; let n = 0, cops = 0;
  for (const p of [...G.people]) { if (p === G.player) continue; const d = dist2(p.pos, f), b = p.brain; if (p.kind === 'cop' && b) { cops++; if (d > 95 || (b.gone && d > 28 && !inView(p.pos))) { G.removePerson(p); continue; } } else if (b && !b.keep) { n++; if ((d > 88 || d > 50 && !inView(p.pos, .2)) && !p.heldBy) { G.removePerson(p); continue; } } if (!b && p.npcDriver && !p.vehicle && !p.down) { new Brain(p); p.npcDriver = null; p.brain.scare(G.player.pos); } }
  if (n < G.crowdMax) { const s = spotFor(fill ? 7 : 15, 48, fill); if (s) { const r = Math.random(); if (r < .26) pairAt(s.x, s.z); else if (r < .42) { const p = add(folk(), s.x, s.z, {}), a = pick(['phone', 'call', 'call', 'lean']); p.brain.set('stop', rand(20, 60)); p.idle = a; } else add(folk(), s.x, s.z, {}); } }
  const want = [0, 0, 2, 3, 4, 5][Math.floor(G.heat)] ?? 0; if (cops < want && !onCampus(G.player.pos) && !G.noCops) { const s = spotFor(24, 58); if (s) { const p = person('cop', s.x, s.z, { kind: 'cop', brain: { mode: 'cop' } }); p.hp = 110; } }
}
// something happened at a place; everyone within earshot has an opinion
G.event = (type, pos, r = 14, o = {}) => {
  if (onCampus(pos)) return; let film = 0; for (const p of G.people) { const b = p.brain; if (!b || p === G.player || p === o.not || p.down || p.held || p.state === 'held') continue; const d = dist2(p.pos, pos); if (d > r || b.mode === 'cop' || b.mode === 'boss' || b.mode === 'wrong' || b.mode === 'custom' || b.mode === 'brawl' || b.mode === 'vendor' || p.school) continue;
    if (type === 'boom') { d < r * .75 || Math.random() < .5 ? b.scare(pos, rand(5, 10), b.nerve < .85) : b.set('film', rand(5, 9)); if (Math.random() < .25) G.sfx('scream', p.pos, .5, { gap: .7, rate: rand(.8, 1.25) }); }
    else if (type === 'hit') { if (b.mode === 'angry' || b.mode === 'fight') continue; if (G.heat >= 1 && isUncle(p)) { b.set(b.nerve > .6 ? 'fight' : 'angry', rand(8, 15)); speak(p, 'angry'); } else if (b.nerve > .5 && film < 6) { film++; b.set('film', rand(4, 9)); speak(p, 'film', { gap: 6 }); } else if (b.nerve > .25) b.scare(pos, rand(3, 6)); else { b.from = V(pos.x, 0, pos.z); b.set('laugh', rand(2, 3)); speak(p, 'laugh', { gap: 9 }); G.sfx('laugh', p.pos, .35, { gap: 3, rate: LADY.has(p.model) ? 1.2 : .9 }); } }
    else if (type === 'cheer') { b.from = V(pos.x, 0, pos.z); b.set('cheer', rand(2, 4)); }
  }
  for (const v of G.vehicles) if (v.ai && !v.ai.chase && type === 'boom' && dist2(v.pos, pos) < r + 10) v.ai.panic = rand(3, 6);
};
