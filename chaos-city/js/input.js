// Keyboard + mouse, gamepad, and touch, all turned into the same handful of intentions.
import { G, clamp } from './core.js';
const K = new Set(), I = G.input = { mx: 0, mz: 0, run: false, lookX: 0, lookY: 0, pressed: new Set(), held: new Set(), touch: false, pad: false, steer: 0, gas: 0, tx: 0, tz: 0 };
const KEY = { Space: 'jump', KeyF: 'grab', KeyE: 'use', KeyQ: 'power', KeyR: 'talk', KeyH: 'horn', KeyV: 'cam', KeyM: 'mute', Escape: 'pause', KeyP: 'pause', Tab: 'pause', Enter: 'skip', KeyT: 'time', KeyC: 'dodge', AltLeft: 'dodge', KeyX: 'dodge', KeyG: 'dhol' };
let el, last = null, lookT = 0;
export function initInput(canvas) {
  el = canvas; const press = n => { I.pressed.add(n); I.held.add(n); };
  addEventListener('keydown', e => { if (e.repeat) { if (['Space', 'Tab'].includes(e.code) || e.code.startsWith('Arrow')) e.preventDefault(); return; } if (['Space', 'Tab'].includes(e.code) || e.code.startsWith('Arrow')) if (G.mode === 'play' || G.mode === 'cut') e.preventDefault(); K.add(e.code); I.touch = false; if (KEY[e.code]) press(KEY[e.code]); });
  addEventListener('keyup', e => { K.delete(e.code); if (KEY[e.code]) I.held.delete(KEY[e.code]); }); addEventListener('blur', () => { K.clear(); I.held.clear(); });
  el.addEventListener('contextmenu', e => e.preventDefault());
  el.addEventListener('pointerdown', e => { if (e.pointerType === 'touch') { I.touch = true; touchDown(e); return; } if (G.mode !== 'play') { if (G.mode === 'cut') I.pressed.add('skip'); return; } if (document.pointerLockElement !== el) { lock(); if (I.wasLocked === undefined) { I.wasLocked = 1; } } last = [e.clientX, e.clientY]; press(e.button === 2 ? 'grab' : 'hit'); });
  addEventListener('pointerup', e => { if (e.pointerType === 'touch') { touchUp(e); return; } I.held.delete(e.button === 2 ? 'grab' : 'hit'); last = null; });
  addEventListener('pointermove', e => { if (e.pointerType === 'touch') { touchMove(e); return; } if (G.mode !== 'play') return; if (document.pointerLockElement === el) { I.lookX += e.movementX; I.lookY += e.movementY; } else if (last && e.buttons) { I.lookX += (e.clientX - last[0]) * 1.6; I.lookY += (e.clientY - last[1]) * 1.6; last = [e.clientX, e.clientY]; } }); addEventListener('pointercancel', touchUp);
  el.addEventListener('wheel', e => { G.cam.zoom = clamp((G.cam.zoom ?? 1) + Math.sign(e.deltaY) * .1, .6, 1.8); }, { passive: true });
  document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement && G.mode === 'play' && I.locked) G.pause?.(true); I.locked = document.pointerLockElement === el; });
}
export function lock() { try { const p = el.requestPointerLock?.(); p?.catch?.(() => {}); } catch {} }
export function unlockPointer() { I.locked = false; try { document.exitPointerLock?.(); } catch {} }
// touch: left half is a stick, right half looks around; buttons are DOM elements that call `tap`
let st = null, lk = null; const stick = () => document.getElementById('stick');
function touchDown(e) { if (G.mode === 'cut') { I.pressed.add('skip'); return; } if (e.clientX < innerWidth * .45 && !st) { st = { id: e.pointerId, x: e.clientX, y: e.clientY }; const s = stick(); s.style.cssText = `display:block;left:${st.x}px;top:${st.y}px`; } else if (!lk) lk = { id: e.pointerId, x: e.clientX, y: e.clientY }; }
function touchMove(e) { if (st?.id === e.pointerId) { const dx = (e.clientX - st.x) / 52, dy = (e.clientY - st.y) / 52, l = Math.hypot(dx, dy), k = l > 1 ? 1 / l : 1; I.tx = dx * k; I.tz = -dy * k; I.trun = l > 1.25; stick().firstElementChild.style.transform = `translate(${dx * k * 34}px,${dy * k * 34}px)`; } else if (lk?.id === e.pointerId) { I.lookX += (e.clientX - lk.x) * 2.6; I.lookY += (e.clientY - lk.y) * 2.2; lk.x = e.clientX; lk.y = e.clientY; } }
function touchUp(e) { if (st?.id === e.pointerId) { st = null; I.tx = I.tz = 0; I.trun = false; stick().style.display = 'none'; } if (lk?.id === e.pointerId) lk = null; }
export function tap(n, down) { if (down) { I.pressed.add(n); I.held.add(n); I.touch = true; } else I.held.delete(n); }
const pb = {}; const PAD = { 0: 'jump', 1: 'grab', 2: 'hit', 3: 'use', 4: 'horn', 5: 'power', 8: 'cam', 9: 'pause', 10: 'run', 12: 'talk' };
export function pollInput(dt) {
  const k = c => K.has(c) ? 1 : 0; I.mx = k('KeyD') + k('ArrowRight') - k('KeyA') - k('ArrowLeft'); I.mz = k('KeyW') + k('ArrowUp') - k('KeyS') - k('ArrowDown'); I.run = K.has('ShiftLeft') || K.has('ShiftRight'); I.hand = K.has('Space'); if (I.tx || I.tz) { I.mx = I.tx ?? 0; I.mz = I.tz ?? 0; I.run = I.trun; }
  let g = null; try { g = navigator.getGamepads?.()[0]; } catch {} if (g) { const d = v => Math.abs(v) < .16 ? 0 : v; const x = d(g.axes[0] ?? 0), y = d(g.axes[1] ?? 0); if (x || y) { I.mx = x; I.mz = -y; I.pad = true; } I.lookX += d(g.axes[2] ?? 0) * 1100 * dt; I.lookY += d(g.axes[3] ?? 0) * 700 * dt; I.gas = (g.buttons[7]?.value ?? 0) - (g.buttons[6]?.value ?? 0); if (I.pad && (g.buttons[7]?.pressed || g.buttons[10]?.pressed)) I.run = true; for (const [i, n] of Object.entries(PAD)) { const p = !!g.buttons[i]?.pressed; if (p && !pb[i]) { I.pressed.add(n); I.held.add(n); I.pad = true; } else if (!p && pb[i]) I.held.delete(n); pb[i] = p; } if (I.pad && I.held.has('jump')) I.hand = true; } else I.gas = 0;
  if (I.touch && I.held.has('jump')) I.hand = true; const l = Math.hypot(I.mx, I.mz); if (l > 1) { I.mx /= l; I.mz /= l; }
}
