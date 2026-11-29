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

// Batting piles. Each card: [name, score, runs if it wins, loss result, +/- by line or length]
// Risk v reward: Defensive scores highest but makes few runs; Slogs score lowest
// and are often out when beaten, but win 4s and 6s.
export const BATTING_PILES = [
  {
    id: 'defensive',
    name: 'Defensive',
    color: '#5d6d7e',
    cards: [
      ['Leave', 5, 0, 'dot', 'off+'],
      ['Leave', 4, 0, 'W', 'off+'],
      ['Forward Defence', 5, 0, 'dot', 'full+ short-'],
      ['Forward Defence', 4, 0, 'dot', 'full+ short-'],
      ['Back-Foot Defence', 5, 0, 'dot', 'short+ full-'],
      ['Back-Foot Defence', 4, 0, 'chance', 'short+ full-'],
      ['Block', 4, 0, 'dot', ''],
      ['Block', 4, 0, 'dot', ''],
      ['Block', 3, 1, 'dot', 'full+'],
      ['Soft Hands', 4, 1, 'dot', 'off+'],
      ['Soft Hands', 3, 1, 'dot', ''],
      ['Dead Bat', 5, 0, 'dot', ''],
      ['Dead Bat', 4, 0, 'dot', 'short+'],
      ['Shoulder Arms', 4, 0, 'dot', 'off+ leg-'],
      ['Pad Away', 3, 0, 'W', 'leg+'],
    ],
  },
  {
    id: 'controlled',
    name: 'Controlled',
    color: '#1f618d',
    cards: [
      ['Drop and Run', 4, 1, 'dot', ''],
      ['Drop and Run', 3, 1, 'chance', ''],
      ['Nudge', 4, 1, 'dot', 'leg+'],
      ['Nudge', 3, 1, 'dot', 'leg+ off-'],
      ['Glance', 3, 2, 'chance', 'leg+ off-'],
      ['Glance', 4, 1, 'dot', 'leg+'],
      ['Dab', 3, 2, 'dot', 'off+ leg-'],
      ['Dab', 4, 1, 'chance', 'off+'],
      ['Tuck', 3, 1, 'dot', 'short+'],
      ['Work', 3, 2, 'dot', 'leg+'],
      ['Push', 4, 1, 'dot', 'full+'],
      ['Steer', 3, 2, 'chance', 'off+ short+'],
      ['Clip', 3, 2, 'dot', 'leg+ off-'],
      ['Paddle', 2, 3, 'chance', 'leg+ full+'],
      ['Late Cut', 2, 3, 'chance', 'off+ short+'],
    ],
  },
  {
    id: 'attacking',
    name: 'Attacking',
    color: '#b9770e',
    cards: [
      ['Cover Drive', 3, 4, 'chance', 'full+ short-'],
      ['Cover Drive', 2, 4, 'W', 'full+ short-'],
      ['Straight Drive', 3, 4, 'chance', 'full+ short-'],
      ['On Drive', 3, 3, 'chance', 'full+ off-'],
      ['Square Drive', 3, 4, 'chance', 'off+ leg-'],
      ['Cut', 3, 4, 'chance', 'short+ leg-'],
      ['Pull', 3, 4, 'chance', 'short+ full-'],
      ['Pull', 2, 4, 'W', 'short+ full-'],
      ['Punch', 4, 3, 'chance', ''],
      ['Flick', 3, 4, 'chance', 'leg+ off-'],
      ['Inside-Out Drive', 2, 4, 'chance', 'off+ leg-'],
      ['Back-Foot Drive', 3, 3, 'dot', 'short+'],
      ['Sweep', 2, 4, 'chance', 'full+ short-'],
      ['Upper Cut', 2, 4, 'chance', 'short+ full-'],
      ['Drive', 4, 2, 'dot', 'full+'],
    ],
  },
  {
    id: 'slog',
    name: 'Slog',
    color: '#a93226',
    cards: [
      ['Slog', 2, 6, 'W', 'leg+ off-'],
      ['Slog', 1, 6, 'chance', ''],
      ['Loft', 2, 6, 'chance', 'full+ short-'],
      ['Loft', 2, 4, 'chance', 'full+'],
      ['Hook', 2, 6, 'chance', 'short+ full-'],
      ['Hook', 1, 6, 'W', 'short+'],
      ['Slog Sweep', 2, 6, 'chance', 'leg+ off-'],
      ['Slog Sweep', 1, 6, 'W', 'full+'],
      ['Ramp', 1, 4, 'chance', 'short+ full-'],
      ['Reverse Sweep', 2, 4, 'chance', 'off+ leg-'],
      ['Charge', 1, 6, 'W', 'full+ short-'],
      ['Switch Hit', 1, 6, 'chance', 'off+'],
      ['Scoop', 2, 4, 'chance', 'full+'],
      ['Heave', 2, 6, 'chance', 'leg+'],
      ['Upper Cut for Six', 1, 6, 'chance', 'short+ off+'],
    ],
  },
];

/**
 * The quality side of a delivery card: an adjective for its score plus the
 * delivery, e.g. "Late outswinger". (The other side shows only line and length.)
 */
const ADJECTIVES = { 1: 'Loose', 2: 'Steady', 3: 'Testing', 4: 'Sharp', 5: 'Unplayable' };
export function qualityName(name, score, type) {
  const adj = score === 4 && type !== 'pace' ? 'Late' : ADJECTIVES[score] || 'Testing';
  return `${adj} ${name.toLowerCase()}`;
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
