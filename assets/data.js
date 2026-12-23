/* The dataset. Scores, axes, bands. Rewrites and sources: CLAUDE.md */

/* Page art. Sources and licences: credits.html and CLAUDE.md */
const PAGE_ART = {
  'index.html': 'art-index.jpg',
  'reviews.html': 'art-reviews.jpg',
  'armoredcore6.html': 'art-armoredcore6.jpg',
  'vintagestory.html': 'art-vintagestory.jpg',
  'warcraft.html': 'art-warcraft.jpg',
};

/* Image credits. Rendered on credits.html. */
const CREDITS = [
  { what: 'Armored Core VI: Fires of Rubicon', who: 'FromSoftware, Bandai Namco Entertainment',
    note: 'Publisher press and store art',
    href: 'https://store.steampowered.com/app/1888160/' },
  { what: 'Vintage Story', who: 'Anego Studios',
    note: 'Publisher media',
    href: 'https://www.vintagestory.at/' },
  { what: 'World of Warcraft: The War Within', who: 'Blizzard Entertainment',
    note: 'Publisher media',
    href: 'https://worldofwarcraft.blizzard.com/en-us/media' },
  { what: 'Veloren', who: 'Antimundo', note: 'CC0, public domain',
    href: 'https://commons.wikimedia.org/wiki/Category:Veloren' },
];

const THRESHOLD = 7;
const LOW = 4;

const AXES = [
  {
    key: 'h', letter: 'H', name: 'Handling',
    what: 'How it feels to move and fight',
    body: `How motion, combat, and interaction feel when the game pushes back. Speed helps, but I'm scoring how much control you have.`,
    marks: ['Movement is gameplay', 'Precision and recovery are learned', 'Mastery improves flow, not just output'],
  },
  {
    key: 'u', letter: 'U', name: 'Unlocks',
    what: 'What progression actually gives you',
    body: 'Whether progression changes what you can do, or only how hard you hit. Unlocks should give you new options.',
    marks: ['Unlocks add verbs', 'Build identity emerges', 'Progression creates new problems'],
  },
  {
    key: 'n', letter: 'N', name: 'Novelty',
    what: 'How long it stays unsolved',
    body: `How long the game stays unknown. More content doesn't help if there's nothing left to figure out.`,
    marks: ['Systems resist total understanding', 'Meta evolves through play', 'Players argue about "the right way"'],
  },
  {
    key: 't', letter: 'T', name: 'Tell',
    what: 'Whether your skill is visible',
    body: `Whether you can see how good someone is from the way they play. The game doesn't have to be competitive.`,
    marks: ['Mastery announces itself', 'Style emerges', 'Spectating reveals competence'],
  },
];

/* Scored on every review, defined nowhere. */
const PERSONAL = [
  { key: 'e', letter: 'E', name: 'Edge' },
  { key: 'r', letter: 'R', name: 'Return' },
];
const PERSONAL_NOTE = 'Edge and Return are two extra scores I give in full reviews. Edge is how the challenge sharpens you. Return is what pulls you back.';

const SUSTAIN = [
  'Games that last tend to hit ', '7+ in three axes',
  ', even when Handling is ', 'low', '.',
];

const PATTERNS = [
  { pair: ['h', 'u'], label: 'High H + Low U', result: 'Feels good, burns out' },
  { pair: ['u', 'h'], label: 'High U + Low H', result: 'Rough at first, worth it if the depth hooks you' },
  { pair: ['n', 't'], label: 'High N + Low T', result: 'Interesting but isolating' },
  { pair: ['t', 'n'], label: 'High T + Low N', result: 'Solved meta, stagnation' },
];

const CREED = [
  { claim: 'Agency over content', body: `I'd take choices that matter over a longer list of things to do.` },
  { claim: 'Learning over consumption', body: 'Discovery through play is more satisfying than checking off content lists.' },
  { claim: 'Mastery changes perception', body: 'Skill should transform how you see the game, not just your damage numbers.' },
  { claim: 'Systems resist comprehension', body: 'The best games keep teaching you without tutorials. The longer you play, the more you find.' },
];

/* Score bands. Five, which is how many distinct write-ups exist. */
const BANDS = {
  h: [
    [1, 2, `Moving barely matters. You pick your buttons and stand where you're told.`],
    [3, 4, `It works, and that's about it. You learn the one right position and stand in it.`],
    [5, 6, 'Responsive, with a few tricks buried in it that most players never go looking for.'],
    [7, 8, `Momentum matters. Two players in the same gear don't look alike.`],
    [9, 10, 'Movement is the game. Precision and recovery are skills you build over hours.'],
  ],
  u: [
    [1, 2, 'You get bigger numbers and nothing new to do.'],
    [3, 4, 'One upgrade path, and everyone walks it the same way.'],
    [5, 6, 'New tools arrive, but choosing between them rarely costs you anything.'],
    [7, 8, 'Unlocks add verbs. A build starts to say something about how you play.'],
    [9, 10, 'Progression changes which problems you have, not just how fast you solve them.'],
  ],
  n: [
    [1, 2, 'The tutorial shows you everything. Optimal play is obvious by hour two.'],
    [3, 4, 'There are hidden systems, but someone has already solved them for you.'],
    [5, 6, 'The systems only affect each other a little. You still find things, just not often.'],
    [7, 8, 'Depth arrives late, and people still argue about the right way to play.'],
    [9, 10, `It keeps teaching without telling you. Hundreds of hours in, it's still not solved.`],
  ],
  t: [
    [1, 2, 'Everyone looks the same. Skill is invisible to anyone watching.'],
    [3, 4, `The good players are more efficient, but you wouldn't notice unless someone told you.`],
    [5, 6, `Watch for a bit and you can tell who knows what they're doing.`],
    [7, 8, 'Skill changes the pace of play. Good players are worth watching.'],
    [9, 10, `You can read someone's skill in how they play or what they've built.`],
  ],
};

/* h u n t on every game; e and r only where a review exists. */
const GAMES = [
  { slug: 'armoredcore6', art: null, title: 'Armored Core 6', full: 'Armored Core 6: Fires of Rubicon',
    line: 'Mech combat where keyboard and mouse actually works', done: true,
    scores: { h: 9, u: 8, n: 6, t: 9, e: 8, r: 6 } },
  { slug: 'vintagestory', art: null, title: 'Vintage Story', full: 'Vintage Story',
    line: 'Survival through actual knowledge, not quest markers', done: true,
    scores: { h: 3, u: 9, n: 10, t: 9, e: 8, r: 7 } },
  { slug: 'warcraft', art: null, title: 'World of Warcraft', full: 'World of Warcraft: The War Within',
    line: 'Hunter class from Vanilla to The War Within', done: true,
    scores: { h: 1, u: 5, n: 3, t: 4, e: 6, r: 7 } },
  { slug: null, title: 'Monster Hunter World', line: `Insect Glaive: aerial combat that's all about mobility`, done: false, scores: { h: 8, u: 7, n: 6, t: 8 } },
  { slug: null, title: 'Dinoblade', line: 'Fast paced dino combat with precision mechanics', done: false, scores: { h: 8, u: 6, n: 5, t: 7 } },
  { slug: null, title: 'Wheel World', line: 'Rolling through worlds with physics based movement', done: false, scores: { h: 7, u: 5, n: 6, t: 5 } },
  { slug: null, title: 'Kenshi', line: 'Open world sandbox RPG with emergent gameplay', done: false, scores: { h: 3, u: 9, n: 9, t: 7 } },
  { slug: null, title: 'Dune: Awakening', line: 'Survival MMO in the harsh world of Arrakis', done: false, scores: { h: 3, u: 7, n: 6, t: 5 } },
  { slug: null, title: 'ARK: Survival Ascended', line: 'Dinosaur taming and base building survival', done: false, scores: { h: 3, u: 6, n: 5, t: 5 } },
  { slug: null, title: 'Enshrouded', line: 'Voxel survival focused on combat and building', done: false, scores: { h: 3, u: 6, n: 4, t: 2 } },
  { slug: null, title: 'Pax Dei', line: 'Medieval MMO with deep crafting systems', done: false, scores: { h: 2, u: 4, n: 6, t: 7 } },
  { slug: null, title: 'Palworld', line: 'Monster catching meets survival automation', done: false, scores: { h: 4, u: 5, n: 3, t: 2 } },
];