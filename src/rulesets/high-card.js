// "High card" ruleset: numbered cards. The batter scores by beating the
// bowler's number; the bowler takes wickets by beating the batter's by a lot.

function numbered(max, copies, kind, label) {
  const cards = [];
  for (let v = 1; v <= max; v++) {
    for (let i = 0; i < copies; i++) {
      cards.push({ kind, value: v, name: String(v), text: label });
    }
  }
  return cards;
}

function runsFor(diff) {
  if (diff >= 6) return 6;
  if (diff >= 4) return 4;
  if (diff >= 3) return 2;
  return 1;
}

export default {
  id: 'high-card',
  name: 'High card',
  description:
    'Numbered cards. Beat the bowler to score runs; lose by a big margin and you are out.',

  options: [
    { key: 'maxValue', label: 'Highest card value', type: 'number', default: 10, min: 3, max: 20 },
    { key: 'copies', label: 'Copies of each value', type: 'number', default: 2, min: 1, max: 6 },
    {
      key: 'wicketMargin',
      label: 'Bowler wins by this much or more = wicket',
      type: 'number',
      default: 5,
      min: 1,
      max: 19,
    },
    { key: 'tieIsWicket', label: 'Equal cards = wicket', type: 'boolean', default: true },
  ],

  buildBowlingDeck(options) {
    return numbered(options.maxValue, options.copies, 'delivery', 'Pace');
  },

  buildBattingDeck(options) {
    return numbered(options.maxValue, options.copies, 'shot', 'Power');
  },

  resolve({ delivery, shot, options }) {
    const diff = shot.value - delivery.value;
    if (diff === 0) {
      return options.tieIsWicket
        ? { wicket: true, text: `${shot.value} vs ${delivery.value}: dead level, OUT!` }
        : { runs: 0, text: `${shot.value} vs ${delivery.value}: dead level, dot ball.` };
    }
    if (diff < 0) {
      if (-diff >= options.wicketMargin) {
        return { wicket: true, text: `${shot.value} vs ${delivery.value}: beaten all ends up, OUT!` };
      }
      return { runs: 0, text: `${shot.value} vs ${delivery.value}: dot ball.` };
    }
    const runs = runsFor(diff);
    return { runs, text: `${shot.value} vs ${delivery.value}: ${runs} run${runs === 1 ? '' : 's'}.` };
  },

  rulesHtml(options) {
    return `
      <p>Both decks hold cards 1 to ${options.maxValue}, ${options.copies} of each.
      The bowler plays a card face down, then the batter plays one.</p>
      <ul>
        <li>Batter higher by 1–2: <b>1</b> run; by 3: <b>2</b>; by 4–5: <b>4</b>; by 6+: <b>6</b>.</li>
        <li>Equal: ${options.tieIsWicket ? '<b>wicket</b>' : 'dot ball'}.</li>
        <li>Bowler higher by less than ${options.wicketMargin}: dot ball.</li>
        <li>Bowler higher by ${options.wicketMargin} or more: <b>wicket</b>.</li>
      </ul>`;
  },
};
