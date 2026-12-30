// THE CAST. This is the only file to edit to change who is in the game.
// power: inflation | nap | whistle | decoy | thali | spotlight      acts: econ | late | rage | liar | foodie | drama
// hair: sweep | messy | short | side | long | bun | curly | spiky | bald      top: tee | hoodie | kurta | vest | shirt | jacket | puffer
export const CAST = [
  {
    id: 'econ', name: 'Lagging Indicator', worst: 'Explains inflation at birthday parties', power: 'inflation', act: 'econ',
    powerName: 'Inflation', powerText: 'Everyone nearby swells up and floats away. Then the market corrects.',
    weak: 'Someone being loudly, confidently wrong.', passive: 'nonchalant',
    look: { skin: '#c8925f', hair: 'sweep', hairColor: '#16121a', top: 'puffer', topColor: '#1d1d24', topTrim: '#6d2436', bottom: '#2f3546', shoes: '#f4f1e8', glasses: 'square', h: 1.03, w: 0.98, lids: 0.3, browBig: 1.35, chest: '' },
    lines: ['That is just supply and demand.', 'Technically, this samosa is a bad investment.', 'Opportunity cost, bro.', 'Buy low. Leave early.', 'I am not late. I am a lagging indicator.', 'Okay.'],
    hit: ['That was priced in.', 'Short term volatility.', 'Noted.'], win: 'Good return on investment.', beef: 'rage', voice: ['en-IN-PrabhatNeural', '-3Hz', '-9%'],
  },
  {
    id: 'late', name: 'Paanch Minute', worst: 'Five minutes away since 2019', power: 'nap', act: 'late',
    powerName: 'Power nap', powerText: 'Everyone else slows to a crawl. He is still somehow late.',
    weak: 'Benches. Any bench. He will fall asleep.',
    look: { skin: '#b97a50', hair: 'messy', hairColor: '#1d1512', top: 'hoodie', topColor: '#6a5ad0', topTrim: '#efe6ff', bottom: '#38405c', shoes: '#f4f1e8', h: 1.05, w: 0.92, lids: 0.55, chest: 'zz' },
    lines: ['Bas paanch minute, I am outside only.', 'I am literally on the way.', 'Traffic was crazy, bro.', 'Start without me. Actually, wait for me.'],
    hit: ['I was resting!', 'Five more minutes!'], win: 'See? Right on time.', beef: 'rage', voice: ['en-IN-PrabhatNeural', '-6Hz', '-12%'],
  },
  {
    id: 'rage', name: 'Pressure Cooker', worst: 'Lost a fight to a vending machine', power: 'whistle', act: 'rage',
    powerName: 'Teen seeti', powerText: 'Three whistles. Then everything nearby leaves the area.',
    weak: 'Any machine that takes ten-rupee coins.',
    look: { skin: '#a5653f', hair: 'spiky', hairColor: '#171010', top: 'tee', topColor: '#e4361f', topTrim: '#ffd23f', bottom: '#2c2c34', shoes: '#ffd23f', h: 0.86, w: 1.12, brow: -0.45, browBig: 1.6, chest: '100°' },
    lines: ['I am CALM. This IS my calm voice!', 'Who touched my charger?', 'Do NOT test me today.', 'Hold my phone. Hold it!'],
    hit: ['OH YOU ARE FINISHED!', 'SAY SORRY!'], win: 'And stay down!', beef: 'late', voice: ['en-IN-PrabhatNeural', '+22Hz', '+18%'],
  },
  {
    id: 'liar', name: 'Trust Me Bro', worst: 'His uncle does not work at NASA', power: 'decoy', act: 'liar',
    powerName: 'It wasn\'t me', powerText: 'Leaves a cardboard cutout to take the blame.',
    weak: 'Follow-up questions.',
    look: { skin: '#cf9468', hair: 'side', hairColor: '#2a1a12', top: 'jacket', topColor: '#12a594', topTrim: '#ffffff', bottom: '#d8c9a8', shoes: '#e4361f', glasses: 'shades', h: 1.08, w: 0.9, chest: '' },
    lines: ['Trust me, bro. My uncle works there.', 'I know a shortcut.', 'I have met Batman, by the way. Twice.', 'That was like that when I got here.'],
    hit: ['I let you do that!', 'I tripped, actually.'], win: 'Exactly like I planned it.', beef: 'drama', voice: ['en-IN-PrabhatNeural', '+6Hz', '+6%'],
  },
  {
    id: 'food', name: 'Buffet', worst: 'Banned from four weddings', power: 'thali', act: 'foodie',
    powerName: 'Unlimited thali', powerText: 'Eats everything. Becomes the size of a house.',
    weak: 'Smells a samosa, forgets the mission.',
    look: { skin: '#c98a5c', hair: 'curly', hairColor: '#20140f', top: 'shirt', topColor: '#ffb31a', topTrim: '#c2185b', bottom: '#3d5a80', shoes: '#5b3a29', beard: 'full', h: 1.0, w: 1.42, chest: '' },
    lines: ['Are you going to finish that?', 'I only came for the paneer.', 'One plate is a trial version.', 'I can hear a kitchen.'],
    hit: ['Not on a full stomach!', 'My samosa!'], win: 'Where is dessert?', beef: 'liar', voice: ['en-IN-PrabhatNeural', '-20Hz', '-4%'],
  },
  {
    id: 'drama', name: 'Main Character', worst: 'Brings her own background music', power: 'spotlight', act: 'drama',
    powerName: 'Spotlight', powerText: 'Everybody stops and watches her. They have no choice.',
    weak: 'Somebody else getting attention.',
    look: { skin: '#d9a077', hair: 'long', hairColor: '#3a1c14', top: 'kurta', topColor: '#ff3d7f', topTrim: '#ffe08a', bottom: '#fff3e0', shoes: '#ffd23f', scarf: '#ffb31a', lashes: true, h: 0.98, w: 0.84, chest: '' },
    lines: ['Did everyone get my good side?', 'This is my villain era.', 'Cut! We are doing that again.', 'You are all extras. I love that for you.'],
    hit: ['MY HAIR!', 'This is not in the script!'], win: 'And that is the scene.', beef: 'food', voice: ['en-IN-NeerjaExpressiveNeural', '+4Hz', '+4%'],
  },
];
