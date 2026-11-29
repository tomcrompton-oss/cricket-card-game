// "Bowlers & shots" ruleset: the main design.
//
// - 10 overs a side.
// - Bowling: 5 bowlers (Pace, Swing, Seam, Off Spinner, Leg Spinner), each
//   with their own colour and 12 delivery cards = 2 overs each. The bowling
//   player picks a bowler for each over.
// - Batting: a deck of Defensive, Controlled and Attacking shots.
//
// PLACEHOLDER RESOLUTION (expected to change):
//   Each delivery has a threat rating 1-4. If the bowler type is strong
//   against the shot category, threat goes up by `matchupBonus`. The
//   effective threat (capped at 5) and the shot category give the result
//   from RESULTS below.

const BOWLERS = [
  {
    id: 'pace',
    name: 'Pace',
    color: '#c0392b',
    strongAgainst: 'attacking',
    deliveries: [
      ['Yorker', 4, 2],
      ['Bouncer', 3, 2],
      ['Good Length', 3, 3],
      ['Back of a Length', 2, 3],
      ['Half-Volley', 1, 2],
    ],
  },
  {
    id: 'swing',
    name: 'Swing',
    color: '#2471a3',
    strongAgainst: 'controlled',
    deliveries: [
      ['Outswinger', 4, 2],
      ['Inswinger', 3, 3],
      ['Good Length', 2, 3],
      ['Full', 2, 2],
      ['Half-Volley', 1, 2],
    ],
  },
  {
    id: 'seam',
    name: 'Seam',
    color: '#1e8449',
    strongAgainst: 'defensive',
    deliveries: [
      ['Off-Cutter', 3, 2],
      ['Leg-Cutter', 3, 2],
      ['Good Length', 3, 4],
      ['Short', 2, 2],
      ['Overpitched', 1, 2],
    ],
  },
  {
    id: 'offspin',
    name: 'Off Spinner',
    color: '#7d3c98',
    strongAgainst: 'controlled',
    deliveries: [
      ['Arm Ball', 4, 1],
      ['Carrom Ball', 3, 2],
      ['Off Break', 3, 4],
      ['Flighted', 2, 3],
      ['Long Hop', 1, 2],
    ],
  },
  {
    id: 'legspin',
    name: 'Leg Spinner',
    color: '#ca6f1e',
    strongAgainst: 'attacking',
    deliveries: [
      ['Googly', 4, 2],
      ['Flipper', 3, 2],
      ['Leg Break', 3, 3],
      ['Flighted', 2, 3],
      ['Full Toss', 1, 2],
    ],
  },
];

const SHOT_CATEGORIES = [
  { id: 'defensive', name: 'Defensive', shots: ['Forward Defence', 'Back-Foot Defence'] },
  { id: 'controlled', name: 'Controlled', shots: ['Nudge', 'Push', 'Glance'] },
  { id: 'attacking', name: 'Attacking', shots: ['Drive', 'Pull', 'Loft'] },
];

// Effective threat 1..5 -> result. Numbers are runs, 'W' is a wicket.
const RESULTS = {
  defensive: ['1', '0', '0', '0', 'W'],
  controlled: ['2', '1', '1', '0', 'W'],
  attacking: ['6', '4', '2', 'W', 'W'],
};

const THREAT_LABELS = ['', 'Loose', 'Steady', 'Good', 'Jaffa', 'Unplayable'];

export default {
  id: 'bowlers-and-shots',
  name: 'Bowlers & shots (10 overs)',
  description:
    'Five bowlers with 12 deliveries each (2 overs per bowler). Pick a bowler each over, then a delivery; the batter answers with a Defensive, Controlled or Attacking shot.',

  defaults: { overs: 10, wickets: 10, handSize: 6, maxOversPerBowler: 2, bowlerHandSize: 0 },

  options: [
    { key: 'defensiveCards', label: 'Defensive cards in batting deck', type: 'number', default: 12, min: 0, max: 40 },
    { key: 'controlledCards', label: 'Controlled cards in batting deck', type: 'number', default: 12, min: 0, max: 40 },
    { key: 'attackingCards', label: 'Attacking cards in batting deck', type: 'number', default: 12, min: 0, max: 40 },
    {
      key: 'matchupBonus',
      label: 'Threat bonus when a bowler type is strong against the shot',
      type: 'number',
      default: 1,
      min: 0,
      max: 3,
    },
  ],

  buildBowlers() {
    return BOWLERS.map((b) => ({
      id: b.id,
      name: b.name,
      color: b.color,
      text: `Strong against ${categoryName(b.strongAgainst)} shots`,
      cards: b.deliveries.flatMap(([name, threat, copies]) =>
        Array.from({ length: copies }, () => ({
          kind: 'delivery',
          name,
          threat,
          text: `Threat ${threat} · ${THREAT_LABELS[threat]}`,
        })),
      ),
    }));
  },

  buildBattingDeck(options) {
    const cards = [];
    for (const cat of SHOT_CATEGORIES) {
      const count = options[`${cat.id}Cards`];
      for (let i = 0; i < count; i++) {
        cards.push({
          kind: 'shot',
          category: cat.id,
          name: cat.shots[i % cat.shots.length],
          text: cat.name,
        });
      }
    }
    if (cards.length === 0) cards.push({ kind: 'shot', category: 'defensive', name: 'Forward Defence', text: 'Defensive' });
    return cards;
  },

  resolve({ delivery, shot, bowler, options }) {
    const def = BOWLERS.find((b) => b.id === bowler.id);
    const bonus = def.strongAgainst === shot.category ? options.matchupBonus : 0;
    const threat = Math.min(5, delivery.threat + bonus);
    const cell = RESULTS[shot.category][threat - 1];
    const what = `${shot.name} to ${bowler.name}'s ${delivery.name}`;
    const note = bonus ? ` (${bowler.name} is strong against ${categoryName(shot.category)})` : '';
    if (cell === 'W') return { wicket: true, text: `${what}: OUT!${note}` };
    const runs = Number(cell);
    return {
      runs,
      text: `${what}: ${runs === 0 ? 'dot ball' : `${runs} run${runs === 1 ? '' : 's'}`}.${note}`,
    };
  },

  rulesHtml(options) {
    const bowlers = BOWLERS.map(
      (b) =>
        `<tr><th><span class="swatch" style="background:${b.color}"></span>${b.name}</th>
         <td>${b.deliveries.map(([n, t, c]) => `${n} (${t}) ×${c}`).join(', ')}</td>
         <td>${categoryName(b.strongAgainst)}</td></tr>`,
    ).join('');
    const head = [1, 2, 3, 4, 5].map((t) => `<th>${t}</th>`).join('');
    const rows = SHOT_CATEGORIES.map(
      (c) =>
        `<tr><th>${c.name} <small>×${options[`${c.id}Cards`]}</small></th>${RESULTS[c.id]
          .map((r) => `<td class="cell-${r === 'W' ? 'w' : r}">${r}</td>`)
          .join('')}</tr>`,
    ).join('');
    return `
      <p>Each over, the bowling player picks a bowler (max ${options.maxOversPerBowler} overs each, never two overs in a row),
      then plays one of that bowler's delivery cards face down. The batter answers with a shot card.</p>
      <table class="rules-table"><thead><tr><th>Bowler</th><th>Deliveries (threat) ×copies</th><th>Strong against</th></tr></thead>
      <tbody>${bowlers}</tbody></table>
      <p><b>Placeholder resolution:</b> the delivery's threat (1–4), +${options.matchupBonus} if the bowler is strong against
      the shot type, capped at 5, gives:</p>
      <table class="rules-table"><thead><tr><th>Shot \\ Threat</th>${head}</tr></thead><tbody>${rows}</tbody></table>`;
  },
};

function categoryName(id) {
  return SHOT_CATEGORIES.find((c) => c.id === id).name;
}
