// Players deck for the Squads ruleset. Edit freely: this is placeholder data.
// Names are made up.
//
// Every player has:
//   bat:    batting score = cards held when batting (1-3; a +1 card strength makes it 4)
//   bowl:   (bowlers and all-rounders) [bowling type, bowling score = cards held when bowling]
//   strength / weakness: keys into TRAITS below.
//
// Batters have a batting strength and a batting weakness. Bowlers have a
// bowling strength and a bowling weakness. A batting all-rounder has a batting
// strength and a bowling weakness; a bowling all-rounder has a bowling
// strength and a batting weakness.

/** Length of each delivery, by card name. Anything missing counts as Good. */
export const LENGTHS = {
  Yorker: 'full',
  Full: 'full',
  'Half-Volley': 'full',
  'Wide Half-Volley': 'full',
  'Full Toss': 'full',
  Overpitched: 'full',
  Flighted: 'full',
  Outswinger: 'full',
  Inswinger: 'full',
  Bouncer: 'short',
  'Back of a Length': 'short',
  Short: 'short',
  'Long Hop': 'short',
  'Drag-Down': 'short',
};

/** Pace or spin, by bowling type. */
export const STYLE = { pace: 'pace', swing: 'pace', seam: 'pace', offspin: 'spin', legspin: 'spin' };

/**
 * Strengths and weaknesses.
 *   extra: one more card when batting, which must come from that pile
 *   vs:    batting score change against deliveries of a length ('full' | 'good' | 'short') or style ('pace' | 'spin')
 *   len:   bowling score change on deliveries of that length
 *   shot:  bowling score change against shots of that type ('defensive' | 'controlled' | 'attacking')
 */
export const TRAITS = {
  // Batting strengths
  solidDefence: { name: 'Solid defence', text: '+1 Defensive card', extra: 'defensive' },
  accumulator: { name: 'Accumulator', text: '+1 Controlled card', extra: 'controlled' },
  bigHitter: { name: 'Big hitter', text: '+1 Attacking card', extra: 'attacking' },
  hooker: { name: 'Hooks well', text: '+1 v short balls', vs: { short: 1 } },
  driver: { name: 'Strong driver', text: '+1 v full balls', vs: { full: 1 } },
  spinPlayer: { name: 'Good v spin', text: '+1 v spin', vs: { spin: 1 } },
  pacePlayer: { name: 'Good v pace', text: '+1 v pace', vs: { pace: 1 } },
  // Batting weaknesses
  shortBall: { name: 'Weak v short balls', text: '-1 v short balls', vs: { short: -1 } },
  fullBall: { name: 'Weak v full balls', text: '-1 v full balls', vs: { full: -1 } },
  goodLength: { name: 'Weak v good length', text: '-1 v good length', vs: { good: -1 } },
  spinWeak: { name: 'Weak v spin', text: '-1 v spin', vs: { spin: -1 } },
  paceWeak: { name: 'Weak v pace', text: '-1 v pace', vs: { pace: -1 } },
  // Bowling strengths
  hostile: { name: 'Hostile', text: '+1 on short balls', len: { short: 1 } },
  yorkers: { name: 'Yorker specialist', text: '+1 on full balls', len: { full: 1 } },
  metronome: { name: 'Metronome', text: '+1 on good length', len: { good: 1 } },
  hardToHit: { name: 'Hard to hit', text: '+1 v Attacking shots', shot: { attacking: 1 } },
  probing: { name: 'Probing', text: '+1 v Defensive shots', shot: { defensive: 1 } },
  // Bowling weaknesses
  dropsShort: { name: 'Drops short', text: '-1 on short balls', len: { short: -1 } },
  overpitches: { name: 'Overpitches', text: '-1 on full balls', len: { full: -1 } },
  expensive: { name: 'Expensive', text: '-1 v Attacking shots', shot: { attacking: -1 } },
  loose: { name: 'Loose', text: '-1 v Controlled shots', shot: { controlled: -1 } },
  wayward: { name: 'Wayward', text: '-1 on good length', len: { good: -1 } },
};

// [name, batting score, strength, weakness]
export const BATTERS = [
  ['J. Ashdown', 3, 'solidDefence', 'shortBall'],
  ['R. Carrow', 3, 'bigHitter', 'spinWeak'],
  ['M. Denholm', 3, 'accumulator', 'paceWeak'],
  ['T. Fairley', 3, 'hooker', 'fullBall'],
  ['S. Garside', 3, 'driver', 'shortBall'],
  ['P. Hartwell', 3, 'spinPlayer', 'paceWeak'],
  ['D. Kershaw', 3, 'pacePlayer', 'spinWeak'],
  ['A. Lockley', 3, 'solidDefence', 'goodLength'],
  ['N. Marlow', 3, 'bigHitter', 'fullBall'],
  ['G. Norbury', 3, 'accumulator', 'shortBall'],
  ['L. Oakley', 2, 'bigHitter', 'goodLength'],
  ['C. Pennock', 2, 'solidDefence', 'spinWeak'],
  ['F. Rushton', 3, 'hooker', 'spinWeak'],
  ['H. Thornbury', 3, 'driver', 'paceWeak'],
  ['K. Varley', 2, 'accumulator', 'fullBall'],
  ['E. Whitlock', 3, 'spinPlayer', 'shortBall'],
  ['B. Ainsworth', 2, 'pacePlayer', 'goodLength'],
  ['W. Brereton', 3, 'solidDefence', 'fullBall'],
];

// [name, batting score, strength, weakness, bowling type, bowling score]
// Batting all-rounders: batting strength, bowling weakness.
// Bowling all-rounders: bowling strength, batting weakness.
export const ALLROUNDERS = [
  ['I. Colley', 2, 'bigHitter', 'expensive', 'seam', 2],
  ['O. Dunmore', 2, 'accumulator', 'dropsShort', 'offspin', 2],
  ['V. Elstow', 2, 'driver', 'loose', 'swing', 1],
  ['Y. Fenwick', 2, 'solidDefence', 'overpitches', 'legspin', 2],
  ['U. Haddon', 1, 'metronome', 'shortBall', 'seam', 3],
  ['Z. Kirkby', 2, 'hostile', 'spinWeak', 'pace', 3],
  ['Q. Linacre', 1, 'probing', 'paceWeak', 'offspin', 3],
  ['X. Mabey', 2, 'yorkers', 'fullBall', 'swing', 2],
];

// [name, batting score, strength, weakness, bowling type, bowling score]
export const BOWLERS = [
  ['R. Newbold', 1, 'hostile', 'overpitches', 'pace', 5],
  ['S. Orrell', 1, 'yorkers', 'dropsShort', 'pace', 4],
  ['T. Pickard', 1, 'metronome', 'expensive', 'seam', 4],
  ['A. Sowerby', 1, 'hardToHit', 'dropsShort', 'swing', 5],
  ['M. Tetley', 1, 'probing', 'wayward', 'swing', 3],
  ['J. Wadsworth', 1, 'metronome', 'overpitches', 'seam', 3],
  ['P. Yeoman', 1, 'hardToHit', 'loose', 'offspin', 4],
  ['D. Bramall', 1, 'probing', 'expensive', 'legspin', 4],
  ['C. Calloway', 1, 'yorkers', 'wayward', 'legspin', 3],
  ['H. Duxbury', 1, 'hostile', 'loose', 'offspin', 3],
];
