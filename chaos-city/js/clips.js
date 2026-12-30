// Recorded human movement: loads the clips, blends them, and knows how high each frame should float above the floor.
import { THREE, lerp } from './core.js';
import { B } from './human.js';
export const CB = ['hips', 'spine', 'chest', 'neck', 'head', 'armL', 'foreL', 'armR', 'foreR', 'thighL', 'shinL', 'footL', 'thighR', 'shinR', 'footR'], CI = CB.map(n => B[n]), N = CB.length;
export const CL = {}; const TH = .445, SH = .452, LEG = TH + SH, AN = .08;

const raw = (s, k) => { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < u.length; i++) u[i] = b.charCodeAt(i); const a = new Int16Array(u.buffer), f = new Float32Array(a.length); for (let i = 0; i < f.length; i++) f[i] = a[i] / k; return f; };
const _q = new THREE.Quaternion(), _r = new THREE.Quaternion(), _v = new THREE.Vector3(), _w = new THREE.Vector3();
// lowest point of either shoe below the hips, for one frame
function low(q, o) { let lo = 0; for (const t of [9, 12]) { _q.fromArray(q, o); _r.fromArray(q, o + t * 4); _q.multiply(_r); _w.set(0, -.055, 0).applyQuaternion(_r.fromArray(q, o)); _w.add(_v.set(0, -TH, 0).applyQuaternion(_q)); _q.multiply(_r.fromArray(q, o + t * 4 + 4)); _w.add(_v.set(0, -SH, 0).applyQuaternion(_q)); _q.multiply(_r.fromArray(q, o + t * 4 + 8)); for (const z of [-.07, .17]) lo = Math.min(lo, _w.y + _v.set(0, -AN, z).applyQuaternion(_q).y); } return lo; }
export async function loadClips() {
  const j = await fetch(new URL('../anim/clips.json', import.meta.url)).then(r => r.json());
  for (const [name, c] of Object.entries(j.clips)) {
    const q = raw(c.q, 32767), h = raw(c.h, 8000), n = c.n, up = new Float32Array(n); let mn = 9; for (let i = 0; i < n; i++) { up[i] = h[i * 3 + 1] * LEG + low(q, i * 60); mn = Math.min(mn, up[i]); } for (let i = 0; i < n; i++) up[i] = Math.max(0, up[i] - mn - .02);
    const mean = new Float32Array(60); for (let k = 0; k < 60; k += 4) { for (let i = 0; i < n; i++) for (let c = 0; c < 4; c++) mean[k + c] += q[i * 60 + k + c]; const l = Math.hypot(mean[k], mean[k + 1], mean[k + 2], mean[k + 3]); for (let c = 0; c < 4; c++) mean[k + c] /= l; }
    // phase zero = left thigh furthest forward, so walk and run can be mixed
    let ph = 0, best = 9; if (c.loop) for (let i = 0; i < n; i++) { const a = q[i * 60 + 36]; if (a < best) { best = a; ph = i / n; } }
    CL[name] = { name, n, q, h, up, mean, ph, loop: !!c.loop, dur: (c.loop ? n : n - 1) / j.fps, sp: c.sp, stride: c.sp * n / j.fps };
  } return CL;
}
export const newPose = () => ({ q: new Float32Array(60), x: 0, z: 0, up: 0, y: 0, w: 0 });
// add weight w of clip c at time u (0..1) into pose P; amp exaggerates or calms the movement around its average
export function mix(P, c, u, w, amp = 1) {
  if (w <= .001) return; const n = c.n; let f = c.loop ? ((u % 1) + 1) % 1 * n : Math.min(.99999, Math.max(0, u)) * (n - 1); const i = f | 0, j = c.loop ? (i + 1) % n : Math.min(n - 1, i + 1), a = i * 60, b = j * 60, q = c.q, o = P.q; f -= i; const g = 1 - f, first = P.w === 0; if (first) { o.fill(0); P.x = P.z = P.up = P.y = 0; }
  for (let k = 0; k < 60; k += 4) {
    let s = q[a + k] * q[b + k] + q[a + k + 1] * q[b + k + 1] + q[a + k + 2] * q[b + k + 2] + q[a + k + 3] * q[b + k + 3] < 0 ? -f : f, x = q[a + k] * g + q[b + k] * s, y = q[a + k + 1] * g + q[b + k + 1] * s, z = q[a + k + 2] * g + q[b + k + 2] * s, e = q[a + k + 3] * g + q[b + k + 3] * s;
    if (amp !== 1) { const m = c.mean, d = x * m[k] + y * m[k + 1] + z * m[k + 2] + e * m[k + 3] < 0 ? -1 : 1, h = 1 - amp; x = x * amp + m[k] * h * d; y = y * amp + m[k + 1] * h * d; z = z * amp + m[k + 2] * h * d; e = e * amp + m[k + 3] * h * d; }
    const l = w / Math.sqrt(x * x + y * y + z * z + e * e), t = (o[k] * x + o[k + 1] * y + o[k + 2] * z + o[k + 3] * e < 0 ? -1 : 1) * l; o[k] += x * t; o[k + 1] += y * t; o[k + 2] += z * t; o[k + 3] += e * t;
  }
  const h = c.h; P.x += lerp(h[i * 3], h[j * 3], f) * w; P.y += lerp(h[i * 3 + 1], h[j * 3 + 1], f) * w; P.z += lerp(h[i * 3 + 2], h[j * 3 + 2], f) * w; P.up += lerp(c.up[i], c.up[j], f) * w; P.w += w;
}
export function done(P) { const q = P.q; for (let k = 0; k < 60; k += 4) { const l = 1 / (Math.sqrt(q[k] * q[k] + q[k + 1] * q[k + 1] + q[k + 2] * q[k + 2] + q[k + 3] * q[k + 3]) || 1); q[k] *= l; q[k + 1] *= l; q[k + 2] *= l; q[k + 3] *= l; } if (P.w) { const l = 1 / P.w; P.x *= l; P.y *= l; P.z *= l; P.up *= l; } P.w = 0; return P; }
