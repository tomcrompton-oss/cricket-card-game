// Card lists for the Basic game. Edit freely: this is placeholder data.
//
// Scores are out of 10. Bowling cards use EVEN scores and batting cards
// use ODD scores, so a ball can never be a draw (a test checks this).
//
// Results: a number of runs, 'dot', 'chance' (draw a fielding card) or 'W'.
//
// Bowling cards: [name, score (2,4,6,8,10), result if the delivery wins]
//   result: 'dot', 'chance' or 'W'
//
// Batting cards: [name, score (1,3,5,7,9), runs if the shot wins, result if it loses]
//   Defensive shots score 0 or 1, Controlled 1-4, Attacking 4 or 6.
//   Lose result: 'dot', 'chance' or 'W'.
//
// Fielding cards: [name, result, runs]
//   result: 'caught' (out), 'dropped' or 'safe'; runs are scored if not caught.

export const BOWLERS = [
  {
    id: 'pace',
    name: 'Pace',
    color: '#c0392b',
    cards: [
      ['Yorker', 8, 'W'],
      ['Yorker', 6, 'dot'],
      ['Bouncer', 6, 'chance'],
      ['Bouncer', 8, 'dot'],
      ['Good Length', 8, 'dot'],
      ['Good Length', 6, 'chance'],
      ['Back of a Length', 8, 'dot'],
      ['Back of a Length', 6, 'dot'],
      ['Slower Ball', 4, 'W'],
      ['Slower Ball', 4, 'chance'],
      ['Half-Volley', 2, 'dot'],
      ['Full Toss', 2, 'dot'],
    ],
  },
  {
    id: 'swing',
    name: 'Swing',
    color: '#2471a3',
    cards: [
      ['Outswinger', 8, 'chance'],
      ['Outswinger', 6, 'chance'],
      ['Inswinger', 6, 'W'],
      ['Inswinger', 8, 'dot'],
      ['Good Length', 8, 'dot'],
      ['Good Length', 6, 'dot'],
      ['Full', 6, 'dot'],
      ['Full', 4, 'chance'],
      ['Wobble Seam', 4, 'W'],
      ['Wobble Seam', 6, 'dot'],
      ['Half-Volley', 4, 'dot'],
      ['Wide Half-Volley', 2, 'dot'],
    ],
  },
  {
    id: 'seam',
    name: 'Seam',
    color: '#1e8449',
    cards: [
      ['Off-Cutter', 6, 'W'],
      ['Off-Cutter', 8, 'dot'],
      ['Leg-Cutter', 8, 'chance'],
      ['Leg-Cutter', 6, 'chance'],
      ['Good Length', 10, 'dot'],
      ['Good Length', 8, 'dot'],
      ['Short', 6, 'chance'],
      ['Short', 4, 'dot'],
      ['Back of a Length', 6, 'dot'],
      ['Back of a Length', 4, 'W'],
      ['Overpitched', 4, 'dot'],
      ['Long Hop', 2, 'dot'],
    ],
  },
  {
    id: 'offspin',
    name: 'Off Spinner',
    color: '#7d3c98',
    cards: [
      ['Off Break', 6, 'W'],
      ['Off Break', 8, 'dot'],
      ['Off Break', 8, 'chance'],
      ['Arm Ball', 8, 'W'],
      ['Carrom Ball', 6, 'chance'],
      ['Flighted', 6, 'chance'],
      ['Flighted', 4, 'dot'],
      ['Quicker One', 8, 'dot'],
      ['Drifter', 4, 'dot'],
      ['Darted', 6, 'dot'],
      ['Long Hop', 2, 'dot'],
      ['Full Toss', 2, 'dot'],
    ],
  },
  {
    id: 'legspin',
    name: 'Leg Spinner',
    color: '#ca6f1e',
    cards: [
      ['Leg Break', 6, 'chance'],
      ['Leg Break', 8, 'dot'],
      ['Leg Break', 6, 'dot'],
      ['Googly', 8, 'W'],
      ['Googly', 6, 'chance'],
      ['Flipper', 6, 'W'],
      ['Top-Spinner', 8, 'dot'],
      ['Top-Spinner', 6, 'chance'],
      ['Flighted', 4, 'dot'],
      ['Short', 4, 'dot'],
      ['Drag-Down', 2, 'dot'],
      ['Full Toss', 2, 'dot'],
    ],
  },
];

export const BATTING_PILES = [
  {
    id: 'defensive',
    name: 'Defensive',
    color: '#5d6d7e',
    cards: [
      ['Leave', 9, 0, 'dot'],
      ['Leave', 9, 0, 'W'],
      ['Forward Defence', 9, 0, 'dot'],
      ['Forward Defence', 7, 0, 'chance'],
      ['Back-Foot Defence', 7, 0, 'dot'],
      ['Back-Foot Defence', 7, 0, 'dot'],
      ['Block', 7, 0, 'dot'],
      ['Block', 5, 0, 'dot'],
      ['Tuck', 7, 1, 'dot'],
      ['Tuck', 5, 1, 'dot'],
      ['Soft Hands', 7, 1, 'dot'],
      ['Soft Hands', 5, 1, 'chance'],
      ['Dab', 5, 1, 'chance'],
      ['Dab', 5, 1, 'dot'],
      ['Push', 7, 1, 'dot'],
    ],
  },
  {
    id: 'controlled',
    name: 'Controlled',
    color: '#1f618d',
    cards: [
      ['Nudge', 7, 1, 'dot'],
      ['Nudge', 7, 1, 'dot'],
      ['Push', 7, 1, 'dot'],
      ['Glance', 7, 2, 'chance'],
      ['Glance', 5, 2, 'dot'],
      ['Flick', 5, 2, 'chance'],
      ['Clip', 5, 2, 'dot'],
      ['Work', 5, 2, 'dot'],
      ['Steer', 5, 3, 'chance'],
      ['Late Cut', 5, 3, 'chance'],
      ['Paddle', 3, 3, 'dot'],
      ['Cut', 3, 4, 'chance'],
      ['Punch', 5, 4, 'chance'],
      ['Square Drive', 3, 4, 'chance'],
      ['On Drive', 5, 3, 'dot'],
    ],
  },
  {
    id: 'attacking',
    name: 'Attacking',
    color: '#b9770e',
    cards: [
      ['Cover Drive', 5, 4, 'chance'],
      ['Straight Drive', 7, 4, 'chance'],
      ['Pull', 5, 4, 'chance'],
      ['Cut', 5, 4, 'chance'],
      ['Reverse Sweep', 3, 4, 'W'],
      ['Sweep', 5, 4, 'W'],
      ['Hook', 3, 6, 'chance'],
      ['Loft', 3, 6, 'chance'],
      ['Slog Sweep', 3, 6, 'chance'],
      ['Ramp', 1, 6, 'W'],
      ['Pull', 3, 6, 'chance'],
      ['Slog', 1, 6, 'W'],
      ['Inside-Out Drive', 3, 6, 'chance'],
      ['Upper Cut', 3, 4, 'chance'],
      ['Charge', 1, 6, 'W'],
    ],
  },
];

export const FIELDING = [
  ['Caught at Slip', 'caught', 0],
  ['Caught Behind', 'caught', 0],
  ['Caught at Mid-Off', 'caught', 0],
  ['Caught in the Deep', 'caught', 0],
  ['Caught at Point', 'caught', 0],
  ['Dropped at Slip', 'dropped', 0],
  ['Dropped in the Deep', 'dropped', 0],
  ['Dropped at Gully', 'dropped', 0],
  ['Lands Safe', 'safe', 1],
  ['Lands Safe', 'safe', 1],
  ['Lands Safe', 'safe', 2],
  ['Lands Safe', 'safe', 2],
];
