// A person: capsule while upright, eleven-body ragdoll when the day goes wrong.
import { THREE, G, V, clamp, lerp, damp, smooth, wrap, dampAngle, rand, pick, CG, L } from './core.js';
import { buildHuman, B } from './human.js';
import { dress, outfit } from './garb.js';
import { KEYS, zero, acts } from './anim.js';
import { CL, CI, mix, done, newPose } from './clips.js';

const FACE = { // jaw, lid, brow height, brow tilt, lip corner
  ok: [0, 0, 0, 0, 0], bored: [0, .3, -.001, 0, -.001], happy: [.05, .08, .002, 0, .006], angry: [.03, .12, -.004, .22, -.003], shout: [.3, 0, -.003, .22, .002], scared: [.22, -.18, .006, -.25, -.002], shock: [.36, -.22, .008, -.1, -.002], dizzy: [.16, .45, .003, -.2, -.002], smug: [0, .22, .003, 0, .006], out: [.14, 1, 0, 0, 0],
};
const RAG = [ // bone, mass, shape, radius, half length or offset, parent index, revolute limits about X
  [B.hips, 12, 'ball', .145, -.02, -1], [B.chest, 16, 'ball', .165, .14, 0, [-.35, .8]], [B.head, 5, 'ball', .108, .085, 1, [-.55, .6]],
  [B.armL, 2.3, 'cap', .05, .13, 1], [B.foreL, 1.8, 'cap', .042, .16, 3, [-2.3, 0]], [B.armR, 2.3, 'cap', .05, .13, 1], [B.foreR, 1.8, 'cap', .042, .16, 5, [-2.3, 0]],
  [B.thighL, 7, 'cap', .075, .20, 0], [B.shinL, 4, 'cap', .055, .22, 7, [0, 2.3]], [B.thighR, 7, 'cap', .075, .20, 0], [B.shinR, 4, 'cap', .055, .22, 9, [0, 2.3]],
];
const RAGB = new Set(RAG.map(r => r[0]));
// strikes: clip, part of it to play, moment of impact, speed, which limb lands, ideal distance
export const MOVES = [
  { c: 'jabL', from: .36, hit: .62, to: .9, sp: 1.75, limb: 'L', d: .82 }, { c: 'jabR', from: .44, hit: .67, to: .95, sp: 1.7, limb: 'R', d: .85 }, { c: 'punch', from: .27, hit: .425, to: .76, sp: 1.95, limb: 'R', d: 1.0 },
  { c: 'spinkick', from: .26, hit: .46, to: .92, sp: 1.35, d: .98 }, { c: 'kick', from: .29, hit: .455, to: .7, sp: 1.6, d: 1.05 },
];
const FULL = new Set(['cower', 'sit', 'drive', 'throw', 'bat', 'swing', 'drum']), LEG = .897, DANCE = ['danceB', 'danceA', null, 'danceB', null];
const _m = new THREE.Matrix4(), _p = V(), _q = new THREE.Quaternion(), _s = V(), _p2 = V(), _q2 = new THREE.Quaternion(), _s2 = V(), _v = V(), _e = new THREE.Euler();
let nextId = 1;
// quaternion helpers that skip three's change callbacks
function nl(q, a, o, w) { const x = a[o], y = a[o + 1], z = a[o + 2], e = a[o + 3], g = 1 - w, k = q._x * x + q._y * y + q._z * z + q._w * e < 0 ? -w : w; const X = q._x * g + x * k, Y = q._y * g + y * k, Z = q._z * g + z * k, E = q._w * g + e * k, l = 1 / Math.sqrt(X * X + Y * Y + Z * Z + E * E); q._x = X * l; q._y = Y * l; q._z = Z * l; q._w = E * l; }
function add(b, x, y, z) { const q = b.quaternion; _q.setFromEuler(_e.set(x, y, z, 'YXZ')); _q2.set(q._x, q._y, q._z, q._w); _q.multiply(_q2); q._x = _q._x; q._y = _q._y; q._z = _q._z; q._w = _q._w; }

export class Person {
  constructor(model, pos, o = {}) {
    Object.assign(this, { id: nextId++, model, name: o.name ?? '', cast: o.cast ?? null, kind: o.kind ?? 'ped', style: o.style ?? {}, state: 'stand', yaw: o.yaw ?? 0, size: 1, sizeT: 1, hp: 100,
      move: V(), grounded: true, phase: rand(1), stateT: 0, vel: V(), pos: V().copy(pos), face: o.face ?? 'ok', baseFace: o.face ?? 'ok', faceT: 0, talkT: 0, lookAt: null, act: null, actT: 0, idle: o.idle ?? null, hit: 0, hitK: 0,
      held: null, heldBy: null, vehicle: null, puff: 0, puffT: 0, hard: 13, air: 0, stun: 0, frozen: 0, invuln: 0, flung: null, float: 0, blend: 0, far: 0, tickN: 0, L: newPose(), C: newPose(), wS: 0, wA: 0, wL: 0, cw: 0, raw: 0, up: 0, clip: null, hold: 0, imp: [0, 0, 0, 0], look: [0, 0], fear: 0, seed: Math.random() });
    const gb = o.garb === null ? null : outfit(model, o.garb); this.b = buildHuman(G.models[model], { cloth: o.cloth ?? (gb ? '#ffffff' : undefined), low: o.low }); this.mesh = this.b.mesh; this.root = this.b.root; this.tall = this.b.height;
    G.scene.add(this.mesh); if (gb) dress(this, gb);
    const b = this.b.bones, r = i => b[i].userData.rest; this.leg = { hip: r(B.thighL).y, th: -r(B.shinL).y, sh: -r(B.footL).y, an: 0 };
    this.leg.an = r(B.hips).y + this.leg.hip - this.leg.th - this.leg.sh;           // ankle height when standing straight
    this.sole = this.leg.an > 0 ? this.leg.an : .08; this.P = zero(); this.T = zero(); this.fc = [0, 0, 0, 0, 0]; this.blink = rand(1, 4); this.lean = V(); this.pv = V(); this.eye = [0, 0];
    const d = G.R.RigidBodyDesc.dynamic().setTranslation(pos.x, pos.y + .9, pos.z).lockRotations().setLinearDamping(0).setCanSleep(false);
    this.body = G.world.createRigidBody(d); this.body.userData = { person: this }; this.col = G.world.createCollider(this.capDesc(), this.body);
    this.rag = null; this.root.position.copy(pos); mix(this.L, CL.idle, this.seed, 1); done(this.L); this.solve(.016);
  }
  get scale() { return this.size; }
  get half() { return .60 * this.size; }
  get rad() { return .29 * this.size; }
  capDesc() { return G.R.ColliderDesc.capsule(this.half, this.rad).setMass(72 * this.size * this.size).setFriction(0).setRestitution(0).setCollisionGroups(CG.char); }
  refit() { G.world.removeCollider(this.col, false); this.col = G.world.createCollider(this.capDesc(), this.body); }
  teleport(x, y, z, yaw) {
    if (this.rag) this.dropRag(); if (this.heldBy) this.release();
    this.state = 'stand'; this.body.setEnabled(true); this.body.setTranslation({ x, y: y + this.half + this.rad + .02, z }, true); this.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    this.pos.set(x, y, z); this.root.position.copy(this.pos); if (yaw !== undefined) this.yaw = yaw; this.blend = 0; this.fall = 0;
  }
  get center() { if (this.rag) { const t = this.rag.bodies[1].translation(); return V(t.x, t.y, t.z); } return V(this.pos.x, this.pos.y + 1.05 * this.size, this.pos.z); }
  get headPos() { return V().setFromMatrixPosition(this.b.bones[B.head].matrixWorld); }
  get fwd() { return V(Math.sin(this.yaw), 0, Math.cos(this.yaw)); }
  get down() { return this.state === 'rag' || this.state === 'getup'; }
  get free() { return this.state === 'stand' && !(this.frozen > 0) && !(this.float > 0); }
  setFace(f, t = 1.5) { this.face = f; this.faceT = t; }
  play(act, t = 1) { this.act = act; this.actT = this.actLen = t; }
  // play a recorded movement once (or looping until replaced)
  move1(name, o = {}) { const c = CL[name]; if (!c) return 0; this.clip = { c, u: o.from ?? 0, to: o.to ?? 1, sp: o.sp ?? 1, in: o.in ?? .09, out: o.out ?? .2, up: o.up ?? 0, loop: o.loop ?? c.loop, amp: o.amp ?? 1, raw: o.raw ?? 0, fist: o.fist ?? 0, w: this.clip ? .35 : 0, limb: o.limb, hit: o.hit }; return ((o.to ?? 1) - (o.from ?? 0)) * c.dur / (o.sp ?? 1); }
  // throw strike k; returns seconds until it lands
  punch(k, at) { const m = MOVES[k] ?? MOVES[0]; this.hit = 1; this.hitK = k; this.guard = 1.6; this.hitD = 1 / this.move1(m.c, { ...m, in: .06, out: .22, fist: 1.5 }); this.aim = at ?? null; return (m.hit - m.from) * CL[m.c].dur / m.sp; }
  // take a knock: dir is world space, high = head, low = body
  knock(dir, k = 1, high = 1) { const c = Math.cos(this.yaw), s = Math.sin(this.yaw), f = dir.x * s + dir.z * c, r = dir.x * c - dir.z * s; this.imp[2] += f * 9 * k; this.imp[3] += -r * 8 * k; this.move1(f < 0 ? (high ? 'hitB' : 'hitA') : 'hitA', { sp: 1.25, amp: 1.5, in: .04, out: .25 }); }

  // ---------- ragdoll ----------
  launch(v, o = {}) {
    if (this.invuln > 0 && !o.force) return false;
    if (this.state === 'drive' && this.vehicle) this.vehicle.eject(this);
    if (this.heldBy) this.release();
    if (this.held) G.drop?.(this);
    if (!this.rag) this.makeRag();
    const spin = o.spin ?? 4;
    this.rag.bodies.forEach((b, i) => { const k = i === 1 || i === 2 ? 1.05 : 1; b.setLinvel({ x: v.x * k + rand(-.4, .4), y: v.y * k, z: v.z * k + rand(-.4, .4) }, true); b.setAngvel({ x: rand(-spin, spin), y: rand(-spin, spin), z: rand(-spin, spin) }, true); });
    this.state = 'rag'; this.stateT = 0; this.ragMin = o.dur ?? 1.3; this.setFace('shock', 1.2); this.act = null; this.float = 0;
    this.flung = { from: this.center, by: o.by ?? null, best: 0, peak: 0, top: this.center.y }; this.lastHitBy = o.by ?? this.lastHitBy; return true;
  }
  makeRag() {
    const R = G.R, w = G.world, s = this.size, bones = this.b.bones; this.root.updateMatrixWorld(true);
    const at = RAG.map(r => { const v = V(); let i = r[0]; while (i >= 0) { v.add(bones[i].userData.rest); i = this.b.parent[i]; } return v; });
    const bodies = RAG.map(([bi, mass, shape, r, off]) => {
      bones[bi].matrixWorld.decompose(_p, _q, _s);
      const b = w.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(_p.x, _p.y, _p.z).setRotation(_q).setAngularDamping(1.8).setLinearDamping(.04).setCcdEnabled(bi === B.chest));
      const c = (shape === 'ball' ? R.ColliderDesc.ball(r * s).setTranslation(0, off * s, 0) : R.ColliderDesc.capsule(off * s * .72, r * s).setTranslation(0, -off * s, 0))
        .setMass(mass).setFriction(.75).setRestitution(.12).setCollisionGroups(((L.RAG << 16) | (L.STATIC | L.PROP | L.VEH)) >>> 0);
      w.createCollider(c, b); b.userData = { person: this, rag: true }; return b;
    });
    RAG.forEach(([, , , , , a, lim], c) => {
      if (a < 0) return; const A = _v.subVectors(at[c], at[a]).multiplyScalar(s), P = { x: A.x, y: A.y, z: A.z }, O = { x: 0, y: 0, z: 0 };
      const d = lim ? R.JointData.revolute(P, O, { x: 1, y: 0, z: 0 }) : R.JointData.spherical(P, O); if (lim) { d.limitsEnabled = true; d.limits = lim; }
      const j = w.createImpulseJoint(d, bodies[a], bodies[c], true); j.setContactsEnabled?.(false); if (lim) j.configureMotorVelocity?.(0, .6);
    });
    this.rag = { bodies }; this.body.setEnabled(false);
  }
  dropRag() { if (!this.rag) return; for (const b of this.rag.bodies) G.world.removeRigidBody(b); this.rag = null; this.body.setEnabled(true); }
  getUp() {
    if (!this.rag) return; this.asleep = 0;
    const h = this.rag.bodies[0].translation(), hd = this.rag.bodies[2].translation(), hit = G.ray(V(h.x, h.y + .6, h.z), V(0, -1, 0), 4, CG.rayGround), y = hit ? h.y + .6 - hit.t : Math.max(0, h.y - .5);
    this.snap = this.b.bones.map(b => b.matrixWorld.clone());
    const q = this.rag.bodies[1].rotation(), up = _v.set(0, 0, 1).applyQuaternion(_q.set(q.x, q.y, q.z, q.w)).y, n = up > 0 ? 'getB' : 'getF', from = up > 0 ? .36 : .2, sp = (this === G.player ? 2.3 : 1.75) + this.seed * .4;
    // line the recorded lying pose up with the way this body actually fell
    const cl = CL[n], i = Math.round(from * (cl.n - 1)), Q = cl.q, o = i * 60, ax = _p.set(0, .5, 0).applyQuaternion(_q.fromArray(Q, o)), a0 = Math.atan2(ax.x, ax.z), a1 = Math.atan2(hd.x - h.x, hd.z - h.z); this.yaw = wrap(a1 - a0);
    const k = LEG * this.size, cx = cl.h[i * 3] * k, cz = cl.h[i * 3 + 2] * k, c = Math.cos(this.yaw), s = Math.sin(this.yaw); let x = h.x - (cx * c + cz * s), z = h.z - (cz * c - cx * s); { const dx = x - h.x, dz = z - h.z, d = Math.hypot(dx, dz); if (d > .05 && G.ray(V(h.x, y + .5, h.z), V(dx / d, 0, dz / d), d + .3, CG.rayStatic)) { x = h.x; z = h.z; } }
    this.dropRag(); this.pos.set(x, y, z); this.body.setTranslation({ x, y: y + this.half + this.rad + .03, z }, true); this.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    this.vel.set(0, 0, 0); this.state = 'getup'; this.stateT = 0; this.blend = 1; this.clip = null; this.riseT = this.move1(n, { from, to: .97, sp, raw: 1, in: .001, out: .25 }); this.cw = 1; this.setFace(pick(['dizzy', 'angry', 'dizzy']), 1.8); this.landed?.();
  }
  release() { const h = this.heldBy; if (!h) return; h.held = null; this.heldBy = null; this.state = 'stand'; this.body.setEnabled(true); }

  // ---------- per physics tick ----------
  tick(dt) {
    this.stateT += dt; if (this.invuln > 0) this.invuln -= dt; if (this.frozen > 0) this.frozen -= dt;
    if (Math.abs(this.sizeT - this.size) > .01) { const old = this.size; this.size = damp(this.size, this.sizeT, 5, dt); if (Math.abs(this.sizeT - this.size) < .02) this.size = this.sizeT; if (!this.rag && this.body.isEnabled()) { const t = this.body.translation(); this.refit(); this.body.setTranslation({ x: t.x, y: t.y + (this.size - old) * .9 + .01, z: t.z }, true); } }
    if (this.state === 'rag') {
      const b = this.rag.bodies[1], v = b.linvel(), t = b.translation(), pv = this.vel.length(); this.vel.set(v.x, v.y, v.z);
      if (pv - this.vel.length() > 5.5 && this.stateT > .08) G.onSplat?.(this, pv);
      if (this.flung) { const d = Math.hypot(t.x - this.flung.from.x, t.z - this.flung.from.z); this.flung.best = Math.max(this.flung.best, d); this.flung.peak = Math.max(this.flung.peak, t.y - this.flung.from.y); }
      this.pos.set(t.x, Math.max(0, t.y - .9), t.z);
      if (t.y < -8 || (G.inBounds && !G.inBounds(t.x, t.z, -4))) { this.dropRag(); this.teleport(clamp(t.x, -110, 110), 1, clamp(t.z, -118, 110)); return; }
      if (!this.dead && ((this.stateT > this.ragMin && this.vel.length() < .9) || this.stateT > 7)) this.getUp();
      return;
    }
    if (this.state === 'getup' && this.stateT > this.riseT) { this.state = 'stand'; this.blend = 0; }
    if (this.state === 'held' || this.state === 'drive' || this.state === 'seat') return;
    const t = this.body.translation(), lv = this.body.linvel(), hh = this.half + this.rad;
    if (this.float > 0) { this.float -= dt; const wob = Math.sin(G.time * 1.7 + this.id) * .5; this.body.setLinvel({ x: damp(lv.x, wob, 2, dt), y: damp(lv.y, (this.floatH ?? 5) - t.y > 0 ? 2.6 : 0, 3, dt), z: damp(lv.z, Math.cos(G.time * 1.3 + this.id) * .5, 2, dt) }, true); this.grounded = false; this.air = 1; this.vel.set(lv.x, lv.y, lv.z); this.pos.set(t.x, t.y - hh, t.z); if (this.float <= 0) this.onDrop?.(); return; }
    const hit = G.world.castRay(new G.R.Ray(t, { x: 0, y: -1, z: 0 }), hh + .16, true, undefined, CG.rayGround, undefined, this.body);
    const was = this.grounded; this.grounded = !!hit && lv.y < 3; this.air = this.grounded ? 0 : this.air + dt;
    if (!this.grounded) this.fall = Math.min(this.fall ?? 0, lv.y);
    else if (!was) { const f = this.fall ?? 0; this.fall = 0; if (this.slam) { this.slam = false; this.squash = 1; this.onSlam?.(-f); } else if (f < -this.hard) { this.launch(V(lv.x * .7, Math.min(4, -f * .15), lv.z * .7), { dur: 1.0 }); G.onSplat?.(this, -f); return; } if (f < -4) { this.squash = 1; G.sfx?.('step', this.pos, .8); } }
    const can = this.state === 'stand' && !(this.frozen > 0) && !this.stun, k = this.grounded ? 11 : 2.4, f = can ? 1 : 0;
    const vx = damp(lv.x, this.move.x * f, k, dt), vz = damp(lv.z, this.move.z * f, k, dt); let vy = lv.y;
    if (this.wantJump && can && (this.grounded || this.air < .1)) { vy = this.jumpV ?? 6.4; this.grounded = false; this.air = 1; this.fall = 0; }
    this.wantJump = false; if (this.stun > 0) this.stun = Math.max(0, this.stun - dt);
    this.body.setLinvel({ x: vx, y: vy, z: vz }, true); this.vel.set(vx, vy, vz); this.pos.set(t.x, t.y - hh, t.z);
    if (t.y < -10) this.teleport(this.pos.x, 2, this.pos.z);
  }

  // ---------- per rendered frame ----------
  update(dt) {
    if (this.hold > 0) { this.hold -= dt; dt = .0001; } // frozen for a blink at the moment of impact
    this.puff = damp(this.puff, this.puffT, this.puffT > this.puff ? 5 : 9, dt); const T = this.T, P = this.P, L = this.L, st = this.state; for (const k of KEYS) T[k] = 0;
    const vx = this.vel.x, vz = this.vel.z, sp = Math.hypot(vx, vz), t = G.time + this.id * 1.7, k = LEG * this.size; let rate = 14, wS = 0, wA = 0, wL = 0; this.lock = true;
    const strafe = this.faceYaw != null && st === 'stand' || this.lockYaw;
    if (st === 'stand' && sp > .35 && !(this.frozen > 0) && !strafe && this.grounded) { const y = Math.atan2(vx, vz), d = wrap(y - this.yaw); this.turn = damp(this.turn ?? 0, clamp(d * 2, -1, 1), 6, dt); this.yaw = dampAngle(this.yaw, y, lerp(8, 12, smooth(1, 5, sp)), dt); } else this.turn = damp(this.turn ?? 0, 0, 6, dt);
    if (this.faceYaw != null && st === 'stand') this.yaw = dampAngle(this.yaw, this.faceYaw, 12, dt);
    const inAir = !this.grounded && this.air > .12, br = Math.sin(t * 1.9), c = Math.cos(this.yaw), s = Math.sin(this.yaw);
    T.aLz = T.aRz = .11; T.eL = T.eR = -.24; T.gL = T.gR = .75 + .5 * Math.max(smooth(2.2, 4.5, sp), this.gd ?? 0); T.lLz = T.lRz = .05; T.lLy = .1; T.lRy = -.1; T.lift = 0;
    // ----- the ground layer: idle, walk, run in any direction
    if (inAir) {
      const u = lerp(.40, .62, clamp((7 - this.vel.y) / 15, 0, 1)), r = smooth(2, 6, sp); mix(L, CL.jump, u, 1 - r); mix(L, CL.run, (this.lead ? .5 : 0) + CL.run.ph + .02, r, 1.15); this.lock = false;
      if (this.air > 1) { wS = wA = wL = 1; T.aLx = Math.sin(t * 17) * 1.5; T.aRx = Math.cos(t * 17) * 1.5; T.aLz = T.aRz = 1.1; T.eL = T.eR = -.7; T.lLx = Math.sin(t * 13) * .7 - .3; T.lRx = -T.lLx - .5; T.kL = T.kR = .9; T.cx = .1; if (this.faceT <= 0) this.setFace('scared', .2); }
    } else {
      const v = sp / k, wI = 1 - smooth(.25, .95, sp), r = smooth(1.9, 3.4, sp), f = sp > .01 ? (vx * s + vz * c) / sp : 1, sd = sp > .01 ? (vx * c - vz * s) / sp : 0, W = 1 - wI, id = this.seed > .5 ? CL.idle : CL.idle2;
      this.gd = damp(this.gd ?? 0, this.guard > 0 ? 1 : 0, this.guard > 0 ? 14 : 5, dt); if (this.guard > 0) this.guard -= dt; if (wI > 0) { mix(L, id, t * .42, wI * (1 - this.gd)); mix(L, CL.jabL, .985 + .012 * Math.sin(t * 5), wI * this.gd); }
      if (W > 0) {
        const wk = CL.walk, rn = CL.run, sw = wk.stride * Math.pow(Math.max(v, .3) / wk.sp, .42), sr = rn.stride * Math.pow(Math.max(v, .5) / rn.sp, .34), pp = this.phase; this.phase += dt * v / lerp(sw, sr, r); this.lead = this.phase % 1 > .5;
        if (Math.floor(pp * 2) !== Math.floor(this.phase * 2) && this.far < 30) G.sfx?.('step', this.pos, clamp(sp / 9, .1, .5) * (this === G.player ? 1 : .35));
        if (!strafe || f > .8) { const n = this.seed; if (r < 1) { mix(L, wk, this.phase + wk.ph, W * (1 - r) * (.35 + .65 * n), clamp(sw / wk.stride, .7, 1.35)); mix(L, CL.qwalk, this.phase + CL.qwalk.ph, W * (1 - r) * (.65 - .65 * n), clamp(sw / CL.qwalk.stride, .6, 1.2)); } const z = .4 + .6 * smooth(4.6, 7, sp); mix(L, rn, this.phase + rn.ph, W * r * z, clamp(sr / rn.stride, .75, 1.3)); mix(L, CL.qrun, this.phase + CL.qrun.ph, W * r * (1 - z), 1.15); }
        else { const fw = Math.max(0, f), bk = Math.max(0, -f), sl = Math.max(0, sd), rr = Math.max(0, -sd), tt = fw + bk + sl + rr, a = clamp(v / 3.4, .35, 1); mix(L, CL.qrun, this.phase + CL.qrun.ph, W * fw / tt, a); mix(L, CL.back, this.phase + CL.back.ph, W * bk / tt, a); mix(L, CL.left, this.phase + CL.left.ph, W * sl / tt, a); mix(L, CL.right, this.phase + CL.right.ph, W * rr / tt, a); }
      } else this.phase += 0;
    }
    if (L.w > 0) done(L);
    // ----- the acting layer
    if (st === 'drive') { acts(T, !this.vehicle?.t.two ? 'drive' : this.vehicle.driver === this ? 'ride' : 'pillion', t, 0, this.vehicle); this.lock = false; wS = wA = wL = 1; rate = 20; }
    else if (st === 'seat') { acts(T, 'sit', t, 0); T.hy = 0; this.lock = false; wS = wA = wL = 1; T.ny = Math.sin(t * .37) * .3; }
    else if (st === 'held' || this.float > 0) { this.lock = false; const q = this.float > 0 ? .55 : 1; T.aLx = Math.sin(t * 7 * q) * 1.1; T.aRx = Math.cos(t * 8 * q) * 1.1; T.aLz = T.aRz = 1.25; T.eL = T.eR = -.6; T.lLx = Math.sin(t * 6 * q) * .8 - .3; T.lRx = Math.cos(t * 6.4 * q) * .8 - .3; T.kL = T.kR = .7; T.cx = Math.sin(t * 2) * .2; wS = wA = wL = 1; rate = 8; if (this.faceT <= 0) this.setFace('scared', .3); }
    else {
      const act = this.act ?? (this.held ? 'lift' : this.idle && sp < .3 && !inAir && st === 'stand' ? this.idle : null);
      if (this.style.pockets && !act && sp < 2.4 && !inAir && !(this.gd > .1)) { acts(T, 'pockets', t, 0); wA = .9; }
      if (act === 'dance' && DANCE[this.id % 5]) { const n = DANCE[this.id % 5]; if (!this.clip) this.move1(n, { loop: 1, sp: .9 + this.seed * .25, in: .3, from: this.seed }); this.dancing = 1; }
      else if (act) { acts(T, act, t, this.act ? 1 - this.actT / this.actLen : 0, this.vehicle); const F = FULL.has(act) || act === 'dance' || act === 'lean'; wA = 1; wS = F || act === 'lift' || act === 'burst' || act === 'handsup' ? 1 : .55; wL = F ? 1 : 0; if (act === 'sit') this.lock = false; }
      if (this.dancing && act !== 'dance') { this.dancing = 0; this.clip = null; }
      if (this.act) { this.actT -= dt; if (this.actT <= 0) this.act = null; }
    }
    this.wS = damp(this.wS, wS, 11, dt); this.wA = damp(this.wA, wA, 11, dt); this.wL = damp(this.wL, wL, 11, dt);
    // ----- one-off clips: strikes, hits, rolls, getting up
    const cl = this.clip; let cw = 0; if (this.hit > 0) this.hit -= dt * (this.hitD ?? 2);
    if (cl) { cl.u += dt * cl.sp / cl.c.dur; if (cl.loop) cw = 1; else { const left = (cl.to - cl.u) * cl.c.dur / cl.sp; cw = clamp(left / cl.out, 0, 1); if (cl.u >= cl.to) this.clip = null; } cl.w = Math.min(cw, cl.w + dt / cl.in); cw = cl.w * cl.w * (3 - 2 * cl.w); mix(this.C, cl.c, cl.u, 1, cl.amp); done(this.C); this.cUp = cl.up; if (cl.fist) T.gL = T.gR = cl.fist; }
    this.cw = cl ? cw : 0; this.raw = cl?.raw ? cw : 0;
    // ----- things added on top: looking around, knocks, landing
    let ly = 0, lx = 0; if (this.lookAt && st !== 'rag') { _v.copy(this.lookAt).sub(this.headPos); const y = wrap(Math.atan2(_v.x, _v.z) - this.yaw), x = -Math.atan2(_v.y, Math.hypot(_v.x, _v.z)); if (Math.abs(y) < 1.9) { ly = clamp(y, -1.15, 1.15); lx = clamp(x, -.6, .6); } } else if (st === 'stand' && sp < 3) { ly = Math.sin(t * .37) * .34 * smooth(-.2, .5, Math.sin(t * .21 + 2)); lx = br * .01; }
    const q = 1 - .8 * this.cw; this.look[0] = damp(this.look[0], ly * q, 7, dt); this.look[1] = damp(this.look[1], lx * q, 7, dt);
    const I = this.imp, h = Math.min(dt, .033); for (const i of [0, 1]) { I[i + 2] += (-I[i] * 190 - I[i + 2] * 15) * h; I[i] = clamp(I[i] + I[i + 2] * h, -.9, .9); }
    if (this.squash > 0) this.squash = Math.max(0, this.squash - dt * 3.2);
    for (const k of KEYS) P[k] = damp(P[k], T[k], rate, dt);
    this.solve(dt); if (this.far < 28) this.faceUpdate(dt);
  }
  solve(dt) {
    const b = this.b.bones, P = this.P, s = this.size, r = this.root, st = this.state, rot = (i, x, y, z, o = 'XYZ') => b[i].rotation.set(x, y, z, o);
    rot(B.handL, P.wLx, 0, -.04); rot(B.handR, P.wRx, 0, .04);
    rot(B.fingL, 0, 0, -P.gL * .75); rot(B.fing2_L, 0, 0, -P.gL * 1.15); rot(B.thumbL, -P.gL * .2, 0, -P.gL * .3); rot(B.fingR, 0, 0, P.gR * .75); rot(B.fing2_R, 0, 0, P.gR * 1.15); rot(B.thumbR, -P.gR * .2, 0, P.gR * .3);
    if (st !== 'rag') {
      r.scale.setScalar(s); const seat = st === 'held' || st === 'drive' || st === 'seat';
      if (seat) { r.position.copy(this.rootPos ?? this.pos); r.quaternion.copy(this.rootQuat ?? _q.identity()); }
      else { r.position.set(this.pos.x, this.sy === undefined || Math.abs(this.sy - this.pos.y) > .5 || !this.grounded ? (this.sy = this.pos.y) : (this.sy = damp(this.sy, this.pos.y, 18, dt)), this.pos.z); const j = 1 - this.cw; this.lean.x = damp(this.lean.x, clamp((this.vel.x - this.pv.x) * .05 * j, -.26, .26), 7, dt); this.lean.z = damp(this.lean.z, clamp((this.vel.z - this.pv.z) * .05 * j, -.26, .26), 7, dt); this.pv.lerp(this.vel, 1 - Math.exp(-dt * 10)); r.quaternion.setFromEuler(_e.set(this.lean.z, 0, -this.lean.x, 'YXZ')).multiply(_q.setFromAxisAngle(_v.set(0, 1, 0), this.yaw)); }
      // acting pose from angles
      rot(0, P.hx, P.hyaw, P.hz); rot(B.spine, P.sx, P.sy, P.sz); rot(B.chest, P.cx, P.cy, P.cz); rot(B.neck, P.nx * .45, P.ny * .4, P.nz * .4); rot(B.head, P.nx * .55, P.ny * .6, P.nz * .6);
      rot(B.armL, P.aLx, P.aLy, P.aLz + .13, 'ZXY'); rot(B.foreL, P.eL, P.fLy, 0, 'YXZ'); rot(B.armR, P.aRx, -P.aRy, -P.aRz - .13, 'ZXY'); rot(B.foreR, P.eR, -P.fRy, 0, 'YXZ');
      rot(B.thighL, P.lLx - P.hx * .5, P.lLy, P.lLz - P.hz, 'ZXY'); rot(B.shinL, P.kL, 0, 0); rot(B.thighR, P.lRx - P.hx * .5, P.lRy, -P.lRz - P.hz, 'ZXY'); rot(B.shinR, P.kR, 0, 0); rot(B.footL, P.ftL, 0, -P.lLz * .8); rot(B.footR, P.ftR, 0, P.lRz * .8); rot(B.toeL, P.toL, 0, 0); rot(B.toeR, P.toR, 0, 0);
      // recorded movement underneath it, one-off clips over it
      const L = this.L.q, C = this.C.q, cw = this.cw, W = [this.wL, this.wS, this.wS, this.wS, this.wS, this.wA, this.wA, this.wA, this.wA];
      if (!seat) for (let j = 0; j < 15; j++) { const q = b[CI[j]].quaternion, w = W[j] ?? this.wL, cj = j === 0 || j > 8 ? (this.cUp ? 0 : cw) : cw; if (w < .999) nl(q, L, j * 4, 1 - w); if (cj > .001) nl(q, C, j * 4, cj); }
      const I = this.imp, lk = this.look, sq = this.squash > 0 ? Math.sin(this.squash * Math.PI) * .75 : 0;
      if (Math.abs(I[0]) + Math.abs(I[1]) > .002) { add(b[B.spine], I[0] * .45, 0, I[1] * .4); add(b[B.chest], I[0] * .55, 0, I[1] * .5); add(b[B.head], I[0] * .5, 0, I[1] * .6); }
      if (Math.abs(lk[0]) + Math.abs(lk[1]) > .002) { add(b[B.chest], 0, lk[0] * .18, 0); add(b[B.neck], lk[1] * .4, lk[0] * .36, 0); add(b[B.head], lk[1] * .6, lk[0] * .46, 0); }
      if (this.turn && this.vel.lengthSq() > 4) { add(b[B.spine], 0, this.turn * .12, this.turn * .05); }
      if (sq > .001) { for (const c of ['L', 'R']) { add(b[B['thigh' + c]], -sq * .85, 0, 0); add(b[B['shin' + c]], sq * 1.6, 0, 0); add(b[B['foot' + c]], -sq * .75, 0, 0); } add(b[B.spine], sq * .4, 0, 0); }
      // shoulders ride up with the arms
      for (const [c, g] of [['L', 1], ['R', -1]]) { const q = b[B['arm' + c]].quaternion, up = 2 * (q.x * q.x + q.z * q.z); rot(B['clav' + c], 0, 0, g * (-.13 + (c === 'L' ? P.cl : P.cr) + Math.max(0, up - .35) * .22)); }
      const k = LEG, pw = this.cw, Lp = this.L, Cp = this.C, hx = seat ? 0 : lerp(Lp.x * (1 - this.wL), Cp.x, pw) * k, hz = seat ? 0 : lerp(Lp.z * (1 - this.wL), Cp.z, pw) * k; b[0].position.set(hx, b[B.hips].userData.rest.y + P.hy, hz); r.updateMatrixWorld(true);
      if (this.lock || this.raw > 0) { // stand on the floor: whichever part of whichever shoe is lowest
        let lo = 9; for (const f of [B.footL, B.footR]) { const e = b[f].matrixWorld.elements; for (const z of [-.06, .15]) lo = Math.min(lo, e[13] - e[5] * this.sole + e[9] * z); }
        const up = lerp(Lp.up * (1 - this.wL) + P.lift, Cp.up, pw) * s; let dy = r.position.y + up - lo; if (this.raw > 0) { const want = Cp.y * k * .93 * s + r.position.y - b[0].matrixWorld.elements[13]; dy = lerp(dy, Math.max(want, r.position.y - lo), this.raw); }
        this.dy = dy; for (let i = 0; i < b.length; i++) b[i].matrixWorld.elements[13] += dy;
      }
      if (this.aim && this.clip?.hit && this.clip.limb) this.reach();
      if (this.blend > 0 && this.snap) { // peel yourself off the floor
        this.blend = Math.max(0, this.blend - dt * 2.4); const k = smooth(0, 1, 1 - this.blend);
        for (let i = 0; i < b.length; i++) { this.snap[i].decompose(_p, _q, _s); b[i].matrixWorld.decompose(_p2, _q2, _s2); b[i].matrixWorld.compose(_p.lerp(_p2, k), _q.slerp(_q2, k), _s2); }
      }
    } else {
      rot(B.spine, 0, 0, 0); rot(B.neck, 0, 0, 0); rot(B.clavL, 0, 0, -.13); rot(B.clavR, 0, 0, .13); rot(B.footL, 0, 0, 0); rot(B.footR, 0, 0, 0);
      for (let i = 0; i < 11; i++) { const rb = this.rag.bodies[i], t = rb.translation(), q = rb.rotation(); b[RAG[i][0]].matrixWorld.compose(_p.set(t.x, t.y, t.z), _q.set(q.x, q.y, q.z, q.w), _s.setScalar(s)); }
      const par = this.b.parent; for (let i = 0; i < b.length; i++) if (!RAGB.has(i)) { b[i].updateMatrix(); b[i].matrixWorld.multiplyMatrices(b[par[i]].matrixWorld, b[i].matrix); }
    }
    if (this.puff > .01) this.swell();
    const bs = this.mesh.boundingSphere; bs.center.setFromMatrixPosition(b[B.chest].matrixWorld); bs.radius = 1.5 * s;
  }
  // bend the punching arm so the fist actually arrives where it is aimed
  reach() {
    const cl = this.clip, w = smooth(cl.hit - .14, cl.hit - .01, cl.u) * (1 - smooth(cl.hit + .05, cl.hit + .2, cl.u)); if (w < .01) return; const b = this.b.bones, c = cl.limb, A = b[B['arm' + c]], F = b[B['fore' + c]], H = b[B['hand' + c]], s = this.size, a = _v.setFromMatrixPosition(A.matrixWorld).clone(), to = _p.copy(this.aim()).sub(a), l1 = .259 * s, l2 = .335 * s, d = clamp(to.length(), .2 * s, (l1 + l2) * .995); if (to.length() > 1.25 * s) return; to.normalize();
    const e = Math.acos(clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1)), out = _p2.set(Math.cos(this.yaw) * (c === 'L' ? 1 : -1), -.7, -Math.sin(this.yaw) * (c === 'L' ? 1 : -1)); out.addScaledVector(to, -out.dot(to)).normalize(); const el = a.clone().addScaledVector(to, Math.cos(e) * l1).addScaledVector(out, Math.sin(e) * l1), tip = a.clone().addScaledVector(to, d);
    const set = (bone, from, dir, hinge) => { const y = dir.clone().negate(), x = hinge.clone(), z = x.clone().cross(y); _m.makeBasis(x, y, z); bone.matrixWorld.decompose(_s2, _q, _s); _q.slerp(_q2.setFromRotationMatrix(_m), w); bone.matrixWorld.compose(from, _q, _s); }; const u = el.clone().sub(a).normalize(), v = tip.clone().sub(el).normalize(), hg = u.clone().cross(v).negate(); if (hg.lengthSq() < 1e-4) hg.copy(u).cross(out); hg.normalize();
    set(A, a, u, hg); const p1 = V(0, -.259, 0).applyMatrix4(A.matrixWorld); set(F, p1, v, hg); const par = this.b.parent; for (let i = B['hand' + c]; i <= B['thumb' + c]; i++) { b[i].updateMatrix(); b[i].matrixWorld.multiplyMatrices(b[par[i]].matrixWorld, b[i].matrix); }
  }
  swell() { // blow the body up like a balloon: fatten each bone on its own, push the limbs out of the way
    const b = this.b.bones, k = this.puff, s = this.size, ax = _v.setFromMatrixColumn(b[B.chest].matrixWorld, 0).normalize().clone(), S = (i, x, y, z) => b[i].matrixWorld.scale(_p2.set(1 + x * k, 1 + y * k, 1 + z * k)), mv = (l, d) => { for (const i of l) { const e = b[i].matrixWorld.elements; e[12] += ax.x * d * k * s; e[13] += ax.y * d * k * s; e[14] += ax.z * d * k * s; } };
    for (const i of [B.hips, B.spine, B.chest]) S(i, .72, .08, 1.0); S(B.neck, .5, 0, .5); S(B.head, .16, .10, .16); for (const c of ['L', 'R']) { S(B['arm' + c], .75, 0, .75); S(B['fore' + c], .6, 0, .6); S(B['thigh' + c], .6, 0, .6); S(B['shin' + c], .45, 0, .45); }
    mv([B.armL, B.foreL, B.handL, B.fingL, B.fing2_L, B.thumbL], .13); mv([B.armR, B.foreR, B.handR, B.fingR, B.fing2_R, B.thumbR], -.13); mv([B.thighL, B.shinL, B.footL, B.toeL], .06); mv([B.thighR, B.shinR, B.footR, B.toeR], -.06);
  }
  sit(x, y, z, yaw) { this.body.setEnabled(false); this.state = 'seat'; this.yaw = yaw; this.pos.set(x, y, z); (this.rootPos ??= V()).set(x, y - this.b.bones[0].userData.rest.y * this.size + .09, z); (this.rootQuat ??= new THREE.Quaternion()).setFromAxisAngle(_v.set(0, 1, 0), yaw); }
  stand() { if (this.state !== 'seat') return; const f = this.fwd; this.teleport(this.pos.x + f.x * .75, Math.max(.16, this.pos.y - .6), this.pos.z + f.z * .75); }
  lod() { const s = this.b.src, far = this.far > (G.lodD ?? 13); if (far === this.isLow || !s.g.userData.low) return; this.isLow = far; if (far && !s.lowG) { s.lowG = s.g.clone(); s.lowG.setIndex(s.g.userData.low); } this.mesh.geometry = far ? s.lowG : s.g; if (this.garb) this.garb.geometry = this.garb.lods[far ? 1 : 0]; }
  faceUpdate(dt) {
    const b = this.b.bones; if (this.faceT > 0) { this.faceT -= dt; if (this.faceT <= 0) this.face = this.baseFace; }
    if (this.state === 'rag' && this.stateT > 1.2) this.face = this.dead || this.asleep ? 'out' : 'dizzy';
    const f = FACE[this.face] ?? FACE.ok, c = this.fc; for (let i = 0; i < 5; i++) c[i] = damp(c[i], f[i], 12, dt);
    this.blink -= dt; let lid = c[1]; if (this.blink < .12) { lid = 1; if (this.blink < 0) this.blink = rand(1.5, 5); }
    let jaw = c[0]; if (this.talkT > 0) { this.talkT -= dt; jaw = .03 + Math.abs(Math.sin(G.time * 15 + this.id) * Math.sin(G.time * 9.3)) * .2; }
    const br = (i, sg) => { b[i].position.copy(b[i].userData.rest); b[i].position.y += c[2]; b[i].rotation.z = sg * c[3]; }; br(B.browL, 1); br(B.browR, -1);
    b[B.jaw].rotation.x = jaw; b[B.lidL].rotation.x = b[B.lidR].rotation.x = lid * .55;
    for (const i of [B.lipL, B.lipR]) { b[i].position.copy(b[i].userData.rest); b[i].position.y += c[4] - jaw * .012; }
    let ex = Math.sin(G.time * .7 + this.id) * .1, ey = 0; if (this.lookAt) ex = 0;
    this.eye[0] = damp(this.eye[0], ex, 10, dt); for (const i of [B.eyeL, B.eyeR]) b[i].rotation.set(ey, this.eye[0], 0);
    if (this.state === 'rag' || this.blend > 0) return; const hd = b[B.head]; for (let i = B.jaw; i < b.length; i++) { b[i].updateMatrix(); b[i].matrixWorld.multiplyMatrices(hd.matrixWorld, b[i].matrix); }
  }
  dispose() { if (this.gone) return; if (this.vehicle) { this.vehicle.driver = null; this.vehicle = null; } this.dropRag(); if (this.heldBy) this.release(); G.world.removeRigidBody(this.body); G.scene.remove(this.mesh); this.garb?.material.dispose(); this.mesh.skeleton.dispose(); if (this.mesh.material !== this.b.src.mat) this.mesh.material.dispose(); this.gone = true; }
}
