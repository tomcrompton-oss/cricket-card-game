# Writing a ruleset

A ruleset is one JavaScript file in `src/rulesets/` that exports an object.
List it in `src/rulesets/index.js` and it appears on the setup screen, in the
simulator and in the tests automatically.

The quickest way to try a variant is to copy an existing ruleset, give it a
new `id` and `name`, and change what you want. Both versions stay playable
side by side.

## Shape

```js
export default {
  id: 'my-variant',            // unique, used in URLs
  name: 'My variant',          // shown on the setup screen
  description: 'One line on what is different.',

  // Optional: change default values of the common options.
  defaults: { overs: 10, wickets: 10, handSize: 6 },

  // Optional: extra settings, shown on the setup screen and passed in as `options`.
  // type is 'number' (with min/max), 'boolean' or 'select' (with choices: [{value, label}]).
  options: [
    { key: 'edgeChance', label: 'Edge chance %', type: 'number', default: 0, min: 0, max: 50 },
  ],

  // Bowling: provide EITHER buildBowlers (separate bowlers, chosen each over)...
  buildBowlers(options, rng) {
    return [
      { id: 'pace', name: 'Pace', color: '#c0392b', text: 'Shown on the bowler card',
        cards: [{ kind: 'delivery', name: 'Yorker', text: 'Shown on the card', /* any extra fields */ }] },
    ];
  },
  // ...OR buildBowlingDeck (one shared deck, the bowling player holds a hand).
  // buildBowlingDeck(options, rng) { return [{ kind: 'delivery', name: 'Yorker' }]; },

  // Batting: provide EITHER buildBattingPiles (separate piles; the batter refills
  // from a pile of their choice and can play the top of any pile unseen)...
  buildBattingPiles(options, rng) {
    return [
      { id: 'attacking', name: 'Attacking', color: '#b9770e',
        cards: [{ name: 'Drive', score: 5, runs: 4, corner: '4' }] },
    ];
  },
  // ...OR buildBattingDeck (one shared deck).
  // buildBattingDeck(options, rng) { return [{ kind: 'shot', name: 'Drive' }]; },

  // Optional: a fielding pack. resolve() can draw from it with field().
  buildFieldingDeck(options, rng) {
    return [{ name: 'Caught at Slip', result: 'caught', corner: 'W' }];
  },

  // Optional: a batting order. Each entry sets the hand size of the batter at
  // that position and how they refill ('samePile', 'choose' or 'random').
  // Replaces the handSize and batterRefill options.
  battingOrder(options) {
    return [{ number: 1, role: 'Batter', handSize: 3, refill: 'samePile' } /* ...11 entries */];
  },

  // Optional: squads from a players deck. Then the batting side chooses each
  // batter (phase 'chooseBatter'), buildBowlers gets { squad } (the fielding
  // side) and each batter's hand comes from battingSlots(player): a list of
  // pile ids, or null for a pile the player chooses.
  buildSquads(options, rng) {
    return [teamA, teamB]; // arrays of player objects
  },
  battingSlots(player, options) {
    return ['defensive', 'controlled', 'attacking'];
  },

  // Optional: who wins and the result, without drawing fielding cards.
  // The computer players (tools/strategies.js) use this to weigh options.
  contest({ delivery, shot, options, batter, bowler }) {
    return { winner: 'batter', result: 4 };
  },

  // Decide what happens when a delivery meets a shot.
  // `bowler` is set when using buildBowlers. `rng()` gives a random number in [0, 1).
  resolve({ delivery, shot, bowler, batter, options, rng, innings, game, field }) {
    return {
      runs: 4,              // runs scored
      wicket: false,        // true if the batter is out
      extra: null,          // 'wide' or 'no-ball': runs count but the ball doesn't
      winner: 'batter',     // 'bowler' | 'batter' | 'fielder': that card is laid in the over row
      fielding: null,       // the fielding card drawn with field(), if any
      text: 'Driven for four.',
    };
  },

  // Optional: HTML explaining the rules, shown in the "Rules" panel.
  rulesHtml(options) { return '<p>...</p>'; },
};
```

Card fields the UI knows about: `name`, `text`, `score` (shown big, "/10"),
`corner` (the result badge in the top-right, e.g. `W`, `Dot`, `4`),
`cornerLose` (a second badge, "if beaten", for shot cards).

Cards can carry any extra fields you like (`threat`, `value`, `category`,
...). The engine copies them through untouched, so `resolve` can use them.

## Common options (every ruleset)

| Key | Meaning |
| --- | --- |
| `overs` | Overs per innings |
| `wickets` | Wickets per innings |
| `handSize` | Cards in the batter's hand (and the bowler's, in single-deck mode) |
| `allowBlindDraw` | Players may play the top card of a pile unseen instead of a card from hand |
| `bowlerCardVisible` | Batter sees the delivery before choosing a shot |
| `passScreens` | "Pass the device" screens between turns |
| `maxOversPerBowler` | (bowlers mode) over limit per bowler |
| `bowlerHandSize` | (bowlers mode) bowler's hand size, drawn from their pile; 0 = all their remaining cards |
| `batterRefill` | (piles mode) `choose` or `random`: where the batter's replacement card comes from |

## Checking a change

```bash
node --test
```

```bash
node tools/simulate.js my-variant games=5000
```
