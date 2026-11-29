# Design rules

Rules every version of the game should follow. Check new ideas against these
before building them.

## 1. Everything in the game is visible from the cards

The state of the game must be readable from the cards on the table, with no
counters, tokens, tallies or things players have to remember. Avoid adding
extra cards just to track state.

Examples of the rule in action:

- **The over row is the ball count.** Each ball's result card is laid in the
  over's row, so the number of cards shows how many balls have been bowled, and
  the corners show runs, dots and wickets. Completed rows are the scorecard,
  which also gives overs, totals and the target.
- **Face-down batting cards show a new batter.** A batter who hasn't got their
  eye in has their cards face down; each card turned face up shows they have
  got further in.
- **Batting cards go in the scorecard either way up.** Right way up shows the
  win result; upside down shows the loss result.
- **A bowler's pile shows their overs.** 12 cards is 2 overs: a full pile hasn't
  bowled, half a pile has bowled one over, an empty pile is bowled out. The
  colour of the last over's row shows who can't bowl the next over.
- **Player cards show the team** (Squads): who has batted, who is in, and each
  player's strengths and weaknesses are printed on their card.

Consequences:

- **No per-over or per-innings limits that need tracking**, such as "one unseen
  draw per over" or "one review per innings". If something needs limiting, do it
  through the cards themselves (what's in the piles, what's printed on them).
- **No running counters**, such as "+1 for each ball survived" or a pressure
  tally, unless the count can be read straight from cards already on the table
  (for example, the cards in the current over row).

Known gap: in the Basic game the batting position (and so the batter's hand
size) is only implied by the number of wickets in the scorecard. Squads makes
it explicit with player cards.
