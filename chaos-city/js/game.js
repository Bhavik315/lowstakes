// Consequences: hits, explosions, money, heat, the Samosa Price Index, and Mihir's inflation.
import { THREE, G, V, clamp, lerp, damp, smooth, wrap, rand, pick, dist2, CG } from './core.js';
import { fx } from './fx.js';
import { film } from './render.js';
import { W } from './world.js';
import { PT, prop, removeProp } from './props.js';
import { Vehicle, Driver } from './vehicles.js';
import { CAMPUS, onCampus } from './campus.js';
import { bark, isUncle, inView, seatDriver, throwChappal } from './brains.js';
import { sfx, say, music } from './audio.js';
import { me, comm, news, gps, speak, on } from './voices.js';

const _v = V(), _w = V(); const ray = { o: null };
export function initGame() {
  G.sfx = sfx; ray.o = new G.R.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 1 });
  G.ray = (o, d, max, gr = CG.raySolid, not) => { const r = ray.o; r.origin = { x: o.x, y: o.y, z: o.z }; r.dir = { x: d.x, y: d.y, z: d.z }; const h = G.world.castRay(r, max, true, undefined, gr, undefined, not); return h ? { t: h.timeOfImpact ?? h.toi, c: h.collider } : null; };
  Object.assign(G, { money: 0, heat: 0, hp: 100, charge: 1, patience: 100, rage: 0, spi: 12, spiBase: 12, hist: Array(40).fill(12), combo: 0, comboT: 0, stats: { fling: 0, booms: 0, cool: 0, cows: 0, floats: 0, splat: 0 }, floatC: [], jobs: [] });
}
// run something later, in game time
G.later = (t, f) => G.jobs.push({ t, f });
// the same in real seconds, so slow motion does not stretch it
const RJ = []; G.realLater = (t, f) => RJ.push({ t: G.real + t, f }); export const realTick = () => { for (const j of [...RJ]) if (G.real >= j.t) { RJ.splice(RJ.indexOf(j), 1); j.f(); } };

// ---------- money ----------
export function earn(n, label, pos, big) { if (n > 0) { G.combo++; G.comboT = 5; } const m = n > 0 ? Math.min(8, 1 + (G.combo / 4 | 0)) : 1, a = Math.round(n * m); G.money = Math.max(0, G.money + a); G.ui?.pop(label, a, pos, big); return a; }
G.earn = earn;
const mark = (id, n = 1) => G.challenge?.(id, n);

// ---------- being hit ----------
G.hurt = (d, by, o = {}) => {
  const p = G.player; if (G.mode !== 'play' || p.invuln > 0 || G.over || onCampus(p.pos)) return; if (G.rage > 0) d *= .4; if (p.held && d > 9) G.drop(p); G.hp -= d; G.hpT = 5; film.danger = Math.min(1, film.danger + .5); G.sfx(o.s ?? 'punch', p.headPos, .8); fx.shake(.25); if (!p.vehicle) { p.stun = Math.max(p.stun, .18); p.setFace('angry', .6); } G.annoy(d * .35);
  G.dmgT = G.real; if (G.hp <= 0) humiliate(by); else if (Math.random() < .3) me('hit') || say(pick(G.cast.lines.hit), { who: p, pr: 2 });
};
function humiliate(by) {
  if (G.over) return; const p = G.player; G.over = 1; G.hp = 0; if (p.vehicle) p.vehicle.exit(p); const d = by?.pos ? _v.set(p.pos.x - by.pos.x, 0, p.pos.z - by.pos.z).normalize() : V(rand(-1, 1), 0, rand(-1, 1)); p.dead = true; p.launch(V(d.x * 6, 6.5, d.z * 6), { force: 1, dur: 9 }); fx.slow(.25, 1.6); music(null); G.sfx('sting', null, .8); G.later(.35, () => { G.sfx('lose', null, .8); say('n5', { pr: 9, over: 1 }); }); G.onFail?.();
  const fee = Math.min(G.money, Math.round(50 + G.money * .08)); G.ui?.humiliated(fee); G.event('cheer', p.pos, 16); G.realLater(4.4, () => { G.money -= fee; respawn(); });
}
export function respawn(at) { const p = G.player; p.dead = false; G.over = 0; G.hp = 100; G.heat = 0; G.rage = 0; G.patience = 100; film.danger = 0; const s = at ?? [V(2, .2, -124.4), V(-29, .2, -9.6), V(9.6, .2, 20)].sort((a, b) => dist2(a, p.pos) - dist2(b, p.pos))[0]; p.teleport(s.x, .2, s.z, Math.PI); p.invuln = 3; G.cam.yaw = Math.PI; G.cut = true; for (const q of [...G.people]) if (q.kind === 'cop') G.removePerson(q); for (const v of [...G.vehicles]) if (v.ai?.chase) { v.ai.chase = null; v.siren = 0; } G.ui?.clear(); music('street'); }

// ---------- hitting ----------
const FILMI = [['DHAK!', 'THAP!'], ['DHAK!', 'PHAT!'], ['DHUM!', 'DHAM!'], ['DHISHOOM!', 'DHADAAM!'], ['DHISHOOM!', 'JHATAAK!']];
export function hitPerson(t, by, k, dir, pw = 1, at) {
  const mine = by === G.player, rage = mine && G.rage > 0, h = at ?? t.headPos; let fin = k > 2 || rage; t.hp -= [13, 14, 20, 34, 34][k] * pw * (rage ? 3 : 1); if (t.hp <= 0) fin = true; fx.hit(h, fin ? 1.7 : .8 + k * .15); G.sfx(k === 1 && Math.random() < .5 ? 'slap' : 'punch', h, fin ? 1 : .8, { rate: fin ? .85 : rand(.95, 1.12) }); if (fin) G.sfx('thud', h, .9, { rate: .7 });
  if (mine) { G.freeze = fin ? .10 : .045 + k * .012; G.punchK = fin ? 1.5 : .5 + k * .15; fx.shake(fin ? .55 : .2); G.hits = (G.hitsT > G.real ? G.hits : 0) + 1; G.hitsT = G.real + 2.6; G.ui?.combo(G.hits); if (fin || Math.random() < .3) G.ui?.pow(pw > 1 ? 'DHISHOOM x2!' : pick(FILMI[k]), h); if (G.hits === 9) comm('combo'); if (G.hits % 12 === 0) G.challenge?.('combo', G.hits); }
  if (t.brain?.mode === 'boss') { t.knock(dir, .5, 1); t.brain.o.onHit?.(t, by, k); return; }
  if (fin) { const s = (k === 3 ? 9.5 : 8) * Math.sqrt(pw) + (rage ? 8 : 0); t.launch(V(dir.x * s, 4.4 + (k === 3 ? 1.2 : 0) + (rage ? 3 : 0), dir.z * s), { by, dur: 1.2, spin: 6 }); if (t.hp <= 0) { t.kos = (t.kos ?? 0) + 1; t.hp = 70; t.brain?.o.onKO?.(t); } if (mine) { fx.slow(.3, .22); if (Math.random() < .34) G.later(.6, () => me('ko') || say(pick(G.cast.lines.ko), { who: G.player })); } speak(t, 'hurt', { pr: 1 }); }
  else { t.knock(dir, k === 2 ? 1.4 : .9, k !== 2); t.stun = .4; t.setFace('shock', .5); if (t.brain) { t.brain.wind = 0; t.brain.land = 0; } const p = k === 2 ? 3.6 : 1.7; t.body.setLinvel({ x: dir.x * p, y: t.vel.y, z: dir.z * p }, true); if (Math.random() < .12) speak(t, 'hurt'); }
  t.brain?.hurt(by); if (mine) { crime(t.kind === 'cop' ? .9 : .28, t.pos); G.event('hit', t.pos, 15, { not: t }); if (t.kind === 'wrong') { G.patience = Math.min(100, G.patience + 6); } }
}
// somebody else's fist arriving at you
G.struck = (by, d, k) => { const p = G.player, dir = _v.set(p.pos.x - by.pos.x, 0, p.pos.z - by.pos.z).normalize().clone(); fx.hit(p.headPos, .7); if (!p.down) { p.knock(dir, 1, k !== 2); p.pend = null; p.lungeT = 0; } G.punchK = -.5; G.hurt(d, by); };
export function crime(k, pos) { if (onCampus(G.player.pos) || G.noCrime) return; const was = Math.floor(G.heat); G.heat = clamp(G.heat + k * (G.heat > 3 ? .5 : .75), 0, 5); G.cool = 9; const now = Math.floor(G.heat); if (now > was) { G.ui?.heat(now); if (now === 2) music('chase'); if (now === 2 && !G.saidRun) { G.saidRun = 1; G.later(1, () => say('b2', { pr: 3 })); } } }
G.crime = crime;
G.annoy = n => { if (G.rage > 0 || G.mode !== 'play') return; G.patience -= n; if (G.patience <= 0) rage(); else if (n > 10 && G.patience < 66) { const i = G.patience < 20 ? 'mw4' : G.patience < 36 ? 'mw3' : G.patience < 52 ? 'mw2' : 'mw1'; G.later(3.4, () => { if (G.rage <= 0) say(i, { who: G.player, pr: 2 }); }); } };
export function rage() { G.patience = 0; G.rage = 11; const p = G.player; p.setFace('shout', 2.4); p.play('burst', 1.1); say('ms1', { who: p, pr: 6 }); fx.slow(.3, .9); fx.shake(.7); fx.ring(p.pos, 6, '#ff5a3c', 1); G.sfx('whum', p.pos, 1); music('chase'); G.ui?.banner('LOST HIS PATIENCE', 'Everything you hit now leaves the area', 2.6); mark('rage'); for (const q of G.people) if (q !== p && q.free && dist2(q.pos, p.pos) < 5 && !onCampus(q.pos)) { _v.set(q.pos.x - p.pos.x, 0, q.pos.z - p.pos.z).normalize(); q.launch(V(_v.x * 8, 5, _v.z * 8), { by: p }); } }

// ---------- physics telling us things ----------
G.onSplat = (p, sp) => { const near = p.far < 45; if (near) { G.sfx(sp > 12 ? 'slam' : 'thud', p.center, clamp(sp / 16, .25, 1)); fx.dust(p.pos, clamp(sp / 2, 3, 9) | 0, clamp(sp / 12, .6, 1.5)); } if (p === G.player) { fx.shake(clamp(sp / 24, .2, .8)); if (!G.over) { G.hp = Math.max(8, G.hp - Math.max(0, sp - 9) * 1.3); G.hpT = 4; } } else if (p.lastHitBy === G.player && sp > 8) { G.stats.splat++; } };
const landed = p => { const f = p.flung; p.flung = null; if (!f || f.by !== G.player || p === G.player) return; const d = Math.round(f.best); if (d > 3) { G.stats.fling = Math.max(G.stats.fling, d); earn(d * 9, `Flung ${d} m`, p.pos, d > 22); mark('fling', d); if (d > 15) { comm(d > 24 ? 'six' : 'four'); if (d > 24) G.ui?.banner('SIX!', `${d} metres. The crowd is confused`, 1.5); } } p.lastHitBy = null; };
G.watchLanding = p => { p.landed = () => landed(p); };
G.onPropHit = (p, sp) => { const v = clamp(sp / 14, .15, .9); if (p.type === 'chappal') { G.sfx('slap', p.pos, .3); return; } if (p.t.boom) { G.sfx('metal', p.pos, v); if (sp > 10) { p.by2 = p.by; popGas(p, .05); } return; } if (p.t.frag && sp > 5.5) { fx.bits(p.pos, p.t.frag, 16, 1); G.sfx(p.type === 'pot' ? 'pot' : 'thud', p.pos, .7); if (p.by === G.player) G.spi += .05; removeProp(p); return; } G.sfx({ drum: 'metal', can: 'metal', bin: 'metal', crate: 'wood', chair: 'wood', table: 'wood', box: 'thud' }[p.type] ?? 'thud', p.pos, v * .7, { gap: .06 }); };
export function popGas(p, t = .3) { if (p.lit) return; p.lit = 1; fx.spark(p.pos, 8); G.later(t, () => { if (p.gone) return; const q = p.pos.clone(); const by = p.by2 ?? p.by; if (p.heldBy) p.heldBy.held = null; removeProp(p); G.explode(q, 6.5, by); }); }
G.propVsPeople = (p, v, sp) => {
  if (p.t.proj ? !(p.thrown > 0) : sp < 4) return; const r = (p.t.ball ?? p.t.cyl?.[1] ?? p.t.box?.[0] ?? .2) * p.size + .34;
  for (const q of G.people) { if (q === p.by && (p.thrown > .9 || p.t.proj) || q.down || q.state === 'held' || q.far > 60) continue; if (q.state === 'drive') continue; const dx = q.pos.x - p.pos.x, dz = q.pos.z - p.pos.z; if (dx * dx + dz * dz > r * r * q.size || p.pos.y < q.pos.y - .2 || p.pos.y > q.pos.y + q.tall * q.size + .2) continue; if (onCampus(q.pos)) { continue; }
    if (p.t.proj) { p.thrown = 0; if (q === G.player) { G.hurt(3.5, p.by, { s: 'slap' }); q.stun = .25; } else if (q !== p.by) { q.stun = .5; q.setFace('angry', 1); G.sfx('slap', q.headPos, .8); if (q.brain && p.by && q.brain.mode !== 'cop') q.brain.scare(p.by.pos, 2); } G.ui?.pow('CHAPPAL!', q.headPos); return; }
    if (p.t.m < 1 || p.t.coin) continue; if (p.t.boom) popGas(p, .02); const k = clamp(sp / 12, .4, 1.3) * clamp(p.t.m / 8, .6, 1.3); if (q === G.player) { if (sp > 8 && p.by !== G.player) { q.launch(V(v.x * .5, 3.5, v.z * .5), {}); G.hurt(8, null); } continue; } q.launch(V(v.x * .55 * k, 2.6 + sp * .14, v.z * .55 * k), { by: p.by }); q.brain?.hurt(p.by); G.sfx('punch', q.center, .9); fx.hit(q.center, 1.1); if (p.by === G.player) { crime(.3, q.pos); G.event('hit', q.pos, 12, { not: q }); }
  }
};
G.runOver = (c, dt) => {
  const f = c.fwd, sp = c.speed, W2 = c.t.W / 2 + .28, L2 = c.len / 2 + .35; if (onCampus(c.pos)) return; for (const p of G.people) { if (p.vehicle || p.heldBy || p.far > 75) continue; const dx = p.pos.x - c.pos.x, dz = p.pos.z - c.pos.z, a = dx * f.x + dz * f.z, s = dx * f.z - dz * f.x; if (Math.abs(a) > L2 || Math.abs(s) > W2 || p.pos.y > c.pos.y + c.t.H * .9 || p.pos.y < c.pos.y - 1 || a * sp < 0) continue; if (p.down && p.stateT < .5 || p.invuln > 0) continue; const as = Math.abs(sp); if (as < 4.5 && p !== G.player) continue;
    const by = c.driver === G.player || c.lastHit === G.player ? G.player : null, sg = Math.sign(sp); if (p === G.player) { if (as > 6) { p.launch(V(f.x * sp * .75, 3 + as * .2, f.z * sp * .75), {}); G.hurt(as * 1.4, c); G.sfx('thud', p.pos, 1); } continue; }
    p.launch(V(f.x * sp * .95 + f.z * Math.sign(s || 1) * 2, 2.8 + as * .32, f.z * sp * .95 - f.x * Math.sign(s || 1) * 2), { by, dur: 1.5, spin: 7 }); G.sfx('thud', p.pos, 1); G.sfx('crash', p.pos, .25, { gap: .3 }); fx.hit(p.center, 1.4); p.brain?.hurt(by); if (by) { if (c.driver === G.player) { Math.random() < .5 ? gps('person') : comm('car'); } speak(p, 'hurt', { pr: 1 }); c.body.applyImpulse({ x: -f.x * sg * 60, y: 0, z: -f.z * sg * 60 }, true); crime(.55, p.pos); G.event('hit', p.pos, 18, { not: p }); fx.shake(.35); if (as > 15 && Math.random() < .5) fx.slow(.35, .3); }
  }
};
G.onCrash = (c, dv) => { const mine = c.driver === G.player; if (c.t.two && c.driver && dv > (mine ? 8.5 : 6)) { if (mine) { G.hurt(8, null); fx.shake(.6); G.later(.5, () => comm('duck')); } G.later(0, () => { if (!c.gone) c.spill(c.vel.clone().lengthSq() > 9 ? c.vel.clone() : c.fwd.multiplyScalar(dv)); }); } if (c.far > 70 && !mine) return; G.sfx('crash', c.pos, clamp(dv / 13, .2, 1), { gap: .12 }); fx.spark(_w.copy(c.pos).addScaledVector(c.fwd, c.len / 2).setY(c.pos.y + .6), clamp(dv * 1.5, 5, 24) | 0, 1); if (mine) { fx.shake(clamp(dv / 14, .2, 1)); if (dv > 7 && Math.random() < .5) gps('crash'); if (dv > 11) { fx.slow(.28, .4); } const o = G.vehicles.find(v => v !== c && dist2(v.pos, c.pos) < 6.5); if (o) { o.lastHit = G.player; crime(.3, c.pos); if (o.driver && Math.random() < .6) { o.ai && (o.ai.temper += .3); G.later(.5, () => { if (!o.driver) return; if (o.type === 'auto') { const id = pick(['auto1', 'auto2', 'auto3']); on(id, 'near', { pos: o.pos, pr: 1, cd: 9 }); } else speak(o.driver, 'near', { pr: 1 }); }); } } } };
G.explode = (pos, r, by, src) => {
  if (onCampus(pos)) return; pos = V(pos.x, Math.max(.2, pos.y), pos.z); fx.boom(pos, r / 6.5); G.sfx('boom', pos, 1.4); G.sfx('low', pos, 1.1); const pl = G.player, pd = dist2(pos, pl.pos); fx.shake(clamp(1.5 - pd / 30, 0, 1.3)); G.stats.booms++; G.spi += .9; G.news('boom'); if (dist2(pos, G.player.pos) < 60) G.later(1.6, () => { Math.random() < .5 ? comm('boom') : news('boom'); }); const mine = by === pl, list = [];
  for (const p of G.people) { if (p.state === 'drive' && src?.driver !== p) continue; const c = p.center, d = c.distanceTo(pos); if (d > r || onCampus(p.pos)) continue; if (p === pl && (p.invuln > 0 || G.mode === 'cut')) continue; const k = 1 - d / r * .7; _v.subVectors(c, pos).setY(0).normalize(); if (p.state === 'held') p.release(); const cool = p === pl; if (cool) { G.hurt(38 * k, null, { s: 'thud' }); if (G.over) continue; } if (p.brain?.mode === 'boss') { p.stun = 1; continue; } p.launch(V(_v.x * 13 * k, 5 + 8 * k, _v.z * 13 * k), { by: mine ? pl : null, dur: 1.6, spin: 9, force: 1 }); if (!cool) list.push(p); }
  for (const q of [...G.props]) { const d = q.pos.distanceTo(pos); if (d > r * 1.15 || q.heldBy || onCampus(q.pos)) continue; if (q.t.boom && d < r * .8) { q.by2 = by; popGas(q, rand(.12, .5)); } if (q.t.frag && d < r * .6) { fx.bits(q.pos, q.t.frag, 10, 1.4); removeProp(q); continue; } const k = 1 - d / r * .6; _v.subVectors(q.pos, pos).normalize(); q.by = by; q.thrown = .5; q.body.setLinvel({ x: _v.x * 11 * k, y: 4 + 6 * k, z: _v.z * 11 * k }, true); q.body.setAngvel({ x: rand(-9, 9), y: rand(-9, 9), z: rand(-9, 9) }, true); }
  for (const v of [...G.vehicles]) { const d = v.pos.distanceTo(pos); if (v === src) { v.body.applyImpulse({ x: 0, y: v.t.mass * 8.5, z: 0 }, true); v.body.applyTorqueImpulse({ x: rand(-1, 1) * v.t.mass * 2.4, y: 0, z: rand(-1, 1) * v.t.mass * 2.4 }, true); continue; } if (d > r * 1.2) continue; const k = 1 - d / (r * 1.4); _v.subVectors(v.pos, pos).setY(0).normalize(); v.body.applyImpulse({ x: _v.x * v.t.mass * 7 * k, y: v.t.mass * 5 * k, z: _v.z * v.t.mass * 7 * k }, true); v.body.applyTorqueImpulse({ x: _v.z * v.t.mass * 1.6 * k, y: 0, z: -_v.x * v.t.mass * 1.6 * k }, true); v.damage(62 * k, by); v.lastHit = by; }
  for (const c of G.cows) { const d = c.pos.distanceTo(pos); if (d < r * 1.2) { _v.subVectors(c.pos, pos).setY(0).normalize(); c.hit(V(_v.x * 7, 8, _v.z * 7)); if (mine) { mark('cow'); earn(150, 'Beef market shaken', c.pos); } } }
  if (mine && list.length) earn(40 * list.length, `${list.length} ${list.length > 1 ? 'people' : 'person'} relocated`, pos, list.length > 3); if (mine && list.length >= 5) mark('five'); G.event('boom', pos, 34); if (mine) crime(.85, pos);
  // cool people do not look
  if (pd < 26 && pd > r * .6 && !pl.vehicle && !pl.down && G.mode === 'play' && !G.over) { const a = wrap(Math.atan2(pos.x - pl.pos.x, pos.z - pl.pos.z) - pl.yaw); if (Math.abs(a) > 1.75) { G.stats.cool++; mark('cool', 1); fx.slow(.24, 1.1); pl.setFace('smug', 2.5); G.later(.35, () => { Math.random() < .5 && me('cool', { pr: 3, force: 1 }) || say(pick(G.cast.lines.cool), { who: pl, pr: 3 }); earn(300, 'Did not look', pl.pos, true); }); G.charge = 1; } }
};
// ---------- the power ----------
export const POWERS = {
  inflation(p) {
    Math.random() < .6 && me('power', { pr: 4, force: 1 }) || say(pick(G.cast.lines.power), { who: p, pr: 4 }); p.play('burst', 1.3); G.later(2.4, () => { news('float') || got[0] && speak(got[0], 'float', { force: 1, pr: 1 }); }); p.setFace('smug', 2); fx.slow(.35, .55); fx.ring(p.pos, 14, '#ffd36b', 1); fx.ring(p.pos, 9, '#fff1c4', .8); G.sfx('whum', p.pos, 1); G.later(.2, () => G.sfx('puff', p.pos, 1)); fx.shake(.5); film.tint.set(1.15, 1.05, .8); G.spi = Math.max(G.spi, 12) * 4.2; G.news('inflation'); let n = 0; const R = 14, T = 4.6, got = [];
    for (const q of G.people) { if (q === p || q.state === 'held' || q.state === 'drive' || dist2(q.pos, p.pos) > R || onCampus(q.pos)) continue; if (q.brain?.mode === 'boss') { q.brain.o.onInflate?.(q); continue; } if (q.down) q.getUp(); q.state = 'stand'; q.blend = 0; q.floatH = rand(3.5, 7.5); q.float = T + rand(.7); q.puffT = 1; q.sizeT = 1.18; q.setFace('scared', 5); q.lastHitBy = p; n++; got.push(q); if (Math.random() < .5) G.later(rand(.8, 3), () => speak(q, 'float', { range: 30 })); q.onDrop = () => { q.onDrop = null; q.sizeT = 1; q.puffT = 0; G.sfx('fart', q.center, .5, { gap: .16, rate: rand(.8, 1.4) }); q.launch(V(rand(-2, 2), -13, rand(-2, 2)), { by: p, dur: 1.4 }); }; }
    for (const q of G.props) { if (dist2(q.pos, p.pos) > R || q.heldBy || onCampus(q.pos)) continue; q.sizeT = 2.1; q.float = T + rand(.6); q.by = p; q.body.wakeUp(); q.body.setAngvel({ x: rand(-1, 1), y: rand(-1, 1), z: rand(-1, 1) }, true); }
    for (const c of G.cows) if (dist2(c.pos, p.pos) < R) { c.float = T; n++; mark('cow'); G.sfx('cow', c.pos, 1, { rate: .7 }); G.later(1.5, () => me('cow') || news('cow')); } for (const v of G.vehicles) if (v !== p.vehicle && dist2(v.pos, p.pos) < R && !onCampus(v.pos)) { G.floatC.push({ v, t: T, h: rand(3, 6) }); v.lastHit = p; n++; }
    if (n) { crime(.5); G.stats.floats += n; mark('float', n); } G.later(T, () => { Math.random() < .6 && me('drop', { pr: 4, force: 1 }) || say(pick(G.cast.lines.drop), { who: p, pr: 4 }); G.ui?.banner('MARKET CORRECTION', '', 1.7); G.spi *= .3; film.tint.set(1, 1, 1); G.later(.75, () => { fx.shake(.9); G.sfx('slam', p.pos, 1); if (n) { earn(35 * n, n > 1 ? `${n} overvalued assets` : 'One overvalued asset', p.pos, n > 4); G.event('hit', p.pos, 22); } }); });
  },
};
export function usePower() { const p = G.player; if (G.charge < 1 || p.down || p.vehicle || G.over || G.mode !== 'play') { if (G.charge < 1) G.sfx('no', null, .4); return; } if (onCampus(p.pos)) { schoolNo(); return; } G.charge = 0; POWERS[G.cast.power](p); }
let noT = 0; export function schoolNo() { if (G.real < noT) return; noT = G.real + 4; say('t1', { pr: 3 }); G.ui?.banner('NOT IN SCHOOL', 'No fighting, no cars, no explosions on campus', 2.2); G.player.play('shrug', 1.1); }

// ---------- heat ----------
let giantT = 0, jeepT = 0;
function heatTick(dt) {
  const p = G.player, h = Math.floor(G.heat); G.cool -= dt; if (G.heat > 0 && (G.cool < 0 || onCampus(p.pos))) { let seen = 0; for (const q of G.people) if (q.brain && (q.brain.mode === 'cop' || q.brain.mode === 'angry') && dist2(q.pos, p.pos) < 20) seen = 1; for (const v of G.vehicles) if (v.ai?.chase && dist2(v.pos, p.pos) < 26) seen = 1; G.heat = Math.max(0, G.heat - dt * (onCampus(p.pos) ? .5 : seen ? .02 : .16)); if (Math.floor(G.heat) < h) { G.ui?.heat(Math.floor(G.heat)); if (G.heat < 1 && !G.rage && !G.mission) { music('street'); if (h >= 1) { G.ui?.banner('THEY GAVE UP', 'The uncles have gone for chai', 1.8); } } } }
  const jeeps = G.vehicles.filter(v => v.ai?.chase); if (h >= 3 && !onCampus(p.pos) && !G.noCops) { jeepT -= dt; if (jeeps.length < h - 2 && jeepT < 0) { jeepT = 5; for (let k = 0; k < 12; k++) { const i = rand(5) | 0, j = rand(5) | 0, x = (i - 2) * 58, z = (j - 2) * 58, d = Math.hypot(x - p.pos.x, z - p.pos.z); if (d < 45 || d > 110 || inView({ x, z }, .5) || G.vehicles.some(v => dist2(v.pos, { x, z }) < 9)) continue; const v = new Vehicle('jeep', V(x, .1, z), Math.atan2(p.pos.x - x, p.pos.z - z)); v.ai = new Driver({ chase: p }); v.siren = 1; seatDriver(v); break; } } }
  for (const v of jeeps) { if (v.ai.fails > 2 && v.far > 32 && !inView(v.pos, .5)) { v.dispose(); continue; } if (h < 2 || v.dead) { v.siren = 0; v.ai.chase = null; v.ai.reset(v); } else if (Math.random() < dt * .12 && v.far < 40 && v.driver) speak(v.driver, 'chase', { range: 40, loud: 1.6 }); }
  if (h >= 5 && !onCampus(p.pos)) { giantT -= dt; if (giantT < 0) { giantT = 8; divine(p); } } else giantT = 2;
}
// The final judgement: one enormous slipper.
let gc; function divine(p) {
  if (!gc) { gc = new THREE.Mesh(PT.chappal.geo(), G.propMat); gc.scale.setScalar(26); gc.castShadow = true; G.scene.add(gc); G.dynamic.push(gc); } const t = p.pos.clone().addScaledVector(p.vel, .9); t.y = 0; gc.visible = true; gc.userData = { t: 0, at: t }; G.sfx('whum', t, 1.4, { rate: .6 }); G.ui?.banner('DIVINE CHAPPAL', 'Move.', 1.3); fx.ring(t, 5, '#ff4030', 1);
}
function divineTick(dt) { if (!gc?.visible) return; const u = gc.userData; u.t += dt; const k = u.t / 1.5; if (k < 1) { gc.position.set(u.at.x, 90 * (1 - k * k) + .4, u.at.z); gc.rotation.set(-.3 * (1 - k), u.t * .4, 0); if ((u.r = (u.r ?? 0) - dt) < 0) { u.r = .22; fx.ring(u.at, 4.6, '#ff4030', .8); } } else if (!u.hit) { u.hit = 1; slam(u.at, 7.5, null, 1.5); G.sfx('boom', u.at, 1.2); G.sfx('slap', u.at, 1.6, { rate: .45 }); } else if (k > 2.4) { gc.position.y -= dt * 3; if (k > 3) gc.visible = false; } }
export function slam(at, r, by, k = 1) { // shockwave along the ground
  if (onCampus(at)) return; fx.ring(at, r, '#e6d2a8', 1); fx.dust(at, 16, 1.5 * k); fx.shake(clamp(1.3 * k - dist2(at, G.player.pos) / 30, 0, 1.2)); G.sfx('slam', at, 1.1); let n = 0; for (const q of G.people) { if (q === by || q.state === 'drive' || q.state === 'held') continue; const d = dist2(q.pos, at); if (d > r || q.pos.y > at.y + 1.3 || q.brain?.mode === 'boss' || onCampus(q.pos)) continue; const u = 1 - d / r * .6; _v.set(q.pos.x - at.x, 0, q.pos.z - at.z).normalize(); if (q === G.player) { G.hurt(26 * k * u, null, { s: 'thud' }); if (G.over) continue; } q.launch(V(_v.x * 9 * u * k, 5 * k + 2 * u, _v.z * 9 * u * k), { by, dur: 1.2 }); n++; }
  for (const q of G.props) { const d = dist2(q.pos, at); if (d < r && !q.heldBy && !onCampus(q.pos)) { _v.set(q.pos.x - at.x, 0, q.pos.z - at.z).normalize(); q.by = by; q.body.setLinvel({ x: _v.x * 5 * k, y: 5 * k, z: _v.z * 5 * k }, true); } } for (const v of G.vehicles) if (dist2(v.pos, at) < r && v !== G.player.vehicle || (!by && v === G.player.vehicle && dist2(v.pos, at) < r)) { v.body.applyImpulse({ x: 0, y: v.t.mass * 4.5 * k, z: 0 }, true); v.damage(30 * k, by); } return n;
}
// ---------- the Samosa Price Index and the news ----------
const NEWS = {
  boom: ['Explosion downtown. Analysts call it “a bold fiscal policy”.', 'Gas cylinder prices rise sharply. So did the gas cylinder.', 'City loses one wall. Property tax unchanged.', 'Local uncle hears explosion, blames phone usage.'],
  inflation: ['BREAKING: Inflation hits record high. So do several residents.', 'Reserve Bank asks citizens to “please come down”.', 'Samosa now a luxury item. Banks accepting them as collateral.', 'Economists right for the first time. Nobody happy.'],
  idle: ['Samosa futures steady ahead of teatime.', 'Man says he is five minutes away. Markets do not react.', 'Survey: 9 in 10 uncles had better marks in their time.', 'Pothole on main road turns ten. Cake cut.', 'Chai index up 4%. Productivity down 40%.', 'Traffic light respected. Witnesses in shock.', 'Billabong High wins football match, 0 explosions reported.', 'Local cow continues to own road.', 'Wedding enters day nine. Paneer reserves critical.', 'Expert who said “trust me” could not be trusted.', 'Autos agree to use meter. Just kidding.', 'Rain forecast for the only day you washed the car.'],
  heat: ['Police searching for a calm young man with opinions about GDP.', 'Uncles form alliance. Slipper production doubles.', 'Suspect described as “not even running that fast”.'],
};
let newsT = 0; G.news = (k, s) => { const t = s ?? pick(NEWS[k]); newsT = G.real + 11; G.ui?.ticker(t); if (!s && (k === 'heat' || k === 'idle' && G.spi > 40)) news(k); };
let spT = 0, lastS = 12; function economy(dt) { G.spi += (12 - G.spi) * dt * .10 + (Math.random() - .5) * dt * 2.2; G.spi = clamp(G.spi, 4, 999); spT -= dt; if (spT < 0) { spT = .5; G.hist.push(G.spi); G.hist.shift(); G.ui?.price(G.spi, G.spi - lastS, G.hist); lastS = G.spi; } if (G.real > newsT) G.news(G.heat >= 2 ? 'heat' : 'idle'); }

// ---------- toys around town ----------
function toys(dt) {
  for (const p of G.people) { if (p.state !== 'stand' || p.float > 0 || p.far > 60) continue; for (const [x, z] of W.trampolines) { const dx = p.pos.x - x, dz = p.pos.z - z; if (dx * dx + dz * dz < 1.35 && p.pos.y < .85 && p.vel.y <= .5) { const c = p.body.linvel(), v = Math.min(21, 13 + (p.bounce = (p.bounce ?? 0) + 1.7)); p.body.setTranslation({ x: p.pos.x, y: .9 + p.half + p.rad, z: p.pos.z }, true); p.body.setLinvel({ x: c.x, y: v, z: c.z }, true); p.fall = 0; p.air = 1; p.grounded = false; p.bounceT = 1.2; G.sfx('spring', p.pos, .9); if (p === G.player) { fx.shake(.12); mark('bounce', p.bounce); } } } if (p.grounded && (p.bounceT = (p.bounceT ?? 0) - dt) < 0) p.bounce = 0; }
  // one flying person is a bowling ball
  for (const p of G.people) { if (p.state !== 'rag' || p.stateT < .05 || p.far > 60) continue; const s = p.vel.length(); if (s < 6.5) continue; const c = p.center; for (const q of G.people) { if (q === p || q.state !== 'stand' || q.invuln > 0 || q === p.lastHitBy || q.school) continue; const d = Math.hypot(q.pos.x - c.x, q.pos.z - c.z); if (d < .75 && Math.abs(q.pos.y + .9 - c.y) < 1.1 && q.brain?.mode !== 'boss' && !onCampus(q.pos)) { q.launch(V(p.vel.x * .62, 3.2 + s * .1, p.vel.z * .62), { by: p.lastHitBy }); G.sfx('punch', q.center, .8); fx.hit(q.center, .9); if (p.lastHitBy === G.player) { earn(60, 'Collateral', q.pos); mark('bowl'); } } } }
  for (const f of [...G.floatC]) { f.t -= dt; const v = f.v; if (v.gone || f.t < 0) { G.floatC.splice(G.floatC.indexOf(f), 1); if (!v.gone) { v.body.setLinvel({ x: 0, y: -10, z: 0 }, true); v.group.scale.setScalar(1); } continue; } const l = v.body.linvel(), y = v.pos.y; v.body.setLinvel({ x: l.x * .985, y: damp(l.y, y < f.h ? 2.6 : 0, 3, dt), z: l.z * .985 }, true); v.pvel.set(l.x, l.y, l.z); }
  // school sports
  for (const g of W.goals ?? []) for (const p of PT.ball.list) if (!p.scored && Math.abs(p.pos.x - g.x) < g.w && Math.abs(p.pos.z - g.z) < .8 && p.pos.y < 2.5) { p.scored = 1; earn(500, 'GOAL', p.pos, true); say('t5', { pr: 3 }); G.sfx('clap', p.pos, 1); G.sfx('bell', p.pos, .3); mark('goal'); for (const q of G.people) if (q.school) { q.brain.from = p.pos.clone(); q.play('cheer', 3); } G.later(4, () => { removeProp(p); spawnBalls(); }); }
  for (const h of W.hoops ?? []) for (const p of PT.ball.list) if (!p.dunk && Math.hypot(p.pos.x - h.x, p.pos.z - h.z) < .34 && Math.abs(p.pos.y - h.y) < .22 && p.body.linvel().y < 0) { p.dunk = 1; earn(500, 'NOTHING BUT NET', p.pos, true); G.sfx('clap', p.pos, .9); mark('hoop'); G.later(3, () => { p.dunk = 0; }); }
}
export function spawnBalls() { const at = [[-20, -262], [38.5, -243]]; for (const [x, z] of at) if (!PT.ball.list.some(b => Math.hypot(b.pos.x - x, b.pos.z - z) < 24)) prop('ball', x, .2, z, { awake: 1 }); }

export function gameTick(dt) {
  for (const j of [...G.jobs]) if ((j.t -= dt) <= 0) { G.jobs.splice(G.jobs.indexOf(j), 1); j.f(); }
  if (G.comboT > 0 && (G.comboT -= dt) <= 0) G.combo = 0; G.charge = Math.min(1, G.charge + dt / (G.fastCharge ?? 13)); if ((G.hpT = (G.hpT ?? 0) - dt) < 0 && !G.over) G.hp = Math.min(100, G.hp + dt * 14); film.danger = damp(film.danger, G.hp < 35 && !G.over ? .45 : 0, 2, dt);
  if (G.rage > 0) { G.rage -= dt; film.sat = damp(film.sat, 1.3, 3, dt); if (G.rage <= 0) { G.patience = 100; if (G.heat < 2 && !G.mission) music('street'); say('mh4', { who: G.player, pr: 3 }); G.player.setFace('bored', 1); } } else { G.patience = Math.min(100, G.patience + dt * 1.6); film.sat = damp(film.sat, 1.08, 2, dt); }
  heatTick(dt); divineTick(dt); economy(dt); toys(dt);
}
