# Cricket Card Game

A browser-based cricket card game for two players on one device (hot-seat).
One player bowls with a deck of **delivery** cards; the other bats with a deck
of **shot** cards. Then they swap.

The game is built for **trying out rule ideas quickly**: the engine
(innings, overs, wickets, decks, bowlers) is separate from the **rulesets**
(what the cards are and what happens when a delivery meets a shot). Several
rulesets run side by side, and every setting can be changed on the setup screen.

## Play it

No build step. Serve the folder with any static web server and open it in a browser:

```bash
python3 -m http.server 8000
```

Then open http://localhost:8000. (Opening `index.html` directly from disk won't
work because browsers block JavaScript modules on `file://`.)

The settings you start a match with are saved in the page URL, so you can
bookmark or share a link to a particular rules variant.

## Rulesets

| Ruleset | Summary |
| --- | --- |
| **Bowlers & shots** (default) | 10 overs a side. Five bowlers (Pace, Swing, Seam, Off Spinner, Leg Spinner), each a colour with 12 delivery cards, so 2 overs each. The bowling player picks a bowler every over (no bowler bowls two overs in a row). The batter answers with Defensive, Controlled or Attacking shots. **How a ball is resolved is a placeholder for now.** |
| Matchup table | Quick example: 6 delivery types vs 6 shot types, with a fixed result table. |
| High card | Quick example: numbered cards; beat the bowler's number to score. |

See [docs/RULESETS.md](docs/RULESETS.md) for how to add or change a ruleset.

## Balance simulator

Plays thousands of games with random card choices and reports typical scores,
wickets and win rates. It's a quick way to see whether a rules change makes the
game too high- or low-scoring:

```bash
node tools/simulate.js
```

```bash
node tools/simulate.js bowlers-and-shots games=5000 matchupBonus=2 attackingCards=20
```

## Tests

```bash
node --test
```

Needs Node.js 18 or later. No dependencies to install.

## Project layout

```
index.html, styles.css   page and styling
src/engine.js            game engine: innings, overs, wickets, decks, bowlers
src/ui.js                browser UI (hot-seat play)
src/rulesets/            one file per ruleset, registered in index.js
tools/simulate.js        balance simulator
test/                    engine and ruleset tests
```
