// A person: capsule while upright, eleven-body ragdoll when the day goes wrong.
import { THREE, G, V, clamp, lerp, damp, smooth, wrap, dampAngle, rand, pick, CG, L } from './core.js';
import { buildHuman, B } from './human.js';
import { KEYS, zero, gait, acts, strike } from './anim.js';

const FACE = { // jaw, lid, brow height, brow tilt, lip corner
  ok: [0, 0, 0, 0, 0], bored: [0, .3, -.001, 0, -.001], happy: [.05, .08, .002, 0, .006], angry: [.03, .12, -.004, .22, -.003], shout: [.3, 0, -.003, .22, .002], scared: [.22, -.18, .006, -.25, -.002], shock: [.36, -.22, .008, -.1, -.002], dizzy: [.16, .45, .003, -.2, -.002], smug: [0, .22, .003, 0, .006], out: [.14, 1, 0, 0, 0],
};
const RAG = [ // bone, mass, shape, radius, half length or offset, parent index, revolute limits about X
  [B.hips, 12, 'ball', .145, -.02, -1], [B.chest, 16, 'ball', .165, .14, 0, [-.35, .8]], [B.head, 5, 'ball', .108, .085, 1, [-.55, .6]],
  [B.armL, 2.3, 'cap', .05, .13, 1], [B.foreL, 1.8, 'cap', .042, .16, 3, [-2.3, 0]], [B.armR, 2.3, 'cap', .05, .13, 1], [B.foreR, 1.8, 'cap', .042, .16, 5, [-2.3, 0]],
  [B.thighL, 7, 'cap', .075, .20, 0], [B.shinL, 4, 'cap', .055, .22, 7, [0, 2.3]], [B.thighR, 7, 'cap', .075, .20, 0], [B.shinR, 4, 'cap', .055, .22, 9, [0, 2.3]],
];
const RAGB = new Set(RAG.map(r => r[0]));
const _m = new THREE.Matrix4(), _p = V(), _q = new THREE.Quaternion(), _s = V(), _p2 = V(), _q2 = new THREE.Quaternion(), _s2 = V(), _v = V(), _e = new THREE.Euler();
let nextId = 1;

export class Person {
  constructor(model, pos, o = {}) {
    Object.assign(this, { id: nextId++, model, name: o.name ?? '', cast: o.cast ?? null, kind: o.kind ?? 'ped', style: o.style ?? {}, state: 'stand', yaw: o.yaw ?? 0, size: 1, sizeT: 1, hp: 100,
      move: V(), grounded: true, phase: rand(1), stateT: 0, vel: V(), pos: V().copy(pos), face: o.face ?? 'ok', baseFace: o.face ?? 'ok', faceT: 0, talkT: 0, lookAt: null, act: null, actT: 0, idle: o.idle ?? null, hit: 0, hitK: 0,
      held: null, heldBy: null, vehicle: null, puff: 0, puffT: 0, hard: 13, air: 0, stun: 0, frozen: 0, invuln: 0, flung: null, float: 0, blend: 0, far: 0, tickN: 0 });
    this.b = buildHuman(G.models[model], { cloth: o.cloth, low: o.low }); this.mesh = this.b.mesh; this.root = this.b.root; this.tall = this.b.height;
    G.scene.add(this.mesh);
    const b = this.b.bones, r = i => b[i].userData.rest; this.leg = { hip: r(B.thighL).y, th: -r(B.shinL).y, sh: -r(B.footL).y, an: 0 };
    this.leg.an = r(B.hips).y + this.leg.hip - this.leg.th - this.leg.sh;           // ankle height when standing straight
    this.P = zero(); this.T = zero(); this.fc = [0, 0, 0, 0, 0]; this.blink = rand(1, 4); this.lean = V(); this.pv = V(); this.eye = [0, 0];
    const d = G.R.RigidBodyDesc.dynamic().setTranslation(pos.x, pos.y + .9, pos.z).lockRotations().setLinearDamping(0).setCanSleep(false);
    this.body = G.world.createRigidBody(d); this.body.userData = { person: this }; this.col = G.world.createCollider(this.capDesc(), this.body);
    this.rag = null; this.root.position.copy(pos); this.solve(.016);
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
  punch(k) { this.hit = 1; this.hitK = k; }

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
    if (!this.rag) return;
    const h = this.rag.bodies[0].translation(), hit = G.ray(V(h.x, h.y + .6, h.z), V(0, -1, 0), 4, CG.rayGround), y = hit ? h.y + .6 - hit.t : Math.max(0, h.y - .5);
    this.snap = this.b.bones.map(b => b.matrixWorld.clone());
    const q = this.rag.bodies[0].rotation(); _e.setFromQuaternion(_q.set(q.x, q.y, q.z, q.w), 'YXZ'); this.yaw = _e.y;
    this.dropRag(); this.pos.set(h.x, y, h.z); this.body.setTranslation({ x: h.x, y: y + this.half + this.rad + .03, z: h.z }, true); this.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    this.vel.set(0, 0, 0); this.state = 'getup'; this.stateT = 0; this.blend = 1; this.setFace(pick(['dizzy', 'angry', 'dizzy']), 1.4); this.landed?.();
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
    if (this.state === 'getup' && this.stateT > .8) { this.state = 'stand'; this.blend = 0; }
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
    this.puff = damp(this.puff, this.puffT, this.puffT > this.puff ? 5 : 9, dt); const T = this.T, P = this.P; for (const k of KEYS) T[k] = 0;
    const sp = Math.hypot(this.vel.x, this.vel.z), t = G.time + this.id * 1.7; let rate = 14; this.lock = true;
    if (this.state === 'stand' && sp > .35 && !(this.frozen > 0) && !this.lockYaw && this.grounded) { const y = Math.atan2(this.vel.x, this.vel.z), d = wrap(y - this.yaw); this.turn = damp(this.turn ?? 0, clamp(d * 2, -1, 1), 6, dt); this.yaw = dampAngle(this.yaw, y, lerp(8, 11, smooth(1, 5, sp)), dt); } else this.turn = damp(this.turn ?? 0, 0, 6, dt);
    if (this.faceYaw != null && this.state === 'stand') this.yaw = dampAngle(this.yaw, this.faceYaw, 12, dt);
    // relaxed standing: weight on one leg, slow breathing
    const br = Math.sin(t * 1.9), sh = smooth(-.3, .3, Math.sin(t * .23)) * 2 - 1;
    T.cx = br * .012; T.sx = .015; T.hz = sh * .035; T.sz = -sh * .03; T.lLz = .055 - sh * .02; T.lRz = .055 + sh * .02; T.lLx = -.03 - Math.max(0, sh) * .06; T.kL = .05 + Math.max(0, sh) * .13; T.lRx = -.03 - Math.max(0, -sh) * .06; T.kR = .05 + Math.max(0, -sh) * .13; T.ftL = -.02 - Math.max(0, sh) * .07; T.ftR = -.02 - Math.max(0, -sh) * .07;
    T.aLz = T.aRz = .11; T.eL = T.eR = -.24; T.gL = T.gR = .5; T.ny = Math.sin(t * .37) * .28 * (this.lookAt ? 0 : 1); T.nx = .02 + br * .01; T.lLy = .12; T.lRy = -.12;
    const inAir = !this.grounded && this.air > .12;
    if (this.state === 'drive') { acts(T, 'drive', t, 0, this.vehicle); this.lock = false; T.hy = 0; rate = 20; }
    else if (this.state === 'seat') { acts(T, 'sit', t, 0); T.hy = 0; this.lock = false; }
    else if (this.state === 'held' || this.float > 0) { this.lock = false; const k = this.float > 0 ? .55 : 1; T.aLx = Math.sin(t * 7 * k) * 1.1; T.aRx = Math.cos(t * 8 * k) * 1.1; T.aLz = T.aRz = 1.25; T.eL = T.eR = -.6; T.lLx = Math.sin(t * 6 * k) * .8 - .3; T.lRx = Math.cos(t * 6.4 * k) * .8 - .3; T.kL = T.kR = .7; T.cx = Math.sin(t * 2) * .2; rate = 8; if (this.faceT <= 0) this.setFace('scared', .3); }
    else if (inAir) { this.lock = false; const u = clamp(this.vel.y / 6, -1, 1); T.aLz = T.aRz = .75; T.aLx = -.5; T.aRx = -.2; T.eL = T.eR = -.7; T.lLx = -.75 + .2 * u; T.kL = 1.05; T.lRx = .15; T.kR = .6; T.ftL = T.ftR = .35; T.sx = .1; if (this.air > 1) { T.aLx = Math.sin(t * 17) * 1.5; T.aRx = Math.cos(t * 17) * 1.5; T.aLz = T.aRz = 1.1; T.lLx = Math.sin(t * 13) * .7; T.lRx = -T.lLx; if (this.faceT <= 0) this.setFace('scared', .2); } rate = 10; }
    else if (sp > .25) {
      const pp = this.phase; this.phase += dt * sp / (.72 + .47 * sp) / this.size; if (Math.floor(pp * 2 + .1) !== Math.floor(this.phase * 2 + .1) && this.far < 30) G.sfx?.('step', this.pos, clamp(sp / 9, .1, .5) * (this === G.player ? 1 : .35));
      gait(T, this.phase, sp, this.style); T.lLz = T.lRz = .03; T.lLy = .08; T.lRy = -.08; T.hz += this.turn * -.05; T.sz += this.turn * .08 * smooth(2, 6, sp); rate = 24;
      if (this.style.pockets && sp < 2.4) { const sx = T.aLx, rx = T.aRx; acts(T, 'pockets', t, 0); T.aLx += (sx - .16) * .5; T.aRx += (rx - .16) * .5; }
    } else if (this.style.pockets && !this.idle) acts(T, 'pockets', t, 0);
    if (this.idle && sp < .3 && !inAir && !this.act && this.state === 'stand') { acts(T, this.idle, t, 0); if (this.idle === 'sit') this.lock = false; }
    if (this.held) acts(T, 'lift', t, 0);
    if (this.act) { this.actT -= dt; acts(T, this.act, t, 1 - this.actT / this.actLen, this.vehicle); if (this.act === 'sit') this.lock = false; if (this.actT <= 0) this.act = null; rate = Math.max(rate, 14); }
    if (this.hit > 0) { this.hit -= dt * 2.3; strike(T, this.hitK, 1 - Math.max(0, this.hit)); rate = 42; }
    if (this.stun > 0) { T.cx += .3 * Math.min(1, this.stun * 3); T.nx -= .3; T.sx += .1; rate = 26; }
    if (this.squash > 0) { this.squash = Math.max(0, this.squash - dt * 3.5); const k = Math.sin(this.squash * Math.PI) * .7; T.lLx -= k * .8; T.lRx -= k * .8; T.kL += k * 1.6; T.kR += k * 1.6; T.ftL -= k * .8; T.ftR -= k * .8; T.sx += k * .3; }
    if (this.lookAt && this.state !== 'rag') { _v.copy(this.lookAt).sub(this.headPos); const y = wrap(Math.atan2(_v.x, _v.z) - this.yaw), x = -Math.atan2(_v.y, Math.hypot(_v.x, _v.z)); if (Math.abs(y) < 1.9) { T.ny = clamp(y, -1.1, 1.1) - T.cy - T.sy; T.nx = clamp(x, -.6, .6) - T.cx * .5; } }
    for (const k of KEYS) P[k] = damp(P[k], T[k], rate, dt);
    this.solve(dt); if (this.far < 28) this.faceUpdate(dt);
  }
  solve(dt) {
    const b = this.b.bones, P = this.P, s = this.size, r = this.root, rot = (i, x, y, z, o = 'XYZ') => b[i].rotation.set(x, y, z, o), Lg = this.leg;
    // everything below the root is posed the same way whether it is walking or flopping
    rot(B.spine, P.sx, P.sy, P.sz); rot(B.neck, P.nx * .45, P.ny * .4, P.nz * .4);
    rot(B.clavL, 0, 0, -.13 + P.cl + Math.max(0, P.aLz - .5) * .18); rot(B.clavR, 0, 0, .13 - P.cr - Math.max(0, P.aRz - .5) * .18);
    rot(B.handL, P.wLx, 0, -.04); rot(B.handR, P.wRx, 0, .04);
    rot(B.fingL, 0, 0, -P.gL * .75); rot(B.fing2_L, 0, 0, -P.gL * 1.15); rot(B.thumbL, -P.gL * .2, 0, -P.gL * .3); rot(B.fingR, 0, 0, P.gR * .75); rot(B.fing2_R, 0, 0, P.gR * 1.15); rot(B.thumbR, -P.gR * .2, 0, P.gR * .3);
    rot(B.footL, P.ftL, 0, -P.lLz * .8); rot(B.footR, P.ftR, 0, P.lRz * .8); rot(B.toeL, P.toL, 0, 0); rot(B.toeR, P.toR, 0, 0);
    if (this.state !== 'rag') {
      r.scale.setScalar(s);
      if (this.state === 'held' || this.state === 'drive' || this.state === 'seat') { r.position.copy(this.rootPos ?? this.pos); r.quaternion.copy(this.rootQuat ?? _q.identity()); }
      else { r.position.set(this.pos.x, this.sy === undefined || Math.abs(this.sy - this.pos.y) > .5 || !this.grounded ? (this.sy = this.pos.y) : (this.sy = damp(this.sy, this.pos.y, 18, dt)), this.pos.z); this.lean.x = damp(this.lean.x, clamp((this.vel.x - this.pv.x) * .035, -.2, .2), 7, dt); this.lean.z = damp(this.lean.z, clamp((this.vel.z - this.pv.z) * .035, -.2, .2), 7, dt); this.pv.lerp(this.vel, 1 - Math.exp(-dt * 12)); r.quaternion.setFromEuler(_e.set(this.lean.z, 0, -this.lean.x, 'YXZ')).multiply(_q.setFromAxisAngle(_v.set(0, 1, 0), this.yaw)); }
      let hy = b[B.hips].userData.rest.y + P.hy;
      if (this.lock) { let lo = 0; for (const [x, z, k, f] of [[P.lLx, P.lLz, P.kL, P.ftL], [P.lRx, P.lRz, P.kR, P.ftR]]) { const a = x + P.hx, a2 = a + k, a3 = a2 + f, ank = -(Lg.th * Math.cos(a) + Lg.sh * Math.cos(a2)) * Math.cos(z), h = Math.min(-Lg.an * Math.cos(a3) + .05 * Math.sin(a3), -Lg.an * Math.cos(a3) - .11 * Math.sin(a3)); lo = Math.min(lo, ank + h); } hy = -lo - Lg.hip + P.lift + P.hy; }
      b[0].position.set(0, hy, 0); rot(0, P.hx, P.hyaw, P.hz); rot(B.chest, P.cx, P.cy, P.cz); rot(B.head, P.nx * .55, P.ny * .6, P.nz * .6);
      rot(B.armL, P.aLx, P.aLy, P.aLz + .13, 'ZXY'); rot(B.foreL, P.eL, P.fLy, 0, 'YXZ'); rot(B.armR, P.aRx, -P.aRy, -P.aRz - .13, 'ZXY'); rot(B.foreR, P.eR, -P.fRy, 0, 'YXZ');
      rot(B.thighL, P.lLx - P.hx * .5, P.lLy, P.lLz - P.hz, 'ZXY'); rot(B.shinL, P.kL, 0, 0); rot(B.thighR, P.lRx - P.hx * .5, P.lRy, -P.lRz - P.hz, 'ZXY'); rot(B.shinR, P.kR, 0, 0);
      r.updateMatrixWorld(true);
      if (this.blend > 0 && this.snap) { // peel yourself off the floor
        this.blend = Math.max(0, this.blend - dt * 1.3); const k = smooth(0, 1, 1 - this.blend);
        for (let i = 0; i < b.length; i++) { this.snap[i].decompose(_p, _q, _s); b[i].matrixWorld.decompose(_p2, _q2, _s2); b[i].matrixWorld.compose(_p.lerp(_p2, k), _q.slerp(_q2, k), _s2); }
      }
    } else {
      for (let i = 0; i < 11; i++) { const rb = this.rag.bodies[i], t = rb.translation(), q = rb.rotation(); b[RAG[i][0]].matrixWorld.compose(_p.set(t.x, t.y, t.z), _q.set(q.x, q.y, q.z, q.w), _s.setScalar(s)); }
      const par = this.b.parent; for (let i = 0; i < b.length; i++) if (!RAGB.has(i)) { b[i].updateMatrix(); b[i].matrixWorld.multiplyMatrices(b[par[i]].matrixWorld, b[i].matrix); }
    }
    if (this.puff > .01) this.swell();
    const bs = this.mesh.boundingSphere; bs.center.setFromMatrixPosition(b[B.chest].matrixWorld); bs.radius = 1.5 * s;
  }
  swell() { // blow the body up like a balloon: fatten each bone on its own, push the limbs out of the way
    const b = this.b.bones, k = this.puff, s = this.size, ax = _v.setFromMatrixColumn(b[B.chest].matrixWorld, 0).normalize().clone(), S = (i, x, y, z) => b[i].matrixWorld.scale(_p2.set(1 + x * k, 1 + y * k, 1 + z * k)), mv = (l, d) => { for (const i of l) { const e = b[i].matrixWorld.elements; e[12] += ax.x * d * k * s; e[13] += ax.y * d * k * s; e[14] += ax.z * d * k * s; } };
    for (const i of [B.hips, B.spine, B.chest]) S(i, .72, .08, 1.0); S(B.neck, .5, 0, .5); S(B.head, .16, .10, .16); for (const c of ['L', 'R']) { S(B['arm' + c], .75, 0, .75); S(B['fore' + c], .6, 0, .6); S(B['thigh' + c], .6, 0, .6); S(B['shin' + c], .45, 0, .45); }
    mv([B.armL, B.foreL, B.handL, B.fingL, B.fing2_L, B.thumbL], .13); mv([B.armR, B.foreR, B.handR, B.fingR, B.fing2_R, B.thumbR], -.13); mv([B.thighL, B.shinL, B.footL, B.toeL], .06); mv([B.thighR, B.shinR, B.footR, B.toeR], -.06);
  }
  sit(x, y, z, yaw) { this.body.setEnabled(false); this.state = 'seat'; this.yaw = yaw; this.pos.set(x, y, z); (this.rootPos ??= V()).set(x, y - this.b.bones[0].userData.rest.y * this.size + .09, z); (this.rootQuat ??= new THREE.Quaternion()).setFromAxisAngle(_v.set(0, 1, 0), yaw); }
  stand() { if (this.state !== 'seat') return; const f = this.fwd; this.teleport(this.pos.x + f.x * .75, Math.max(.16, this.pos.y - .6), this.pos.z + f.z * .75); }
  lod() { const s = this.b.src, far = this.far > (G.lodD ?? 13); if (far === this.isLow || !s.g.userData.low) return; this.isLow = far; if (far && !s.lowG) { s.lowG = s.g.clone(); s.lowG.setIndex(s.g.userData.low); } this.mesh.geometry = far ? s.lowG : s.g; }
  faceUpdate(dt) {
    const b = this.b.bones; if (this.faceT > 0) { this.faceT -= dt; if (this.faceT <= 0) this.face = this.baseFace; }
    if (this.state === 'rag' && this.stateT > 1.2) this.face = this.dead ? 'out' : 'dizzy';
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
  dispose() { if (this.gone) return; if (this.vehicle) { this.vehicle.driver = null; this.vehicle = null; } this.dropRag(); if (this.heldBy) this.release(); G.world.removeRigidBody(this.body); G.scene.remove(this.mesh); this.mesh.skeleton.dispose(); if (this.mesh.material !== this.b.src.mat) this.mesh.material.dispose(); this.gone = true; }
}
