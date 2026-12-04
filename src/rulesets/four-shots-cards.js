// Card lists for the "Four shots" ruleset. Edit freely: this is placeholder data.
//
// Deliveries have a LENGTH (short / good / full) and a LINE (off / middle / leg).
// Shots carry +1 / -1 against lines and lengths, written as a string such as
// 'full+ short-'. Good length and middle line never change a score.
//
// Scores are 1-5 (with the dice scoring setting, cards have no numbers and a
// die roll is used instead).

import { BOWLERS as BASE_BOWLERS, LENGTHS } from './basic-cards.js';

/** Line each delivery is usually bowled on, by name. Anything missing: middle. */
export const LINES = {
  Yorker: 'middle',
  Bouncer: 'middle',
  'Good Length': 'off',
  'Back of a Length': 'off',
  'Slower Ball': 'middle',
  'Half-Volley': 'off',
  'Full Toss': 'leg',
  Outswinger: 'off',
  Inswinger: 'leg',
  Full: 'off',
  'Wobble Seam': 'off',
  'Wide Half-Volley': 'off',
  'Off-Cutter': 'middle',
  'Leg-Cutter': 'off',
  Short: 'leg',
  Overpitched: 'middle',
  'Long Hop': 'leg',
  'Off Break': 'middle',
  'Arm Ball': 'off',
  'Carrom Ball': 'off',
  Flighted: 'middle',
  'Quicker One': 'middle',
  Drifter: 'leg',
  Darted: 'leg',
  'Leg Break': 'off',
  Googly: 'middle',
  Flipper: 'middle',
  'Top-Spinner': 'middle',
  'Drag-Down': 'leg',
};

const ROTATE = ['off', 'middle', 'leg'];

/**
 * Bowlers: the Basic game's 12 deliveries each, doubled to 24 (4+4 wickets,
 * chances and dots). The second copy of each card is bowled on a different line.
 * Each card: [name, score, result, length, line].
 */
export const BOWLERS = BASE_BOWLERS.map((b) => ({
  ...b,
  cards: b.cards.flatMap(([name, score, result], i) => {
    const length = LENGTHS[name] || 'good';
    const line = LINES[name] || 'middle';
    const other = ROTATE[(ROTATE.indexOf(line) + 1 + (i % 2)) % 3];
    return [
      [name, score, result, length, line],
      [name, score, result, length, other],
    ];
  }),
}));

// Batting piles. Each card: [name, score, runs if it wins, loss result, +/- by line or length, zones]
// Zones: the cells of the 3x3 line-and-length grid where the shot can score,
// e.g. 'full-off good-off'. Outside its zones a shot loses automatically.
// Risk v reward: the riskier the shot, the narrower its zone - Defensive 4
// cells, Controlled 3, Attacking 2, Slog 1 - and the more runs it makes.
// (The +/- column is the older line-and-length model, a setting.)
export const BATTING_PILES = [
  {
    id: 'defensive',
    name: 'Defensive',
    color: '#5d6d7e',
    cards: [
      ['Leave', 5, 0, 'dot', 'off+', 'full-off good-off short-off short-middle'],
      ['Leave', 4, 0, 'W', 'off+', 'full-off good-off short-off short-middle'],
      ['Forward Defence', 5, 0, 'dot', 'full+ short-', 'full-off full-middle good-off good-middle'],
      ['Forward Defence', 4, 0, 'dot', 'full+ short-', 'full-middle full-leg good-middle good-leg'],
      ['Back-Foot Defence', 5, 0, 'dot', 'short+ full-', 'good-off good-middle short-off short-middle'],
      ['Back-Foot Defence', 4, 0, 'chance', 'short+ full-', 'good-middle good-leg short-middle short-leg'],
      ['Block', 4, 0, 'dot', '', 'good-off good-middle good-leg full-middle'],
      ['Block', 4, 0, 'dot', '', 'good-off good-middle good-leg short-middle'],
      ['Block', 3, 1, 'dot', 'full+', 'full-off full-middle full-leg good-middle'],
      ['Soft Hands', 4, 1, 'dot', 'off+', 'good-off good-middle full-off short-off'],
      ['Soft Hands', 3, 1, 'dot', '', 'good-middle good-leg full-leg short-leg'],
      ['Dead Bat', 5, 0, 'dot', '', 'good-off good-middle good-leg short-middle'],
      ['Dead Bat', 4, 0, 'dot', 'short+', 'good-middle short-off short-middle short-leg'],
      ['Shoulder Arms', 4, 0, 'dot', 'off+ leg-', 'full-off good-off short-off short-leg'],
      ['Pad Away', 3, 0, 'W', 'leg+', 'full-leg good-leg full-middle good-middle'],
    ],
  },
  {
    id: 'controlled',
    name: 'Controlled',
    color: '#1f618d',
    cards: [
      ['Drop and Run', 4, 1, 'dot', '', 'good-off good-middle full-middle'],
      ['Drop and Run', 3, 1, 'chance', '', 'good-middle good-leg full-off'],
      ['Nudge', 4, 1, 'dot', 'leg+', 'good-leg full-leg good-middle'],
      ['Nudge', 3, 1, 'dot', 'leg+ off-', 'good-leg short-leg good-middle'],
      ['Glance', 3, 2, 'chance', 'leg+ off-', 'full-leg good-leg short-leg'],
      ['Glance', 4, 1, 'dot', 'leg+', 'full-leg good-leg full-middle'],
      ['Dab', 3, 2, 'dot', 'off+ leg-', 'good-off short-off full-off'],
      ['Dab', 4, 1, 'chance', 'off+', 'good-off short-off good-middle'],
      ['Tuck', 3, 1, 'dot', 'short+', 'short-leg short-middle good-leg'],
      ['Work', 3, 2, 'dot', 'leg+', 'good-leg good-middle full-leg'],
      ['Push', 4, 1, 'dot', 'full+', 'full-off full-middle good-middle'],
      ['Steer', 3, 2, 'chance', 'off+ short+', 'short-off good-off full-off'],
      ['Clip', 3, 2, 'dot', 'leg+ off-', 'full-leg full-middle good-leg'],
      ['Paddle', 2, 3, 'chance', 'leg+ full+', 'full-leg good-leg full-middle'],
      ['Late Cut', 2, 3, 'chance', 'off+ short+', 'short-off good-off short-middle'],
    ],
  },
  {
    id: 'attacking',
    name: 'Attacking',
    color: '#b9770e',
    cards: [
      ['Cover Drive', 4, 4, 'chance', 'full+ short-', 'full-off good-off'],
      ['Cover Drive', 3, 4, 'W', 'full+ short-', 'full-off full-middle'],
      ['Straight Drive', 4, 4, 'chance', 'full+ short-', 'full-middle good-middle'],
      ['On Drive', 4, 3, 'chance', 'full+ off-', 'full-leg full-middle'],
      ['Square Drive', 4, 4, 'chance', 'off+ leg-', 'good-off short-off'],
      ['Cut', 4, 4, 'chance', 'short+ leg-', 'short-off good-off'],
      ['Pull', 4, 4, 'chance', 'short+ full-', 'short-middle short-leg'],
      ['Pull', 3, 4, 'W', 'short+ full-', 'short-leg good-leg'],
      ['Punch', 5, 3, 'chance', '', 'good-off good-middle'],
      ['Flick', 4, 4, 'chance', 'leg+ off-', 'full-leg good-leg'],
      ['Inside-Out Drive', 3, 4, 'chance', 'off+ leg-', 'full-leg full-middle'],
      ['Back-Foot Drive', 4, 3, 'dot', 'short+', 'short-off short-middle'],
      ['Sweep', 3, 4, 'chance', 'full+ short-', 'full-leg good-leg'],
      ['Upper Cut', 3, 4, 'chance', 'short+ full-', 'short-off short-middle'],
      ['Drive', 5, 2, 'dot', 'full+', 'full-off full-middle'],
    ],
  },
  {
    id: 'slog',
    name: 'Slog',
    color: '#a93226',
    cards: [
      ['Slog', 5, 6, 'W', 'leg+ off-', 'full-leg'],
      ['Slog', 4, 6, 'chance', '', 'good-middle'],
      ['Loft', 5, 6, 'chance', 'full+ short-', 'full-middle'],
      ['Loft', 5, 4, 'chance', 'full+', 'full-off'],
      ['Hook', 5, 6, 'chance', 'short+ full-', 'short-leg'],
      ['Hook', 4, 6, 'W', 'short+', 'short-middle'],
      ['Slog Sweep', 5, 6, 'chance', 'leg+ off-', 'full-leg'],
      ['Slog Sweep', 4, 6, 'W', 'full+', 'good-leg'],
      ['Ramp', 4, 4, 'chance', 'short+ full-', 'short-middle'],
      ['Reverse Sweep', 5, 4, 'chance', 'off+ leg-', 'full-off'],
      ['Charge', 4, 6, 'W', 'full+ short-', 'good-middle'],
      ['Switch Hit', 4, 6, 'chance', 'off+', 'good-off'],
      ['Scoop', 5, 4, 'chance', 'full+', 'full-middle'],
      ['Heave', 5, 6, 'chance', 'leg+', 'good-leg'],
      ['Upper Cut for Six', 4, 6, 'chance', 'short+ off+', 'short-off'],
    ],
  },
];

/**
 * The quality side of a delivery card: an adjective for its score plus the
 * delivery, e.g. "Late outswinger". (The other side shows only line and length.)
 */
const ADJECTIVES = { 1: 'Loose', 2: 'Steady', 3: 'Testing', 4: 'Sharp', 5: 'Unplayable' };
export function qualityName(name, score, type) {
  let adj = ADJECTIVES[score] || 'Testing';
  if (score === 4 && type === 'slow') adj = 'Clever';
  else if (score === 4 && !['pace', 'fast'].includes(type)) adj = 'Late';
  return `${adj} ${name.toLowerCase()}`;
}

/** Parses 'full-off good-off' into ['full-off', 'good-off']. */
export function parseZones(text) {
  return String(text || '').split(/\s+/).filter(Boolean);
}

/** Parses 'full+ short-' into { full: 1, short: -1 }. Good length and middle line are ignored. */
export function parseMods(text) {
  const mods = {};
  for (const part of String(text || '').split(/\s+/).filter(Boolean)) {
    const key = part.slice(0, -1);
    if (key === 'good' || key === 'middle') continue;
    mods[key] = part.endsWith('+') ? 1 : -1;
  }
  return mods;
}

/**
 * Batting classes: how many cards a player holds (or turns over) when batting,
 * and how many of each class a side is dealt.
 */
export const BATTING_CLASSES = [
  { id: 'star', name: 'Star batter', cards: 6, perSide: 2 },
  { id: 'top', name: 'Top-order batter', cards: 5, perSide: 4 },
  { id: 'battingAllrounder', name: 'Batting all-rounder', cards: 4, perSide: 1 },
  { id: 'bowlingAllrounder', name: 'Bowling all-rounder', cards: 3, perSide: 1 },
  { id: 'bowler', name: 'Bowler', cards: 2, perSide: 2 },
  { id: 'bunny', name: 'Bunny', cards: 1, perSide: 1 },
];

/** Players-deck batters who are stars (the other batters are top-order). */
export const STARS = ['J. Ashdown', 'R. Carrow', 'M. Denholm', 'T. Fairley', 'S. Garside', 'P. Hartwell'];

/** Players-deck bowlers who are bunnies with the bat (the other bowlers are bowlers). */
export const BUNNIES = ['M. Tetley', 'J. Wadsworth', 'C. Calloway', 'H. Duxbury'];

/**
 * Hand makeups by batting class: forced shot types, then "+N" free cards.
 * e.g. 'defensive, controlled +2' = 4 cards, always one Defensive and one
 * Controlled, plus any 2. A player may hold at most 1 card of each type, plus
 * one more for each forced card of that type. Players in a class are given
 * these makeups in turn (players-deck order).
 */
export const MAKEUPS = {
  star: ['attacking, controlled +4', 'attacking, slog +4', 'controlled, defensive +4'],
  top: ['defensive +4', 'controlled +4', 'attacking +4', '+4 defensive'],
  battingAllrounder: ['+4', 'controlled +3', 'attacking +3', 'defensive +3'],
  bowlingAllrounder: ['+3', 'defensive +2', 'slog +2', 'controlled +2'],
  bowler: ['+2', 'defensive +1', 'slog +1'],
  bunny: ['slog', 'defensive', 'slog', 'attacking'],
};

/** Parses 'defensive, controlled +2' into { forced: ['defensive', 'controlled'], free: 2 }. */
export function parseMakeup(text) {
  const free = Number((String(text).match(/\+(\d+)/) || [])[1] || 0);
  const forced = String(text)
    .replace(/\+\d+/, '')
    .split(/[\s,]+/)
    .filter(Boolean);
  return { forced, free };
}

/**
 * Two bowling types, 60 cards each, built zone by zone. For each zone
 * (length-line), the number of cards at each score 1-5. A card's result
 * comes from its line and length (wicket if it would hit the stumps).
 *
 * Fast: more full and short balls, more on off stump, scores spread wide
 *   (more 1s and 5s): dangerous but sometimes loose.
 * Slow: mostly good length, more at the stumps, scores bunched at 2-4
 *   (accurate, few unplayable balls), short balls are long hops.
 */
export const TWO_TYPES = [
  {
    id: 'fast',
    name: 'Fast',
    color: '#c0392b',
    zones: {
      'full-off': [2, 1, 2, 1, 1],
      'full-middle': [2, 1, 1, 2, 1],
      'full-leg': [2, 1, 0, 1, 0],
      'good-off': [0, 2, 3, 3, 2],
      'good-middle': [0, 2, 2, 3, 1],
      'good-leg': [1, 2, 2, 1, 0],
      'short-off': [2, 2, 2, 2, 1],
      'short-middle': [0, 1, 1, 2, 1],
      'short-leg': [2, 1, 1, 0, 0],
    },
    names: {
      'full-off': 'Outswinger',
      'full-middle': 'Yorker',
      'full-leg': 'Inswinger',
      'good-off': 'Good Length',
      'good-middle': 'Off-Cutter',
      'good-leg': 'Leg-Cutter',
      'short-off': 'Back of a Length',
      'short-middle': 'Bouncer',
      'short-leg': 'Short',
    },
  },
  {
    id: 'slow',
    name: 'Slow',
    color: '#7d3c98',
    zones: {
      'full-off': [1, 2, 2, 1, 0],
      'full-middle': [1, 2, 3, 1, 0],
      'full-leg': [1, 2, 2, 0, 0],
      'good-off': [0, 2, 5, 4, 0],
      'good-middle': [0, 3, 6, 4, 0],
      'good-leg': [0, 2, 4, 3, 0],
      'short-off': [2, 1, 0, 0, 0],
      'short-middle': [2, 1, 1, 0, 0],
      'short-leg': [2, 0, 0, 0, 0],
    },
    names: {
      'full-off': 'Flighted',
      'full-middle': 'Arm Ball',
      'full-leg': 'Drifter',
      'good-off': 'Leg Break',
      'good-middle': 'Off Break',
      'good-leg': 'Googly',
      'short-off': 'Long Hop',
      'short-middle': 'Quicker One',
      'short-leg': 'Drag-Down',
    },
  },
];

/** Players' bowling types in the two-type game. */
export const TWO_TYPE_OF = { pace: 'fast', swing: 'fast', seam: 'fast', offspin: 'slow', legspin: 'slow' };

/** A two-type pack as card rows: [name, score, result, length, line]. */
export function twoTypePack(type, resultOf) {
  const rows = [];
  for (const [zone, counts] of Object.entries(type.zones)) {
    const [length, line] = zone.split('-');
    counts.forEach((n, i) => {
      for (let k = 0; k < n; k++) rows.push([type.names[zone], i + 1, resultOf(length, line), length, line]);
    });
  }
  return rows;
}

// The stumps pack: drawn when a delivery on the stumps (good or full length,
// middle or leg line) beats a shot outside its zone. Half out, half not out.
export const STUMPS = [
  ['Bowled', 'out'], ['Bowled', 'out'], ['Bowled', 'out'],
  ['LBW', 'out'], ['LBW', 'out'], ['LBW', 'out'],
  ['Missing off stump', 'missing'], ['Missing leg stump', 'missing'],
  ['Going over the top', 'missing'], ['Pitched outside leg', 'missing'],
  ['Hit outside the line', 'missing'], ['Inside edge, safe', 'missing'],
];

// Narrow zones with edges (zoneSet 'edges', the default): two green cells for
// Defensive, Controlled and Attacking shots (Slog keeps its one), and yellow
// "edge" cells where playing the shot gives a catching chance: none for
// Defensive, one for Controlled, two for Attacking. In card order per pile:
// 'green cells | yellow cells'.
export const EDGE_ZONES = {
  defensive: [
    'good-off short-off |', // Leave
    'full-off good-off |', // Leave
    'full-off full-middle |', // Forward Defence
    'full-middle full-leg |', // Forward Defence
    'good-off good-middle |', // Back-Foot Defence
    'good-middle good-leg |', // Back-Foot Defence
    'good-middle full-middle |', // Block
    'good-middle short-middle |', // Block
    'full-middle full-leg |', // Block
    'good-off full-off |', // Soft Hands
    'good-leg full-leg |', // Soft Hands
    'good-off good-middle |', // Dead Bat
    'short-off short-middle |', // Dead Bat
    'short-off short-middle |', // Shoulder Arms
    'full-leg good-leg |', // Pad Away
  ],
  controlled: [
    'good-off good-middle | short-off', // Drop and Run
    'good-middle good-leg | good-off', // Drop and Run
    'good-leg full-leg | short-leg', // Nudge
    'good-leg short-leg | good-off', // Nudge
    'full-leg good-leg | short-leg', // Glance
    'full-leg good-leg | good-middle', // Glance
    'good-off short-off | full-off', // Dab
    'good-off short-off | good-middle', // Dab
    'short-leg short-middle | good-leg', // Tuck
    'good-leg good-middle | full-off', // Work
    'full-off full-middle | good-off', // Push
    'short-off good-off | full-off', // Steer
    'full-leg full-middle | full-off', // Clip
    'full-leg good-leg | short-leg', // Paddle
    'short-off good-off | short-middle', // Late Cut
  ],
  attacking: [
    'full-off good-off | short-off good-middle', // Cover Drive
    'full-off full-middle | good-off good-middle', // Cover Drive
    'full-middle good-middle | full-off short-middle', // Straight Drive
    'full-leg full-middle | good-leg good-middle', // On Drive
    'good-off short-off | full-off good-middle', // Square Drive
    'short-off good-off | short-middle full-off', // Cut
    'short-middle short-leg | good-middle short-off', // Pull
    'short-leg good-leg | short-middle good-middle', // Pull
    'good-off good-middle | short-off full-off', // Punch
    'full-leg good-leg | full-middle good-middle', // Flick
    'full-leg full-middle | full-off good-leg', // Inside-Out Drive
    'short-off short-middle | good-off good-middle', // Back-Foot Drive
    'full-leg good-leg | full-middle good-middle', // Sweep
    'short-off short-middle | good-off short-leg', // Upper Cut
    'full-off full-middle | good-off good-middle', // Drive
  ],
};
