// Sound: packed effects and voices, positioned by hand, music that ducks under speech and sinks in slow motion.
import { G, V, clamp, damp, pick, rand } from './core.js';
import { LINES } from './lines.js';
import { VO2, NAMES } from './lines2.js';
for (const [k, v] of Object.entries(VO2)) LINES[k] = [NAMES[v[0]], v[2]];
const A = { on: false, packs: {}, buf: new Map(), last: {}, voices: 0, vol: { music: .55, sfx: .9, voice: 1 } }; let ctx, out, busM, busS, busV, lp, wet, mus = null, wanted = null;
const LOOP = { street: 32 * 60 / 88, chase: 32 * 60 / 146, boss: 32 * 60 / 128, dhol: 32 * 60 / 104, gully: 32 * 60 / 116, radio: 32 * 60 / 132, sneak: 32 * 60 / 100 };
export { A as audio };
export async function loadAudio(onBytes) {
  await Promise.all(['sfx', 'vo', 'music'].map(async n => { const [ix, bin] = await Promise.all([fetch(new URL(`../audio/${n}.json`, import.meta.url)).then(r => r.json()), fetch(new URL(`../audio/${n}.mp3`, import.meta.url)).then(r => r.arrayBuffer())]); const solo = {}; await Promise.all(Object.entries(ix).filter(e => typeof e[1] === 'string').map(async ([k, f]) => { solo[k] = await fetch(new URL(`../audio/${f}`, import.meta.url)).then(r => r.arrayBuffer()); })); A.packs[n] = { ix, bin, solo }; onBytes?.(); }));
  A.names = {}; for (const k of Object.keys(A.packs.sfx.ix)) { const [n] = k.split('.'); (A.names[n] ??= []).push(k); }
}
// the big box of voices arrives while you are already playing
export async function loadMore() { const [ix, bin] = await Promise.all([fetch(new URL('../audio/vo2.json', import.meta.url)).then(r => r.json()), fetch(new URL('../audio/vo2.mp3', import.meta.url)).then(r => r.arrayBuffer())]); A.packs.vo2 = { ix, bin, solo: {} }; }
const packOf = id => VO2[id] ? 'vo2' : 'vo', len = id => A.packs.vo2?.ix[id]?.[2] ?? 1.0 + LINES[id][1].length * .058;
export function unlock() { // must come from a click
  if (ctx) { ctx.resume?.(); return; } try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { return; }
  const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4; comp.attack.value = .004; comp.release.value = .18; out = ctx.createGain(); out.gain.value = A.mute ? 0 : .9; comp.connect(out); out.connect(ctx.destination);
  const bus = v => { const g = ctx.createGain(); g.gain.value = v; return g; }; busM = bus(A.vol.music); busS = bus(A.vol.sfx); busV = bus(A.vol.voice); lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 20000; lp.Q.value = .4; busM.connect(lp); busS.connect(lp); lp.connect(comp); busV.connect(comp);
  { const n = ctx.sampleRate * 1.3 | 0, b = ctx.createBuffer(2, n, ctx.sampleRate); for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); let y = 0; for (let i = 0; i < n; i++) { y += (Math.random() * 2 - 1 - y) * .35; d[i] = y * Math.exp(-i / ctx.sampleRate / .28); } } const r = ctx.createConvolver(); r.buffer = b; wet = bus(.5); wet.connect(r); r.connect(lp); } // streets echo a little
  A.on = true; for (const n of ['step', 'punch', 'whoosh', 'thud', 'boom', 'crash', 'horn', 'wood', 'metal', 'gasp', 'scream', 'pop']) for (const k of A.names[n] ?? []) decode('sfx', k); if (wanted) { const w = wanted; wanted = null; music(w); }
  loops();
}
const jobs = new Map();
function decode(p, k) { const id = p + k; if (A.buf.has(id)) return Promise.resolve(A.buf.get(id)); if (jobs.has(id)) return jobs.get(id); const e = A.packs[p]?.ix[k]; if (!e || !ctx) return Promise.resolve(null); const j = ctx.decodeAudioData(A.packs[p].solo[k]?.slice(0) ?? A.packs[p].bin.slice(e[0], e[0] + e[1])).then(b => { A.buf.set(id, b); jobs.delete(id); return b; }, () => null); jobs.set(id, j); return j; }
const place = pos => { const c = G.camera; if (!pos || !c) return [1, 0, 0]; const dx = pos.x - c.position.x, dy = (pos.y ?? 0) - c.position.y, dz = pos.z - c.position.z, d = Math.hypot(dx, dy, dz), e = c.matrixWorld.elements; return [1 / (1 + Math.pow(Math.max(0, d - 4) / 13, 1.5)), d ? clamp((dx * e[0] + dz * e[2]) / d, -1, 1) * .75 : 0, d]; };
export function sfx(name, pos, vol = 1, o = {}) {
  if (!A.on || A.mute) return; const v = A.names[name]; if (!v) return; const [g, pan, d] = place(pos); const lv = vol * g; if (lv < .025 || A.voices > 34) return; const t = ctx.currentTime; if (t - (A.last[name] ?? -9) < (o.gap ?? .035)) return; A.last[name] = t;
  decode('sfx', pick(v)).then(b => { if (!b) return; const s = ctx.createBufferSource(), a = ctx.createGain(), p = ctx.createStereoPanner(); s.buffer = b; s.playbackRate.value = (o.rate ?? rand(.93, 1.07)) * (.55 + .45 * Math.min(1, G.timeScale ?? 1)); a.gain.value = lv; p.pan.value = pan; s.connect(a); a.connect(p); p.connect(busS); if (pos && o.wet !== 0) { const w = ctx.createGain(); w.gain.value = .25 + Math.min(.6, (d ?? 0) / 50); p.connect(w); w.connect(wet); } A.voices++; s.onended = () => { A.voices--; }; s.start(); });
}
// one voice line at a time matters; the rest wait or get dropped
const live = { t: 0, pr: 0, src: null };
export function say(id, o = {}) {
  const L = LINES[id]; if (!L) return 0; const now = G.real ?? 0, pr = o.pr ?? 1; if (now < live.t && pr <= live.pr && !o.over) return 0; const [g, pan] = o.pos || o.who ? place(o.pos ?? o.who.headPos) : [1, 0]; if (g < .16) return 0;
  const est = len(id); if (live.src && pr >= live.pr && !o.over) { try { live.src.stop(); } catch {} } live.t = now + est; live.pr = pr; if (o.who) o.who.talkT = est * .85; if (!o.nosub) G.ui?.sub(o.name ?? L[0], L[1], est + .5, pr);
  if (A.on && !A.mute) decode(packOf(id), id).then(b => { if (!b) return; const s = ctx.createBufferSource(), a = ctx.createGain(), p = ctx.createStereoPanner(); s.buffer = b; s.playbackRate.value = o.rate ?? 1; a.gain.value = clamp(g * 1.35, 0, 1) * (o.vol ?? 1); p.pan.value = pan * .6; s.connect(a); a.connect(p); p.connect(busV); if (o.who) { const w = ctx.createGain(); w.gain.value = .22; p.connect(w); w.connect(wet); } s.start(); if (!o.over) { live.src = s; live.t = (G.real ?? 0) + b.duration + .15; } if (o.who) o.who.talkT = b.duration / (o.rate ?? 1); A.duck = b.duration; }); else A.duck = est; return est;
}
// street talk: comes from a place, shows as a speech bubble, never interrupts the story
const amb = []; export function chat(id, o = {}) {
  const L = LINES[id]; if (!L || G.mode === 'menu') return 0; const now = G.real ?? 0; for (let i = amb.length; i--;) if (amb[i].t < now) amb.splice(i, 1); const main = now < live.t; if (amb.length >= (o.pr ? 3 : main ? 1 : 2) || amb.some(a => a.who === o.who && o.who)) return 0;
  const at = o.pos ?? o.who.headPos, [g, pan, d] = place(at); if (d > (o.range ?? 24)) return 0; const est = len(id); amb.push({ t: now + est, who: o.who ?? null }); if (o.who) o.who.talkT = est * .92; G.ui?.bubble(o.who ?? V(at.x, (at.y ?? 0) + (o.y ?? 2.2), at.z), L[0], L[1], est + .7);
  if (A.on && !A.mute) decode(packOf(id), id).then(b => { if (!b) return; const s = ctx.createBufferSource(), a = ctx.createGain(), p = ctx.createStereoPanner(), f = ctx.createBiquadFilter(), w = ctx.createGain(); s.buffer = b; s.playbackRate.value = o.rate ?? 1; const g1 = clamp(g * (o.loud ?? 1.15), 0, 1) * (o.vol ?? 1) * (now < live.t && !o.pr ? .45 : .9); a.gain.value = g1; p.pan.value = pan; f.type = 'lowpass'; f.frequency.value = clamp(16000 - (d - 6) * 520, 2600, 16000); w.gain.value = .18 + Math.min(.5, d / 40); s.connect(f); f.connect(a); a.connect(p); p.connect(busV); p.connect(w); w.connect(wet); s.start(); }); return est;
}
export function hush() { try { live.src?.stop(); } catch {} live.src = null; live.t = 0; live.pr = 0; G.ui?.sub('', '', 0, 99); }
export function music(n) {
  if (wanted === n) return; wanted = G.track = n; if (!A.on) return; if (mus) { const m = mus; m.g.gain.setTargetAtTime(0, ctx.currentTime, .5); setTimeout(() => { try { m.s.stop(); } catch {} }, 2400); mus = null; } if (!n) return;
  decode('music', n).then(b => { if (!b || wanted !== n) return; const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = b; if (LOOP[n]) { s.loop = true; s.loopStart = .25; s.loopEnd = .25 + LOOP[n]; } g.gain.value = 0; g.gain.setTargetAtTime(1, ctx.currentTime, n === 'title' ? .02 : .35); s.connect(g); g.connect(busM); s.start(0, .25); mus = { s, g, n }; });
}
const lo = {}; function loops() { for (const [k, n, v] of [['eng', 'eng.0', 0], ['engA', 'engA.0', 0], ['siren', 'siren.0', 0], ['amb', 'traffic.0', 0], ['skid', 'skid.0', 0], ['mob', 'crowd.0', 0]]) decode('sfx', n).then(b => { if (!b) return; const s = ctx.createBufferSource(), g = ctx.createGain(), p = ctx.createStereoPanner(); s.buffer = b; s.loop = true; if (k === 'skid') { s.loopStart = .4; s.loopEnd = Math.min(1.6, b.duration - .1); } g.gain.value = v; s.connect(g); g.connect(p); p.connect(busS); s.start(); lo[k] = { s, g, p }; }); }
export function tickAudio(dt) {
  if (!A.on) return; const t = ctx.currentTime, set = (k, v, r, pan = 0) => { const l = lo[k]; if (!l) return; l.g.gain.setTargetAtTime(v, t, .06); if (r) l.s.playbackRate.setTargetAtTime(r, t, .05); l.p.pan.setTargetAtTime(pan, t, .1); }, ts = G.timeScale, sl = .5 + .5 * Math.min(1, ts);
  A.duck = Math.max(0, (A.duck ?? 0) - dt); busM.gain.setTargetAtTime(A.vol.music * (A.duck > 0 ? .42 : 1) * (G.mode === 'pause' ? .4 : 1), t, .12); lp.frequency.setTargetAtTime(ts < .7 ? 700 + ts * 3000 : 20000, t, .05); if (mus) mus.s.playbackRate.setTargetAtTime(ts < .7 ? .82 : 1, t, .08);
  const v = G.player?.vehicle, pl = G.mode === 'play'; if (v && !v.dead && pl) { const sp = Math.abs(v.speed), a = v.type === 'auto', gr = a ? 1 : clamp(1 + (sp / 7.5 | 0), 1, 4), u = a ? sp / 15 : (sp - (gr - 1) * 7.5) / 7.5; const r = a ? .85 + u * 1.5 + Math.abs(v.throttle) * .15 : .62 + .22 * gr * .5 + clamp(u, 0, 1.2) * .75 + Math.abs(v.throttle) * .1; set(a ? 'engA' : 'eng', .16 + .16 * Math.abs(v.throttle), r * sl); set(a ? 'eng' : 'engA', 0); set('skid', v.skid * .3, .9 + sp * .01); } else { set('eng', 0); set('engA', 0); set('skid', 0); }
  let sv = 0, sp = 0, pan = 0; for (const c of G.vehicles) if (c.siren) { const [g, p] = place(c.pos); if (g > sv) { sv = g; pan = p; } } set('siren', pl ? Math.min(.22, sv * .4) : 0, sl, pan); set('amb', pl || G.mode === 'cut' ? .16 : .06, sl); { let n = 0; for (const p of G.people) if (p.far < 25) n++; set('mob', pl ? clamp(n / 24, 0, 1) * .10 : 0, sl); }
}
export function setMute(m) { A.mute = m; if (out) out.gain.setTargetAtTime(m ? 0 : .9, ctx.currentTime, .05); }
export function pauseAudio(p) { if (ctx) p ? ctx.suspend() : ctx.resume(); }
