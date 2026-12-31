// Who in town sounds like what, and when they open their mouths.
import { G, V, rand, pick, dist2, clamp } from './core.js';
import { VO2 } from './lines2.js';
import { say, chat } from './audio.js';
const IX = {}, CONV = []; for (const [id, [per, ev]] of Object.entries(VO2)) { if (ev) ((IX[per] ??= {})[ev] ??= []).push(id); else { const m = /^d(\d+)(\d)$/.exec(id); if (m) (CONV[m[1] - 1] ??= []).push(id); } }
for (const k in CONV) CONV[k].sort((a, b) => a.slice(-1) - b.slice(-1));
// bodies and the people who live in them
const CAST = { m1: ['tech', 'nri', 'bro', 'chettan'], m2: ['bro', 'mass', 'tech'], m4: ['mass', 'bro', 'kaka', 'chettan'], m3: ['punj', 'dada', 'guj'], m5: ['delhi', 'anna', 'kaka', 'nawab'], m6: ['guj', 'delhi', 'nawab', 'dada'], f1: ['sodel', 'telu', 'chechi', 'didi'], f2: ['hr', 'tai', 'akka', 'sodel'], f4: ['telu', 'chechi', 'didi', 'hr'], f3: ['aunt', 'dadi', 'ben', 'begum', 'paati'], cop: ['cop1', 'cop2', 'cop3'] };
export const UNC = new Set(['delhi', 'punj', 'guj', 'dada', 'anna', 'nawab', 'kaka']);
const bag = {}; export const voiceOf = m => { const l = CAST[m]; if (!l) return null; const b = bag[m]?.length ? bag[m] : bag[m] = [...l].sort(() => Math.random() - .5); return b.pop(); }; export const persona = p => p.per ??= voiceOf(p.model);
// and what each of them would leave the house in
const WEAR = { delhi: ['kurta+tash', 'plain+tash', 'lungi', 'vest'], punj: ['kurta+turban', 'plain+turban', 'vest+turban'], bro: ['plain+bare', 'plain', 'plain'], guj: ['vest+topi', 'kurta', 'vest'], dada: ['kurta', 'kurta', 'lungi'], anna: ['lungi+tash'], kaka: ['kurta+topi', 'vest+topi', 'kurta+tash'], nawab: ['vest', 'kurta', 'vest'], chettan: ['lungi+tash'], mass: ['plain+tash'], tech: ['plain+bare', 'plain'], nri: ['plain+bare', 'kurta+bare'], sodel: ['plain', 'salwar'], hr: ['plain', 'salwar'], didi: ['saree', 'salwar'], telu: ['saree'], chechi: ['saree', 'salwar'], tai: ['saree'], akka: ['saree'], paati: ['saree'], ben: ['saree'], begum: ['salwar'], aunt: ['salwar', 'saree'], dadi: ['saree'], neta: ['vest+topi+tash'], pandit: ['kurta+bare'], shop: ['kurta+tash'], chai: ['lungi+tash'], sabzi: ['lungi+tash'], kabadi: ['lungi'], sec: ['vest+tash'], dj: ['plain'], bowl: ['plain+bare'], auto1: ['kurta+tash'], auto2: ['plain+turban'], auto3: ['plain+tash'] };
export const wear = per => WEAR[per] ? pick(WEAR[per]) : undefined;
export const bodyFor = per => pick(Object.keys(CAST).filter(k => CAST[k].includes(per)));
const used = {}; let un = 0; // whichever line has not been heard for the longest
export function line(per, ev) { const l = IX[per]?.[ev]; if (!l) return null; let b = null, bu = 1e9; for (const i of l) { const u = (used[i] ?? 0) + Math.random(); if (u < bu) { bu = u; b = i; } } used[b] = ++un + 1; return b; }
export const has = (per, ev) => !!IX[per]?.[ev];
let quiet = 0; const lastEv = {};
// a person says something that fits; returns how long it takes
export function speak(p, ev, o = {}) {
  if (p.gone || p.far > (o.range ?? 24)) return 0; const t = G.real; if (!o.force && (t < quiet || t < (p.mouth ?? 0) || t < (lastEv[ev] ?? 0))) return 0; const id = line(persona(p), ev); if (!id) return 0;
  if (!o.force && used[id] && un - used[id] < 2 && Math.random() < .7) return 0; const d = chat(id, { who: p, ...o }); if (d) { quiet = t + rand(.8, 2.2); p.mouth = t + d + rand(7, 14); lastEv[ev] = t + (o.gap ?? rand(1.2, 3)); } return d;
}
// voices without a body nearby: radio, television, phones
const cd = {}; export function on(per, ev, o = {}) { const t = G.real, k = o.key ?? per; if (!o.force && t < (cd[k] ?? 0)) return 0; const id = line(per, ev); if (!id) return 0; const d = say(id, { pr: o.pr ?? 2, ...o }); if (d) cd[k] = t + d + (o.cd ?? 6); return d; }
export const comm = (ev, o = {}) => { const P = ['com', 'com2'].filter(q => has(q, ev)); return P.length && on(pick(P), ev, { key: 'com', cd: 7, pr: 2, ...o }); };
export const news = ev => { const P = ['news', 'anchor'].filter(q => has(q, ev)); return P.length && on(pick(P), ev, { key: 'news', cd: 38, pr: 1 }); };
export const gps = ev => on('gps', ev, { cd: 5, pr: 1 });
export const me = (ev, o = {}) => on('mihir', ev, { who: G.player, key: 'me', cd: 1.2, ...o });
G.say2 = speak; G.comm = comm;
// two people, one argument
export function duet(a, b, k) { const c = CONV[k ?? (duet.i = ((duet.i ?? (Math.random() * CONV.length | 0)) + 1) % CONV.length)]; if (!c) return null; const P = c.map(i => VO2[i][0]); a.per = P[0]; b.per = P.find(q => q !== P[0]) ?? b.per; let i = 0, w = 0; return () => { // call often; returns false when finished
    if (a.gone || b.gone || a.down || b.down || i >= c.length) return false; if (G.real < w) return true; const who = VO2[c[i]][0] === a.per ? a : b, d = chat(c[i], { who, pr: 1 }); if (d) { i++; w = G.real + d + .25; who.play('explain', d); } else w = G.real + .6; return true; }; }
export const pairFor = k => { const c = CONV[k]; const P = [...new Set(c.map(i => VO2[i][0]))]; return P; }; export const DUETS = CONV.length;

// loudspeakers and stalls that never stop
const SRC = []; export function speaker(per, pos, o = {}) { const s = { per, pos, t: rand(2, 9), gap: [9, 22], range: 34, ev: 'idle', ...o }; SRC.push(s); return s; }
export function tickVoices(dt) {
  const p = G.player; if (!p || G.mode !== 'play') return; for (const s of SRC) { if ((s.t -= dt) > 0) continue; const at = s.who ? (s.who.gone ? null : s.who.pos) : s.pos; if (!at || s.who?.down || dist2(at, p.pos) > s.range) { s.t = rand(1, 3); continue; } const id = line(s.per, s.ev), d = chat(id, { who: s.who, pos: s.who ? null : at, y: s.y, range: s.range, loud: s.loud ?? 1.5, vol: s.vol }); if (d && s.who) s.who.play(s.act ?? 'point', d); s.t = d ? d + rand(...s.gap) : 2; }
}
