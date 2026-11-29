// Card lists for the Basic game. Edit freely: this is placeholder data.
//
// Every card has a score from 1 to 5. The higher score wins; equal scores are a draw.
//
// Results: a number of runs, 'dot', 'chance' (draw a fielding card) or 'W'.
//
// Bowling cards: [name, score 1-5, result]
//   result: 'dot', 'chance' or 'W'. Each bowler has 4 of each (roughly a third
//   wickets, a third chances, a third dot balls).
//
// Batting cards: [name, score 1-5, win result (runs), loss result]
//   The win result is printed top right, the loss result bottom left (upside
//   down), so the card can go in the scorecard either way up.
//   Defensive shots score 0 or 1, Controlled 1-4, Attacking 4 or 6.
//   Loss result: 'dot', 'chance' or 'W'.
//
// Shot higher: the shot's win result.
// Draw: the better of the delivery's result and the shot's loss result.
// Delivery higher: the worse of the two.
//
// Fielding cards: [name, result, runs]
//   result: 'caught' (out), 'dropped' or 'safe'; runs are scored if not caught.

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

export const BOWLERS = [
  {
    id: 'pace',
    name: 'Pace',
    color: '#c0392b',
    cards: [
      ['Yorker', 4, 'W'],
      ['Yorker', 3, 'W'],
      ['Bouncer', 3, 'chance'],
      ['Bouncer', 4, 'W'],
      ['Good Length', 4, 'dot'],
      ['Good Length', 3, 'chance'],
      ['Back of a Length', 4, 'chance'],
      ['Back of a Length', 3, 'dot'],
      ['Slower Ball', 2, 'W'],
      ['Slower Ball', 2, 'chance'],
      ['Half-Volley', 1, 'dot'],
      ['Full Toss', 1, 'dot'],
    ],
  },
  {
    id: 'swing',
    name: 'Swing',
    color: '#2471a3',
    cards: [
      ['Outswinger', 4, 'W'],
      ['Outswinger', 3, 'chance'],
      ['Inswinger', 3, 'W'],
      ['Inswinger', 4, 'chance'],
      ['Good Length', 4, 'dot'],
      ['Good Length', 3, 'chance'],
      ['Full', 3, 'dot'],
      ['Full', 2, 'chance'],
      ['Wobble Seam', 2, 'W'],
      ['Wobble Seam', 3, 'W'],
      ['Half-Volley', 2, 'dot'],
      ['Wide Half-Volley', 1, 'dot'],
    ],
  },
  {
    id: 'seam',
    name: 'Seam',
    color: '#1e8449',
    cards: [
      ['Off-Cutter', 3, 'W'],
      ['Off-Cutter', 4, 'chance'],
      ['Leg-Cutter', 4, 'W'],
      ['Leg-Cutter', 3, 'chance'],
      ['Good Length', 5, 'dot'],
      ['Good Length', 4, 'W'],
      ['Short', 3, 'chance'],
      ['Short', 2, 'dot'],
      ['Back of a Length', 3, 'W'],
      ['Back of a Length', 2, 'chance'],
      ['Overpitched', 2, 'dot'],
      ['Long Hop', 1, 'dot'],
    ],
  },
  {
    id: 'offspin',
    name: 'Off Spinner',
    color: '#7d3c98',
    cards: [
      ['Off Break', 3, 'W'],
      ['Off Break', 4, 'dot'],
      ['Off Break', 4, 'chance'],
      ['Arm Ball', 4, 'W'],
      ['Carrom Ball', 3, 'W'],
      ['Flighted', 3, 'chance'],
      ['Flighted', 2, 'chance'],
      ['Quicker One', 4, 'dot'],
      ['Drifter', 2, 'W'],
      ['Darted', 3, 'chance'],
      ['Long Hop', 1, 'dot'],
      ['Full Toss', 1, 'dot'],
    ],
  },
  {
    id: 'legspin',
    name: 'Leg Spinner',
    color: '#ca6f1e',
    cards: [
      ['Leg Break', 3, 'chance'],
      ['Leg Break', 4, 'W'],
      ['Leg Break', 3, 'dot'],
      ['Googly', 4, 'W'],
      ['Googly', 3, 'chance'],
      ['Flipper', 3, 'W'],
      ['Top-Spinner', 4, 'dot'],
      ['Top-Spinner', 3, 'W'],
      ['Flighted', 2, 'chance'],
      ['Short', 2, 'dot'],
      ['Drag-Down', 1, 'chance'],
      ['Full Toss', 1, 'dot'],
    ],
  },
];

export const BATTING_PILES = [
  {
    id: 'defensive',
    name: 'Defensive',
    color: '#5d6d7e',
    cards: [
      ['Leave', 5, 0, 'dot'],
      ['Leave', 5, 0, 'W'],
      ['Forward Defence', 5, 0, 'dot'],
      ['Forward Defence', 4, 0, 'chance'],
      ['Back-Foot Defence', 4, 0, 'dot'],
      ['Back-Foot Defence', 4, 0, 'dot'],
      ['Block', 4, 0, 'dot'],
      ['Block', 3, 0, 'dot'],
      ['Tuck', 4, 1, 'dot'],
      ['Tuck', 3, 1, 'dot'],
      ['Soft Hands', 4, 1, 'dot'],
      ['Soft Hands', 3, 1, 'chance'],
      ['Dab', 3, 1, 'chance'],
      ['Dab', 3, 1, 'dot'],
      ['Push', 4, 1, 'dot'],
    ],
  },
  {
    id: 'controlled',
    name: 'Controlled',
    color: '#1f618d',
    cards: [
      ['Nudge', 4, 1, 'dot'],
      ['Nudge', 4, 1, 'dot'],
      ['Push', 4, 1, 'dot'],
      ['Glance', 4, 2, 'chance'],
      ['Glance', 3, 2, 'dot'],
      ['Flick', 3, 2, 'chance'],
      ['Clip', 3, 2, 'dot'],
      ['Work', 3, 2, 'dot'],
      ['Steer', 3, 3, 'chance'],
      ['Late Cut', 3, 3, 'chance'],
      ['Paddle', 2, 3, 'dot'],
      ['Cut', 2, 4, 'chance'],
      ['Punch', 3, 4, 'chance'],
      ['Square Drive', 2, 4, 'chance'],
      ['On Drive', 3, 3, 'dot'],
    ],
  },
  {
    id: 'attacking',
    name: 'Attacking',
    color: '#b9770e',
    cards: [
      ['Cover Drive', 3, 4, 'chance'],
      ['Straight Drive', 4, 4, 'chance'],
      ['Pull', 3, 4, 'chance'],
      ['Cut', 3, 4, 'chance'],
      ['Reverse Sweep', 2, 4, 'W'],
      ['Sweep', 3, 4, 'W'],
      ['Hook', 2, 6, 'chance'],
      ['Loft', 2, 6, 'chance'],
      ['Slog Sweep', 2, 6, 'chance'],
      ['Ramp', 1, 6, 'W'],
      ['Pull', 2, 6, 'chance'],
      ['Slog', 1, 6, 'W'],
      ['Inside-Out Drive', 2, 6, 'chance'],
      ['Upper Cut', 2, 4, 'chance'],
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
