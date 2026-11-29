// "Matchup" ruleset: each delivery type vs each shot type gives a fixed result
// from a table, so the game is about reading what your opponent will play.
//
// To try a variant, copy this file, change the id/name and tweak the tables.

const DELIVERIES = [
  { key: 'yorker', name: 'Yorker', copies: 3, text: 'Full and fast at the toes.' },
  { key: 'bouncer', name: 'Bouncer', copies: 4, text: 'Short, at the head.' },
  { key: 'goodLength', name: 'Good Length', copies: 6, text: 'The bread-and-butter ball.' },
  { key: 'fullToss', name: 'Full Toss', copies: 3, text: 'A mistake. Hope they miss it.' },
  { key: 'shortWide', name: 'Short & Wide', copies: 3, text: 'Outside off, room to swing.' },
  { key: 'slower', name: 'Slower Ball', copies: 3, text: 'Deceive them on pace.' },
];

const SHOTS = [
  { key: 'block', name: 'Block', copies: 4, text: 'Safe. Rarely scores.' },
  { key: 'drive', name: 'Drive', copies: 4, text: 'Through the covers.' },
  { key: 'pull', name: 'Pull', copies: 4, text: 'Short ball, across the line.' },
  { key: 'cut', name: 'Cut', copies: 4, text: 'Square on the off side.' },
  { key: 'loft', name: 'Loft', copies: 4, text: 'Over the top. High risk.' },
  { key: 'sweep', name: 'Sweep', copies: 4, text: 'Down on one knee.' },
];

// Rows: deliveries. Columns: shots in the order of SHOTS above.
// '0'-'6' = runs, 'W' = wicket.
//              block drive pull  cut  loft  sweep
const TABLE = {
  yorker:     ['0', '1', 'W', '0', 'W', '1'],
  bouncer:    ['0', 'W', '4', '1', '6', 'W'],
  goodLength: ['0', '2', '1', 'W', 'W', '1'],
  fullToss:   ['1', '4', '4', '2', '6', '2'],
  shortWide:  ['0', 'W', '2', '4', '1', '1'],
  slower:     ['1', '1', 'W', '1', 'W', '4'],
};

function expand(defs, multiplier, kind) {
  const cards = [];
  for (const d of defs) {
    for (let i = 0; i < d.copies * multiplier; i++) {
      cards.push({ kind, key: d.key, name: d.name, text: d.text });
    }
  }
  return cards;
}

export default {
  id: 'matchup',
  name: 'Matchup table',
  description:
    'Bowler picks a delivery, batter picks a shot. A fixed table says what happens. Mind-games, no dice.',

  options: [
    {
      key: 'deckCopies',
      label: 'Deck size multiplier',
      type: 'number',
      default: 1,
      min: 1,
      max: 4,
    },
    {
      key: 'edgeChance',
      label: 'Edge chance % (any scoring shot except Block can be caught)',
      type: 'number',
      default: 0,
      min: 0,
      max: 50,
    },
  ],

  buildBowlingDeck(options) {
    return expand(DELIVERIES, options.deckCopies, 'delivery');
  },

  buildBattingDeck(options) {
    return expand(SHOTS, options.deckCopies, 'shot');
  },

  resolve({ delivery, shot, options, rng }) {
    const col = SHOTS.findIndex((s) => s.key === shot.key);
    const cell = TABLE[delivery.key][col];
    if (cell === 'W') {
      return { wicket: true, text: `${shot.name} against a ${delivery.name}: OUT!` };
    }
    const runs = Number(cell);
    if (runs > 0 && shot.key !== 'block' && rng() * 100 < options.edgeChance) {
      return { wicket: true, text: `${shot.name} takes the edge... caught!` };
    }
    return {
      runs,
      text:
        runs === 0
          ? `${shot.name} against a ${delivery.name}: dot ball.`
          : `${shot.name} against a ${delivery.name}: ${runs} run${runs === 1 ? '' : 's'}.`,
    };
  },

  rulesHtml(options) {
    const head = SHOTS.map((s) => `<th>${s.name}</th>`).join('');
    const rows = DELIVERIES.map((d) => {
      const cells = TABLE[d.key]
        .map((c) => `<td class="cell-${c === 'W' ? 'w' : c}">${c}</td>`)
        .join('');
      return `<tr><th>${d.name} <small>×${d.copies * options.deckCopies}</small></th>${cells}</tr>`;
    }).join('');
    return `
      <p>The bowler plays a delivery card face down, then the batter plays a shot card.
      Look up the result below (W = wicket).</p>
      <table class="rules-table"><thead><tr><th></th>${head}</tr></thead><tbody>${rows}</tbody></table>
      <p>Batting deck: ${SHOTS.map((s) => `${s.name} ×${s.copies * options.deckCopies}`).join(', ')}.</p>
      ${options.edgeChance ? `<p>Any scoring shot other than Block has a ${options.edgeChance}% chance of being caught.</p>` : ''}`;
  },
};
