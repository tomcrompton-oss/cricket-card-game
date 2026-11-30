# Cricket Card Game

A browser-based cricket card game for two players on one device (hot-seat).
One player bowls with a deck of **delivery** cards; the other bats with a deck
of **shot** cards. Then they swap.

The game is built for **trying out rule ideas quickly**: the engine
(innings, overs, wickets, decks, bowlers) is separate from the **rulesets**
(what the cards are and what happens when a delivery meets a shot). Several
rulesets run side by side, and every setting can be changed on the setup screen.

## Design rule

**Everything in the game should be visible from the cards**: the over row shows
how many balls have been bowled, face-down batting cards show a batter who
hasn't got their eye in, and so on. No counters, tokens or per-over limits. See
[docs/DESIGN.md](docs/DESIGN.md).

## Play it

No build step. Serve the folder with any static web server and open it in a browser:

```bash
python3 -m http.server 8000
```

Then open http://localhost:8000. (Opening `index.html` directly from disk won't
work because browsers block JavaScript modules on `file://`.)

The game is laid out as a card table (best on a desktop screen): the bowler's
side at the top, the batter's side at the bottom, the cards being played in the
middle, and the total and the current over's result cards (overlapping, so each
card's result corner shows) on the right. Every card has its own illustration:
deliveries show the ball's path to the stumps, shots a silhouetted batter, and
player cards a cartoon portrait. Cards slide and turn over as they're played.

The settings you start a match with are saved in the page URL, so you can
bookmark or share a link to a particular rules variant.

## Rulesets

| Ruleset | Summary |
| --- | --- |
| **Four shots** (default) | Squads with four shot types, line and length, 24-card bowling packs and three batting forms (below). |
| **Basic game** | The main design, described below. |
| **Squads** | The Basic game played with a players deck (below). |
| Matchup table | Quick example: 6 delivery types vs 6 shot types, with a fixed result table. |
| High card | Quick example: numbered cards; beat the bowler's number to score. |

### Basic game

- 10 overs a side, and **the sides swap batting and bowling after every over**
  (set "Match format" to "One innings each" for a traditional match). Five
  bowlers, each with its own colour and 12 delivery cards: Pace, Swing, Seam,
  Off Spinner, Leg Spinner. That's 2 overs per bowler.
- Each over, the bowling player picks a bowler (never the same bowler two overs
  in a row) and draws that bowler's hand: Pace 5 cards, Swing 4, Seam 3, Off
  Spinner 2, Leg Spinner 1 (a setting). Played cards are **not replaced during
  the over**: once the hand is empty, deliveries come from the top of the
  bowler's pile, unseen.
- **Batting style (default: turn over).** There is no batting hand: after the
  delivery, batters (No. 1-5) turn over the top card of each pile, all-rounders
  pick any two piles and turn those over, and bowlers pick one pile and must play
  that card. The batter plays one turned-over card; the rest are discarded.
- With the "hand" batting style instead, the batter **sees the delivery**, then
  has exactly **three choices, one per shot type** (Defensive, Controlled, Attacking): their card of that type, or, if
  they don't hold one, the top card of that pile unseen. A batter holding all
  three types never plays blind; a 1-card tail-ender sees one choice and has two
  unseen. (Player special rules, like a "+1 Defensive card", are the only
  exceptions.)
- Every card has a **score from 1 to 5**.
  - **Bowling cards** have one result: Dot, Chance or W (each bowler has 4 of each).
  - **Batting cards** have two: a win result (runs) in the top-right corner
    (Defensive Dot or 1, Controlled 1-4, Attacking 4 or 6) and a loss result
    (Dot, Chance or W) in the bottom-left, printed upside down.
  - **Shot higher:** the shot's win result. **Draw:** the *better* of the
    delivery's result and the shot's loss result. **Delivery higher:** the
    *worse* of the two (a setting).
  - **Chance:** draw a card from the **fielding pack**: caught (out, and the
    fielding card goes in the over row), dropped (dot ball) or lands safe (1 or 2 runs).
- **Getting your eye in:** a new batter's cards start face down (type visible,
  card not). Each ball, after the delivery, they may look at one face-down
  card, then play a face-up card, the card they looked at, or an unseen card
  from a pile. Each ball they win lets them hold one more card face up.
- **Batting order:** batters (No. 1-5) hold 3 cards, one of each type, and
  replace each card from the same pile. All-rounders (No. 6-8) hold 2 and
  bowlers (No. 9-11) hold 1; they choose which pile to draw from after each
  ball, and throw cards away when a new batter holds fewer.
- The card whose result happened is laid in the over's row; a batting card that
  gave its loss result goes in upside down, so that result reads the right way
  up. Six cards make an over and read like a scorecard line. The scorecard
  panel keeps every over.

### Four shots

Squads, plus:

- **Batting classes:** star batter (6 cards), top-order batter (5), batting
  all-rounder (4), bowling all-rounder (3), bowler (2) and bunny (1). Each side
  is dealt 2 stars, 4 top-order, one of each all-rounder, 2 bowlers and a bunny.
- **Hand makeups:** each player has forced shot types plus free cards, e.g.
  "defensive, controlled +2" (4 cards, always one Defensive and one Controlled).
  A batter holds (or turns over) at most 1 card of each type, plus one more per
  forced card of that type. A bunny may have just "slog".

- **Four batting piles:** Defensive (leaves and blocks), Controlled (drop and
  run, nudges, glances), Attacking (drives, cuts, pulls) and Slog (lofts, hooks,
  slog sweeps). Defensive cards score highest but make few runs; slogs score
  lowest, win 4s and 6s, and are often out when beaten.
- **Target zones:** every delivery has a length (short, good, full) and a line
  (off, middle, leg). Every shot card shows a 3x3 grid of those, with its target
  zones marked: Slog 1 cell, Attacking 2, Controlled 3, Defensive 4. A shot only
  scores in its zones; outside them it loses automatically. (A setting switches
  back to the older model, where shots are +1 or -1 against some lines and
  lengths.) Players' strengths and weaknesses are off by default (a setting).
- **Results from line and length:** a delivery that wins is a **wicket** if it
  would hit the stumps (full or good length on a middle line), otherwise a
  **chance** (draw a fielding card). Shot cards have no losing result: their
  bottom corner is always a dot ball, used only for ties. (Both are settings.)
- **24-card bowling packs** (each delivery twice, on different lines).
- **Two-faced delivery cards:** the bowler plays a card face up showing only
  its line and length (and bowler type); it is turned over to show its quality,
  e.g. "Late outswinger 4", and result once the batter has chosen their shot.
  (A setting shows the whole card instead.)
- **Batting forms** (settings): *hand* (hold your batting score in cards;
  optionally swap one card per ball, or play the top card of a pile unseen), *turn over* (no hand: turn over as many piles as your
  batting score and play one), and *dice* (cards have no numbers: both players
  roll a die and add the +1/-1s). A per-shot-type modifier setting
  (`typeMods`) adds a fixed bonus or penalty to each shot type.

Full T10 matches (one innings each), where how much a wicket is worth to the
batter changes with balls left, wickets in hand and the required rate, plus a
random aggression factor per team per match:

```bash
node tools/matches.js games=400 battingStyle=hand swapPerBall=true
```

Batting and bowling averages by role, without innings situation:

```bash
node tools/isolated.js four-shots trials=1000 battingStyle=turnOver
```

### Squads (players deck)

The Basic game, with teams of players:

- Each side is dealt **6 batters, 2 all-rounders and 3 bowlers** at random from
  the players deck.
- The batting side **chooses who comes in**, at the start and after every wicket.
  A player's batting score is how many cards they hold (1-3, or 4 with a "+1
  card" strength, whose extra card must come from that pile). Batters with 3
  hold one of each type; everyone else chooses the pile for each card. A new
  batter's cards start face down.
- The 3 bowlers and 2 all-rounders bowl. Their **bowling type** sets their
  delivery pile (each bowler has their own) and their **bowling score** is their
  hand size.
- Every player has a **strength and a weakness** that add or take 1 from a
  card's score: by delivery length (full / good / short, now shown on each
  delivery), pace or spin, or (bowlers) the type of shot. Batters have batting
  traits, bowlers bowling traits, and all-rounders one of each. Equal scores
  are a draw, as in the Basic game.

The players deck is placeholder data (made-up names) in
[`src/rulesets/squads-cards.js`](src/rulesets/squads-cards.js).

The card lists (deliveries, shots and the fielding pack) are placeholder data in
[`src/rulesets/basic-cards.js`](src/rulesets/basic-cards.js). Edit names, scores
and results there. Ideas for later are collected in [docs/IDEAS.md](docs/IDEAS.md).

See [docs/RULESETS.md](docs/RULESETS.md) for how to add or change a ruleset.

## Balance simulator

Plays thousands of computer-vs-computer games and reports typical scores,
wickets and win rates. It's a quick way to see whether a rules change makes the
game too high- or low-scoring, with batting and bowling averages by role.
Batters and bowlers can be `random` or `smart`.
The smart batter looks at the delivery and plays whichever card (or unseen pile
draw) gives the most runs on average, avoiding wickets. The smart bowler sees
only what a bowler at the table sees (the colours of the batter's cards and
which are face up) and plays the delivery a smart batter would do worst
against. See `tools/strategies.js`.

```bash
node tools/simulate.js
```

```bash
node tools/simulate.js squads batter=smart bowler=smart games=5000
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
