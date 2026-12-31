// Everything printed in the city: shop boards, billboards, leaves. Drawn once onto canvases at start-up.
import { THREE, sr, srand, spick } from './core.js';
export const SHOPS = [
  ['SHARMA SWEETS', 'Fresh since yesterday', '#b3131b', '#ffe27a'], ['5 MINUTE TAILOR', 'Ready in 3 weeks', '#0b3d63', '#ffffff'], ['GENUINE FAKE SHOES', '100% original copy', '#101010', '#ffd21f'], ['DR. GOOGLE CLINIC', 'You have 6 months or a cold', '#ffffff', '#0a7d4f'],
  ['NO REFUND ELECTRONICS', 'Do not ask', '#0a2a88', '#ffee55'], ['UNCLE ADVICE CENTRE', 'Free. Unwanted. Daily.', '#7a1f5c', '#ffe9c9'], ['SAMOSA SINGULARITY', 'Est. before time', '#e8590c', '#fff6d8'], ['BUNTY GYM', 'Results not guaranteed', '#161616', '#ff3b30'],
  ['WIFI & CHAI', 'Chai optional', '#1c5c3a', '#fff3cf'], ['ROCKET SCIENCE', 'Xerox. Lamination. Printout.', '#ffd400', '#b00020'], ['HOTEL PARADISE', 'No rooms. No food. No parking.', '#7c0f16', '#ffd98a'], ['HAIR SALOON', 'Cut first, ask later', '#c2185b', '#ffffff'],
  ['GUPTA SPACE PROGRAM', 'Crackers & rockets', '#241a63', '#ffc83d'], ['MOMOS OF DESTINY', 'Extra chutney = extra fate', '#d32f2f', '#ffffff'], ['BABA ASTROLOGY', 'We knew you would come', '#4a148c', '#ffe082'], ['110% COACHING', 'Maths taught separately', '#ffffff', '#c62828'],
  ['PANEER STOCK EXCHANGE', 'Market is melting', '#0d4f4f', '#fdf3d0'], ['JUGAAD MOTORS', 'If it moves, stop it', '#2b2b2b', '#ffa000'], ['MOBILE HOSPITAL', 'Screen broken? So are we', '#0277bd', '#ffffff'], ['VERMA & SON & SON', 'And one more son', '#4e342e', '#ffe0b2'],
  ['ICE CREAM (HOT)', 'Fridge is not working', '#ff6f91', '#fffbe7'], ['LUCKY CHASMA', 'Now you see it', '#006064', '#ffffff'], ['BANK OF UNCLE', 'Interest: very interested', '#1a237e', '#ffd54f'], ['PURE VEG CHICKEN', 'Trust the process', '#33691e', '#f9fbe7'],
  ['COOL POINT', 'It is not cool', '#01579b', '#e1f5fe'], ['SAREE NOT SORRY', 'Fixed price. Final price. Ok, 20% off', '#ad1457', '#ffe57f'], ['PAN CARD PALACE', 'Come back tomorrow', '#5d4037', '#fff8e1'], ['A TO J STORE', 'K to Z coming soon', '#f9a825', '#1b1b1b'],
  ['BREAKING NEWSPAPERS', 'And other furniture', '#212121', '#ffffff'], ['LAST SEEN CAFE', 'Seen. Not replied.', '#004d40', '#b9f6ca'], ['COW PARKING', 'Moo-nicipal corporation', '#fafafa', '#1b5e20'], ['MIDDLE FINGER CHIPS', 'Long. Thin. Salty.', '#ff8f00', '#3e2723'],
];
const ADS = [
  ['READ THE DOCUMENT', 'CAREFULLY.', 'Nobody ever has.', '#0b2f6b', '#ffd23f'], ['5 MINUTES AWAY', 'THE MOVIE', 'Running since 2019. He is still on the way.', '#1a0f12', '#ff4d2e'],
  ['VOTE FOR BUNTY', 'Lesser evil. Better hair.', 'Symbol: Pressure Cooker', '#f57c00', '#ffffff'], ['SAMOSA PRICES UP 40%', 'BUY THE DIP', '(chutney sold separately)', '#7a1022', '#ffe9b8'],
];
const fit = (x, t, f, max, w) => { let s = max; do { x.font = f.replace('$', s); s -= 2; } while (x.measureText(t).width > w && s > 10); return s; };
export function drawSigns() {
  srand(99); const W = 2048, H = 2048, c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'); x.fillStyle = '#222'; x.fillRect(0, 0, W, H); x.textAlign = 'center'; x.textBaseline = 'middle';
  SHOPS.forEach(([a, b, bg, fg], i) => { // 4 x 8 boards, 512 x 128 each, top half of the sheet
    const X = (i % 4) * 512, Y = (i / 4 | 0) * 128, F = ["900 $px 'Baloo 2'", "400 $px 'Modak'", "700 $px 'Teko'", "400 $px 'Yatra One'"][i % 4] + ', sans-serif'; x.save(); x.beginPath(); x.rect(X, Y, 512, 128); x.clip();
    const g = x.createLinearGradient(X, Y, X, Y + 128); g.addColorStop(0, bg); g.addColorStop(1, bg); x.fillStyle = g; x.fillRect(X, Y, 512, 128); x.fillStyle = 'rgba(255,255,255,.10)'; if (i % 3 === 0) { for (let k = -2; k < 9; k++) { x.beginPath(); x.moveTo(X + k * 70, Y + 128); x.lineTo(X + k * 70 + 90, Y); x.lineTo(X + k * 70 + 125, Y); x.lineTo(X + k * 70 + 35, Y + 128); x.fill(); } }
    x.strokeStyle = fg; x.lineWidth = i % 2 ? 5 : 3; x.strokeRect(X + 7, Y + 7, 498, 114); fit(x, a, F, 74, 462); x.fillStyle = 'rgba(0,0,0,.35)'; x.fillText(a, X + 259, Y + 55); x.fillStyle = fg; x.fillText(a, X + 256, Y + 51); fit(x, b, "600 $px 'Baloo 2', sans-serif", 27, 450); x.fillText(b, X + 256, Y + 101); x.restore();
  });
  ADS.forEach(([a, b, d, bg, fg], i) => { const X = (i % 2) * 1024, Y = 1024 + (i / 2 | 0) * 512, g = x.createRadialGradient(X + 300, Y + 180, 40, X + 512, Y + 256, 760); g.addColorStop(0, fg + '55'); g.addColorStop(.5, bg); g.addColorStop(1, '#000'); x.fillStyle = bg; x.fillRect(X, Y, 1024, 512); x.fillStyle = g; x.fillRect(X, Y, 1024, 512); x.fillStyle = fg; fit(x, a, "400 $px 'Modak', sans-serif", 150, 940); x.fillText(a, X + 512, Y + 175); x.fillStyle = '#fff'; fit(x, b, "800 $px 'Baloo 2', sans-serif", 96, 900); x.fillText(b, X + 512, Y + 312); fit(x, d, "600 $px 'Baloo 2', sans-serif", 48, 900); x.fillText(d, X + 512, Y + 425); });
  x.globalAlpha = .06; for (let i = 0; i < 2600; i++) { x.fillStyle = sr() < .5 ? '#000' : '#fff'; x.fillRect(sr(W), sr(H), sr(2, 60), sr(1, 5)); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
export function drawLeaves() {
  srand(5); const S = 512, c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d'); x.fillStyle = 'rgba(40,62,18,0)'; x.clearRect(0, 0, S, S);
  for (let k = 0; k < 7; k++) { x.strokeStyle = '#3a2c18'; x.lineWidth = 4 - k * .3; x.beginPath(); x.moveTo(S / 2, S * .95); const a = -1.57 + (k - 3) * .42; x.quadraticCurveTo(S / 2 + Math.cos(a) * 80, S * .7 + Math.sin(a) * 70, S / 2 + Math.cos(a) * 200, S * .6 + Math.sin(a) * 230); x.stroke(); }
  for (let i = 0; i < 230; i++) { const r = Math.sqrt(sr()) * 218, a = sr(6.28), L = sr(20, 38), h = sr(74, 104), l = sr(15, 33); x.save(); x.translate(S / 2 + Math.cos(a) * r, S / 2 + Math.sin(a) * r); x.rotate(a + sr(-1, 1)); const g = x.createLinearGradient(0, -8, 0, 8); g.addColorStop(0, `hsl(${h} 46% ${l + 7}%)`); g.addColorStop(1, `hsl(${h} 52% ${l - 3}%)`); x.fillStyle = g; x.beginPath(); x.moveTo(-L, 0); x.quadraticCurveTo(0, -L * .52, L, 0); x.quadraticCurveTo(0, L * .52, -L, 0); x.fill(); x.strokeStyle = `hsla(${h} 40% ${l + 16}% / .6)`; x.lineWidth = 1.2; x.beginPath(); x.moveTo(-L, 0); x.lineTo(L, 0); x.stroke(); x.restore(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
