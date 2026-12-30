// A person: capsule while upright, eleven-body ragdoll when the day goes wrong.
import { THREE, G, V, clamp, lerp, damp, smooth, wrap, dampAngle, rand, pick, CG, L } from './core.js';
import { makeBody, B } from './body.js';

const KEYS = ['hy', 'hx', 'hyaw', 'hz', 'cx', 'cy', 'cz', 'nx', 'ny', 'nz', 'aLx', 'aLz', 'eL', 'aRx', 'aRz', 'eR', 'lLx', 'lLz', 'kL', 'lRx', 'lRz', 'kR'];
const zero = () => Object.fromEntries(KEYS.map(k => [k, 0]));
const FACE = { // brow tilt, brow height, mouth open (negative flips to a frown), mouth width, lids 0..1
  ok: [0, 0, .28, .9, .06], happy: [-.12, .012, .9, 1.15, .1], angry: [.55, -.02, -.75, 1.05, .16], shout: [.5, -.01, 1.25, 1.1, .08],
  scared: [-.45, .03, 1.1, .75, 0], shock: [-.2, .05, 1.35, .6, 0], sleepy: [-.15, .0, .14, .6, .62], asleep: [-.1, 0, .35, .5, 1], smug: [.2, .012, .35, 1.2, .36], sad: [-.5, .0, -.6, .8, .25], dizzy: [-.3, .02, .55, .8, .3],
};
const RAG = [ // bone, mass, shape, size, offset along -Y of the bone
  [B.hips, 11, 'ball', .20, -.03], [B.chest, 13, 'ball', .22, .19], [B.head, 6, 'ball', .32, .29],
  [B.aLU, 2.2, 'cap', .075, .13], [B.aLL, 1.8, 'cap', .075, .17], [B.aRU, 2.2, 'cap', .075, .13], [B.aRL, 1.8, 'cap', .075, .17],
  [B.lLU, 5, 'cap', .10, .16], [B.lLL, 3.6, 'cap', .095, .20], [B.lRU, 5, 'cap', .10, .16], [B.lRL, 3.6, 'cap', .095, .20],
];
const _m = new THREE.Matrix4(), _p = V(), _q = new THREE.Quaternion(), _s = V(), _p2 = V(), _q2 = new THREE.Quaternion(), _s2 = V(), _v = V(), _e = new THREE.Euler();
let nextId = 1;

export class Person {
  constructor(look, pos, o = {}) {
    Object.assign(this, { id: nextId++, look, name: o.name ?? '', cast: o.cast ?? null, crowd: !!o.crowd, kind: o.kind ?? 'crowd', state: 'stand', yaw: o.yaw ?? 0, size: 1, sizeT: 1,
      move: V(), speed: 0, run: false, grounded: true, phase: rand(6), stateT: 0, vel: V(), pos: V().copy(pos), face: 'ok', faceT: 0, talkT: 0, lookAt: null, act: null, actT: 0, swing: 0, swingHand: 1,
      held: null, heldBy: null, vehicle: null, lastHitBy: null, air: 0, stun: 0, hop: 0, visible: true, frozen: 0, invuln: 0, flung: null });
    this.b = makeBody(look, this.crowd); this.mesh = this.b.mesh; this.root = this.b.root; this.h = look.h ?? 1;
    G.scene.add(this.mesh);
    this.P = zero(); this.T = zero(); this.fc = [0, 0, .28, .9, .06]; this.blink = rand(1, 4); this.hair = { x: 0, z: 0, vx: 0, vz: 0 }; this.lean = V(); this.pv = V();
    const R = G.R, d = R.RigidBodyDesc.dynamic().setTranslation(pos.x, pos.y + .9, pos.z).lockRotations().setLinearDamping(0).setCanSleep(false);
    this.body = G.world.createRigidBody(d); this.body.userData = { person: this };
    this.col = G.world.createCollider(this.capDesc(), this.body);
    this.rag = null; this.root.position.copy(pos); this.solve(0.016, true);
  }
  get scale() { return this.h * this.size; }
  get half() { return .50 * this.scale; }
  get rad() { return .30 * Math.min(1.15, .75 + .25 * this.b.W) * (.5 + .5 * this.h) * this.size; }
  capDesc() { return G.R.ColliderDesc.capsule(this.half, this.rad).setMass(65 * this.size * this.size).setFriction(0).setRestitution(0).setCollisionGroups(CG.char); }
  refit() { G.world.removeCollider(this.col, false); this.col = G.world.createCollider(this.capDesc(), this.body); }
  feetY() { return this.body.translation().y - this.half - this.rad; }
  teleport(x, y, z, yaw) {
    if (this.rag) this.dropRag(); if (this.heldBy) this.release();
    this.state = 'stand'; this.body.setEnabled(true); this.body.setTranslation({ x, y: y + this.half + this.rad + .02, z }, true); this.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    this.pos.set(x, y, z); this.root.position.copy(this.pos); if (yaw !== undefined) this.yaw = yaw; this.blend = 0;
  }
  get center() { return this.rag ? _v.copy(this.rag.bodies[1].translation()).clone() : V(this.pos.x, this.pos.y + 1.0 * this.scale, this.pos.z); }
  get headPos() { return V().setFromMatrixPosition(this.b.bones[B.head].matrixWorld).add(_v.set(0, .3 * this.scale, 0)); }
  get down() { return this.state === 'rag' || this.state === 'getup'; }
  get free() { return this.state === 'stand' && !this.frozen; }

  setFace(f, t = 1.5) { this.face = f; this.faceT = t; }
  play(act, t = 1) { this.act = act; this.actT = t; this.actLen = t; }

  // ---------- ragdoll ----------
  launch(v, o = {}) {
    if (this.invuln > 0 && !o.force) return false;
    if (this.state === 'drive' && this.vehicle) this.vehicle.eject(this);
    if (this.heldBy) this.release();
    if (this.held) G.actions?.drop(this);
    if (!this.rag) this.makeRag();
    const spin = o.spin ?? 5;
    this.rag.bodies.forEach((b, i) => { const k = i === 1 || i === 2 ? 1.06 : 1; b.setLinvel({ x: v.x * k + rand(-.5, .5), y: v.y * k, z: v.z * k + rand(-.5, .5) }, true); b.setAngvel({ x: rand(-spin, spin), y: rand(-spin, spin), z: rand(-spin, spin) }, true); });
    this.state = 'rag'; this.stateT = 0; this.ragMin = o.dur ?? 1.4; this.setFace('shock', 1.2);
    this.flung = { from: this.center, by: o.by ?? null, best: 0, peak: 0 }; this.lastHitBy = o.by ?? this.lastHitBy; return true;
  }
  makeRag() {
    const R = G.R, w = G.world, s = this.scale, bones = this.b.bones;
    this.root.updateMatrixWorld(true);
    const bodies = RAG.map(([bi, mass, shape, r, off]) => {
      bones[bi].matrixWorld.decompose(_p, _q, _s);
      const b = w.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(_p.x, _p.y, _p.z).setRotation(_q).setAngularDamping(1.6).setLinearDamping(.05).setCcdEnabled(bi === 1));
      const wide = bi < 2 ? (.7 + .3 * this.b.W) : 1;
      const c = (shape === 'ball' ? R.ColliderDesc.ball(r * s * wide) : R.ColliderDesc.capsule(off * s * .8, r * s)).setTranslation(0, (shape === 'ball' ? off : -off) * s, 0)
        .setMass(mass * this.size * this.size).setFriction(.7).setRestitution(.25).setCollisionGroups(((L.RAG << 16) | (L.STATIC | L.PROP | L.VEH)) >>> 0);
      w.createCollider(c, b); b.userData = { person: this, rag: true }; return b;
    });
    const J = (a, c, axis, lim) => {
      const r = this.b.bones[RAG[c][0]].userData.rest, A = { x: r.x * s, y: r.y * s, z: r.z * s }, O = { x: 0, y: 0, z: 0 };
      const d = axis ? R.JointData.revolute(A, O, axis) : R.JointData.spherical(A, O);
      if (lim) { d.limitsEnabled = true; d.limits = lim; }
      const j = w.createImpulseJoint(d, bodies[a], bodies[c], true); j.setContactsEnabled?.(false);
    };
    const X = { x: 1, y: 0, z: 0 };
    J(0, 1, X, [-.5, .9]); J(1, 2, X, [-.7, .8]); J(1, 3); J(3, 4, X, [-2.2, 0]); J(1, 5); J(5, 6, X, [-2.2, 0]); J(0, 7); J(7, 8, X, [0, 2.2]); J(0, 9); J(9, 10, X, [0, 2.2]);
    this.rag = { bodies }; this.body.setEnabled(false);
  }
  dropRag() { if (!this.rag) return; for (const b of this.rag.bodies) G.world.removeRigidBody(b); this.rag = null; this.body.setEnabled(true); }
  getUp() {
    const h = this.rag.bodies[0].translation(), hit = G.ray(V(h.x, h.y + .6, h.z), V(0, -1, 0), 4, CG.rayGround);
    const y = hit ? h.y + .6 - hit.t : Math.max(0, h.y - .5);
    this.snap = this.b.bones.slice(0, 11).map(b => b.matrixWorld.clone());
    const q = this.rag.bodies[0].rotation(); _e.setFromQuaternion(_q.set(q.x, q.y, q.z, q.w), 'YXZ'); this.yaw = _e.y;
    this.dropRag(); this.pos.set(h.x, y, h.z); this.body.setTranslation({ x: h.x, y: y + this.half + this.rad + .03, z: h.z }, true); this.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    this.state = 'getup'; this.stateT = 0; this.blend = 1; this.setFace(pick(['dizzy', 'angry', 'sad']), 1.4); this.landed?.();
  }
  release() { const h = this.heldBy; if (!h) return; h.held = null; this.heldBy = null; this.state = 'stand'; this.body.setEnabled(true); }

  // ---------- per physics tick ----------
  tick(dt) {
    this.stateT += dt; if (this.invuln > 0) this.invuln -= dt; if (this.frozen > 0) this.frozen -= dt;
    if (Math.abs(this.sizeT - this.size) > .01) { const old = this.size; this.size = damp(this.size, this.sizeT, 5, dt); if (Math.abs(this.sizeT - this.size) < .02) this.size = this.sizeT; if (!this.rag && this.body.isEnabled()) { const t = this.body.translation(); this.refit(); this.body.setTranslation({ x: t.x, y: t.y + (this.size - old) * .8 * this.h + .01, z: t.z }, true); } }
    if (this.state === 'rag') {
      const b = this.rag.bodies[1], v = b.linvel(), t = b.translation(); this.vel.set(v.x, v.y, v.z);
      if (this.flung) { const d = Math.hypot(t.x - this.flung.from.x, t.z - this.flung.from.z); this.flung.best = Math.max(this.flung.best, d); this.flung.peak = Math.max(this.flung.peak, t.y); }
      this.pos.set(t.x, Math.max(0, t.y - .8), t.z);
      if (t.y < -8 || Math.abs(t.x) > 125 || Math.abs(t.z) > 125) { this.dropRag(); this.teleport(clamp(t.x, -85, 85), 1, clamp(t.z, -85, 85)); return; }
      if ((this.stateT > this.ragMin && this.vel.length() < 1.1) || this.stateT > 7) this.getUp();
      return;
    }
    if (this.state === 'getup') { if (this.stateT > .55) { this.state = 'stand'; this.blend = 0; } }
    if (this.state === 'held' || this.state === 'drive') return;
    const t = this.body.translation(), lv = this.body.linvel(), hh = this.half + this.rad;
    const hit = G.world.castRay(new G.R.Ray(t, { x: 0, y: -1, z: 0 }), hh + .16, true, undefined, CG.rayGround, undefined, this.body);
    const was = this.grounded; this.grounded = !!hit && lv.y < 3; this.air = this.grounded ? 0 : this.air + dt;
    if (!this.grounded) this.fall = Math.min(this.fall ?? 0, lv.y);
    else if (!was) { if ((this.fall ?? 0) < -17 && !this.big) { const f = this.fall; this.fall = 0; this.launch(V(lv.x * .7, Math.min(6, -f * .22), lv.z * .7), { dur: 1.0 }); G.sfx?.('thud', this.pos); G.onSplat?.(this, -f); return; } if (this.fall < -5) G.fx?.dust(this.pos, 5); this.fall = 0; }
    const can = this.state === 'stand' && !this.frozen && !this.stun, k = this.grounded ? 13 : 3.2, f = can ? 1 : 0;
    const vx = damp(lv.x, this.move.x * f, k, dt), vz = damp(lv.z, this.move.z * f, k, dt); let vy = lv.y;
    if (this.wantJump && can && (this.grounded || this.air < .12)) { vy = (this.jumpV ?? 8.4) * Math.sqrt(this.size); this.grounded = false; this.air = 1; G.sfx?.('jump', this.pos); }
    this.wantJump = false; if (this.stun > 0) this.stun = Math.max(0, this.stun - dt);
    this.body.setLinvel({ x: vx, y: vy, z: vz }, true);
    this.vel.set(vx, vy, vz); this.pos.set(t.x, t.y - hh, t.z);
    if (t.y < -10) this.teleport(0, 2, 12);
  }

  // ---------- per rendered frame ----------
  update(dt) {
    const T = this.T, P = this.P; for (const k of KEYS) T[k] = 0;
    const sp = Math.hypot(this.vel.x, this.vel.z), sz = Math.sqrt(this.size);
    if (this.state === 'stand' && sp > .5 && !this.frozen && !this.lockYaw) this.yaw = dampAngle(this.yaw, Math.atan2(this.vel.x, this.vel.z), 11, dt);
    if (this.faceYaw !== undefined && this.faceYaw !== null && this.state === 'stand') this.yaw = dampAngle(this.yaw, this.faceYaw, 12, dt);
    this.phase += dt * (sp > .3 ? 3.2 + sp * 1.35 / sz / this.h : 0);
    const f = this.phase, S = Math.sin(f), C = Math.cos(f), t = G.time + this.id * 1.7, run = smooth(3, 7, sp / sz);
    let rate = 16;
    // idle
    T.hy = Math.sin(t * 2.1) * .006; T.cx = .03 + Math.sin(t * 2.1) * .015; T.aLz = T.aRz = .16 + .04 * this.b.W; T.eL = T.eR = -.28; T.aLx = T.aRx = Math.sin(t * 1.3) * .04; T.ny = Math.sin(t * .6) * .22; T.lLz = T.lRz = .05;
    if (this.state === 'drive') { T.lLx = T.lRx = -1.45; T.kL = T.kR = 1.35; T.hy = -.32; T.aLx = T.aRx = -1.05; T.eL = T.eR = -.5; T.aLz = T.aRz = .1; T.ny = -(this.vehicle?.steer ?? 0) * .6; rate = 20; }
    else if (this.state === 'held') { T.aLx = Math.sin(t * 17) * 1.4; T.aRx = Math.cos(t * 19) * 1.4; T.aLz = T.aRz = 1.2; T.eL = T.eR = -.7; T.lLx = Math.sin(t * 15) * .9; T.lRx = Math.cos(t * 16) * .9; T.kL = T.kR = .6; T.nx = Math.sin(t * 9) * .3; }
    else if (!this.grounded && this.air > .1) { const u = clamp(this.vel.y / 8, -1, 1); T.aLz = T.aRz = 1.3 + Math.sin(t * 22) * .25 * (u < 0 ? 1 : .2); T.aLx = T.aRx = -.4; T.lLx = -.7; T.kL = 1.2; T.lRx = .3; T.kR = .8; T.cx = .15 * u; if (this.air > 1.1) { T.aLx = Math.sin(t * 20) * 1.6; T.aRx = Math.cos(t * 20) * 1.6; if (this.faceT <= 0) this.setFace('scared', .2); } }
    else if (sp > .4) {
      const A = lerp(.5, 1.05, run); T.lLx = -S * A; T.lRx = S * A; T.kL = .12 + Math.max(0, C) * lerp(.8, 1.7, run); T.kR = .12 + Math.max(0, -C) * lerp(.8, 1.7, run);
      T.aLx = S * A * .95; T.aRx = -S * A * .95; T.eL = T.eR = lerp(-.45, -1.55, run); T.aLz = T.aRz = lerp(.14, .28, run); T.hy = -.02 + Math.abs(C) * lerp(.03, .085, run); T.cx = lerp(.05, .26, run); T.hyaw = S * .14; T.cy = -S * .24; T.hz = C * .04; T.ny = 0; T.nx = -lerp(.02, .16, run); rate = 26;
    }
    if (this.held) { T.aLx = T.aRx = -2.75; T.aLz = T.aRz = .22; T.eL = T.eR = -.35; T.cx = -.06; }
    if (this.act) { this.actT -= dt; const a = 1 - this.actT / this.actLen; this.pose(T, this.act, t, a); if (this.actT <= 0) this.act = null; rate = Math.max(rate, 18); }
    if (this.swing > 0) { this.swing -= dt * 3.4; const a = 1 - this.swing, w = Math.sin(clamp(a * 1.25, 0, 1) * Math.PI), r = this.swingHand; const x = lerp(1.1, -1.7, smooth(.05, .42, a)); if (r > 0) { T.aRx = x; T.aRz = .3 + w * .5; T.eR = -.15; T.cy = lerp(-.6, .75, smooth(.05, .45, a)); } else { T.aLx = x; T.aLz = .3 + w * .5; T.eL = -.15; T.cy = lerp(.6, -.75, smooth(.05, .45, a)); } T.cx = .2; rate = 45; }
    if (this.frozen > 0 && !this.act) { T.ny = 0; }
    for (const k of KEYS) P[k] = damp(P[k], T[k], rate, dt);
    this.solve(dt);
    this.faceUpdate(dt);
  }
  pose(T, act, t, a) {
    const s = Math.sin, c = Math.cos;
    if (act === 'dance') { const b = t * 8.4; T.hy = -.05 + Math.abs(s(b)) * .09; T.hz = s(b) * .12; T.aLx = T.aRx = -.3; T.aLz = 2.2 + s(b * 2) * .3; T.aRz = 2.2 + c(b * 2) * .3; T.eL = -1.3 + s(b * 2) * .4; T.eR = -1.3 - s(b * 2) * .4; T.lLx = -Math.max(0, s(b)) * .8; T.kL = Math.max(0, s(b)) * 1.2; T.lRx = -Math.max(0, -s(b)) * .8; T.kR = Math.max(0, -s(b)) * 1.2; T.nz = s(b) * .2; T.cz = -s(b) * .14; }
    if (act === 'rage') { T.aLx = T.aRx = -.3; T.aLz = T.aRz = .9; T.eL = T.eR = -1.9; T.cx = .3; T.nx = -.35 + s(t * 40) * .06; T.hy = s(t * 45) * .012; T.lLz = T.lRz = .2; }
    if (act === 'point') { T.aRx = -1.55; T.aRz = .1; T.eR = 0; T.aLz = .3; }
    if (act === 'pose') { T.aRx = -.5; T.aRz = 1.9; T.eR = -2.0; T.aLz = .75; T.eL = -1.5; T.hz = .12; T.cz = -.16; T.nz = .16; T.lLz = .2; T.nx = -.1; }
    if (act === 'clap') { const k = Math.abs(s(t * 11)); T.aLx = T.aRx = -1.25; T.aLz = T.aRz = -.35 + k * .4; T.eL = T.eR = -.7; T.hy = k * .02; }
    if (act === 'sleep') { T.lLx = T.lRx = -1.5; T.kL = T.kR = 1.4; T.hy = -.34; T.nx = .5 + s(t * 1.4) * .08; T.nz = .25; T.cx = .1; T.aLz = T.aRz = .1; }
    if (act === 'sit') { T.lLx = T.lRx = -1.5; T.kL = T.kR = 1.45; T.hy = -.34; T.aLx = T.aRx = -.5; T.eL = T.eR = -.6; }
    if (act === 'eat') { T.aRx = -1.0; T.eR = -2.0 + s(t * 9) * .35; T.aRz = -.1; T.aLx = -.7; T.eL = -1.3; T.nx = .1 + s(t * 9) * .08; }
    if (act === 'shrug') { T.aLz = T.aRz = .75; T.eL = T.eR = -1.7; T.aLx = T.aRx = -.35; T.nz = .22; T.cx = -.05; }
    if (act === 'throw') { const k = smooth(.1, .55, a); T.aRx = lerp(-3.0, -.5, k); T.aRz = .25; T.eR = lerp(-1.4, 0, k); T.cy = lerp(-.55, .5, k); T.cx = lerp(-.2, .35, k); T.lLx = -.4; }
    if (act === 'whistle') { T.aLx = T.aRx = -.2; T.aLz = T.aRz = .5; T.eL = T.eR = -1.6; T.hy = -.12 + s(t * 50) * .02; T.lLx = T.lRx = -.35; T.kL = T.kR = .6; T.nx = -.2; T.nz = s(t * 60) * .06; }
    if (act === 'burst') { T.aLz = T.aRz = 1.9; T.aLx = T.aRx = -.2; T.cx = -.35; T.nx = -.45; T.lLz = T.lRz = .35; T.eL = T.eR = -.2; }
    if (act === 'walkcool') { T.aRx = -.5; T.eR = -1.9; T.aRz = .3; T.nz = .08; }
    if (act === 'phone') { T.aRx = -.75; T.eR = -1.35; T.aRz = -.15; T.nx = .38; T.aLz = .12; }
    if (act === 'cower') { T.aLx = T.aRx = -2.6; T.eL = T.eR = -1.9; T.cx = .6; T.hy = -.22; T.lLx = T.lRx = -.9; T.kL = T.kR = 1.6; T.nx = .3; }
    if (act === 'cheer') { const k = Math.abs(s(t * 7)); T.aLx = T.aRx = -.1; T.aLz = T.aRz = 2.6; T.eL = T.eR = -.3 - k * .5; T.hy = k * .12; }
  }
  // turn pose numbers into bone matrices
  solve(dt, force) {
    const b = this.b.bones, P = this.P, s = this.scale, r = this.root;
    if (this.state !== 'rag') {
      r.scale.setScalar(s);
      if (this.state === 'held' || this.state === 'drive') { r.position.copy(this.rootPos ?? this.pos); r.quaternion.copy(this.rootQuat ?? _q.identity()); }
      else { r.position.copy(this.pos); this.lean.x = damp(this.lean.x, clamp((this.vel.x - this.pv.x) * .05, -.25, .25), 6, dt); this.lean.z = damp(this.lean.z, clamp((this.vel.z - this.pv.z) * .05, -.25, .25), 6, dt); this.pv.lerp(this.vel, .2); r.quaternion.setFromEuler(_e.set(this.lean.z, 0, -this.lean.x, 'YXZ')).multiply(_q.setFromAxisAngle(_v.set(0, 1, 0), this.yaw)); }
      b[0].position.set(0, b[0].userData.rest.y + P.hy, 0); b[0].rotation.set(P.hx, P.hyaw, P.hz); b[1].rotation.set(P.cx, P.cy, P.cz); b[2].rotation.set(P.nx, P.ny, P.nz);
      b[3].rotation.set(P.aLx, 0, P.aLz, 'YXZ'); b[4].rotation.set(P.eL, 0, 0); b[5].rotation.set(P.aRx, 0, -P.aRz, 'YXZ'); b[6].rotation.set(P.eR, 0, 0);
      b[7].rotation.set(P.lLx, 0, P.lLz); b[8].rotation.set(P.kL, 0, 0); b[9].rotation.set(P.lRx, 0, -P.lRz); b[10].rotation.set(P.kR, 0, 0);
      r.updateMatrixWorld(true);
      if (this.blend > 0 && this.snap) { // peel yourself off the floor
        this.blend = Math.max(0, this.blend - dt * 2); const k = smooth(0, 1, 1 - this.blend);
        for (let i = 0; i < 11; i++) { this.snap[i].decompose(_p, _q, _s); b[i].matrixWorld.decompose(_p2, _q2, _s2); b[i].matrixWorld.compose(_p.lerp(_p2, k), _q.slerp(_q2, k), _s2); }
        this.faceBones();
      }
    } else {
      for (let i = 0; i < 11; i++) { const rb = this.rag.bodies[i], t = rb.translation(), q = rb.rotation(); b[RAG[i][0]].matrixWorld.compose(_p.set(t.x, t.y, t.z), _q.set(q.x, q.y, q.z, q.w), _s.setScalar(s)); }
      this.faceBones();
    }
    const bs = this.mesh.boundingSphere; bs.center.setFromMatrixPosition(b[1].matrixWorld); bs.radius = 1.7 * s; this.mesh.skeleton.computeBoneTexture ?? 0;
  }
  faceBones() { const b = this.b.bones; for (let i = 11; i < 17; i++) { b[i].updateMatrix(); b[i].matrixWorld.multiplyMatrices(b[2].matrixWorld, b[i].matrix); } }
  faceUpdate(dt) {
    const b = this.b.bones; if (this.faceT > 0) { this.faceT -= dt; if (this.faceT <= 0) this.face = this.baseFace ?? 'ok'; }
    if (this.state === 'rag' && this.stateT > 1.2) this.face = 'dizzy';
    const f = FACE[this.act === 'sleep' ? 'asleep' : this.face] ?? FACE.ok, c = this.fc; for (let i = 0; i < 5; i++) c[i] = damp(c[i], f[i], 14, dt);
    this.blink -= dt; let lid = c[4]; if (this.blink < .1) { lid = 1; if (this.blink < 0) this.blink = rand(1.5, 5); }
    lid = Math.max(lid, this.look.lids ? this.look.lids * (this.face === 'shock' || this.face === 'scared' ? .1 : 1) : 0);
    const base = this.look.brow ? -this.look.brow : 0;
    b[13].rotation.z = c[0] + base; b[14].rotation.z = -c[0] - base; const by = b[13].userData.rest.y + c[1] - Math.max(0, c[0] + base) * .02; b[13].position.y = by; b[14].position.y = by;
    let mo = c[2]; if (this.talkT > 0) { this.talkT -= dt; mo = .25 + Math.abs(Math.sin(G.time * 17 + this.id) * Math.sin(G.time * 11)) * 1.1; }
    b[15].scale.set(c[3], Math.abs(mo) < .08 ? .08 : mo, 1); b[12].scale.y = Math.max(.02, lid);
    let ex = Math.sin(G.time * .7 + this.id) * .012, ey = 0;
    if (this.lookAt && this.state !== 'rag') { _m.copy(b[2].matrixWorld).invert(); _v.copy(this.lookAt).applyMatrix4(_m); _v.y -= .3; const l = _v.length() || 1; ex = clamp(_v.x / l, -1, 1) * .034; ey = clamp(_v.y / l, -1, 1) * .032; }
    if (this.state === 'rag' || this.face === 'dizzy') { ex = Math.cos(G.time * 9 + this.id) * .03; ey = Math.sin(G.time * 9 + this.id) * .03; }
    const R = b[11].userData.rest; b[11].position.x = damp(b[11].position.x, R.x + ex, 18, dt); b[11].position.y = damp(b[11].position.y, R.y + ey, 18, dt);
    const h = this.hair, d = Math.min(dt, .03); h.vx += (-h.x * 160 - h.vx * 9 + (this.vel.y - (h.py ?? 0)) * 9) * d; h.vz += (-h.z * 160 - h.vz * 9 + Math.sin(G.time * 3 + this.id) * 3) * d; h.py = this.vel.y; h.x = clamp(h.x + h.vx * d, -.4, .4); h.z = clamp(h.z + h.vz * d, -.3, .3);
    const sp = clamp(Math.hypot(this.vel.x, this.vel.z) * .035, 0, .35); b[16].rotation.set(clamp(h.x + sp, -.4, .5), 0, h.z);
    this.faceBones();
  }
  dispose() { this.dropRag(); if (this.heldBy) this.release(); G.world.removeRigidBody(this.body); G.scene.remove(this.mesh); this.mesh.geometry.dispose(); this.gone = true; }
}

// ---------- strangers ----------
const SK = ['#f0c8a0', '#d9a077', '#c98a5c', '#b97a50', '#a5653f', '#8a5231', '#6f3f26'], HC = ['#171010', '#20140f', '#2a1a12', '#3a2418', '#6b6560'];
const TC = ['#e4361f', '#12a594', '#ffb31a', '#3f6fd8', '#8e44ad', '#2fae60', '#f06a9b', '#f6f1e6', '#e67e22', '#1f7a8c', '#c0ca33'], BC = ['#38405c', '#2c2c34', '#d8c9a8', '#5b4636', '#3d5a80', '#7a7f87'];
export function randomLook() {
  const woman = Math.random() < .45, top = woman ? pick(['kurta', 'kurta', 'tee', 'shirt', 'jacket']) : pick(['tee', 'shirt', 'hoodie', 'kurta', 'jacket', 'tee']);
  return { skin: pick(SK), hair: woman ? pick(['long', 'bun', 'long', 'curly']) : pick(['short', 'side', 'messy', 'curly', 'bald', 'spiky']), hairColor: pick(HC), top, topColor: pick(TC), topTrim: pick(TC), stripes: top === 'tee' && Math.random() < .4, bottom: pick(BC), shoes: pick(['#f4f1e8', '#5b3a29', '#2a2a30', '#e4361f']),
    glasses: Math.random() < .22 ? pick(['round', 'square']) : null, beard: !woman && Math.random() < .25 ? 'full' : null, tache: !woman && Math.random() < .3 ? 1.2 : 0, lashes: woman, bindi: woman && Math.random() < .4, cap: !woman && Math.random() < .15 ? pick(TC) : null, h: rand(.88, 1.08), w: rand(.82, 1.35), headScale: rand(.95, 1.08) };
}
export const uncleLook = () => ({ skin: pick(SK.slice(1, 5)), hair: 'bald', hairColor: pick(['#8b867f', '#e8e4da', '#2a1a12']), top: pick(['vest', 'vest', 'shirt']), topColor: pick(['#b9d4e8', '#e8dcb9', '#c9e0c0']), topTrim: '#f7f4ea', bottom: pick(['#7a5c3e', '#4d5561', '#8a8f77']), shorts: Math.random() < .3, shoes: '#7a4a2b', sandals: true, glasses: Math.random() < .5 ? 'square' : null, tache: 1.75, brow: -.25, browBig: 1.5, h: rand(.94, 1.04), w: rand(1.25, 1.5) });
