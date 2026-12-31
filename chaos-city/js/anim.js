// Acting poses set by joint angles (holding a phone, driving, arguing). Walking, fighting and dancing are recorded clips, see clips.js.
import { lerp, smooth } from './core.js';
export const KEYS = ['hy', 'hx', 'hyaw', 'hz', 'sx', 'sy', 'sz', 'cx', 'cy', 'cz', 'nx', 'ny', 'nz', 'cl', 'cr', 'aLx', 'aLy', 'aLz', 'eL', 'fLy', 'aRx', 'aRy', 'aRz', 'eR', 'fRy', 'wLx', 'wRx', 'gL', 'gR', 'lLx', 'lLy', 'lLz', 'kL', 'ftL', 'toL', 'lRx', 'lRy', 'lRz', 'kR', 'ftR', 'toR', 'lift'];
export const zero = () => Object.fromEntries(KEYS.map(k => [k, 0]));

export function acts(T, act, t, a, S) {
  const s = Math.sin, c = Math.cos;
  switch (act) {
    case 'pockets': T.aLx = T.aRx = .36; T.aLz = T.aRz = .2; T.eL = T.eR = -.98; T.aLy = T.aRy = -.3; T.gL = T.gR = .7; T.cl = T.cr = .05; break;
    case 'dance': { const b = t * 7.6; T.hy = -.05 + Math.abs(s(b)) * .05; T.hz = s(b) * .13; T.sz = -s(b) * .1; T.cz = -s(b) * .12; T.aLx = -.7 + s(b) * .5; T.aRx = -.7 - s(b) * .5; T.aLz = T.aRz = .5; T.eL = -1.7 + s(b * 2) * .3; T.eR = -1.7 - s(b * 2) * .3; T.lLx = -.25 - Math.max(0, s(b)) * .5; T.kL = .4 + Math.max(0, s(b)) * .7; T.lRx = -.25 - Math.max(0, -s(b)) * .5; T.kR = .4 + Math.max(0, -s(b)) * .7; T.nz = s(b) * .15; T.nx = .05 + c(b * 2) * .1; T.gL = T.gR = 1.2; break; }
    case 'argue': { const g = s(t * 5.1) * .5 + s(t * 3.3) * .5; T.aRx = -.9 + g * .25; T.eR = -1.2 + g * .35; T.aRz = .3; T.aRy = -.2; T.aLx = -.5 - g * .2; T.eL = -1.1 - g * .3; T.aLz = .35; T.cx = .1 + g * .04; T.nx = .02 + g * .07; T.ny = s(t * 2.3) * .15; T.gR = .55; T.gL = .8; break; }
    case 'explain': { const g = s(t * 2.6) * .5 + .5, h = s(t * 1.7); T.aLx = -.32; T.aRx = -.5 - g * .2; T.aLz = .2; T.aRz = .22; T.eL = -1.25; T.eR = -1.35 + h * .25; T.aLy = T.aRy = -.25; T.gL = .7; T.gR = .55; T.nz = h * .06; T.nx = -.03; break; }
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
    case 'bat': T.lLx = T.lRx = -.42; T.kL = T.kR = .72; T.lLz = T.lRz = .16; T.sx = .34; T.cx = .12; T.aLx = -.62 + s(t * 7) * .05; T.aRx = -.50 + s(t * 7) * .05; T.aLz = -.24; T.aRz = -.06; T.eL = -.42; T.eR = -.52; T.gL = T.gR = 1.5; T.ny = 1.15; T.nx = -.25; T.nz = -.1; break;
    case 'swing': { const u = smooth(0, .20, a), k = smooth(.18, .52, a), o = smooth(.82, 1, a), z = (p, q, r) => lerp(lerp(p, q, u), r, k) * (1 - o) + p * o; T.lLx = z(-.42, -.3, -.75); T.lRx = z(-.42, -.5, .25); T.kL = z(.72, .5, .6); T.kR = z(.72, .8, .35); T.lLz = .2; T.lRz = .16; T.sx = z(.34, .22, .12); T.cx = .06; T.cy = z(0, -.75, .85); T.sy = z(0, -.35, .45); T.aLx = z(-.62, -1.15, -2.0); T.aRx = z(-.50, -1.25, -1.75); T.aLz = z(-.24, -.5, .1); T.aRz = z(-.06, .15, -.55); T.eL = z(-.42, -.55, -.45); T.eR = z(-.52, -1.1, -.35); T.gL = T.gR = 1.5; T.ny = z(1.15, 1.3, .35); break; }
    case 'drum': { const q = t * 13, l = Math.max(0, s(q)), r = Math.max(0, s(q * 1.5 + 1)); T.aLx = T.aRx = -.72; T.aLz = .52 + l * .16; T.aRz = .52 + r * .16; T.eL = -1.35 - l * .35; T.eR = -1.35 - r * .35; T.aLy = T.aRy = -.35; T.gL = T.gR = .9; T.lift = Math.abs(s(q * .5)) * .07; T.kL = T.kR = .2; T.lLx = T.lRx = -.1; T.cz = s(q * .5) * .1; T.nz = s(q * .5) * .14; T.sx = -.08; break; }
    case 'ride': T.lLx = T.lRx = -1.18; T.kL = T.kR = 1.42; T.lLz = T.lRz = .16; T.aLx = T.aRx = -.98; T.eL = T.eR = -.42; T.aLy = T.aRy = -.05; T.aLz = T.aRz = .10; T.gL = T.gR = 1.3; T.sx = .10; T.nx = -.06; T.ny = (S?.steer ?? 0) * -.4; break;
    case 'pillion': T.lLx = T.lRx = -1.2; T.kL = T.kR = 1.5; T.lLz = T.lRz = .26; T.aLx = T.aRx = -.75; T.eL = T.eR = -.95; T.aLy = T.aRy = -.4; T.gL = T.gR = .7; T.sx = .05; T.ny = s(t * .6) * .35; break;
    case 'lean': T.sx = -.12; T.cx = -.06; T.lLx = -.35; T.kL = .3; T.lRx = -.2; T.aLx = T.aRx = -.35; T.eL = T.eR = -1.9; T.aLy = T.aRy = -.6; T.nx = .15; T.ny = s(t * .5) * .4; break;
  }
}
