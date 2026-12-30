// THE CAST: who you can play. To add somebody:
//   1. bake a body for them into people/<id>.json + .jpg + _n.jpg (their height in cm is set there)
//   2. copy the block below and change it: `power` picks one from POWERS in game.js, `lines` are ids from lines.js
export const CAST = [
  {
    id: 'mihir', name: 'Mihir', tag: 'Nonchalant economist', height: '5\u2032 11\u2033', cm: 180.3,
    bio: 'Good at most things. Will explain inflation at a birthday party. Cannot be ragebaited, unless you are wrong and loud about it.',
    best: 'Being right. Quietly funny.', worst: 'Communication skills.', beef: 'Reuel (not in town yet)',
    power: 'inflation', powerName: 'Inflation', powerText: 'Everything nearby swells up and floats off. Then the market corrects.',
    style: { pockets: true }, face: 'bored', passive: 'nonchalant',
    lines: { talk: ['m1', 'm2', 'm3', 'm4', 'm5', 'm6', 'm7', 'm8', 'm9'], hit: ['mh1', 'mh2', 'mh3', 'mh4'], ko: ['mp1', 'mp2', 'mp3', 'mp4'], power: ['mi1', 'mi2'], drop: ['mc1'], cool: ['me1', 'me2'], car: ['md1', 'md2', 'md3'], calm: ['mw1', 'mw2', 'mw3', 'mw4'], rage: ['ms1'], win: ['mv1', 'mv2'] },
  },
];
