'use strict';
/* The Ninth Tide — static game data: classes, foes, terrain, missions. */
const NT = window.NT = {};

NT.W = 12; NT.H = 9; NT.TILE = 64;
NT.BOARD_X = 16; NT.BOARD_Y = 84;

/* Terrain legend used by mission maps.
   . wet sand      , low basin (tide takes it first)
   ~ shallow water s stone plaza
   r reef rock (cover)   c coral garden (heals)
   ^ spire (high ground) # drowned ruin wall (blocked)
   d deep channel (blocked)                              */
NT.TERRAIN = {
  '.': { name: 'Wet Sand',      elev: 1, move: 1, def: 0,  pass: true  },
  ',': { name: 'Low Basin',     elev: 0, move: 1, def: 0,  pass: true,  low: true },
  '~': { name: 'Shallows',      elev: 0, move: 2, def: -1, pass: true,  low: true, wet: true },
  's': { name: 'Stone Plaza',   elev: 1, move: 1, def: 1,  pass: true  },
  'r': { name: 'Reef Rock',     elev: 1, move: 2, def: 3,  pass: true,  cover: true },
  'c': { name: 'Coral Garden',  elev: 1, move: 1, def: 1,  pass: true,  heal: 4 },
  '^': { name: 'Tide Spire',    elev: 2, move: 2, def: 2,  pass: true,  high: true },
  '#': { name: 'Ruin Wall',     elev: 2, move: 99, def: 0, pass: false },
  'd': { name: 'Deep Channel',  elev: -1, move: 99, def: 0, pass: false, wet: true }
};

/* Player classes. ap = action points per round; move = tiles per 1 AP;
   range = [min,max] attack distance (Manhattan). */
NT.CLASSES = {
  tidecaller: { name: 'Tidecaller', title: 'Voice of the Deep', hp: 30, ap: 3, move: 4,
    range: [1, 3], dmg: 9, hit: 85, def: 1, init: 14, color: '#2fd4c4', dark: '#0d5f63',
    weapon: 'Tide Staff', glyph: 'wave',
    abilities: [
      { id: 'surge',  name: 'Surge Wave',   ap: 2, range: 3, aoe: 1, dmg: 7,  desc: 'AoE 7 dmg + push' },
      { id: 'ebb',    name: 'Ebb Shield',   ap: 1, range: 3, shield: 10, desc: 'Ally gains 10 shield' } ] },
  harpooner: { name: 'Harpooner', title: 'Line and Iron', hp: 36, ap: 3, move: 4,
    range: [2, 4], dmg: 11, hit: 88, def: 2, init: 11, color: '#ffb347', dark: '#8a5410',
    weapon: 'Whale Harpoon', glyph: 'spear',
    abilities: [
      { id: 'pin',    name: 'Pinning Shot', ap: 2, range: 4, dmg: 8, root: true, desc: '8 dmg, target rooted' },
      { id: 'dash',   name: 'Reef Dash',    ap: 1, dash: 3, desc: 'Dash up to 3 tiles' } ] },
  reefguard: { name: 'Reefguard', title: 'Wall of Shell', hp: 52, ap: 3, move: 3,
    range: [1, 1], dmg: 10, hit: 90, def: 5, init: 8, color: '#7dd069', dark: '#2e6b34',
    weapon: 'Shell Maul', glyph: 'shield',
    abilities: [
      { id: 'slam',   name: 'Reef Slam',    ap: 2, range: 1, aoe: 1, dmg: 6, knock: true, desc: 'AoE 6 dmg + knockback' },
      { id: 'guard',  name: 'Shell Guard',  ap: 1, selfShield: 12, desc: 'Gain 12 shield' } ] },
  stormbow: { name: 'Stormbow', title: 'Rain of Glass', hp: 28, ap: 3, move: 4,
    range: [3, 5], dmg: 10, hit: 92, def: 1, init: 16, color: '#c792ff', dark: '#5b2a86',
    weapon: 'Storm Bow', glyph: 'bow',
    abilities: [
      { id: 'volley', name: 'Glass Volley', ap: 2, range: 5, aoe: 1, dmg: 6, desc: 'AoE 6 dmg at range' },
      { id: 'mark',   name: 'Storm Mark',   ap: 1, range: 5, mark: true, desc: 'Target takes +4 dmg' } ] },
  mender: { name: 'Mender', title: 'Hands of Kelp', hp: 30, ap: 3, move: 4,
    range: [1, 2], dmg: 6, hit: 85, def: 2, init: 12, color: '#ff8fab', dark: '#8a2a4a',
    weapon: 'Kelp Crook', glyph: 'cross',
    abilities: [
      { id: 'mend',   name: 'Mend',         ap: 1, range: 3, heal: 14, desc: 'Heal ally 14 HP' },
      { id: 'bloom',  name: 'Coral Bloom',  ap: 2, range: 3, aoe: 1, heal: 8, desc: 'AoE heal 8 HP' } ] }
};

NT.HEROES = [
  { cls: 'tidecaller', name: 'Sefin',  x: 1, y: 4 },
  { cls: 'harpooner',  name: 'Marra',  x: 1, y: 2 },
  { cls: 'reefguard',  name: 'Bould',  x: 2, y: 4 },
  { cls: 'stormbow',   name: 'Ilya',   x: 1, y: 6 },
  { cls: 'mender',     name: 'Noor',   x: 0, y: 4 }
];

NT.FOES = {
  skitter: { name: 'Skitter Crab', hp: 18, ap: 3, move: 5, range: [1, 1], dmg: 7,  hit: 82,
    def: 1, init: 13, color: '#ff6b5e', dark: '#7c241c', glyph: 'crab', ai: 'rush' },
  lancer:  { name: 'Brine Lancer', hp: 26, ap: 3, move: 4, range: [1, 2], dmg: 9,  hit: 85,
    def: 2, init: 10, color: '#e05252', dark: '#6e1f1f', glyph: 'spear', ai: 'hunt' },
  spitter: { name: 'Reef Spitter', hp: 20, ap: 3, move: 3, range: [2, 4], dmg: 8,  hit: 84,
    def: 1, init: 12, color: '#d94f8e', dark: '#6e2144', glyph: 'spit', ai: 'kite' },
  husk:    { name: 'Drowned Husk', hp: 40, ap: 2, move: 3, range: [1, 1], dmg: 12, hit: 80,
    def: 4, init: 6,  color: '#9aa5b1', dark: '#3d4752', glyph: 'skull', ai: 'hunt' },
  leviathan: { name: 'Vesskar, the Ninth Mouth', hp: 120, ap: 4, move: 3, range: [1, 3],
    dmg: 14, hit: 88, def: 4, init: 9, color: '#ff3b6b', dark: '#5e0f2a', glyph: 'maw',
    ai: 'boss', boss: true,
    abilities: [ { id: 'maw', name: 'Tide Maw', ap: 2, range: 3, aoe: 1, dmg: 10,
                   desc: 'AoE 10 dmg around a hero' } ] }
};

NT.MISSIONS = [
  { id: 1, name: 'Mission I — The Drowned Steps',
    objective: 'Defeat every foe on the steps', kind: 'rout', rounds: 0,
    intro: 'The city of Vessal sank in one night. Its steps still hold the line.',
    map: [
      '....,,~~....',
      '..r.,,~~..c.',
      '....,,..##..',
      '.c..,r..##.r',
      '....,,..ss..',
      '.r..,^..ss.c',
      '....,,..##..',
      '..c.,,~~..r.',
      '....,,~~....' ],
    foes: [ ['skitter', 9, 1], ['skitter', 10, 3], ['lancer', 9, 4], ['spitter', 10, 6],
            ['skitter', 8, 7], ['lancer', 10, 5], ['spitter', 9, 2] ] },
  { id: 2, name: 'Mission II — Hold the Spires',
    objective: 'Survive until the ninth tide (round 9)', kind: 'survive', rounds: 9,
    intro: 'Three spires, one causeway. The water does half the fighting here.',
    map: [
      'dd....,,..dd',
      'd..^..,r...d',
      '...ss,,ss...',
      '.c.ss,,ss.r.',
      '....,,^,....',
      '.r.ss,,ss.c.',
      '...ss,,ss...',
      'd...r,^....d',
      'dd....,,..dd' ],
    foes: [ ['skitter', 10, 2], ['skitter', 10, 6], ['lancer', 9, 4], ['spitter', 11, 4],
            ['husk', 10, 4], ['skitter', 8, 1], ['lancer', 8, 7], ['spitter', 9, 0] ] },
  { id: 3, name: 'Mission III — The Ninth Mouth',
    objective: 'Slay Vesskar, the Ninth Mouth', kind: 'boss', rounds: 0,
    intro: 'Every ninth tide it rises to feed. This time the reef fights back.',
    map: [
      '....,,dd....',
      '..r.,,dd..c.',
      '....,,..##..',
      '.c..^,..##.r',
      '..ss,,..ss..',
      '.r..,^..ss.c',
      '....,,..##..',
      '..c.,,dd..r.',
      '....,,dd....' ],
    foes: [ ['leviathan', 9, 4], ['lancer', 8, 2], ['spitter', 10, 1], ['skitter', 8, 6],
            ['husk', 9, 7], ['skitter', 10, 6], ['lancer', 8, 5], ['spitter', 10, 7] ] }
];

NT.TIPS = [
  'Low basins and shallows go under on every third tide. High ground stays dry.',
  'Spires grant +1 attack range. Reef rock grants +3 defence.',
  'Coral gardens mend 4 HP at the start of a hero round.',
  'Units caught in the tide take 6 damage and lose 1 AP.',
  'Tab cycles heroes. Space ends the round. Keys 1-3 pick actions.'
];
