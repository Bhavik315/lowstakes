// You: movement, fists, grabbing, driving, and the camera that follows.
import { THREE, G, V, clamp, lerp, damp, smooth, wrap, dampAngle, rand, pick, dist2, CG } from './core.js';
import { Person, MOVES } from './person.js';
import { B } from './human.js';
import { fx } from './fx.js';
import { film, sky } from './render.js';
import { hitPerson, usePower, schoolNo, slam, crime, popGas } from './game.js';
import { onCampus, CAMPUS } from './campus.js';
import { bark, seatDriver, isUncle } from './brains.js';
import { W } from './world.js';
import { prop } from './props.js';
import { say } from './audio.js';
import { me, comm, gps, speak, on } from './voices.js';
const _v = V(), _w = V(), _q = new THREE.Quaternion(), UP = V(0, 1, 0);
G.cam = { yaw: Math.PI, pitch: .12, dist: 4, zoom: 1, idle: 0, pos: V(), look: V() };

export function makePlayer(c, x, z, yaw) { const p = G.player = new Person(c.id, V(x, .2, z), { name: c.name, cast: c, kind: 'player', style: c.style, face: c.face, yaw }); p.hard = 19; p.cool = 0; p.combo = 0; p.comboT = 0; p.rollT = 0; p.crit = 0; p.tgt = null; p.jumpV = 7.6; p.onSlam = f => { const r = 4.6 + f * .12; slam(p.pos.clone(), r, p, 1.05); if (Math.random() < .5) say('mp3', { who: p, pr: 2 }); }; G.people.push(p); return p; }

const front = (p, list, r, ang) => { let best = null, bs = 9; for (const q of list) { if (q === p || q.heldBy) continue; const dx = q.pos.x - p.pos.x, dz = q.pos.z - p.pos.z, d = Math.hypot(dx, dz), R = r + (q.size > 1.3 ? q.size * .4 : 0) + (q.len ? q.len / 2 : 0); if (d > R || Math.abs(q.pos.y - p.pos.y) > 1.6 * (q.size ?? 1)) continue; const a = Math.abs(wrap(Math.atan2(dx, dz) - p.yaw)); if (a > ang && d > .7) continue; const s = d + a * .9; if (s < bs) { bs = s; best = q; } } return best; };
const crowd = () => G.people.filter(q => q !== G.player && q.state !== 'drive' && q.state !== 'held' && q.state !== 'seat' && !q.down && !q.heldBy);
const okT = (p, t, r) => t && !t.gone && !t.down && t.state !== 'held' && t.state !== 'drive' && !(t.float > 0) && dist2(t.pos, p.pos) < r + (t.size - 1) && Math.abs(t.pos.y - p.pos.y) < 1.5 * t.size;
// who you mean: whoever is nearest to where you are pushing, or looking
const aimYaw = p => { const I = G.input, f = G.cam.yaw; return Math.hypot(I.mx, I.mz) > .3 ? Math.atan2(Math.sin(f) * I.mz - Math.cos(f) * I.mx, Math.cos(f) * I.mz + Math.sin(f) * I.mx) : f; };
function choose(p, R) { const y = aimYaw(p); let b = null, bs = 99; for (const q of crowd()) { const dx = q.pos.x - p.pos.x, dz = q.pos.z - p.pos.z, d = Math.hypot(dx, dz) - (q.size - 1) * .4; if (d > R || Math.abs(q.pos.y - p.pos.y) > 1.5 * q.size) continue; const a = Math.abs(wrap(Math.atan2(dx, dz) - y)); if (a > 1.7 && d > 1.7) continue; const m = q.brain?.mode, s = d * .7 + a * 1.3 - (m === 'fight' || m === 'cop' || m === 'boss' || m === 'angry' ? .9 : 0) - (q === p.tgt ? .3 : 0); if (s < bs) { bs = s; b = q; } } return b; }

function attack(p) {
  if (p.held) { toss(p); return; } if (G.hitHook?.()) return; if (onCampus(p.pos)) { const b = front(p, G.props.filter(q => q.type === 'ball'), 1.6, 1.4); if (b) { kickBall(p, b); return; } schoolNo(); return; }
  if (!p.grounded && p.air > .16 && !p.slam && p.pos.y > .9) { p.slam = true; p.body.setLinvel({ x: 0, y: -26, z: 0 }, true); p.play('lift', .3); G.sfx('whoosh', p.pos, .9); return; } if (p.cool > 0 || !p.free || p.rollT > 0) { p.buffer = .28; return; }
  p.combo = p.comboT > 0 ? (p.combo + 1) % 4 : 0; const k = p.combo === 3 ? (p.fin = !p.fin) ? 3 : 4 : p.combo, t = choose(p, 4.4), M = MOVES[k]; p.comboT = 1.1; p.tgt = t;
  const hs = V(), T = p.punch(k, () => t && !t.gone && !t.down ? (k === 2 ? t.center.setY(t.pos.y + 1.28 * t.size) : hs.copy(t.headPos).setY(t.headPos.y + .03)).addScaledVector(p.fwd, -.10 * t.size) : hs.copy(p.pos).addScaledVector(p.fwd, 1).setY(p.pos.y + 1.45)); p.cool = T + (p.combo === 3 ? .34 : .13); G.sfx('whoosh', p.pos, .45, { rate: k > 2 ? .8 : 1.1 });
  let v = 0; if (t) { const dx = t.pos.x - p.pos.x, dz = t.pos.z - p.pos.z, d = Math.hypot(dx, dz) - (t.size - 1) * .4; p.yaw = Math.atan2(dx, dz); v = clamp((d - M.d) / T, -3, 24); } else { p.yaw = aimYaw(p); v = 2.4; } p.lunge = v; p.lungeT = T; const f = p.fwd; if (t || v) p.body.setLinvel({ x: f.x * v, y: p.vel.y, z: f.z * v }, true); p.pend = { t: T, k, who: t };
}
// where on earth the fist (or shoe) is right now
const limbAt = (p, k, t) => { const b = p.b.bones, B2 = p.b.at ??= Object.fromEntries(['handL', 'handR', 'footL', 'footR'].map(n => [n, B[n]])), at = n => V().setFromMatrixPosition(b[B2[n]].matrixWorld), l = MOVES[k].limb; if (l) return at('hand' + l); const a = at('footL'), c = at('footR'), h = t ? t.headPos : V(0, 9, 0); return a.distanceTo(h) < c.distanceTo(h) ? a : c; };
function connect(p, k, who) {
  const f = p.fwd, t = okT(p, who, 1.75) ? who : front(p, crowd(), 1.6, 1.1); if (t) { _v.set(t.pos.x - p.pos.x, 0, t.pos.z - p.pos.z).normalize(); hitPerson(t, p, k, _v.clone(), p.crit > 0 ? 2 : 1, limbAt(p, k, t).lerp(k === 2 ? t.center : t.headPos, .6)); p.crit = 0; return; }
  const o = front(p, G.props, 1.6, 1.1); if (o) { const s = clamp(60 / o.t.m, 3, 13) * (k > 2 ? 1.35 : 1); o.by = p; o.thrown = 1; o.body.setLinvel({ x: f.x * s, y: 2 + s * .25, z: f.z * s }, true); o.body.setAngvel({ x: rand(-8, 8), y: rand(-8, 8), z: rand(-8, 8) }, true); if (o.t.boom && k > 2) { o.by2 = p; popGas(o, .6); } G.sfx('thud', o.pos, .8); fx.hit(o.pos, .6); G.freeze = .035; return; }
  const v = front(p, G.vehicles, 1.2, 1.0); if (v) { v.damage(k > 2 ? 12 : 5, p); v.lastHit = p; v.body.applyImpulseAtPoint({ x: f.x * 900, y: 250, z: f.z * 900 }, { x: p.pos.x + f.x, y: p.pos.y + 1, z: p.pos.z + f.z }, true); G.sfx('metal', p.pos, .9); fx.spark(limbAt(p, k), 8, .6); fx.shake(.25); G.freeze = .05; if (v.ai) { v.ai.panic = 4; if (v.driver) speak(v.driver, 'angry', { range: 20 }); } crime(.12, p.pos); return; }
  for (const c of G.cows) if (dist2(c.pos, p.pos) < 1.9) { c.hit(V(f.x * .4, 1, f.z * .4)); G.sfx('punch', c.pos, 1); p.launch(V(-f.x * 9, 6, -f.z * 9), {}); G.hurt(12, null, { s: 'thud' }); G.ui?.pop('The cow disagreed', 0, p.pos, true); G.later(1.2, () => me('cow') || comm('cow', { force: 1 })); return; }
  if (k > 2) p.whiff = (p.whiff ?? 0) + 1; if (p.whiff > 2) { p.whiff = 0; comm('duck'); }
}
// roll out of the way; do it at the last moment and time slows down
function dodge(p) {
  if (!p.free || p.rollT > 0 || !p.grounded || p.held) return; const I = G.input, y = Math.hypot(I.mx, I.mz) > .3 ? aimYaw(p) : p.tgt && okT(p, p.tgt, 5) ? Math.atan2(p.pos.x - p.tgt.pos.x, p.pos.z - p.tgt.pos.z) : aimYaw(p); p.yaw = y; p.faceYaw = null; p.pend = null; p.lungeT = 0; p.cool = 0; const T = p.move1('qroll', { from: .06, to: .82, sp: 1.95, in: .05, out: .16 }); p.rollT = T; p.rollY = y; p.invuln = Math.max(p.invuln, T * .9); G.sfx('whoosh', p.pos, .7, { rate: .8 }); fx.dust(p.pos, 4, .6);
  for (const q of G.people) if ((q.brain?.wind > 0 || q.brain?.land > 0) && dist2(q.pos, p.pos) < 3.4) { fx.slow(.25, .55); film.tint.set(.86, 1, 1.18); G.realLater(.8, () => film.tint.set(1, 1, 1)); p.crit = 2.2; G.charge = Math.min(1, G.charge + .25); G.sfx('whum', p.pos, .7, { rate: 1.6 }); G.ui?.pop('Perfect dodge. Next hit is double', 0, p.pos, true); me('dodge'); G.challenge?.('dodge', 1); break; }
}
function kickBall(p, b) { const T = p.punch(4), f = p.fwd; G.later(T, () => { if (b.gone) return; const s = p.vel.length() > 3 ? 17 : 13; b.body.setLinvel({ x: f.x * s, y: 3.2, z: f.z * s }, true); b.by = p; G.sfx('thud', b.pos, .9); }); }
function grab(p) {
  if (p.held) { toss(p); return; } if (!p.free || p.cool > 0) return; const safe = onCampus(p.pos), o = front(p, G.props.filter(q => q.t.m <= 26 && !q.t.proj && !q.t.coin && q.size < 1.4), 1.9, 1.5), t = safe ? null : front(p, crowd().filter(q => q.brain?.mode !== 'boss'), 1.8, 1.3); const pickP = o && (!t || dist2(o.pos, p.pos) < dist2(t.pos, p.pos) - .25);
  if (pickP) { p.held = o; o.heldBy = p; o.body.setEnabled(false); G.sfx('whoosh', p.pos, .5); p.cool = .3; } else if (t) { p.held = t; t.heldBy = p; t.state = 'held'; t.float = 0; t.body.setEnabled(false); t.rootPos ??= V(); t.rootQuat ??= new THREE.Quaternion(); t.setFace('scared', 4); G.sfx('gasp', t.pos, .7); p.cool = .35; crime(.3, t.pos); G.event('hit', p.pos, 10, { not: t }); speak(t, isUncle(t) ? 'angry' : 'fear', { force: 1, pr: 1 }); } else if (G.own?.chappal > 0 && !safe) { G.own.chappal--; const h = p.held = prop('chappal', p.pos.x, p.pos.y + 1.2, p.pos.z, { awake: 1, life: 14 }); h.heldBy = p; h.body.setEnabled(false); p.cool = .2; G.ui?.pop(`${G.own.chappal} slippers left`, 0, p.pos); } else { p.play('hold', .25); p.cool = .25; }
}
function toss(p) { const h = p.held; if (!h) return; const c = G.cam, a = G.input.touch ? p.yaw : c.yaw, s = h instanceof Person ? 15.5 : clamp(26 - h.t.m * .5, 13, 23), u = clamp(5.2 - c.pitch * 9, 2, 12); p.yaw = a; const v = V(Math.sin(a) * s + p.vel.x * .5, u, Math.cos(a) * s + p.vel.z * .5); G.drop(p); p.play('throw', .5); p.cool = .4; G.sfx('whoosh', p.pos, 1); if (h instanceof Person) { h.launch(v, { by: p, dur: 1.5, spin: 6, force: 1 }); h.brain?.hurt(p); G.sfx('scream', h.pos, .7, { rate: rand(.8, 1.2) }); } else { h.body.setLinvel(v, true); h.body.setAngvel({ x: rand(-7, 7), y: rand(-7, 7), z: rand(-7, 7) }, true); h.by = p; h.thrown = 1.6; h.spd = 0; } }
G.drop = p => { const h = p.held; if (!h) return; p.held = null; h.heldBy = null; if (h instanceof Person) { h.state = 'stand'; h.body.setEnabled(true); const a = h.rootPos; h.pos.copy(p.pos).addScaledVector(p.fwd, .9); h.body.setTranslation({ x: h.pos.x, y: p.pos.y + 2, z: h.pos.z }, true); } else { h.body.setEnabled(true); h.body.wakeUp(); } };
function carry(p) { const h = p.held; if (!h) return; const L = V().setFromMatrixPosition(p.b.bones[8].matrixWorld), R = V().setFromMatrixPosition(p.b.bones[15].matrixWorld), m = L.add(R).multiplyScalar(.5), f = p.fwd, r = V(-Math.cos(p.yaw), 0, Math.sin(p.yaw)); if (h instanceof Person) { h.rootQuat.setFromAxisAngle(UP, p.yaw).multiply(_q.setFromAxisAngle(V(0, 0, 1), Math.PI / 2)).multiply(new THREE.Quaternion().setFromAxisAngle(UP, -Math.PI / 2)); const up = V(0, 1, 0).applyQuaternion(h.rootQuat); h.rootPos.copy(m).addScaledVector(up, -1.02 * h.size); h.rootPos.y += .14; h.pos.copy(p.pos); h.vel.copy(p.vel); } else { h.body.setTranslation({ x: m.x + f.x * .02, y: m.y + h.t.y * .85 + .05, z: m.z + f.z * .02 }, true); h.body.setRotation(_q.setFromAxisAngle(UP, p.yaw), true); h.pos.copy(m); } }

export function nearCar(p) { let b = null, bd = 9; for (const v of G.vehicles) { if (v.dead) continue; const f = v.fwd, dx = p.pos.x - v.pos.x, dz = p.pos.z - v.pos.z, a = Math.abs(dx * f.x + dz * f.z) - v.len / 2, s = Math.abs(dx * f.z - dz * f.x) - v.t.W / 2, d = Math.hypot(Math.max(0, a), Math.max(0, s)); if (d < 1.9 && d < bd) { bd = d; b = v; } } return b; }
export function prompt() { // what E would do right now
  const p = G.player; if (!p || G.mode !== 'play' || p.down || G.over) return null; if (G.useHook) { const h = G.useHook(); if (h) return h; } if (p.vehicle) return Math.abs(p.vehicle.speed) < 1.5 ? { t: 'Get out', f: () => leave(p) } : null;
  if (W.bell && dist2(p.pos, W.bell) < 2) return { t: 'Ring the school bell', f: ringBell }; const v = nearCar(p); if (v) return { t: { scooter: 'Take the scooter', auto: 'Take the auto', truck: 'Take the truck', jeep: 'Borrow the police jeep' }[v.type] ?? 'Take the car', f: () => take(p, v) };
  for (const s of G.spots ?? []) if (Math.hypot(p.pos.x - s.at.x - (s.dx ?? 0), p.pos.z - s.at.z) < s.r) return { t: s.t(), f: s.f };
  for (const s of W.stalls ?? []) if (Math.hypot(p.pos.x - s[0], p.pos.z - s[1]) < 2.1) return { t: `Eat a samosa, \u20b9${Math.round(G.spi)}`, f: eat }; if (G.wrong && !G.mission && !G.wrong.down && dist2(p.pos, G.wrong.pos) < 2.6) return null; return null;
}
function eat() { const c = Math.round(G.spi); if (G.money < c) { G.ui?.pop('Cannot afford a samosa', 0, G.player.pos, true); G.sfx('no', null, .5); say('m2', { who: G.player, pr: 2 }); return; } G.money -= c; G.hp = Math.min(100, G.hp + 45); G.spi += 1.4; G.player.setFace('happy', 1.5); G.player.play('adjust', .9); G.sfx('cash', null, .5); G.ui?.pop('Samosa acquired', -c, G.player.pos); if (Math.random() < .4) say('m8', { who: G.player, pr: 1 }); }
let bellT = 0; function ringBell() { if (G.time < bellT) return; bellT = G.time + 5; G.player.play('point', .7); G.sfx('bell', W.bell, 1.3, { rate: 1 }); G.challenge?.('bell', 1); G.ui?.banner('SCHOOL IS OVER', 'You had no authority to do that', 2.4); for (const q of G.people) if (q.school) { q.play('cheer', 4); q.setFace('happy', 4); } G.later(1.8, () => say('t3', { pr: 2 })); G.news('x', 'Billabong High students sent home early. Nobody knows who rang the bell.'); }
function take(p, v) { const d = v.driver; if (d) { v.eject(d); const s = v.group.localToWorld(V(v.t.W / 2 + .8, .5, v.t.seat[2])); d.pos.copy(s).setY(v.pos.y); d.body.setEnabled(true); const f = v.fwd; d.launch(V(f.z * 4.5, 3, -f.x * 4.5), { by: p, dur: .9, spin: 3, force: 1 }); d.brain ?? 0; G.sfx('gasp', p.pos, .8); if (!v.cop && Math.random() < .8) G.later(.8, () => v.type === 'auto' ? on(pick(['auto1', 'auto2', 'auto3']), 'stolen', { who: d.gone ? null : d, pr: 3, force: 1 }) : speak(d, 'angry', { force: 1, pr: 1 })); crime(v.cop ? 1.2 : .5, p.pos); } v.ai = null; v.keep = false; v.abandoned = false; v.siren = 0; v.enter(p); G.cam.idle = 2; G.sfx('start', p.pos, .7); v.lastHit = null; if (Math.random() < .6) G.later(.9, () => say(pick(v.cop ? ['md2'] : v.type === 'auto' ? ['md1', 'md2'] : ['md1', 'md3']), { who: p, pr: 2 })); G.onTake?.(v); }
function leave(p) { const v = p.vehicle; v.throttle = v.steer = 0; v.brake = 1; v.hand = 0; v.exit(p); v.abandoned = true; p.invuln = .4; G.sfx('thud', p.pos, .5); }
G.leave = leave;

let stunt = null;
export function control(dt) { // once per rendered frame, before physics
  const p = G.player, I = G.input, c = G.cam, P = I.pressed; if (!p) return; const play = G.mode === 'play' && !G.over;
  if (play) { const s = .0023 * (c.sens ?? 1); if (I.lookX || I.lookY) c.idle = 0; c.yaw = wrap(c.yaw - I.lookX * s); c.pitch = clamp(c.pitch + I.lookY * s * .8, -.55, 1.15); } I.lookX = I.lookY = 0; c.idle += dt;
  if (!play) { if (G.mode === 'play') p.move.set(0, 0, 0); return; }
  const v = p.vehicle; if (v) {
    const t = I.gas || I.mz; v.steer = -I.mx; v.throttle = t; v.brake = 0; v.hand = I.hand ? 1 : 0; if (P.has('horn') || P.has('hit')) v.horn(); if (v.air > .55 && v.speed > 8 && !stunt) { stunt = { from: v.pos.clone(), t: 0, top: v.pos.y }; } if (stunt) { stunt.t += dt; stunt.top = Math.max(stunt.top, v.pos.y); if (v.ground > 1 || stunt.t > 6) { const d = Math.round(dist2(stunt.from, v.pos)); if (d > 9) { G.earn(d * 14, `Airborne ${d} m`, v.pos, true); G.challenge?.('jump', d); fx.shake(.6); if (d > 16) say('md3', { who: p, pr: 2 }); } stunt = null; } } if (v.dead && v.fuse < .9) leave(p);
  } else {
    if (G.still) { p.move.set(0, 0, 0); p.faceYaw = null; if (P.has('hit') || P.has('jump')) G.hitHook?.(); return; }
    stunt = null; p.cool -= dt; if (p.chai > 0) p.chai -= dt; if (P.has('dhol')) G.dholKey?.(); p.comboT -= dt; const a = Math.hypot(I.mx, I.mz), sp = (I.run ? 7.6 : c.stroll ? 1.7 : 4.3) * (p.held ? .72 : 1) * (G.rage > 0 ? 1.2 : p.chai > 0 ? 1.18 : 1) * (I.run ? 1 : Math.min(1, a)); if (a > .1 && !p.stun) { const f = c.yaw, x = Math.sin(f) * I.mz - Math.cos(f) * I.mx, z = Math.cos(f) * I.mz + Math.sin(f) * I.mx, l = Math.hypot(x, z); p.move.set(x / l * sp, 0, z / l * sp); } else p.move.set(0, 0, 0);
    if (p.crit > 0) p.crit -= dt; if (p.rollT > 0) { p.rollT -= dt; const u = 7.4; p.move.set(Math.sin(p.rollY) * u, 0, Math.cos(p.rollY) * u); } else if (p.lungeT > 0) { p.lungeT -= dt; const f = p.fwd; p.move.set(f.x * p.lunge, 0, f.z * p.lunge); if (p.lungeT <= 0) p.body.setLinvel({ x: 0, y: p.vel.y, z: 0 }, true); } else if (p.hit > .3) p.move.multiplyScalar(.2);
    p.faceYaw = p.guard > 0 && !I.run && p.rollT <= 0 && okT(p, p.tgt, 4) && p.free ? Math.atan2(p.tgt.pos.x - p.pos.x, p.tgt.pos.z - p.pos.z) : null;
    if (P.has('jump')) p.wantJump = true; if (P.has('hit')) attack(p); else if (p.buffer > 0) { p.buffer -= dt; if (p.cool <= 0 && p.free && p.rollT <= 0) { p.buffer = 0; attack(p); } } if (P.has('grab')) grab(p); if (P.has('dodge') || P.has('horn') && (I.touch || I.pad)) dodge(p); else if (P.has('horn')) me('talk') || say(pick(G.cast.lines.talk), { who: p }); if (p.pend && (p.pend.t -= dt) <= 0) { const { k, who } = p.pend; p.pend = null; if (p.free) connect(p, k, who); }
    if (P.has('talk') && p.free) lecture(p); if (a < .1 && p.free && !G.mission) { if ((c.stillT = (c.stillT ?? 0) + dt) > 26) { c.stillT = -40; me('wait', { pr: 1 }); } } else c.stillT = Math.min(0, c.stillT ?? 0);
  }
  if (P.has('power')) usePower(); if (P.has('use')) prompt()?.f(); if (P.has('cam')) c.zoom = c.zoom > 1.3 ? .7 : c.zoom + .35;
}
// Economics, explained badly. Works on anybody: nobody has ever stayed awake for it.
let lecT = 0; function lecture(p) {
  if (G.time < lecT) { const d = me('talk', { pr: 1 }); if (d) p.play('explain', d); return; } const d = me('lecture', { force: 1, pr: 4, over: 0 }); if (!d) return; lecT = G.time + 11; p.play('explain', d); p.setFace('bored', d); G.sfx('whum', p.pos, .35, { rate: .5 }); const got = [];
  for (const q of G.people) { const m = q.brain?.mode; if (!q.brain || q.school || m === 'boss' || m === 'custom' || q.state !== 'stand' || dist2(q.pos, p.pos) > 7.5 || onCampus(q.pos)) continue; got.push(q); q.brain.wind = q.brain.land = 0; q.brain.set('listen', d + 9); }
  G.later(d * .8, () => { let n = 0; for (const q of got) { if (q.gone || q.down || q.state !== 'stand') continue; n++; G.later(rand(.7), () => { if (q.gone || q.down || q.state !== 'stand') return; speak(q, 'bored', { force: n === 1 }); q.asleep = 1; q.hp = Math.min(q.hp, 60); q.launch(V(rand(-.4, .4), .4, rand(-.4, .4)), { dur: rand(5, 7), spin: .4, force: 1 }); q.brain.set('walk', 9); G.ui?.pow('z z z', q.headPos); }); } if (n) { G.ui?.pop(n > 1 ? `${n} people fell asleep` : 'Fell asleep listening', 0, p.pos, n > 2); G.challenge?.('lecture', n); if (n > 1) G.earn(15 * n, 'Educated', p.pos); } });
}
export function afterPhysics() { const p = G.player; if (p) carry(p); for (const m of G.worn ?? []) m.matrixWorldNeedsUpdate = !!m.matrix.multiplyMatrices(m.bone.matrixWorld, m.off); }

// ---------- camera ----------
const T = V(), D = V(), P0 = V();
export function camera(dt) {
  const c = G.cam, p = G.player, cam = G.camera; if (G.shot) { shotTick(dt); return; } if (!p) return; const v = p.vehicle, rag = p.state === 'rag'; let dist, h, fov, side = 0;
  if (v) { const sp = Math.abs(v.speed); dist = (v.type === 'truck' ? 9.5 : v.t.two ? 4.3 : v.type === 'auto' ? 5.2 : 6.3) + sp * .05; h = v.t.H * .85; fov = lerp(56, 76, smooth(6, 32, sp)); T.copy(v.pos); T.y += h; if (c.idle > .9 && sp > 2) { const y = v.speed < -2 ? wrap(v.yaw + Math.PI) : v.yaw; c.yaw = dampAngle(c.yaw, y, 3.2 * smooth(0, 1, c.idle - .9), dt); c.pitch = damp(c.pitch, .16, 2, dt); } film.near = 7; }
  else { const sp = Math.hypot(p.vel.x, p.vel.z); dist = rag ? 5.4 : p.held ? 5 : p.guard > 0 ? 4.5 : 3.9; h = rag ? .55 : 1.52; fov = lerp(52, 60, smooth(4, 8, sp)); side = rag ? 0 : .42; if (rag) { T.copy(p.center); T.y += .5; } else { T.copy(p.pos); T.y += h; } film.near = 5; if (G.input.touch && sp > 1 && c.idle > .6) c.yaw = dampAngle(c.yaw, p.yaw, .9, dt); }
  dist *= c.zoom ?? 1; const cut = G.cut || !c.init; if (cut) { c.look.copy(T); c.d = dist; c.init = 1; } const ky = p.air > .1 || rag ? 12 : 9; c.look.x = damp(c.look.x, T.x, v ? 24 : 18, dt); c.look.z = damp(c.look.z, T.z, v ? 24 : 18, dt); c.look.y = damp(c.look.y, T.y, ky, dt);
  c.side = damp(c.side ?? side, side, 6, dt); const cy = Math.cos(c.pitch), f = V(Math.sin(c.yaw) * cy, -Math.sin(c.pitch), Math.cos(c.yaw) * cy), rx = -Math.cos(c.yaw), rz = Math.sin(c.yaw); P0.set(c.look.x + rx * c.side, c.look.y, c.look.z + rz * c.side); { const s = G.ray(c.look, V(rx, 0, rz), c.side + .2, CG.rayStatic); if (s) P0.set(c.look.x + rx * Math.max(0, s.t - .2), c.look.y, c.look.z + rz * Math.max(0, s.t - .2)); }
  D.copy(f).negate(); const hit = G.ray(P0, D, dist + .3, CG.rayStatic); const d = hit ? Math.max(.7, hit.t - .28) : dist; c.d = d < c.d ? d : damp(c.d, d, 4, dt); cam.position.copy(P0).addScaledVector(D, c.d); if (cam.position.y < .25) cam.position.y = .25;
  G.punchK = damp(G.punchK ?? 0, 0, 9, dt); shake(cam, dt); _w.copy(cam.position).addScaledVector(f, 10); cam.lookAt(_w.add(shk)); cam.rotateZ(roll); c.fov = damp(c.fov ?? fov, fov + (G.timeScale < .6 ? -5 : 0), 5, dt); const fz = c.fov - G.punchK * 5; if (Math.abs(cam.fov - fz) > .02) { cam.fov = fz; cam.updateProjectionMatrix(); }
  p.mesh.visible = c.d > .95; film.blurK = v ? lerp(.45, 1.1, smooth(8, 30, Math.abs(v.speed))) : .4;
}
const shk = V(); let roll = 0; function shake(cam, dt) { const s = (G.shake ?? 0) ** 1.6, t = G.real * 31; shk.set(Math.sin(t * 1.13) * Math.sin(t * .71), Math.sin(t * .97 + 2) * Math.sin(t * .53), Math.sin(t * 1.07 + 4)).multiplyScalar(s * .55); roll = Math.sin(t * .83) * s * .035; }
// scripted shots: {p:[from,to], l:[from,to], f:[from,to], d:seconds}
const ez = t => t * t * (3 - 2 * t);
function shotTick(dt) { const s = G.shot, cam = G.camera; s.t = (s.t ?? 0) + dt; const k = Math.min(1, s.t / s.d), e = s.lin ? k : ez(k); const at = (a, o) => typeof a === 'function' ? o.copy(a(k)) : o.lerpVectors(a[0], a[1], e); at(s.p, cam.position); at(s.l, T); shake(cam, dt); cam.lookAt(T.add(shk)); if (s.r) cam.rotateZ(s.r); cam.rotateZ(roll); const f = lerp(s.f?.[0] ?? 45, s.f?.[1] ?? s.f?.[0] ?? 45, e); if (cam.fov !== f) { cam.fov = f; cam.updateProjectionMatrix(); } film.near = s.near ?? 3; film.blurK = .4; if (G.player) G.player.mesh.visible = true; }
export function cutTo(s) { sky.fill.value.copy(sky.fill0).multiplyScalar(s?.fill ?? 1); G.shot = s; if (s) { s.t = 0; } G.cut = true; }
