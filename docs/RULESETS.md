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

  buildBattingDeck(options, rng) {
    return [{ kind: 'shot', name: 'Drive', category: 'attacking', text: 'Attacking' }];
  },

  // Decide what happens when a delivery meets a shot.
  // `bowler` is set when using buildBowlers. `rng()` gives a random number in [0, 1).
  resolve({ delivery, shot, bowler, options, rng, innings, game }) {
    return {
      runs: 4,              // runs scored
      wicket: false,        // true if the batter is out
      extra: null,          // 'wide' or 'no-ball': runs count but the ball doesn't
      text: 'Driven for four.',
    };
  },

  // Optional: HTML explaining the rules, shown in the "Rules" panel.
  rulesHtml(options) { return '<p>...</p>'; },
};
```

Cards can carry any extra fields you like (`threat`, `value`, `category`,
...). The engine copies them through untouched, so `resolve` can use them.

## Common options (every ruleset)

| Key | Meaning |
| --- | --- |
| `overs` | Overs per innings |
| `wickets` | Wickets per innings |
| `handSize` | Cards in the batter's hand (and the bowler's, in single-deck mode) |
| `bowlerCardVisible` | Batter sees the delivery before choosing a shot |
| `passScreens` | "Pass the device" screens between turns |
| `maxOversPerBowler` | (bowlers mode) over limit per bowler |
| `bowlerHandSize` | (bowlers mode) cards the bowler chooses from each ball; 0 = all their remaining cards |

## Checking a change

```bash
node --test
```

```bash
node tools/simulate.js my-variant games=5000
```
