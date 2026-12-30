// Pose library: gait curves are standard published joint angles for human walking and running (degrees, every 5% of a stride).
import { clamp, lerp, smooth } from './core.js';
const D = Math.PI / 180;
const WALK = { hip: [30, 29, 25, 20, 15, 10, 5, 0, -4, -8, -10, -8, -1, 9, 19, 26, 31, 34, 34, 32], knee: [5, 11, 17, 18, 15, 11, 8, 6, 6, 9, 15, 25, 38, 51, 60, 61, 52, 35, 16, 5], ank: [0, -4, -2, 2, 5, 7, 8, 9, 10, 9, 3, -9, -18, -15, -7, -1, 1, 1, 1, 0], toe: [8, 2, 0, 0, 0, 0, 0, 2, 6, 14, 26, 30, 12, 2, 0, 0, 0, 4, 8, 10] };
const RUN = { hip: [40, 38, 33, 25, 16, 7, -1, -8, -12, -10, -1, 12, 26, 40, 52, 58, 58, 53, 47, 43], knee: [20, 32, 42, 44, 40, 32, 22, 16, 18, 30, 50, 74, 95, 108, 110, 98, 76, 50, 29, 19], ank: [6, 12, 20, 24, 22, 12, -4, -20, -24, -16, -8, -2, 2, 4, 5, 5, 5, 4, 4, 5], toe: [5, 0, 0, 0, 0, 10, 24, 28, 12, 0, 0, 0, 0, 0, 0, 0, 0, 0, 4, 6] };
const at = (a, p) => { p = ((p % 1) + 1) % 1 * 20; const i = p | 0, f = p - i, a0 = a[(i + 19) % 20], a1 = a[i], a2 = a[(i + 1) % 20], a3 = a[(i + 2) % 20]; return a1 + .5 * f * (a2 - a0 + f * (2 * a0 - 5 * a1 + 4 * a2 - a3 + f * (3 * (a1 - a2) + a3 - a0))); };

export const KEYS = ['hy', 'hx', 'hyaw', 'hz', 'sx', 'sy', 'sz', 'cx', 'cy', 'cz', 'nx', 'ny', 'nz', 'cl', 'cr', 'aLx', 'aLy', 'aLz', 'eL', 'fLy', 'aRx', 'aRy', 'aRz', 'eR', 'fRy', 'wLx', 'wRx', 'gL', 'gR', 'lLx', 'lLy', 'lLz', 'kL', 'ftL', 'toL', 'lRx', 'lRy', 'lRz', 'kR', 'ftR', 'toR', 'lift'];
export const zero = () => Object.fromEntries(KEYS.map(k => [k, 0]));

export function gait(T, ph, sp, style = {}) {
  const r = smooth(2.6, 4.4, sp), amp = clamp(sp / 1.35, .45, 1.05), A = lerp(amp, clamp(sp / 5.2, .8, 1.12), r), mix = (k, p) => lerp(at(WALK[k], p), at(RUN[k], p), r) * D;
  for (const [s, o] of [['L', 0], ['R', .5]]) {
    const p = ph + o; T['l' + s + 'x'] = -mix('hip', p) * A; T['k' + s] = mix('knee', p) * lerp(1, A, .5); T['ft' + s] = -mix('ank', p) * A; T['to' + s] = -mix('toe', p) * A;
  }
  const c = Math.cos(ph * Math.PI * 2), s2 = Math.sin(ph * Math.PI * 2), c2 = Math.cos(ph * Math.PI * 4);
  T.hyaw = -c * lerp(.09, .13, r) * A; T.hz = -s2 * lerp(.055, .05, r); T.sy = -T.hyaw * .9; T.cy = c * lerp(.10, .26, r) * A; T.sz = s2 * .03; T.cz = s2 * .03; T.ny = -T.cy * .75 - T.hyaw - T.sy;
  T.sx = lerp(.02, .11, r); T.cx = lerp(.02, .13, r) + c2 * .012; T.nx = -lerp(.02, .16, r) - c2 * .01; T.hx = lerp(.03, .1, r); T.lift = r * (.035 + .035 * Math.max(0, -Math.cos(ph * Math.PI * 4 + .5)));
  if (style.pockets && r < .5) { T.aLx = .16 - c * .07; T.aRx = .16 + c * .07; }
  else {
    const sw = lerp(.38, .82, r) * A; T.aLx = lerp(.05, .22, r) + c * sw; T.aRx = lerp(.05, .22, r) - c * sw; T.eL = -lerp(.32, 1.62, r) + Math.max(-.3, -c) * lerp(-.02, -.28, r) * -1 * lerp(1, .8, r) + (c < 0 ? c * lerp(.32, .3, r) : 0); T.eR = -lerp(.32, 1.62, r) + (c > 0 ? -c * lerp(.32, .3, r) : 0);
    T.aLz = T.aRz = lerp(.09, .16, r); T.aLy = T.aRy = lerp(-.12, -.28, r); T.gL = T.gR = lerp(.45, 1.15, r);
  }
}

export function acts(T, act, t, a, S) {
  const s = Math.sin, c = Math.cos;
  switch (act) {
    case 'pockets': T.aLx = T.aRx = .36; T.aLz = T.aRz = .2; T.eL = T.eR = -.98; T.aLy = T.aRy = -.3; T.gL = T.gR = .7; T.cl = T.cr = .05; break;
    case 'dance': { const b = t * 7.6; T.hy = -.05 + Math.abs(s(b)) * .05; T.hz = s(b) * .13; T.sz = -s(b) * .1; T.cz = -s(b) * .12; T.aLx = -.7 + s(b) * .5; T.aRx = -.7 - s(b) * .5; T.aLz = T.aRz = .5; T.eL = -1.7 + s(b * 2) * .3; T.eR = -1.7 - s(b * 2) * .3; T.lLx = -.25 - Math.max(0, s(b)) * .5; T.kL = .4 + Math.max(0, s(b)) * .7; T.lRx = -.25 - Math.max(0, -s(b)) * .5; T.kR = .4 + Math.max(0, -s(b)) * .7; T.nz = s(b) * .15; T.nx = .05 + c(b * 2) * .1; T.gL = T.gR = 1.2; break; }
    case 'argue': { const g = s(t * 5.1) * .5 + s(t * 3.3) * .5; T.aRx = -.9 + g * .25; T.eR = -1.2 + g * .35; T.aRz = .3; T.aRy = -.2; T.aLx = -.5 - g * .2; T.eL = -1.1 - g * .3; T.aLz = .35; T.cx = .1 + g * .04; T.nx = .02 + g * .07; T.ny = s(t * 2.3) * .15; T.gR = .3; T.gL = .5; break; }
    case 'explain': { const g = s(t * 2.6) * .5 + .5, h = s(t * 1.7); T.aLx = -.32; T.aRx = -.5 - g * .2; T.aLz = .2; T.aRz = .22; T.eL = -1.25; T.eR = -1.35 + h * .25; T.aLy = T.aRy = -.25; T.gL = .3; T.gR = .2; T.nz = h * .06; T.nx = -.03; break; }
    case 'point': T.aRx = -1.5; T.aRz = .05; T.eR = -.08; T.gR = 1.3; T.cy = -.2; T.aLz = .14; T.eL = -.25; break;
    case 'phone': T.aRx = -.62; T.eR = -1.75; T.aRy = -.35; T.nx = .4; T.aRz = .08; T.gR = .9; T.aLz = .1; T.eL = -.2; break;
    case 'call': T.aRx = -.9; T.aRz = .55; T.eR = -2.35; T.gR = 1; T.nz = -.12; T.aLz = .1; T.eL = -.2; break;
    case 'hold': T.aLx = T.aRx = -1.35; T.aLz = T.aRz = -.08; T.eL = T.eR = -.5; T.gL = T.gR = 1; break;
    case 'lift': T.aLx = T.aRx = -2.75; T.aLz = T.aRz = .2; T.eL = T.eR = -.35; T.cx = -.08; T.gL = T.gR = .8; break;
    case 'throw': { const k = smooth(.08, .42, a), o = smooth(.6, 1, a); T.aRx = lerp(lerp(-2.6, -.3, k), 0, o); T.aLx = lerp(lerp(-2.6, -.3, k), 0, o); T.eR = T.eL = lerp(-1, -.2, k); T.cx = lerp(-.25, .42, k) * (1 - o); T.sx = lerp(-.12, .25, k) * (1 - o); T.lLx = -.5 * (1 - o); T.kL = .5 * (1 - o); T.lRx = .3 * (1 - o); break; }
    case 'cower': T.aLx = T.aRx = -2.3; T.eL = T.eR = -2.1; T.aLz = T.aRz = .3; T.cx = .45; T.sx = .3; T.lLx = T.lRx = -1.25; T.kL = T.kR = 1.9; T.ftL = T.ftR = -.65; T.nx = .35; T.gL = T.gR = .3; break;
    case 'handsup': T.aLx = T.aRx = -.25; T.aLz = T.aRz = 2.35; T.eL = T.eR = -.75 + s(t * 9) * .08; T.gL = T.gR = .05; T.cx = -.05; break;
    case 'cheer': { const k = Math.abs(s(t * 7)); T.aLz = T.aRz = 2.5; T.aLx = T.aRx = -.35; T.eL = T.eR = -.4 - k * .5; T.lift = k * .06; T.gL = T.gR = 1.2; break; }
    case 'clap': { const k = Math.abs(s(t * 10)); T.aLx = T.aRx = -.85; T.eL = T.eR = -1.15; T.aLy = T.aRy = -.55 + k * .4; T.aLz = T.aRz = -.02; T.gL = T.gR = .1; break; }
    case 'shrug': T.aLz = T.aRz = .42; T.eL = T.eR = -1.45; T.aLy = T.aRy = .75; T.cl = T.cr = .28; T.nz = .16; T.gL = T.gR = .05; break;
    case 'burst': { const k = smooth(0, .3, a) * (1 - smooth(.75, 1, a)); T.aLz = T.aRz = 1.45 * k; T.aLx = T.aRx = -.35 * k; T.cx = -.28 * k; T.nx = -.3 * k; T.eL = T.eR = -.3; T.gL = T.gR = .05; T.lift = .02; break; }
    case 'adjust': { const k = smooth(0, .25, a) * (1 - smooth(.7, 1, a)); T.aRx = -.95 * k; T.eR = -2.25 * k - .2; T.aRy = -.5 * k; T.aRz = .12; T.gR = .9; T.nx = .1 * k; break; }
    case 'sit': T.lLx = T.lRx = -1.5; T.kL = T.kR = 1.5; T.hy = -.42; T.aLx = T.aRx = -.55; T.eL = T.eR = -.75; T.lLz = T.lRz = .1; break;
    case 'drive': T.lLx = T.lRx = -1.32; T.kL = T.kR = 1.15; T.lLz = T.lRz = .12; T.aLx = T.aRx = -.85; T.eL = T.eR = -.75; T.aLy = T.aRy = -.12; T.aLz = T.aRz = .06; T.gL = T.gR = 1.3; T.sx = -.08; T.cy = (S?.steer ?? 0) * -.12; T.ny = (S?.steer ?? 0) * -.5; break;
    case 'lean': T.sx = -.12; T.cx = -.06; T.lLx = -.35; T.kL = .3; T.lRx = -.2; T.aLx = T.aRx = -.35; T.eL = T.eR = -1.9; T.aLy = T.aRy = -.6; T.nx = .15; T.ny = s(t * .5) * .4; break;
  }
}
// punches: right, left, right hook, front kick
export function strike(T, k, a) {
  const w = smooth(0, .22, a), h = smooth(.18, .4, a), o = smooth(.55, 1, a), g = (x, y) => lerp(lerp(0, x, w), y, h) * (1 - o);
  T.sx += .1 * (1 - o); T.lLx += -.3 * (1 - o); T.kL += .35 * (1 - o); T.lRx += .3 * (1 - o); T.kR += .3 * (1 - o); T.ftR += .3 * (1 - o); T.gL = T.gR = 1.5;
  if (k === 3) { T.lRx = g(-1.0, -1.65); T.kR = g(1.9, .12); T.ftR = -.2; T.lLx = -.1; T.kL = .25; T.sx = g(-.1, -.38); T.aLx = -.7; T.eL = -1.7; T.aRx = .3; T.eR = -1.2; T.aRz = .4; return; }
  const R = k !== 1, A = R ? 'R' : 'L', O = R ? 'L' : 'R', m = R ? 1 : -1;
  T['a' + O + 'x'] = -.75 * (1 - o); T['e' + O] = -2.1 * (1 - o) - .3 * o; T['a' + O + 'y'] = -.2;
  if (k === 2) { T['a' + A + 'x'] = g(-.6, -1.45); T['a' + A + 'z'] = g(.9, .55); T['a' + A + 'y'] = g(0, -1.0); T['e' + A] = g(-1.6, -1.25) - .2; }
  else { T['a' + A + 'x'] = g(.55, -1.52); T['e' + A] = lerp(g(-2.2, -.05), -.3, o); T['a' + A + 'z'] = g(.25, .02); T['a' + A + 'y'] = g(0, -.12); }
  T.cy = m * g(-.45, .62); T.sy = m * g(-.2, .3); T.hyaw = m * g(-.12, .25); T.ny = -T.cy * .8 - T.sy;
}
