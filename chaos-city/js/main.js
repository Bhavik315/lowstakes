// Boot, the main loop, menus and settings.
import { THREE, G, V, clamp, damp, rand, pick, dist2, lerp } from './core.js';
import RAPIER from '../vendor/rapier.js';
import { initRender, render, setQuality, setTime, resize, sky, film, captureEnv } from './render.js';
import { buildWorld, W } from './world.js';
import { loadHuman } from './human.js';
import { loadClips } from './clips.js';
import { initVehicles, syncVehicles, trafficTick, parkTick, Vehicle } from './vehicles.js';
import { initProps, tickProps, syncProps, scatter, Cow, prop } from './props.js';
import { initFx, fx, tickFx } from './fx.js';
import { CAST } from './cast.js';
import { initGame, gameTick, realTick, spawnBalls, respawn } from './game.js';
import { settle, crowdTick, seatDriver } from './brains.js';
import { baraat, baraatTick } from './baraat.js';
import { makePlayer, control, afterPhysics, camera, cutTo } from './player.js';
import { initInput, pollInput, lock, unlockPointer } from './input.js';
import { initUI, tickUI } from './ui.js';
import { loadAudio, loadMore, unlock, tickAudio, music, say, setMute, pauseAudio, audio } from './audio.js';
import { tickVoices } from './voices.js';
import { residents, residentsTick } from './jobs2.js';
import { missionTick, trailer, fadeTick, DARES, dareState, progress, loadDone, stop, DONE_RESET } from './missions.js';

const $ = q => document.querySelector(q), Q = new URLSearchParams(location.search), KEY = 'chaos-city-1'; let save = {}; try { save = JSON.parse(localStorage.getItem(KEY) ?? '{}'); } catch {}
const store = () => { try { localStorage.setItem(KEY, JSON.stringify({ ...save, ...progress(), money: Math.round(G.money ?? 0), own: G.own })); } catch {} }; G.save = store;
const phone = matchMedia('(pointer:coarse)').matches; G.real = 0; G.dynamic = [];
const step = (() => { let n = 0; const T = 23; return t => { n++; $('#load b').style.width = Math.min(100, n / T * 100) + '%'; if (t) $('#loadT').textContent = t; }; })();
const PEOPLE = ['m1', 'm2', 'm3', 'm4', 'm5', 'm6', 'f1', 'f2', 'f3', 'f4', 'cop'];

async function boot() {
  G.cast = CAST[0]; const paint = () => new Promise(r => setTimeout(r)); await paint();
  const fonts = Promise.race([Promise.all(["800 20px 'Baloo 2'", '400 20px Modak', '700 20px Teko', "400 20px 'Yatra One'"].map(f => document.fonts.load(f).catch(() => 0))), new Promise(r => setTimeout(r, 3500))]);
  const models = {}; G.models = models; const people = [...CAST.map(c => c.id), ...PEOPLE].map(id => loadHuman(id).then(m => { models[id] = m; step(); })); const aud = loadAudio(() => step()).catch(e => console.warn('sound', e)); await Promise.all([RAPIER.init(), fonts, loadClips()]); step('Laying one kilometre of wires');
  G.R = RAPIER; G.world = new RAPIER.World({ x: 0, y: -22, z: 0 }); G.world.timestep = 1 / 60; initRender($('#c')); if (Q.has('q')) save.quality = Q.get('q'); setQuality(save.quality ?? (phone ? 'low' : 'medium')); await buildWorld(() => step()); step('Frying samosas'); await paint();
  await Promise.all(people); initVehicles(); initProps(); initFx(); step('Parking badly'); await paint(); initGame(); G.quality = save.quality ?? G.quality; limits(); scatter(); spawnBalls(); G.focus = V(0, 0, -100); G.money = save.money ?? 0; Object.assign(G.own ??= {}, save.own ?? {}); loadDone(save.done); Object.assign(dareState, save.got ?? {});
  makePlayer(G.cast, 2.6, -121.2, 0); G.player.far = 0; settle(phone ? .2 : 1); residents(); baraat(); for (const [x, z, r] of [[-20, -52, 1], [44, 47, 2], [-56, 30, 0], [66, -14, 3]]) new Cow(x, z, r);
  const park = (t, x, z, y, c) => { const v = new Vehicle(t, V(x, .1, z), y, c ? { color: c } : {}); v.keep = true; return v; }; park('sedan', 15, -120.2, Math.PI / 2, '#8d1f2b'); park('auto', 24, 5.2, Math.PI / 2); park('auto', -14, -120.4, Math.PI / 2); park('hatch', -5.2, 20, 0, '#e4b93a'); park('truck', 63.4, 24, 0); park('suv', -52.6, -36, 0, '#e8e6e0');
  await aud; initInput($('#c')); initUI(); step('Asking everyone for their marks'); for (let i = 0; i < 26; i++) { crowdTick(.4, true); G.traffic.fill = i < 6; if (i < 11) trafficTick(); } G.traffic.fill = false; parkTick(true); for (const p of G.people) { p.far = dist2(p.pos, G.focus); G.watchLanding(p); }
  sim(.016); home(); G.renderer.compile(G.scene, G.camera); await paint(); render(0); step(); await paint(); $('#load').hidden = true; $('#home').hidden = false; document.title = 'Chaos City'; G.ready = true; loadMore().catch(e => console.warn('voices', e)); last = performance.now(); if (!G.manual) requestAnimationFrame(loop);
}
function limits() { const q = G.quality, i = ['low', 'medium', 'high', 'ultra'].indexOf(q); G.crowdMax = (phone ? [16, 24, 32, 42] : [26, 42, 58, 76])[i]; G.parkMax = (phone ? [8, 14, 20, 26] : [14, 26, 36, 46])[i]; G.traffic ??= {}; Object.assign(G.traffic, { max: (phone ? [5, 8, 10, 12] : [7, 11, 14, 17])[i], mix: ['hatch', 'hatch', 'sedan', 'suv', 'auto', 'auto', 'auto', 'scooter', 'scooter', 'scooter', 'scooter', 'truck'] }); G.lodD = [6, 10, 14, 22][i]; }
G.fillDriver = v => { const p = seatDriver(v); G.watchLanding(p); };

// ---------- one step of the world ----------
let pe = 0;
function sim(dt) {
  const n = Math.max(1, Math.ceil(dt / .0175)), h = dt / n; G.dt = dt; const f = G.player; for (let k = 0; k < n; k++) {
    G.time += h; missionTick(h); gameTick(h); const cam = G.camera.position; for (const p of G.people) { p.far = Math.hypot(p.pos.x - cam.x, p.pos.z - cam.z); if (p.brain && !p.gone) p.brain.think(h); } if (G.walkIn) f.move.set(0, 0, -1.55);
    for (const v of G.vehicles) v.far = Math.hypot(v.pos.x - cam.x, v.pos.z - cam.z); for (const v of [...G.vehicles]) if (!v.gone) v.tick(h); for (const p of [...G.people]) if (!p.gone) p.tick(h); tickProps(h); for (const c of G.cows) c.tick(h); G.world.timestep = Math.max(h, 1e-4); G.world.step();
  }
  G.focus = G.mode === 'menu' ? V(0, 0, -90) : f.vehicle ? f.vehicle.pos : f.pos; crowdTick(dt); if ((pe -= dt) < 0) { pe = .6; if (!G.noTraffic) trafficTick(); parkTick(); for (const p of G.people) if (!p.landed) G.watchLanding(p); }
  syncVehicles(dt); if (f.vehicle && f.vehicle.skid) fx.tyre(f.vehicle); for (const v of G.vehicles) if (v.hp < 45 && v.far < 60 && Math.random() < dt * 9) fx.smoke(v.group.localToWorld(V(0, v.t.H * .6, v.len * .38)), 1, .8, v.hp < 20 ? '#1c1a19' : '#aaa39a', .45);
  let i = 0; for (const p of G.people) { p.lod(); const far = p.far; p.mesh.visible = far < 130 && (p.state !== 'drive' || far < 46 || p === f); if (!p.mesh.visible) continue; const sh = far < (G.quality === 'low' ? 26 : 48); if (p.mesh.castShadow !== sh) { p.mesh.castShadow = sh; if (p.garb) p.garb.castShadow = sh; } const sk = far > 60 ? 4 : far > 32 ? 2 : 1; p.acc = (p.acc ?? 0) + dt; if (sk > 1 && (G.frame + p.id) % sk && p.state !== 'rag') continue; p.update(Math.min(.1, p.acc)); p.acc = 0; i++; } afterPhysics(); if (f.held?.update) f.held.update(0.001); syncProps(); for (const c of G.cows) c.sync();
}
// what is playing depends on where you are standing
let tuneT = 2; function tunes(dt) { if ((tuneT -= dt) > 0) return; tuneT = 1.2; if (G.mode !== 'play' || G.mission || G.heat >= 2 || G.rage > 0 || G.track === null || G.time < (G.tuneHold ?? 0)) return; const p = G.player, w = W.spots.wedding, k = W.spots.park; music(p.vehicle?.type === 'auto' ? 'radio' : Math.abs(p.pos.x - w.x) < 23 && Math.abs(p.pos.z - w.z) < 23 || G.baraat && dist2(p.pos, G.baraat.pos) < 26 ? 'dhol' : Math.abs(p.pos.x - k.x) < 21 && Math.abs(p.pos.z - k.z) < 21 ? 'gully' : 'street'); }
let last = 0, ema = 16, slowN = 0, calmT = 4; G.frame = 0;
export function frame(real) {
  real = clamp(real, .001, .1); G.frame++; G.real += real; pollInput(real); const P = G.input.pressed; if (P.has('pause') && (G.mode === 'play' || G.mode === 'pause')) G.pause(G.mode === 'play'); if (P.has('mute')) mute(); if (P.has('skip') && G.mode === 'cut') { if (!G.mission) stop(); } if (P.has('time') && G.mode === 'play') nextTime();
  if (G.mode !== 'pause') { let dt = Math.min(real, .05) * G.timeScale; if (G.freeze > 0) { G.freeze -= real; dt *= .02; } if (G.mode === 'play') control(Math.min(real, .05) * Math.max(.35, G.timeScale)); sim(dt); realTick(); tickVoices(dt); residentsTick(dt); baraatTick(dt); tunes(dt); tickFx(dt, real); fadeTick(real); } camera(real); tickUI(real); tickAudio(real); P.clear(); if (!G.noDraw) { resize(); render(G.mode === 'pause' ? 0 : real); } if (!G.manual) governor(real);
}
function loop(t) { requestAnimationFrame(loop); if (document.hidden) { last = t; return; } const d = (t - last) / 1000; last = t; try { frame(d); } catch (e) { console.error(e); if ((loop.err = (loop.err ?? 0) + 1) > 30) { loop.err = -1e9; $('#sub').textContent = 'Something broke. Reload the page to restart the city.'; } } }
// Keep it smooth on whatever machine this is: drop resolution first, then features.
const RES = [1, .85, .72, .6]; let ri = 0; function governor(d) { ema += (Math.min(d, .1) * 1000 - ema) * .04; if (save.fixed || (calmT -= d) > 0) return; if (ema > 23) { if (++slowN > 40) { slowN = 0; calmT = 2.5; const o = ['low', 'medium', 'high', 'ultra'], i = o.indexOf(G.quality); if (ri < (i ? 1 : 3)) { G.resK = RES[++ri]; resize(true); } else if (i > 0) { ri = 0; G.resK = 1; setQuality(o[i - 1]); limits(); } } } else slowN = Math.max(0, slowN - 1); }

// ---------- menus ----------
function home() {
  G.mode = 'menu'; G.ui.show(false); const p = G.player; p.teleport(2.6, .2, -121.2, -.42 + 0); p.yaw = .1; p.style = { pockets: true }; const L = innerWidth / innerHeight; G.shot = { p: q => { const s = Math.sin(G.real * .13) * .5; return L > 1 ? V(3.2 + s, 1.12, -117.1) : V(2.4 + s * .4, 1.3, -114.6); }, l: () => L > 1 ? V(2.0, 2.3, -123) : V(2.3, 2.0, -122), f: [L > 1 ? 47 : 55, L > 1 ? 47 : 55], d: 1, near: 60, fill: 1.9 }; G.cut = true; p.lookAt = null; sky.fill.value.copy(sky.fill0).multiplyScalar(2); music('street');
  const c = G.cast; $('#card').innerHTML = `<h2>${c.name}</h2><small>${c.tag}, ${c.height}</small><p>${c.bio}</p><dl><dt>Power</dt><dd>${c.powerName}</dd><dt>Good at</dt><dd>${c.best}</dd><dt>Bad at</dt><dd>${c.worst}</dd><dt>Beef</dt><dd>${c.beef}</dd></dl><em>More people move in soon. The school is a fan-made tribute, not an official one.</em>`;
  const N = [['Play', () => begin(true)], ['Skip the trailer', () => begin(false)], ['Dares', () => sheet('Dares', dares)], ['How to play', () => sheet('How to play', keys)], ['Settings', () => sheet('Settings', settings)], ['Credits', () => sheet('Credits', credits)]]; const nav = $('nav'); nav.textContent = ''; for (const [t, f] of N) { const b = document.createElement('button'); b.textContent = t; b.onclick = () => { unlock(); G.sfx('ui', null, .6); f(); }; nav.append(b); }
}
function begin(film0) { $('#home').hidden = true; G.input.touch = G.input.touch || phone; if (phone) document.documentElement.requestFullscreen?.().catch?.(() => {}); else lock(); G.player.lookAt = null; if (film0) trailer(play); else { cutTo(null); play(); } }
function play() { const p = G.player; G.mode = 'play'; G.shot = null; G.cut = true; p.teleport(1.2, .1, -104, Math.PI); p.invuln = 2; G.cam.yaw = Math.PI; G.cam.pitch = .06; G.cam.init = 0; G.hp = 100; G.ui.show(true); G.ui.bars(false); $('#touch').hidden = !phone; music('street'); G.news('idle'); G.ui.obj('Chaos City', phone ? 'Left thumb walks, right thumb looks' : 'WASD to walk, Shift to run, click to hit'); const h = phone ? ['Q'] : [['Q', 'Inflation: float everything nearby'], ['F', 'Pick up anything, or anyone. Click throws'], ['E', 'Take any vehicle'], ['Space', 'Jump, then click in the air for a hostile takeover']]; if (!phone) h.forEach(([k, t], i) => G.later(5 + i * 4.5, () => { if (!G.mission && !G.marker) G.ui.obj('Press ' + k, t); })); G.later(24, () => { if (!G.mission && !G.marker) G.ui.obj(null); }); }
G.pause = on => { if (on && G.mode === 'play') { G.mode = 'pause'; unlockPointer(); sheet('Paused', paused); } else if (!on && G.mode === 'pause') { G.mode = 'play'; $('#sheet').hidden = true; if (!phone) lock(); } };
G.sheet = (t, f) => { if (G.mode === 'play') { G.mode = 'pause'; unlockPointer(); } sheet(t, f); };
function sheet(t, f) { $('#sheet').hidden = false; $('#sheet h2').textContent = t; const b = $('#body'); b.textContent = ''; f(b); $('#shut').textContent = G.mode === 'pause' ? 'Resume' : 'Close'; $('#shut').onclick = () => { if (G.mode === 'pause') G.pause(false); else $('#sheet').hidden = true; }; }
const row = (b, t, opts, cur, f) => { const h = document.createElement('h3'), r = document.createElement('div'); h.textContent = t; r.className = 'row'; for (const [v, l] of opts) { const k = document.createElement('button'); k.textContent = l; k.className = v === cur() ? 'on' : ''; k.onclick = () => { f(v); [...r.children].forEach((x, i) => x.classList.toggle('on', opts[i][0] === cur())); }; r.append(k); } b.append(h, r); };
const TOD = ['day', 'golden', 'night']; const nextTime = G.nextTime = () => setTime(TOD[(TOD.indexOf(G.tod) + 1) % 3]);
function settings(b) {
  row(b, 'Picture', [['low', 'Fast'], ['medium', 'Good'], ['high', 'Beautiful'], ['ultra', 'Melt my laptop']], () => G.quality, v => { ri = 0; G.resK = 1; calmT = 4; save.quality = v; setQuality(v); limits(); store(); }); row(b, 'If it gets slow', [[false, 'Lower the picture by itself'], [true, 'Leave it alone']], () => !!save.fixed, v => { save.fixed = v; store(); }); row(b, 'Time of day', [['golden', 'Golden hour'], ['day', 'Noon'], ['night', 'Night']], () => G.tod, v => setTime(v)); row(b, 'Sound', [[false, 'On'], [true, 'Off']], () => !!audio.mute, v => setMute(v)); row(b, 'Music', [[0, 'Off'], [.3, 'Quiet'], [.55, 'Normal'], [.85, 'Wedding']], () => audio.vol.music, v => { audio.vol.music = v; }); row(b, 'Mouse speed', [[.6, 'Slow'], [1, 'Normal'], [1.6, 'Fast']], () => G.cam.sens ?? 1, v => { G.cam.sens = v; });
}
const mute = () => setMute(!audio.mute);
const KEYS = [['W A S D', 'Walk or drive'], ['Shift', 'Run'], ['Space', 'Jump, handbrake in a car'], ['Click', 'Hit, or throw what you hold. In the air: slam'], ['F', 'Pick up a thing or a person'], ['E', 'Get in, get out, eat, use'], ['Q', 'Inflation'], ['R', 'Lecture on economics. People fall asleep. In an auto: go on duty as a taxi'], ['G', 'Dhol, once you own one'], ['H', 'Horn'], ['T', 'Change the time of day'], ['V', 'Camera distance'], ['C', 'Roll out of the way. Time it for a slow-motion counter'], ['Esc', 'Pause'], ['M', 'Mute']];
function keys(b) { b.innerHTML = `<h3>On a keyboard</h3><div class="keys">${KEYS.map(([k, t]) => `<div><kbd>${k}</kbd>${t}</div>`).join('')}</div><h3>On a phone</h3><p>Left thumb walks, right thumb looks, buttons do the rest. Push the stick all the way to run.</p><h3>Good to know</h3><p>Buy chai for full speed, or buy one for the police and the case is closed. The A to J Store near the school gate sells a dhol, slippers, fireworks and a gold scooter.</p><p>Slippers in the corner show how angry the city is. At one, uncles throw chappals. At two, police. At five, something from above.</p><p>If something explodes behind you, keep walking and do not look at it.</p><p>The school is a safe zone. Nobody can be hurt there, and cars stop at the gate. It is also a good place to lose the police.</p>`; }
function dares(b) { const u = document.createElement('ul'); for (const [id, n, t] of DARES) { const l = document.createElement('li'), g = dareState[id] ?? 0; l.textContent = t + (n > 1 && g < n && g ? ` (${Math.round(g)} of ${n})` : ''); if (g >= n) l.className = 'ok'; u.append(l); } b.append(u); }
function paused(b) { settings(b); const h = document.createElement('h3'); h.textContent = 'Dares'; b.append(h); dares(b); const r = document.createElement('div'); r.className = 'row'; r.style.marginTop = '14px'; const k = document.createElement('button'); k.textContent = 'I am stuck, put me back at the school gate'; k.onclick = () => { if (G.player.vehicle) G.leave(G.player); respawn(V(2, .2, -124.4)); G.pause(false); }; r.append(k); b.append(r); }
function credits(b) { b.innerHTML = `<h3>School</h3><p>The campus is a fan-made tribute, laid out from public satellite imagery. Wall colours and heights are guesses. It is not made by, or connected with, Billabong High.</p><h3>People</h3><p>Bodies built with MakeHuman and its community assets (CC0). Nobody here is a scan of a real face. Everyone in the crowd is made up. Clothes, turbans and moustaches are stitched on by the game.</p><p>Movement: motion clips from the DeepMimic and Bullet physics projects (zlib licence, altered) and animations by Quaternius (CC0).</p><h3>Sound</h3><p>Effects from Kenney, OpenGameArt and Freesound (CC0). Music and engine sounds made for this game. Voices are computer generated.</p><h3>Technology</h3><p>Three.js (MIT), Rapier physics (Apache 2.0). Fonts: Modak, Teko, Baloo 2, Yatra One (OFL).</p>`; }
document.addEventListener('visibilitychange', () => { pauseAudio(document.hidden); if (document.hidden && G.mode === 'play') G.pause(true); });
addEventListener('pagehide', store); window.G = G; window.__cc = { frame, render, play, begin, trailer, sim, home, V, setTime, setQuality, prop, Vehicle, dist2, say, W, progress, setDone: a => { DONE_RESET(); loadDone(a); } };
G.manual = Q.has('manual'); boot().catch(e => { console.error(e); $('#loadT').textContent = /WebGL|context/i.test(e.message) ? 'This browser has 3D graphics (WebGL) switched off, so the city cannot open.' : 'The city could not load. Reload to try again.'; });
