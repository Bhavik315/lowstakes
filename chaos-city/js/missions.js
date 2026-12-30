// The trailer, the jobs, and the list of stupid things worth trying.
import { THREE, G, V, clamp, lerp, damp, rand, pick, dist2, wrap } from './core.js';
import { W } from './world.js';
import { fx } from './fx.js';
import { film, setTime } from './render.js';
import { say, music, hush } from './audio.js';
import { Vehicle } from './vehicles.js';
import { prop, removeProp, PT } from './props.js';
import { person, Brain } from './brains.js';
import { cutTo } from './player.js';
import { slam, earn, POWERS, respawn } from './game.js';
import { CAMPUS } from './campus.js';
import { cricketJob, autoJob, marksJob, brawlJob, shift } from './jobs2.js';
import { AT } from './places.js';
import { on } from './voices.js';

// ---------- little scripts: yield seconds to wait, or a function to wait until it is true ----------
let act = null, wait = 0, until = null;
function run(gen, end) { stop(); act = { g: gen, end }; wait = 0; until = null; }
export function stop() { if (!act) return; const a = act; act = null; try { a.g.return(); } catch {} a.end?.(); }
export function missionTick(dt) {
  beam(dt); if (!act) { offer(dt); return; } if (wait > 0) { wait -= dt; if (wait > 0) return; } if (until) { if (!until(dt)) return; until = null; } const a = act, r = a.g.next(); if (act !== a) return; if (r.done) { act = null; a.end?.(); return; } if (typeof r.value === 'function') until = r.value; else wait = r.value ?? 0;
}
// ---------- the pillar of light over wherever you are supposed to be ----------
let col; function beam(dt) {
  if (!col) { const g = new THREE.CylinderGeometry(1, 1, 1, 40, 1, true); g.translate(0, .5, 0); col = [0, 1, 2, 3].map(() => { const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { c: { value: new THREE.Color() }, t: { value: 0 } }, vertexShader: 'varying vec2 u; void main(){ u=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying vec2 u; uniform vec3 c; uniform float t; void main(){ float a=pow(1.-u.y,3.)*(.55+.25*sin(u.y*40.-t*6.)); gl_FragColor=vec4(c*a*1.3,a*.5); }' })); m.visible = false; m.renderOrder = 5; G.scene.add(m); G.dynamic.push(m); return m; }); }
  const L = []; if (G.marker) L.push([G.marker, G.marker.r ?? 1.7, '#ffb21a', G.marker.h ?? 9]); for (const m of G.markers ?? []) L.push([m.at, 1.5, '#1fd0bd', 7]); col.forEach((m, i) => { const q = L[i]; m.visible = !!q && G.mode === 'play'; if (!q) return; m.position.set(q[0].x, (q[0].y ?? 0) + .05, q[0].z); m.scale.set(q[1], q[3], q[1]); m.material.uniforms.c.value.set(q[2]); m.material.uniforms.t.value = G.time; });
}
const at = (p, r = 2.2) => () => { const q = G.player; return dist2(q.pos, p) < r && !q.down && !G.over; };
export const mark = (p, o = {}) => { G.marker = p ? Object.assign(V(p.x, p.y ?? 0, p.z), o) : null; };
const call = id => { G.sfx('ring', null, .5); G.player.vehicle || G.player.play('call', 6.5); return /^b\d/.test(id) ? say(id, { pr: 5, over: 0 }) : on('friend', id, { pr: 5, over: 0, force: 1 }); };

// ---------- the trailer ----------
export function trailer(done) {
  const p = G.player, x0 = 1.2; G.mode = 'cut'; G.cutSlow = 1; G.noCops = 1; G.ui.bars(true); G.ui.skip(true); music(null); let car, gas = [];
  run((function* () {
    film.fade = 1; const c = W.spots.plaza; cutTo({ p: [V(c.x + 15, 2.2, c.z + 17), V(c.x + 10.5, 6.6, c.z + 12.5)], l: [V(c.x, 5, c.z), V(c.x, 6.2, c.z)], f: [38, 34], d: 3.7 }); music('title'); fadeIn(.8); yield .5; say('n1', { pr: 9 }); yield 3.1;
    cutTo({ p: [V(9, 1.2, -108), V(-1, 6.2, -113.5)], l: [V(1, 8, -150), V(2, 9.5, -153)], f: [46, 42], d: 3.7 }); yield .3; say('n2', { pr: 9 }); yield 3.3;
    p.teleport(x0, .1, -74, Math.PI); p.idle = null; car = new Vehicle('hatch', V(x0 + .4, .1, -69.5), .3, { color: '#c8a23a' }); car.keep = true; gas = [prop('gas', x0 - 1.4, .02, -68), prop('gas', x0 + 2.4, .02, -68.5)]; p.move.set(0, 0, -1.55); G.walkIn = 1;
    cutTo({ p: [V(x0 + .5, .35, -80.4), V(x0 - .5, .8, -83.2)], l: q => V(p.pos.x, lerp(.7, 1.45, q), p.pos.z), f: [36, 32], d: 3.7, near: 9 }); yield .25; say('n3', { pr: 9 }); yield 3.35;
    cutTo({ p: q => V(x0 - 1.1 + q * .5, 1.05 + q * .2, p.pos.z - 4.3 + q * .5), l: q => V(p.pos.x + .75 - q * .35, 1.42, p.pos.z + .4), f: [42, 36], d: 4.5, near: 30 }); G.targetScale = .28; G.scaleHold = 2.3; G.explode(car.pos.clone().setY(.6), 8, null, car); p.setFace('bored', 5); yield .42; G.targetScale = 1; G.ui.logo(); say('n4', { pr: 9, over: 1 }); yield 2.0;
    cutTo({ p: q => V(p.pos.x - .55 + q * .12, 1.62, p.pos.z - 1.75 + q * .12), l: q => V(p.pos.x + .12, 1.6, p.pos.z), f: [36, 32], d: 2.6, near: 1.2, fill: 2.1 }); yield .3; say('mh1', { who: p, pr: 9 }); p.setFace('smug', 3); yield 2.1;
  })(), () => { // also runs when skipped
    if (film.fade > 0 || G.shot?.near !== 1.2) hush();    p.move.set(0, 0, 0); G.walkIn = 0; G.cutSlow = 0; G.noCops = 0; G.targetScale = G.timeScale = 1; G.scaleHold = 0; if (car) car.keep = false, car.boomed = car.boomed || car.dead; film.fade = 0; fadeT = null; for (const g of gas) if (!g.gone) removeProp(g); G.ui.bars(false); G.ui.skip(false); cutTo(null); done(); });
}
let fadeT = null; const fadeIn = d => { fadeT = d; }; export const fadeTick = dt => { if (fadeT) { film.fade = Math.max(0, film.fade - dt / fadeT); if (film.fade <= 0) fadeT = null; } };

// ---------- jobs ----------
const DONE = new Set(); let rest = 6;
const JOBS = [
  { id: 'cricket', name: 'Gully Premier League', sub: 'One over. Tree is out', at: () => V(AT.cricket.x - 17.5, 0, AT.cricket.z), go: cricketJob, ring: 'cricket' },
  { id: 'samosa', name: 'The Samosa Job', sub: 'Dress code: hungry', at: () => V(-29.5, 0, 101), go: samosaJob, ring: 'b1' },
  { id: 'brawl', name: 'The Society Meeting', sub: 'Agenda: you', at: () => V(AT.brawl.x - 12, 0, AT.brawl.z - 9.5), go: brawlJob, need: 'cricket', ring: 'brawl' },
  { id: 'auto', name: 'Auto Shift', sub: 'The meter is a philosophy', at: () => V(AT.rank.x + 3.4, 0, AT.rank.z + 4.5), go: autoJob, need: 'samosa', ring: 'auto' },
  { id: 'marks', name: 'Results Day', sub: 'Six aunties. One market', at: () => { const c = W.spots.market; return V(c.x - 14, 0, c.z - 20.2); }, go: marksJob, need: 'brawl', ring: 'marks' },
  { id: 'late', name: 'Five Minutes Away', sub: 'He is not five minutes away', at: () => V(24, 0, 9.5), go: lateJob, need: 'auto', ring: 'b5' },
  { id: 'wrong', name: 'Confidently Wrong', sub: 'He has no sources', at: () => { const c = W.spots.plaza; return V(c.x + 12, 0, c.z + 11); }, go: wrongJob, need: 'late', ring: 'b8' },
];
export const DONE_RESET = () => DONE.clear();
export function loadDone(a) { for (const k of a ?? []) DONE.add(k); }
function offer(dt) { // jobs show up on the map one after another
  if (G.mode !== 'play' || G.over) { return; } const n = JOBS.filter(j => !DONE.has(j.id) && (!j.need || DONE.has(j.need))); G.markers = n.map(j => ({ at: j.pos ??= j.at(), j })); if (rest > 0) { rest -= dt; if (rest <= 0 && n[0]) { const j = n[0]; if (!j.told) { j.told = 1; call(j.ring); G.ui.obj(j.name, 'Go to the light when you feel like it'); mark(j.pos, { r: 1.5 }); } } }
  const cab = G.player.vehicle; if (DONE.has('auto') && cab?.type === 'auto') { if (cab.told !== G.player && rest <= 0) { cab.told = G.player; G.ui.obj('Your auto is free', G.input.touch ? 'Talk to go on duty' : 'R to go on duty'); G.later(6, () => { if (!G.mission && !G.marker) G.ui.obj(null); }); } }
  if (DONE.has('auto') && cab?.type === 'auto' && G.heat < 2 && G.input.pressed.has('talk')) { start({ id: 'shift', name: 'On duty', sub: 'Get out whenever you like', go: shift, free: 1 }); return; }
  for (const m of G.markers) if (dist2(m.at, G.player.pos) < 2.4 && !G.player.down && G.heat < 3) { G.ui.obj(null); mark(null); start(m.j); break; }
}
function start(j) {
  G.mission = j.id; G.markers = []; G.ui.banner(j.name, j.sub ?? '', 2.6); G.sfx('sting', null, .8); let ok = false; G.onFail = () => { stop(); };
  run((function* () { yield* j.go(j); ok = true; })(), () => {
    G.mission = null; G.onFail = null; G.useHook = null; G.carry = null; G.noCops = 0; G.fastCharge = 0; G.fastCharge = undefined; mark(null); G.ui.timer(null); G.ui.boss(null); clean.forEach(f => f()); clean = []; if (j.free) { G.ui.obj(null); music(G.heat >= 2 ? 'chase' : 'street'); rest = 5; return; } if (ok) { DONE.add(j.id); G.save?.(); music(G.heat >= 2 ? 'chase' : 'street'); G.sfx('win', null, .9); G.ui.obj(null); G.later(4.5, () => { if (!G.mission) G.nextTime?.(); }); G.ui.banner(j.good ?? 'JOB DONE', '', 3); rest = 11; if (DONE.size === 3) G.later(16, () => { if (!G.mission && !G.own?.dhol) on('friend', 'shop', { pr: 5, force: 1, over: 0 }); }); if (DONE.size === JOBS.length) G.later(6, () => { G.ui.banner('THAT IS THE WHOLE STORY', 'The city is still yours. More people are moving in.', 4); }); } else { G.ui.obj(j.name, 'Failed. Go back to the light to try again'); mark(j.pos, { r: 1.5 }); G.later(9, () => { if (!G.mission) { G.ui.obj(null); mark(null); } }); if (G.heat < 2) music('street'); } });
}
export let clean = [];
// 1. steal the golden samosa from a wedding, carry it to the statue
function* samosaJob(J) {
  J.good = 'STILL CRISPY'; const c = W.spots.wedding, st = V(c.x, 1.02, c.z + 8.2); const m = new THREE.Mesh(W.samosa.geometry, W.samosa.material); m.scale.setScalar(.17); m.castShadow = true; G.scene.add(m); G.dynamic.push(m); clean.push(() => { G.scene.remove(m); }); m.position.copy(st).setY(st.y + .5); const glow = dt => { m.rotation.y = G.time * 1.5; m.position.y = st.y + .45 + Math.sin(G.time * 2) * .08; };
  G.ui.obj('The Samosa Job', 'Walk in like you were invited'); mark(st, { r: .9, h: 5, y: 1 }); let got = false; G.useHook = () => !got && dist2(G.player.pos, st) < 2.3 ? { t: 'Take the golden samosa', f: () => { got = true; } } : null; yield () => { glow(); return got; };
  G.useHook = null; const p = G.player; p.setFace('smug', 2); say('md3', { who: p, pr: 3 }); G.sfx('cash', null, .8); fx.slow(.3, .8); fx.shake(.3); G.news('x', 'BREAKING: Golden samosa stolen from Sharma wedding. Groom “devastated”, bride “fine, honestly”.'); for (const q of G.people) if (q.brain && dist2(q.pos, c) < 17) { q.brain.set(q.model[0] === 'f' ? 'film' : 'angry', 60); q.brain.home = null; q.brain.keep = false; q.baseFace = 'angry'; } G.crime(3.1, p.pos); music('chase');
  G.later(1.6, () => say('b3', { pr: 4 })); const s = W.spots.plaza; mark(s, { r: 8.6, h: 14 }); G.ui.obj('The Samosa Job', 'Get it to the big statue. Any vehicle will do'); const T0 = G.time; yield () => { const q = p.vehicle ? p.vehicle.pos : p.pos, h = p.vehicle ? p.vehicle.t.H + .55 : p.tall + .42; m.position.set(q.x, q.y + h, q.z); m.rotation.y = G.time * 3; G.heat = Math.max(G.heat, 2.2); if (Math.random() < .12) fx.spark(m.position, 1, .3, '#ffd36b'); return dist2(q, s) < 9.2 && !G.over; };
  G.heat = .5; fx.boom(V(s.x, 5, s.z), .4); fx.ring(s, 16, '#ffd36b', 1); fx.slow(.3, 1); for (let i = 0; i < 22; i++) { const o = prop('coin', s.x + rand(-1, 1), 7, s.z + rand(-1, 1), { awake: 1, life: 7 }); o.body.setLinvel({ x: rand(-6, 6), y: rand(4, 11), z: rand(-6, 6) }, true); } G.event('cheer', s, 26); say('b4', { pr: 6, over: 0 }); earn(5000, 'Golden samosa delivered', p.pos, true); G.challenge?.('job', 1); yield 2.4;
}
// 2. pick up a friend who is five minutes away and has been for an hour
function* lateJob(J) {
  J.good = 'HE WAS ASLEEP'; const p = G.player; say('b6', { pr: 5 }); let au = G.vehicles.find(v => v.type === 'auto' && dist2(v.pos, p.pos) < 30 && !v.driver); if (!au && !p.vehicle) { au = new Vehicle('auto', V(24, .1, 5.2), Math.PI / 2); } if (au) { au.keep = true; clean.push(() => { au.keep = false; if (!au.driver) au.abandoned = true; }); }
  G.ui.obj('Five Minutes Away', 'Get into something with wheels'); yield () => { if (au && !p.vehicle) mark(au.pos, { r: 1.6 }); return !!p.vehicle; }; const pts = [V(52, 0, 3), V(58, 0, 50), V(3, 0, 58), V(-55, 0, 61), V(-58, 0, 4), V(-58, 0, -52), V(-61, 0, -108)]; let t = 78, i = 0; music('chase'); G.later(.6, () => say('md1', { who: p, pr: 4 })); if (Math.random() < 2) G.later(9, () => G.news('x', 'Friend reports he is “literally downstairs”. Satellite images show a blanket.'));
  while (i < pts.length) { mark(pts[i], { r: 4.4, h: 12 }); G.ui.obj('Five Minutes Away', i === pts.length - 1 ? 'That is his house' : `He is waiting. Allegedly. ${i + 1} of ${pts.length}`); let hit = false; yield dt => { t -= dt ?? .016; G.ui.timer(Math.max(0, t)); if (t <= 0) return true; const q = p.vehicle ? p.vehicle.pos : p.pos; hit = dist2(q, pts[i]) < 6.2; return hit; }; if (t <= 0) { G.sfx('lose', null, .6); G.ui.banner('TOO LATE', 'Somehow you are the late one', 2.4); return yield* fail(); } i++; G.sfx('ok', null, .8); fx.ring(p.pos, 6, '#1fd0bd', .8); }
  G.ui.timer(null); mark(null); G.ui.obj('Five Minutes Away', 'Honk'); G.useHook = () => null; let h = 0; yield () => { if (G.input.pressed.has('horn') || G.input.pressed.has('hit')) h = 1; return h || !p.vehicle; }; G.useHook = null; yield .6; const d = say('b7', { pr: 6 }); yield d + .4; say('mb1', { who: p, pr: 6 }); p.setFace('bored', 3); earn(3000 + Math.round(t) * 50, `${Math.round(t)} seconds early. For nothing`, p.pos, true); G.challenge?.('job', 1); yield 2.6;
}
export function* fail() { G.later(0, () => { G.onFail?.(); }); yield 5; }
// 3. the loudest man in the city, who grows whenever anybody agrees with him
function* wrongJob(J) {
  J.good = 'HE WAS WRONG'; const p = G.player, c = W.spots.plaza, w = G.wrong; if (w && !w.gone) { G.removePerson(w); G.wrong = null; } clean.push(() => { G.later(3, () => { const h = V(c.x + 13, 0, c.z + 14); const q = G.wrong = person('m2', h.x, h.z, { cloth: '#ff7a5c', name: 'Loud guy', garb: 'plain+tash', brain: { mode: 'wrong', home: h, keep: 1 } }); q.kind = 'wrong'; }); });
  for (const q of [...G.people]) if (q.kind === 'cop') G.removePerson(q); G.noCops = 1; G.heat = 0; G.ui.heat(0); const b = person('m2', c.x + 14.5, c.z + 17.5, { cloth: '#ff7a5c', name: 'Loud guy', garb: 'plain+tash', yaw: Math.PI, brain: { mode: 'boss', keep: 1, brave: 1 } }); b.invuln = 0; b.style = {}; b.baseFace = 'shout'; const fans = []; for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283, q = person(['m1', 'f1', 'm3', 'f3', 'm5', 'f2', 'm6', 'f4'][i], b.pos.x + Math.cos(a) * 5.4, b.pos.z + Math.sin(a) * 5.4, { brain: { mode: 'custom', keep: 1, think(B) { B.p.move.set(0, 0, 0); B.face(b.pos); B.p.lookAt = b.headPos; B.p.idle = B.t2 > G.time ? 'cheer' : 'clap'; } } }); fans.push(q); } clean.push(() => { for (const q of fans) if (!q.gone) { q.brain.keep = false; q.brain.set('walk'); q.brain.start(); } if (!b.gone && !b.popped) G.removePerson(b); });
  let conf = 3, cd = 3, gro = 1.5, ph = 'talk'; b.sizeT = gro; const cx = c.x + 14.5, cz = c.z + 17.5; const O = b.brain.o; let pumped = 0; O.onHit = (t, by, k) => { G.ui.pow(pick(['IGNORED', 'SOURCE?', 'NUH UH', 'FAKE NEWS']), t.headPos); b.setFace('smug', 1); G.charge = Math.min(1, G.charge + .07); }; O.onInflate = () => { if (ph === 'air' || ph === 'done') return; pumped = 1; };
  G.mode = 'cut'; G.ui.bars(true); cutTo({ p: [V(cx - 7, .9, cz - 5), V(cx - 4.4, 1.1, cz - 3.4)], l: [V(cx, 1.4, cz), V(cx, 2.2, cz)], f: [44, 38], d: 3.4 }); p.teleport(cx - 8, .2, cz - 7.5, Math.atan2(8, 7.5)); music('boss'); b.idle = 'argue'; yield .3; say('wb1', { who: b, pr: 7 }); for (const q of fans) q.brain.t2 = G.time + 3; yield 1.3; b.sizeT = gro = 2.1; G.sfx('whum', b.pos, .9); yield 1.9; cutTo(null); G.mode = 'play'; G.ui.bars(false); G.cam.yaw = Math.atan2(8, 7.5); G.charge = 1; G.fastCharge = 7;
  G.ui.obj('Confidently Wrong', 'Facts do not work on him. Inflate him'); G.ui.boss('His confidence', 1); say('b9', { pr: 5 }); b.idle = null; mark(null);
  while (conf > 0) {
    if (pumped) { pumped = 0; conf--; ph = 'air'; G.ui.boss('His confidence', conf / 3); b.move.set(0, 0, 0); b.puffT = 1 + (3 - conf) * .25; b.sizeT = gro * 1.15; b.setFace('scared', 4); say(conf ? pick(['wb3', 'w4']) : 'wb4', { who: b, pr: 7, rate: 1 + (3 - conf) * .12 }); b.floatH = conf ? 4.5 : 9; b.float = conf ? 3.2 : 2.6; b.onDrop = null; yield conf ? 3.1 : 2.4; if (!conf) break; b.puffT = (3 - conf) * .22; gro = 2.1 + (3 - conf) * .35; b.sizeT = gro; b.slam = true; b.body.setLinvel({ x: 0, y: -20, z: 0 }, true); yield () => b.grounded; slam(b.pos.clone(), 6.5, b, 1.1); ph = 'talk'; cd = 1.6; continue; }
    const d = dist2(b.pos, p.pos); if (ph === 'talk') { b.idle = 'argue'; b.brain.face(p.pos); b.move.set(0, 0, 0); if ((cd -= .1) < 0) { ph = 'come'; cd = 2.6; b.idle = null; if (Math.random() < .5) say(pick(['wb2', 'w1', 'w3', 'w7', 'w8', 'w6']), { who: b, pr: 3, rate: .92 }); } }
    else if (ph === 'come') { const a = Math.atan2(p.pos.x - b.pos.x, p.pos.z - b.pos.z); b.brain.face(p.pos); b.move.set(Math.sin(a) * 4.4, 0, Math.cos(a) * 4.4); if ((cd -= .1) < 0 || d < 3.4) { ph = 'wind'; cd = .7; b.move.set(0, 0, 0); b.play('lift', 1.5); G.sfx('whum', b.pos, .9, { rate: 1.3 }); fx.ring(b.pos, 5, '#ff4030', .8); } if (Math.hypot(b.pos.x - cx, b.pos.z - cz) > 26) ph = 'back'; }
    else if (ph === 'back') { const a = Math.atan2(cx - b.pos.x, cz - b.pos.z); b.move.set(Math.sin(a) * 5, 0, Math.cos(a) * 5); if (Math.hypot(b.pos.x - cx, b.pos.z - cz) < 4) { ph = 'talk'; cd = 1.4; } }
    else if (ph === 'wind') { if ((cd -= .1) < 0) { const a = Math.atan2(p.pos.x - b.pos.x, p.pos.z - b.pos.z), k = clamp(d * 1.05, 2, 9); b.slam = true; b.body.setLinvel({ x: Math.sin(a) * k, y: 9.5, z: Math.cos(a) * k }, true); b.move.set(Math.sin(a) * k, 0, Math.cos(a) * k); b.grounded = false; b.air = .2; yield .35; yield () => b.grounded || b.down; b.move.set(0, 0, 0); if (!b.down) slam(b.pos.clone(), 5.6, b, .95); ph = 'talk'; cd = rand(1.6, 2.6); } }
    if (b.gone) break; if (b.down) b.hp = 999; yield .1;
  }
  ph = 'done'; G.ui.boss(null); fx.slow(.2, 1.5); fx.shake(1); G.sfx('pop', b.center, 1.5, { rate: .5 }); G.sfx('boom', b.center, .8); fx.bits(b.center, '#ff7a5c', 60, 2); fx.ring(b.pos, 14, '#ffd36b', 1); fx.boom(b.center, .35); b.popped = 1; b.float = 0; b.puffT = 0; b.puff = 0; b.sizeT = .42; b.size = .6; b.refit(); G.sfx('fart', b.center, 1.6, { rate: .8 }); const q0 = b.pos.clone(); b.brain.mode = 'custom'; b.brain.o.think = B => { B.p.move.set(0, 0, 0); B.p.idle = 'cower'; }; b.launch(V(rand(-3, 3), 17, rand(-3, 3)), { by: null, dur: 1.2, spin: 14, force: 1 }); const f = setInterval(() => { if (b.gone || b.state !== 'rag') { clearInterval(f); return; } fx.smoke(b.center, 2, .5, '#e8dcc8', .4); }, 60); G.event('cheer', q0, 24); yield 3.4;
  say('b10', { pr: 6 }); G.ui.obj('Confidently Wrong', 'Go and explain it to him, slowly'); yield () => { mark(b.pos, { r: .8, h: 4 }); return dist2(b.pos, p.pos) < 2.2 && !b.down && !p.down; }; mark(null); p.play('explain', 3); p.lookAt = b.headPos; const d = say('mv2', { who: p, pr: 7 }); b.idle = 'clap'; yield d + .3; p.lookAt = null; earn(9000, 'Won an argument. On the internet of life', p.pos, true); G.challenge?.('job', 1); b.brain.keep = false; b.brain.set('walk', 9); b.brain.start(); b.sizeT = .55; yield 1.2;
}

// ---------- things worth trying ----------
export const DARES = [
  ['cool', 3, 'Walk away from 3 explosions without looking'], ['float', 12, 'Inflate 12 things in total'], ['fling', 30, 'Fling somebody 30 metres', 1], ['bowl', 5, 'Knock over 5 people using other people'], ['five', 1, 'Relocate 5 people with one explosion'], ['jump', 18, 'Stay airborne for 18 metres in a vehicle', 1], ['cow', 1, 'Give a cow the gift of flight'], ['goal', 1, 'Score on the school football ground'], ['hoop', 1, 'Sink a basket on the school court'], ['bell', 1, 'Ring the school bell'], ['bounce', 8, 'Bounce 5 times in a row on a trampoline', 1], ['lecture', 10, 'Explain economics to 10 people'], ['rage', 1, 'Lose your patience'], ['job', 7, 'Finish all seven jobs'], ['six', 3, 'Hit three sixes'], ['dodge', 5, 'Dodge at the last moment, 5 times'], ['combo', 12, 'Land 12 hits in a row', 1], ['dance', 8, 'Make 8 people dance at once', 1], ['fare', 6, 'Drive 6 passengers'], ['chai', 1, 'Settle a police matter over chai'], ['ghost', 1, 'Survive results day without being seen'],
];
const got = {}; export const dareState = got;
G.challenge = (id, n = 1) => { const d = DARES.find(q => q[0] === id); if (!d || (got[id] ?? 0) >= d[1]) return; got[id] = d[3] ? Math.max(got[id] ?? 0, n) : (got[id] ?? 0) + n; if (got[id] >= d[1]) { G.later(1.2, () => { G.ui.banner('DARE COMPLETE', d[2], 2.6); G.sfx('ok', null, 1); earn(1000, 'Dare', G.player.pos, true); }); G.save?.(); } };
export const progress = () => ({ done: [...DONE], got });
