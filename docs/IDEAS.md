# Ideas for later

Suggestions collected while designing the game. Nothing here is built yet
unless noted. Ideas marked **(breaks the design rule)** would need counters,
tokens or remembering things, which [DESIGN.md](DESIGN.md) rules out; they
stay here only as a record.

## Making Defensive and Controlled shots worth playing

Problem: when the bowler's card wins, the result is the same whatever shot was
played, and once the batter sees the delivery an Attacking shot carries no
hidden risk.

- **Losing depends on the shot.** Attacking shots beaten by 3+ are caught even
  off a Dot delivery; Defensive shots only get out to W cards; Controlled in
  between. *(Partly built: batting cards now have a win and a lose result.)*
- **Defensive shots survive W cards** if beaten by only 1 (play and miss).
- **An "if beaten" corner on each shot card.** *(Built as the lose result.)*
- **Getting your eye in.** Each surviving Defensive/Controlled shot gives +1
  (max +3) to Attacking shots; a wicket resets it. **(breaks the design rule: a counter)** *(Built differently: new
  batters' cards start face down and each ball won turns one more face up.)*
- **Pressure.** Two dots in a row give the bowler +1; any run clears it.
  (Readable from the current over row, so it fits the design rule.)
- **Supply.** Smaller Attacking pile. (A limit of 2 Attacking shots per over
  **breaks the design rule**.)

## Shot v delivery matchups (all information on the cards)

- **Length (and later line) on deliveries:** Full / Good / Short (and Wide /
  Off / Straight). Shots carry +2 / +1 / -1 / -2 against zones, capped at 2.
  Hook/Pull +2 v Short, -2 v Full; Drive +2 v Full, -1 v Short; Cut +2 v
  Short-Wide; Leave = safe dot v Wide, out if it loses v Straight.
- **Pace / spin tags:** Sweep and stepping down the pitch +1 v spin; Hook and
  Ramp +1 v pace; leaving safer v swing.
- **Delivery traits:** Swing -1 to Drives; Turn -1 to Cuts; Bounce -1 to
  Defensive.
- **Conditions card per match:** green pitch (+1 Seam), dusty (+1 spin, rising
  each over), overcast (+1 Swing), flat (+1 batting).
- **Bowler sees the batter's hand**, so they can aim at its gaps.

Suggested first step: length only (Full / Good / Short, shots +-1 or +-2) plus
pace/spin tags.

## Special cards

Bowling:
- **Deceptive deliveries** (Slower Ball, Googly, Carrom Ball): played showing a
  fake face, turned over after the shot, e.g. "Disguised: may be Good Length 6
  or Googly 8".
- **Set-ups:** Yorker +2 after a Bouncer; Outswinger +2 after an Inswinger.
- **Phase specialists:** pace/swing +1 in overs 1-2, spin +1 from over 5,
  death bowler's Yorker +2 in the last 2 overs.
- **Risky deliveries:** high score, but losing means a no-ball (1 run, ball
  re-bowled, next ball a free hit).
- **Tiring:** -1 in a bowler's second over unless their first cost under 4
  ("in rhythm"). (Readable from the pile size and the scorecard.)

Batting:
- **Step down the pitch** (v spin): delivery one step fuller (+2); losing means
  stumped even against a Dot card.
- **Switch hit / reverse sweep:** flips the delivery's line, at -1.
- **Quick single:** always 1 if it wins, can rescue a dot ball; losing by 4+ is
  a run out.
- **Power play:** overs 1-2, Attacking +1.

Either side:
- **One review per innings (DRS):** challenge a wicket by drawing the top card
  of your pile; if it beats the bowler's card, not out. **(breaks the design
  rule: tracking a review, unless reviews are cards in the deck)**
- **Batting order cards** with star players and tail-enders.
  *(Partly built: batters 1-5, all-rounders 6-8, bowlers 9-11 with different
  hand sizes.)*

## Squads

- **Team selection options:** a draft (players take turns picking from a
  face-up pool) or pre-built balanced XIs, alongside the random deal.
- Bowlers see the batter's face-up cards?

## Findings to design around

- **Stale hands.** With batting hands, a batter keeps playing their best card
  and replacing it, so the cards left in hand get worse (average score 2.8 v 3.1
  for a fresh card, falling to 2.6). Tail-enders, who see fresh pile cards,
  outscored batters. The turn-over batting style avoids this.
- **Stale bowlers.** A bowler's second over uses the 6 cards left from their
  first, i.e. the ones they chose not to bowl. Deliveries in overs 6-10 average
  2.7 v 3.0 in overs 1-5, and runs per over rise from 6.7 to 10. Options: shuffle
  played cards back in, or give each over its own fresh 6 cards.

- **Isolated averages** (tools/isolated.js, Four shots, smart v smart, two-faced
  cards): hand 11.7 avg / SR 102; hand + unseen pile card 8.8 / 107; hand + swap
  22.2 / 167; turn over 16.7 / 151. Seeing the whole delivery card instead of its
  front raises the hand form from 11.7 to 18.4. With a hand and no swap, slogs
  are never held (the smart batter refills from safer piles).

- **Target zones** (Four shots, zones model, no traits; isolated averages):
  batters average 3-4 at strike rates 65-94 under turn-over, and 1-3 with a hand,
  whatever a wicket is worth (2, 8 or 20 runs). A third of balls, none of the
  batter's turned-over cards covers the ball, so the shot loses automatically,
  and a third of deliveries are wicket cards.

- **Stumps results + dot-only shot bottoms** (zones, isolated): batters still
  average about 4 (strike rate 84-107 turn over; 18-133 hand). Batters win only
  ~40% of balls (a third of balls no turned-over card covers the ball), and a
  beaten shot is out ~58% of the time (27% of deliveries hit the stumps; 5 of 12
  fielding cards are catches). Idea: a missed zone is a play-and-miss (dot)
  unless the ball hits the stumps; chances only when an in-zone shot is beaten.

- **Batting classes** (star 6 cards down to bunny 1; turn over; isolated):
  stars average ~25 (SR 126-189 depending on how much a wicket is worth),
  top-order ~14, all-rounders 5-6, bowlers 2-3, bunnies 1-1.5. With a hand the
  smart batter refills from the Defensive pile every time and blocks (SR ~16):
  a weakness of the computer player's refill choice.

- **Hand makeups + caps** (isolated, wicket = 8 runs; star / top / bat AR /
  bowl AR / bowler / bunny averages): hand 11.7 / 8.9 / 6.1 / 4.3 / 2.1 / 1.1;
  hand + blind card 11.9 / 9.3 / 7.8 / 5.2 / 3.3 / 2.2; hand + swap 24.1 / 19.9 /
  13.8 / 10.2 / 6.1 / 1.9 (SR 177 down to 73); turn over 16.8 / 11.8 / 7.7 /
  5.3 / 3.0 / 1.0. The smart batter now refills with the card that most improves
  its best answer across deliveries (it used to always take Defensive).

- **Full T10 matches** (tools/matches.js, 400 each, dynamic wicket value):
  hand + swap - batting first 100.9/5.3, chasing 94.0/4.7, 9% of matches have a
  side bowled out, batting first wins 41%, chasing 58%, ties 1.3%; turn over -
  77.3/6.8 and 67.9/5.9, 32% with a side bowled out, 48.5% v 48%, ties 3.5%.
  More aggressive teams don't win more often (46-50%).

## Simulation

- ~~Build a smart bowler~~ *(built: tools/strategies.js)*.
- Unseen draws should be a last resort, but the smart batter plays them on
  ~75% of balls (1-5 scores, Basic game). Fix it through the cards (e.g. make
  pile averages weaker than a decent hand card), not with a per-over limit,
  which **breaks the design rule**.
- With no bowler refills and hands of 5 or fewer, every hand card gets bowled
  in the over, so a bowler's only real choice is the order (and which bowler).

## Suggested order

1. Shot "if beaten" results plus getting your eye in.
2. Length on deliveries with +-2 shot bonuses, plus pace/spin tags.
3. Batting order cards and deceptive deliveries.
