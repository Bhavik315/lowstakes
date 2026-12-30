// Driving: ray-cast suspension on a rigid chassis. The same physics for the player, traffic and the police.
import { THREE, G, V, clamp, lerp, damp, smooth, wrap, rand, pick, CG, dist2 } from './core.js';
import { TYPES, vehicleMaterial, decals, wheelGeo } from './models.js';
import { sky } from './render.js';

const cache = {}; let mk, glassMat, wheels = {}; const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _p = V(), _v = V(), _s = V(1, 1, 1), X = V(1, 0, 0), Y = V(0, 1, 0);
export function initVehicles() {
  mk = vehicleMaterial(decals()); glassMat = new THREE.MeshStandardMaterial({ color: '#0b1012', transparent: true, opacity: .46, roughness: .04, metalness: .1, side: THREE.DoubleSide, envMapIntensity: 1.6, depthWrite: false });
  const u = { uBrk: { value: 0 }, uHead: { value: 0 }, uBeac: { value: 0 }, uDmg: { value: 0 } }, wm = mk('#222', '#222', u);
  for (const [k, t] of Object.entries(TYPES)) { const o = t.make(); cache[k] = { body: o.body.geo(), glass: o.glass.geo() }; const w = wheels[k] = new THREE.InstancedMesh(wheelGeo(t.r, t.ww), wm, 72); w.count = 0; w.frustumCulled = false; w.castShadow = w.receiveShadow = true; G.scene.add(w); (G.dynamic ??= []).push(w); }
}
let vid = 1;
export class Vehicle {
  constructor(type, pos, yaw = 0, o = {}) {
    const t = this.t = TYPES[type]; Object.assign(this, { type, id: vid++, len: t.L, open: t.open, hp: 100, driver: null, steer: 0, throttle: 0, brake: 0, hand: 0, speed: 0, ai: null, up: 1, flipT: 0, hornT: 0, smokeT: 0, dead: false, vel: V(), pvel: V(), pos: V().copy(pos), yaw, far: 0, siren: 0, air: 0, cop: !!t.cop });
    this.u = { uBrk: { value: 0 }, uHead: { value: 0 }, uBeac: { value: 0 }, uDmg: { value: 0 } }; this.color = o.color ?? pick(t.cols);
    const g = this.group = new THREE.Group(), b = new THREE.Mesh(cache[type].body, mk(this.color, t.col2 ?? '#222', this.u)); b.castShadow = b.receiveShadow = true; g.add(b); this.bodyMesh = b; const gl = new THREE.Mesh(cache[type].glass, glassMat); gl.renderOrder = 3; g.add(gl); G.scene.add(g); G.dynamic.push(g);
    const R = G.R, h0 = t.H * .5; this.cy = t.r + .02; // chassis origin sits at the ground line of the model
    this.body = G.world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(pos.x, pos.y + .05, pos.z).setRotation(_q.setFromAxisAngle(Y, yaw)).setLinearDamping(.05).setAngularDamping(.9).setCcdEnabled(true).setAdditionalMassProperties(t.mass, { x: 0, y: t.H * (t.three ? .24 : .22), z: 0 }, { x: t.mass * (t.L * t.L + t.H * t.H) / 11, y: t.mass * (t.L * t.L + t.W * t.W) / 11, z: t.mass * (t.W * t.W + t.H * t.H) / 9 }, { x: 0, y: 0, z: 0, w: 1 }));
    this.body.userData = { vehicle: this }; const lo = t.r + .06, mid = type === 'truck' ? 1.05 : t.H * .58, add = (w, y0, y1, l, z) => { G.world.createCollider(R.ColliderDesc.roundCuboid(w / 2 - .08, (y1 - y0) / 2 - .08, l / 2 - .08, .08).setTranslation(0, (y0 + y1) / 2, z).setDensity(0).setFriction(.25).setRestitution(.12).setCollisionGroups(CG.veh), this.body); };
    if (type === 'truck') { add(t.W, lo, 2.35, t.L * .98, 0); } else { add(t.W * .97, lo, mid, t.L * .98, 0); add(t.W * .78, mid - .1, t.H, t.L * .52, -.06 * t.L); }
    const c = this.ctl = G.world.createVehicleController(this.body); c.indexUpAxis = 1; c.setIndexForwardAxis = 2; const rest = .22; this.rest = rest;
    for (const [i, [z, s]] of [[t.ax[0], 1], [t.ax[0], -1], [t.ax[1], 1], [t.ax[1], -1]].entries()) { const x = s * (i < 2 && t.trF ? t.trF : t.tr); c.addWheel({ x, y: t.r + rest * .55, z }, { x: 0, y: -1, z: 0 }, { x: -1, y: 0, z: 0 }, rest, t.r); c.setWheelSuspensionStiffness(i, 34); c.setWheelSuspensionCompression(i, 2.6); c.setWheelSuspensionRelaxation(i, 3.4); c.setWheelMaxSuspensionTravel(i, .22); c.setWheelMaxSuspensionForce(i, t.mass * 60); c.setWheelFrictionSlip(i, 2.2); c.setWheelSideFrictionStiffness(i, 1); }
    this.spin = 0; this.skid = 0; G.vehicles.push(this);
  }
  get fwd() { return V(Math.sin(this.yaw), 0, Math.cos(this.yaw)); }
  enter(p) { this.driver = p; p.vehicle = this; p.state = 'drive'; p.body.setEnabled(false); p.act = null; p.move.set(0, 0, 0); this.syncDriver(); }
  exit(p) { const s = V(this.t.W / 2 + .55, .1, this.t.seat[2]), q = this.group.quaternion; let o = this.group.localToWorld(s.clone()); for (const k of [1, -1]) { s.x = k * (this.t.W / 2 + .55); o = this.group.localToWorld(s.clone()); if (!G.ray(this.pos.clone().setY(this.pos.y + 1), V(o.x - this.pos.x, 0, o.z - this.pos.z).normalize(), this.t.W / 2 + .8, CG.rayStatic)) break; } this.driver = null; p.vehicle = null; p.teleport(o.x, Math.max(.2, o.y), o.z, this.yaw); }
  eject(p) { this.driver = null; p.vehicle = null; p.state = 'stand'; p.pos.copy(this.pos); }
  syncDriver() { const p = this.driver; if (!p) return; const s = this.t.seat; p.rootPos ??= V(); p.rootQuat ??= new THREE.Quaternion(); p.rootPos.set(s[0], s[1] + .17 - p.b.bones[0].userData.rest.y * p.size, s[2] - .10).applyQuaternion(this.group.quaternion).add(this.group.position); p.rootQuat.copy(this.group.quaternion); p.pos.copy(this.group.position); p.yaw = this.yaw; p.vel.copy(this.vel); }
  horn() { if (this.hornT > 0) return; this.hornT = rand(1.2, 3); G.sfx?.(this.type === 'truck' ? 'hornT' : this.type === 'auto' ? 'hornA' : 'horn', this.pos, .7); }
  damage(d, by) { if (this.dead) return; this.hp -= d; this.u.uDmg.value = clamp(1 - this.hp / 100, 0, 1) * .8; if (this.hp <= 0) { this.dead = true; this.fuse = 1.6; this.killer = by; } }
  tick(dt) {
    const t = this.t, c = this.ctl, b = this.body; this.hornT -= dt; const v = b.linvel(), r = b.rotation(); _q.set(r.x, r.y, r.z, r.w); _v.set(0, 0, 1).applyQuaternion(_q); this.yaw = Math.atan2(_v.x, _v.z); this.speed = v.x * _v.x + v.y * _v.y + v.z * _v.z; const sp = Math.abs(this.speed); this.up = _v.set(0, 1, 0).applyQuaternion(_q).y;
    if (this.ai && !this.dead) this.ai.think(this, dt); if (this.dead) { this.throttle = 0; this.brake = .3; }
    const maxS = lerp(.62, .10, smooth(0, 26, sp)) * (t.three ? .8 : 1); this.steerA = damp(this.steerA ?? 0, clamp(this.steer, -1, 1) * maxS, 9, dt); let e = 0, br = this.brake * t.mass * .055;
    if (this.throttle > 0) e = this.speed < -1 ? 0 : this.throttle * t.force * (1 - smooth(t.top * .7, t.top, this.speed)) * (this.boost > 0 ? 1.8 : 1); else if (this.throttle < 0) { if (this.speed > 1.5) br = Math.max(br, t.mass * .055); else e = this.throttle * t.force * .55 * (1 - smooth(7, 11, -this.speed)); } if (this.throttle > 0 && this.speed < -1) br = t.mass * .05; if (!this.throttle && !this.brake) br = t.mass * (this.driver ? .003 : .02);
    for (let i = 0; i < 4; i++) { const rear = i > 1; c.setWheelSteering(i, rear ? 0 : this.steerA); c.setWheelEngineForce(i, rear ? e / 2 : 0); c.setWheelBrake(i, rear && this.hand ? t.mass * .035 : br * (rear ? .7 : 1)); c.setWheelFrictionSlip(i, rear ? (this.hand ? .75 : 1.95) : 2.15); }
    c.updateVehicle(dt, undefined, CG.rayGround, k => k.parent()?.handle !== b.handle && !(k.parent()?.isDynamic() && !k.parent()?.userData?.vehicle)); let g = 0; for (let i = 0; i < 4; i++) g += c.wheelIsInContact(i) ? 1 : 0; this.air = g ? 0 : this.air + dt; this.ground = g;
    if (g > 2) { const k = -.35 * sp * sp * t.mass / 700; b.applyImpulse({ x: 0, y: k * dt * 4, z: 0 }, true); } // a little downforce keeps it on the road
    else if (this.driver === G.player && this.air > .15 && !this.dead) { const a = b.angvel(); b.setAngvel({ x: a.x * .985, y: a.y + this.steer * .05, z: a.z * .985 }, true); }
    const nv = b.linvel(), dv = Math.hypot(nv.x - this.pvel.x, nv.y - this.pvel.y, nv.z - this.pvel.z); if (dv > 4.2 && this.pvel.lengthSq() > 9) { G.onCrash?.(this, dv); this.damage(dv * (this.driver === G.player ? 1.0 : 1.7), this.lastHit); } this.pvel.set(nv.x, nv.y, nv.z); this.vel.copy(this.pvel);
    const side = Math.abs(nv.x * Math.cos(this.yaw) - nv.z * Math.sin(this.yaw)); this.skid = g > 1 && (side > 2.6 || (this.hand && sp > 5)) ? Math.min(1, side / 7 + (this.hand ? .3 : 0)) : 0;
    if (this.up < .35 && sp < 2.5) { this.flipT += dt; if (this.flipT > (this.driver === G.player ? 1.1 : 3)) { const p = b.translation(); b.setTranslation({ x: p.x, y: p.y + 1.1, z: p.z }, true); b.setRotation(_q.setFromAxisAngle(Y, this.yaw), true); b.setAngvel({ x: 0, y: 0, z: 0 }, true); this.flipT = 0; } } else this.flipT = 0;
    if (this.dead && (this.fuse -= dt) <= 0 && !this.boomed) { this.boomed = true; G.explode?.(this.pos.clone().setY(this.pos.y + .6), 7, this.killer, this); }
    if (sp > 3.2) G.runOver?.(this, dt);
  }
  sync(dt) {
    const p = this.body.translation(), r = this.body.rotation(), g = this.group; g.position.set(p.x, p.y, p.z); g.quaternion.set(r.x, r.y, r.z, r.w); g.updateMatrixWorld(); this.pos.set(p.x, p.y, p.z);
    this.u.uBrk.value = this.brake > .1 || this.throttle < 0 && this.speed > 1 || this.hand ? 1 : 0; this.u.uHead.value = this.dead ? 0 : (this.driver || this.ai) ? .15 + sky.night.value * .85 : 0; this.u.uBeac.value = this.siren;
    this.spin += this.speed / this.t.r * dt; const w = wheels[this.type], t = this.t; if (!w) return;
    for (let i = 0; i < 4; i++) { if (t.three && i === 1) continue; const s = i % 2 ? -1 : 1, rear = i > 1, x = t.three && !rear ? 0 : s * t.tr, l = this.ctl.wheelSuspensionLength(i) ?? this.rest; _p.set(x, t.r + this.rest * .55 - l, t.ax[rear ? 1 : 0]).applyQuaternion(g.quaternion).add(g.position); _q.copy(g.quaternion); if (!rear) _q.multiply(_q2.setFromAxisAngle(Y, this.steerA ?? 0)); _q.multiply(_q2.setFromAxisAngle(X, this.spin)); w.setMatrixAt(w.count++, _m.compose(_p, _q, _s)); }
    this.syncDriver();
  }
  place(x, z, yaw, y = .05) { const b = this.body; b.setTranslation({ x, y, z }, true); b.setRotation(_q.setFromAxisAngle(Y, yaw), true); b.setLinvel({ x: 0, y: 0, z: 0 }, true); b.setAngvel({ x: 0, y: 0, z: 0 }, true); this.pvel.set(0, 0, 0); this.yaw = yaw; this.pos.set(x, y, z); }
  dispose() { if (this.gone) return; const p = this.driver; if (p) { this.eject(p); if (p === G.player) { p.body.setEnabled(true); p.teleport(this.pos.x, this.pos.y + 1, this.pos.z, p.yaw); } else G.removePerson(p); } G.world.removeVehicleController(this.ctl); G.world.removeRigidBody(this.body); G.scene.remove(this.group); G.dynamic.splice(G.dynamic.indexOf(this.group), 1); G.vehicles.splice(G.vehicles.indexOf(this), 1); this.bodyMesh.material.dispose(); this.gone = true; }
}
export function syncVehicles(dt) { for (const w of Object.values(wheels)) w.count = 0; for (const v of G.vehicles) v.sync(dt); for (const w of Object.values(wheels)) w.instanceMatrix.needsUpdate = true; }

// ---------- traffic ----------
const PIT = 58, NN = 5, nodeP = i => (i - 2) * PIT, DX = [0, 1, 0, -1], DZ = [1, 0, -1, 0], LANE = 3.2; // direction 0 +z, 1 +x, 2 -z, 3 -x; drive on the left
const lane = (i, j, d, back) => V(nodeP(i) + DZ[d] * LANE + DX[d] * back, 0, nodeP(j) - DX[d] * LANE + DZ[d] * back);
export class Driver {
  constructor(o = {}) { this.path = []; this.cruise = o.cruise ?? rand(7, 10.5); this.stuck = 0; this.rev = 0; this.chase = o.chase ?? null; this.temper = rand(); this.wait = 0; }
  static spawn(type, i, j, d, o) { const p = lane(i, j, d, rand(14, 40)), v = new Vehicle(type, p, Math.atan2(DX[d], DZ[d]), o); v.ai = new Driver(o); v.ai.at = [i + DX[d], j + DZ[d], d]; v.ai.route(); return v; }
  route() { let [i, j, d] = this.at; while (this.path.length < 7) { this.path.push(lane(i, j, d, -11)); let opt = [d, d, (d + 1) % 4, (d + 3) % 4].filter(k => i + DX[k] >= 0 && i + DX[k] < NN && j + DZ[k] >= 0 && j + DZ[k] < NN); const n = pick(opt), a = lane(i, j, d, -9), b = lane(i, j, n, 9); if (n !== d) { const c = V(DX[d] ? b.x : a.x, 0, DX[d] ? a.z : b.z); for (const t of [.25, .5, .75]) this.path.push(V((1 - t) ** 2 * a.x + 2 * t * (1 - t) * c.x + t * t * b.x, 0, (1 - t) ** 2 * a.z + 2 * t * (1 - t) * c.z + t * t * b.z)); } this.path.push(b); this.path.push(lane(i, j, n, 29)); i += DX[n]; j += DZ[n]; d = n; } this.at = [i, j, d]; }
  reset(v) { const x = clamp(Math.round(v.pos.x / PIT) + 2, 0, 4), z = clamp(Math.round(v.pos.z / PIT) + 2, 0, 4); let best = null, bd = 1e9; for (let d = 0; d < 4; d++) { if (x + DX[d] < 0 || x + DX[d] >= NN || z + DZ[d] < 0 || z + DZ[d] >= NN) continue; const p = lane(x, z, d, 16), f = v.fwd, s = dist2(p, v.pos) - 12 * (f.x * DX[d] + f.z * DZ[d]); if (s < bd) { bd = s; best = d; } } this.path = [lane(x, z, best, 14), lane(x, z, best, 29)]; this.at = [x + DX[best], z + DZ[best], best]; this.route(); }
  think(v, dt) {
    if (!this.chase && !this.at) this.reset(v); if (!this.chase && this.path.length < 6) this.route(); const p = v.pos, f = v.fwd; let tgt, want = this.cruise, tp;
    if (this.chase) { const c = this.chase; tp = c.vehicle ? c.vehicle.pos : c.pos; const d = dist2(tp, p); tgt = _p.copy(tp).addScaledVector(c.vel ?? _v.set(0, 0, 0), clamp(d / 18, 0, .9)); const clear = !G.ray(V(p.x, p.y + .8, p.z), V(tp.x - p.x, 0, tp.z - p.z).normalize(), Math.min(d, 60), CG.rayStatic); if (!clear) { tgt = this.streetTo(p, tp) ?? tgt; } want = clear ? (d < 7 && !c.vehicle ? 5 : 24) : 15; }
    else { while (this.path.length > 2 && (dist2(this.path[0], p) < 4.5 || ((this.path[0].x - p.x) * (this.path[1].x - this.path[0].x) + (this.path[0].z - p.z) * (this.path[1].z - this.path[0].z)) < 0 && dist2(this.path[0], p) < 14)) this.path.shift(); tgt = this.path[0]; const d = dist2(tgt, p); if (d < 6 && this.path[1]) tgt = _p.lerpVectors(this.path[0], this.path[1], (6 - d) / 12); const a1 = Math.atan2(this.path[1].x - this.path[0].x, this.path[1].z - this.path[0].z); if (Math.abs(wrap(a1 - v.yaw)) > .35 && d < 16) want = Math.min(want, 5); if (d > 45) this.reset(v); }
    const ang = wrap(Math.atan2(tgt.x - p.x, tgt.z - p.z) - v.yaw); v.steer = clamp(ang * 2.0, -1, 1); want *= 1 - .55 * Math.min(1, Math.abs(ang));
    if (!this.chase || dist2(tp, p) > 14) { // look where you are going
      const L = 3.5 + v.len / 2 + Math.max(0, v.speed) * .9; let gap = 99, who = null; const see = (o, r) => { const dx = o.x - p.x, dz = o.z - p.z, a = dx * f.x + dz * f.z; if (a < 0 || a > L + r) return false; const s = Math.abs(dx * f.z - dz * f.x); return s < v.t.W / 2 + r ? a - r - v.len / 2 : false; };
      for (const o of G.vehicles) if (o !== v) { const g = see(o.pos, 1.15 + o.len * .12); if (g !== false && g < gap && !(this.chase && o.speed > 5)) { gap = g; who = o; } } if (!this.chase) for (const o of G.people) if (o.state !== 'drive' && o.far < 70) { const g = see(o.pos, .55); if (g !== false && g < gap) { gap = g; who = o; } } for (const o of G.cows ?? []) { const g = see(o.pos, 1.2); if (g !== false && g < gap) { gap = g; who = o; } }
      if (who) { want = Math.min(want, Math.max(0, (gap - 1.2) * 1.5)); if (gap < 3.5) { this.wait += dt; if (this.wait > 1.1 && Math.random() < dt * 1.2) v.horn(); } if (this.wait > (this.chase ? 1.6 : 7)) { this.rev = 1.1; this.wait = this.chase ? 0 : 2; if (this.chase) this.fails++; } } else this.wait = Math.max(0, this.wait - dt); }
    if (this.panic > 0) { this.panic -= dt; want = Math.max(want, 16); }
    if (this.rev > 0) { this.rev -= dt; v.throttle = -.8; v.brake = 0; v.steer *= -1; return; }
    const e = want - v.speed; v.throttle = e > .3 ? clamp(e * .35, .15, 1) : 0; v.brake = e < -1 || want < .4 ? clamp(-e * .3 + .15, 0, 1) : 0; v.hand = 0;
    if (Math.abs(v.speed) < .7 && want > 2) { this.stuck += dt; if (this.stuck > 1.8) { this.rev = rand(.9, 1.7); this.stuck = 0; if (++this.fails > 4 && !this.chase) { this.fails = 0; this.reset(v); } } } else { this.stuck = 0; if (v.speed > 4) this.fails = 0; }
  }
  fails = 0;
  streetTo(p, t) { // aim along the road grid until the target is in sight
    const rx = Math.round(p.x / PIT) * PIT, rz = Math.round(p.z / PIT) * PIT, onX = Math.abs(p.x - rx) < 7.5, onZ = Math.abs(p.z - rz) < 7.5; if (onX && onZ) { const tx = clamp(Math.round(t.x / PIT), -2, 2) * PIT, tz = clamp(Math.round(t.z / PIT), -2, 2) * PIT; return Math.abs(t.x - p.x) > Math.abs(t.z - p.z) ? V(tx === rx ? rx + Math.sign(t.x - rx) * PIT / 2 : tx, 0, rz) : V(rx, 0, tz === rz ? rz + Math.sign(t.z - rz) * PIT / 2 : tz); } if (onX) return V(rx, 0, Math.round((t.z > p.z ? Math.ceil(p.z / PIT + .13) : Math.floor(p.z / PIT - .13))) * PIT); if (onZ) return V((t.x > p.x ? Math.ceil(p.x / PIT + .13) : Math.floor(p.x / PIT - .13)) * PIT, 0, rz); return V(rx, 0, p.z); }
}
export function trafficTick() { // keep the streets busy near the player without anyone seeing cars appear
  const f = G.focus, T = G.traffic; if (!T || !f) return; const mine = G.vehicles.filter(v => v.ai && !v.ai.chase && v.driver !== G.player); for (const v of [...G.vehicles]) { if (v === G.player?.vehicle || v.keep) continue; const d = dist2(v.pos, f); if ((v.boomed && (v.rot = (v.rot ?? 0) + .5) > 14) || (d > 125 && !v.ai) || (v.abandoned && d > 70)) { v.dispose(); } }
  if (mine.length < T.max) for (let k = 0; k < 12; k++) { const i = Math.random() * NN | 0, j = Math.random() * NN | 0, d = Math.random() * 4 | 0; if (i + DX[d] < 0 || i + DX[d] >= NN || j + DZ[d] < 0 || j + DZ[d] >= NN) continue; const p = lane(i, j, d, 27), D = dist2(p, f); if (D < (T.fill ? 14 : 62) || G.vehicles.some(v => dist2(v.pos, p) < 16)) continue; const v = Driver.spawn(pick(T.mix), i, j, d); v.ai.driver = 1; G.fillDriver?.(v); break; }
}
