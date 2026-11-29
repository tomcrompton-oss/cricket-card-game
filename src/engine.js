// Generic two-player cricket card game engine.
//
// The engine knows about innings, overs, wickets, decks, hands, piles and
// bowlers. Everything about *what the cards are* and *what happens when a
// delivery meets a shot* lives in a ruleset (see src/rulesets/ and
// docs/RULESETS.md).
//
// Bowling works in one of two modes, chosen by the ruleset:
//   - Single deck: the ruleset provides buildBowlingDeck(); the bowling player
//     holds a hand drawn from it.
//   - Bowlers: the ruleset provides buildBowlers(); each bowler has their own
//     pile of cards. At the start of every over the bowling player chooses a
//     bowler (not the one who bowled the previous over, and within the
//     per-bowler over limit) and draws a hand from that bowler's pile.
//
// Batting works in one of two modes:
//   - Single deck: the ruleset provides buildBattingDeck().
//   - Piles: the ruleset provides buildBattingPiles(), e.g. Defensive /
//     Controlled / Attacking. The batter refills their hand from a pile of
//     their choice (or a random one).
//
// On each ball a player either plays a card from hand, or (if allowBlindDraw)
// plays the top card of a pile unseen.

import { createRng, shuffle } from './rng.js';

/** Options every ruleset gets. Rulesets can add their own on top. */
export const COMMON_OPTIONS = [
  {
    key: 'format',
    label: 'Match format',
    type: 'select',
    default: 'innings',
    choices: [
      { value: 'innings', label: 'One innings each (Player 1 bats all their overs first)' },
      { value: 'alternate', label: 'Sides swap batting and bowling every over' },
    ],
  },
  { key: 'overs', label: 'Overs per innings', type: 'number', default: 2, min: 1, max: 50 },
  { key: 'wickets', label: 'Wickets per innings', type: 'number', default: 5, min: 1, max: 10 },
  { key: 'handSize', label: 'Batting hand size', type: 'number', default: 5, min: 1, max: 12 },
  {
    key: 'allowBlindDraw',
    label: 'Players may play the top card of a pile unseen instead of a card from hand',
    type: 'boolean',
    default: true,
  },
  {
    key: 'bowlerCardVisible',
    label: 'Batter sees the delivery before choosing a shot',
    type: 'boolean',
    default: false,
  },
  {
    key: 'passScreens',
    label: 'Show "pass the device" screens to keep hands secret',
    type: 'boolean',
    default: true,
  },
];

/** Extra options used when a ruleset has separate bowlers. */
export const BOWLER_OPTIONS = [
  { key: 'maxOversPerBowler', label: 'Max overs per bowler', type: 'number', default: 2, min: 1, max: 50 },
  {
    key: 'bowlerHandSize',
    label: "Bowler's hand size (0 = all of that bowler's remaining cards)",
    type: 'number',
    default: 3,
    min: 0,
    max: 20,
  },
];

/** Extra options used when a ruleset has separate batting piles. */
export const PILE_OPTIONS = [
  {
    key: 'batterRefill',
    label: 'After playing from hand, the batter draws a replacement from',
    type: 'select',
    default: 'samePile',
    choices: [
      { value: 'samePile', label: 'The same pile (keeps one card of each type with 3 piles)' },
      { value: 'choose', label: 'A pile they choose, after the ball is played' },
      { value: 'random', label: 'A random pile' },
    ],
  },
];

/** All option definitions for a ruleset, with the ruleset's default overrides applied. */
export function optionDefs(ruleset) {
  const defs = [
    ...COMMON_OPTIONS,
    ...(ruleset.buildBowlers ? BOWLER_OPTIONS : []),
    ...(ruleset.buildBattingPiles ? PILE_OPTIONS : []),
    ...(ruleset.options || []),
  ];
  const overrides = ruleset.defaults || {};
  return defs.map((d) => (d.key in overrides ? { ...d, default: overrides[d.key] } : d));
}

/** Turns raw values (e.g. from a form or URL) into clean, typed option values. */
export function resolveOptions(defs, values = {}) {
  const out = {};
  for (const def of defs) {
    let v = values[def.key];
    if (v === undefined || v === null || v === '') v = def.default;
    if (def.type === 'number') {
      v = Number(v);
      if (!Number.isFinite(v)) v = def.default;
      if (def.min != null) v = Math.max(def.min, v);
      if (def.max != null) v = Math.min(def.max, v);
    } else if (def.type === 'boolean') {
      v = v === true || v === 'true' || v === '1' || v === 'on';
    } else if (def.type === 'select') {
      if (!def.choices.some((c) => c.value === v)) v = def.default;
    }
    out[def.key] = v;
  }
  return out;
}

export class Deck {
  constructor(cards, rng) {
    this.rng = rng;
    this.drawPile = shuffle([...cards], rng);
    this.discardPile = [];
  }

  get size() {
    return this.drawPile.length + this.discardPile.length;
  }

  /** Draws a card, reshuffling the discard pile when the draw pile runs out. */
  draw() {
    if (this.drawPile.length === 0) {
      if (this.discardPile.length === 0) return null;
      this.drawPile = shuffle(this.discardPile, this.rng);
      this.discardPile = [];
    }
    return this.drawPile.pop();
  }

  discard(card) {
    this.discardPile.push(card);
  }
}

/** Keeps the batter's hand in pile order (e.g. Defensive, Controlled, Attacking). */
function sortByPile(inn) {
  const order = new Map(inn.battingPiles.map((p, i) => [p.id, i]));
  inn.batterHand.sort((a, b) => order.get(a.pile) - order.get(b.pile));
}

let nextUid = 1;
function instantiate(cards, extra = {}) {
  return cards.map((card) => ({ ...card, ...extra, uid: nextUid++ }));
}

export function oversText(balls) {
  return `${Math.floor(balls / 6)}.${balls % 6}`;
}

/** Cricket ball numbering: the 1st ball of the match is 0.1, the 6th is 0.6. */
function ballLabel(legalBalls, legal) {
  const n = legal ? legalBalls - 1 : legalBalls; // 0-based index of this delivery
  return `${Math.floor(n / 6)}.${(n % 6) + 1}`;
}

/**
 * Can `oversLeft` overs be shared out between bowlers with `remaining[i]`
 * overs left each, never the same bowler twice in a row, given `last`
 * bowled the previous over?
 */
export function canCompleteOvers(remaining, last, oversLeft, memo = new Map()) {
  if (oversLeft <= 0) return true;
  const key = `${remaining.join(',')}|${last}|${oversLeft}`;
  if (memo.has(key)) return memo.get(key);
  let ok = false;
  for (let i = 0; i < remaining.length && !ok; i++) {
    if (i === last || remaining[i] <= 0) continue;
    remaining[i]--;
    ok = canCompleteOvers(remaining, i, oversLeft - 1, memo);
    remaining[i]++;
  }
  memo.set(key, ok);
  return ok;
}

/**
 * Game phases:
 *   'chooseBowler' - (bowlers mode) bowling player picks the bowler for this over
 *   'bowl'         - bowling player chooses a delivery: bowl(i) or bowlBlind()
 *   'bat'          - batting player chooses a shot: bat(i, {refillPile}) or batBlind(pile)
 *   'inningsOver'  - (format 'innings') first innings finished; call nextInnings()
 *   'gameOver'     - see game.result
 *
 * Formats:
 *   'innings'   - Player 1 bats their whole innings, then Player 2.
 *   'alternate' - both innings run side by side; the sides swap batting and
 *                 bowling after every over. A side that is finished (all out
 *                 or out of overs) drops out and the other keeps batting.
 */
export class Game {
  constructor({ ruleset, options = {}, players = ['Player 1', 'Player 2'], seed = Date.now() }) {
    this.ruleset = ruleset;
    this.options = resolveOptions(optionDefs(ruleset), options);
    this.players = players;
    this.seed = seed;
    this.rng = createRng(seed);
    this.innings = [];
    this.result = null;
    this.lastBall = null;
    this.pendingRefill = null;
    this.currentIndex = 0;
    this.startInnings(0);
    if (this.alternate) {
      this.startInnings(1);
      this.currentIndex = 0;
      this.phase = this.usesBowlers ? 'chooseBowler' : 'bowl';
    }
  }

  get alternate() {
    return this.options.format === 'alternate';
  }

  get usesBowlers() {
    return typeof this.ruleset.buildBowlers === 'function';
  }

  get usesBattingPiles() {
    return typeof this.ruleset.buildBattingPiles === 'function';
  }

  get current() {
    return this.innings[this.currentIndex];
  }

  /** The other side's innings (format 'alternate', or the 1st innings during the 2nd). */
  get otherInnings() {
    return this.innings.find((i) => i !== this.current) || null;
  }

  /** Runs needed to win, once the other side has finished batting; otherwise null. */
  get target() {
    const other = this.otherInnings;
    return other && other.done ? other.runs + 1 : null;
  }

  get bowlerName() {
    return this.players[this.current.bowlingPlayer];
  }

  get batterName() {
    return this.players[this.current.battingPlayer];
  }

  /** The bowler currently bowling (bowlers mode), or null. */
  get currentBowler() {
    const inn = this.current;
    return inn.bowlers && inn.currentBowler != null ? inn.bowlers[inn.currentBowler] : null;
  }

  startInnings(battingPlayer) {
    const { options, rng, ruleset } = this;
    const inn = {
      number: this.innings.length + 1,
      done: false,
      chased: false, // finished by passing the other side's total
      battingPlayer,
      bowlingPlayer: 1 - battingPlayer,
      runs: 0,
      wickets: 0,
      balls: 0,
      extras: 0,
      log: [],
      battingDeck: null,
      battingPiles: null,
      batterHand: [],
      bowlerHand: [],
      bowlingDeck: null,
      bowlers: null,
      currentBowler: null,
      lastOverBowler: null,
    };
    this.innings.push(inn);
    this.currentIndex = this.innings.length - 1;
    this.pendingDelivery = null;
    this.pendingDeliveryBlind = false;

    // Batting
    if (this.usesBattingPiles) {
      inn.battingPiles = ruleset.buildBattingPiles(options, rng).map((p, i) => ({
        index: i,
        id: p.id,
        name: p.name,
        color: p.color,
        deck: new Deck(instantiate(p.cards, { kind: 'shot', pile: p.id, color: p.color }), rng),
      }));
      // Deal round-robin across the piles so the opening hand is mixed.
      for (let i = 0; inn.batterHand.length < options.handSize && i < options.handSize * 4; i++) {
        const c = inn.battingPiles[i % inn.battingPiles.length].deck.draw();
        if (c) inn.batterHand.push(c);
      }
      sortByPile(inn);
    } else {
      inn.battingDeck = new Deck(instantiate(ruleset.buildBattingDeck(options, rng)), rng);
      for (let i = 0; i < options.handSize; i++) {
        const s = inn.battingDeck.draw();
        if (s) inn.batterHand.push(s);
      }
    }

    // Bowling
    if (this.usesBowlers) {
      inn.bowlers = ruleset.buildBowlers(options, rng).map((b, i) => ({
        index: i,
        id: b.id,
        name: b.name,
        color: b.color,
        text: b.text || '',
        deck: new Deck(instantiate(b.cards, { kind: 'delivery', bowler: b.id, color: b.color }), rng),
        overs: 0, // completed overs
        balls: 0,
        runs: 0,
        wickets: 0,
      }));
      this.phase = 'chooseBowler';
    } else {
      inn.bowlingDeck = new Deck(instantiate(ruleset.buildBowlingDeck(options, rng)), rng);
      for (let i = 0; i < options.handSize; i++) {
        const b = inn.bowlingDeck.draw();
        if (b) inn.bowlerHand.push(b);
      }
      this.phase = 'bowl';
    }
  }

  /** Indexes of bowlers who may bowl the next over. */
  availableBowlers() {
    const inn = this.current;
    if (!inn.bowlers) return [];
    const max = this.options.maxOversPerBowler;
    const oversLeft = this.options.overs - Math.floor(inn.balls / 6);
    const remaining = inn.bowlers.map((b) => Math.max(0, max - b.overs));
    const basic = inn.bowlers.filter((b) => b.index !== inn.lastOverBowler && remaining[b.index] > 0);
    // Prefer choices that still allow the remaining overs to be bowled legally.
    const safe = basic.filter((b) => {
      remaining[b.index]--;
      const ok = canCompleteOvers(remaining, b.index, oversLeft - 1);
      remaining[b.index]++;
      return ok;
    });
    if (safe.length) return safe.map((b) => b.index);
    if (basic.length) return basic.map((b) => b.index);
    // Settings make a legal plan impossible: let anyone but the last bowler bowl.
    return inn.bowlers.filter((b) => b.index !== inn.lastOverBowler || inn.bowlers.length === 1).map((b) => b.index);
  }

  /** Bowling player picks the bowler for this over (bowlers mode). */
  chooseBowler(index) {
    if (this.phase !== 'chooseBowler') throw new Error(`Cannot choose a bowler during phase "${this.phase}"`);
    if (!this.availableBowlers().includes(index)) throw new Error(`Bowler ${index} cannot bowl this over`);
    this.current.currentBowler = index;
    this.fillBowlerHand();
    this.phase = 'bowl';
  }

  /** Tops up the current bowler's hand from their own pile. */
  fillBowlerHand() {
    const inn = this.current;
    const bowler = this.currentBowler;
    const size = this.options.bowlerHandSize;
    const pile = bowler.deck.drawPile;
    if (size === 0) inn.bowlerHand.push(...pile.splice(0));
    else while (inn.bowlerHand.length < size && pile.length) inn.bowlerHand.push(pile.pop());
    if (inn.bowlerHand.length === 0) {
      // Every card used (e.g. extras ate some): recycle the bowler's discards.
      shuffle(bowler.deck.discardPile, this.rng);
      const recycled = bowler.deck.discardPile.splice(0);
      bowler.deck.drawPile.push(...recycled);
      this.fillBowlerHand();
    }
  }

  /** Can the bowler play the top card of their pile unseen? */
  canBowlBlind() {
    if (!this.options.allowBlindDraw || this.phase !== 'bowl') return false;
    const bowler = this.currentBowler;
    return bowler ? bowler.deck.drawPile.length > 0 : this.current.bowlingDeck.size > 0;
  }

  /** Bowler plays the card at `index` in their hand. */
  bowl(index) {
    if (this.phase !== 'bowl') throw new Error(`Cannot bowl during phase "${this.phase}"`);
    const inn = this.current;
    const [card] = inn.bowlerHand.splice(index, 1);
    if (!card) throw new Error(`No bowling card at index ${index}`);
    this.pendingDelivery = card;
    this.pendingDeliveryBlind = false;
    this.phase = 'bat';
  }

  /** Bowler plays the top card of the pile without seeing it first. */
  bowlBlind() {
    if (!this.canBowlBlind()) throw new Error('Cannot draw a blind delivery now');
    const bowler = this.currentBowler;
    this.pendingDelivery = bowler ? bowler.deck.drawPile.pop() : this.current.bowlingDeck.draw();
    this.pendingDeliveryBlind = true;
    this.phase = 'bat';
  }

  /** Can the batter play the top card of a pile (or the deck) unseen? */
  canBatBlind(pileIndex = 0) {
    if (!this.options.allowBlindDraw || this.phase !== 'bat') return false;
    const inn = this.current;
    if (inn.battingPiles) return (inn.battingPiles[pileIndex]?.deck.size || 0) > 0;
    return inn.battingDeck.size > 0;
  }

  /**
   * Batter plays the card at `index` in their hand; the ball is resolved.
   *
   * Piles mode, by the batterRefill option:
   *   'samePile' - the replacement comes from the pile of the card played.
   *   'random'   - from a random pile.
   *   'choose'   - from `refillPile` if given; otherwise the batter chooses
   *                after the ball with refillBatter(pileIndex)
   *                (see pendingRefill).
   */
  bat(index, { refillPile } = {}) {
    if (this.phase !== 'bat') throw new Error(`Cannot bat during phase "${this.phase}"`);
    if (this.pendingRefill) throw new Error('The batter must draw a replacement card first');
    const inn = this.current;
    const [shot] = inn.batterHand.splice(index, 1);
    if (!shot) throw new Error(`No batting card at index ${index}`);
    let replacement = null;
    if (inn.battingPiles) {
      const mode = this.options.batterRefill;
      let pile = null;
      if (mode === 'samePile') pile = inn.battingPiles.find((p) => p.id === shot.pile);
      else if (mode === 'choose' && refillPile != null) pile = inn.battingPiles[refillPile];
      if (mode === 'choose' && refillPile == null) {
        this.pendingRefill = { innings: this.currentIndex };
      } else {
        if (!pile || pile.deck.size === 0) {
          const piles = inn.battingPiles.filter((p) => p.deck.size > 0);
          pile = piles.length ? piles[Math.floor(this.rng() * piles.length)] : null;
        }
        replacement = pile ? pile.deck.draw() : null;
      }
    }
    // (single-deck mode draws its replacement after discarding, so a small deck can recycle)
    return this.resolveBall(shot, false, replacement);
  }

  /** Piles that the batter may draw their pending replacement card from. */
  refillChoices() {
    if (!this.pendingRefill) return [];
    const inn = this.innings[this.pendingRefill.innings];
    return inn.battingPiles.filter((p) => p.deck.size > 0).map((p) => p.index);
  }

  /** (batterRefill 'choose') The batter draws their replacement card, after the ball. */
  refillBatter(pileIndex) {
    if (!this.pendingRefill) throw new Error('No replacement card is due');
    const inn = this.innings[this.pendingRefill.innings];
    const pile = inn.battingPiles[pileIndex];
    if (!pile || pile.deck.size === 0) throw new Error(`Cannot draw from pile ${pileIndex}`);
    inn.batterHand.push(pile.deck.draw());
    sortByPile(inn);
    this.pendingRefill = null;
  }

  /** Batter plays the top card of a pile (or the deck) without seeing it first. */
  batBlind(pileIndex = 0) {
    if (!this.canBatBlind(pileIndex)) throw new Error('Cannot draw a blind shot now');
    const inn = this.current;
    const shot = inn.battingPiles ? inn.battingPiles[pileIndex].deck.draw() : inn.battingDeck.draw();
    return this.resolveBall(shot, true, null);
  }

  resolveBall(shot, shotBlind, replacement) {
    const inn = this.current;
    const delivery = this.pendingDelivery;
    const bowler = this.currentBowler;

    const raw = this.ruleset.resolve({
      delivery,
      shot,
      bowler,
      options: this.options,
      rng: this.rng,
      innings: inn,
      game: this,
    });
    const outcome = {
      runs: raw.runs || 0,
      wicket: !!raw.wicket,
      extra: raw.extra || null, // e.g. 'wide' or 'no-ball': not a legal ball
      winner: raw.winner || null, // 'bowler' | 'batter' | null, for display
      text: raw.text || '',
    };

    const legal = !outcome.extra;
    inn.runs += outcome.runs;
    if (!legal) inn.extras += outcome.runs;
    if (outcome.wicket) inn.wickets += 1;
    if (legal) inn.balls += 1;
    if (bowler) {
      bowler.runs += outcome.runs;
      if (outcome.wicket) bowler.wickets += 1;
      if (legal) bowler.balls += 1;
    }

    const ball = {
      innings: this.currentIndex,
      switched: false, // set if the sides swapped after this ball
      over: ballLabel(inn.balls, legal),
      bowler: bowler ? bowler.name : null,
      delivery,
      shot,
      deliveryBlind: this.pendingDeliveryBlind,
      shotBlind,
      outcome,
      legal,
      score: `${inn.runs}/${inn.wickets}`,
    };
    inn.log.push(ball);
    this.lastBall = ball;
    this.pendingDelivery = null;
    this.pendingDeliveryBlind = false;

    // Batting cards
    if (inn.battingPiles) {
      inn.battingPiles.find((p) => p.id === shot.pile).deck.discard(shot);
      if (replacement) inn.batterHand.push(replacement);
      sortByPile(inn);
    } else {
      inn.battingDeck.discard(shot);
      if (!shotBlind) {
        const s = inn.battingDeck.draw();
        if (s) inn.batterHand.push(s);
      }
    }

    // Bowling cards
    const overComplete = legal && inn.balls % 6 === 0;
    if (bowler) {
      bowler.deck.discard(delivery);
      if (overComplete) {
        bowler.overs += 1;
        // Unplayed cards are shuffled back into that bowler's pile.
        bowler.deck.drawPile.push(...inn.bowlerHand.splice(0));
        shuffle(bowler.deck.drawPile, this.rng);
        inn.lastOverBowler = inn.currentBowler;
        inn.currentBowler = null;
      } else {
        this.fillBowlerHand();
      }
    } else {
      inn.bowlingDeck.discard(delivery);
      if (!ball.deliveryBlind) {
        const b = inn.bowlingDeck.draw();
        if (b) inn.bowlerHand.push(b);
      }
    }

    this.checkEndOfInnings(overComplete);
    return ball;
  }

  checkEndOfInnings(overComplete) {
    const inn = this.current;
    const other = this.otherInnings;
    const { overs, wickets } = this.options;
    if (other && other.done && inn.runs > other.runs) {
      inn.done = true;
      inn.chased = true;
    }
    if (inn.wickets >= wickets || inn.balls >= overs * 6) inn.done = true;
    // If this side has just finished and the other is already ahead, the other has won.
    if (inn.done && other && !other.done && other.runs > inn.runs) {
      other.done = true;
      other.chased = true;
    }

    if (inn.done && (!other || other.done) && (this.alternate || this.innings.length === 2)) {
      this.phase = 'gameOver';
      this.result = this.computeResult();
      return;
    }

    if (!this.alternate) {
      if (inn.done) this.phase = 'inningsOver';
      else this.phase = this.usesBowlers && overComplete ? 'chooseBowler' : 'bowl';
      return;
    }

    // Alternate format: swap sides after every over, unless the other side has finished.
    const swap = (overComplete || inn.done) && !other.done;
    if (swap) {
      this.currentIndex = this.innings.indexOf(other);
      this.lastBall.switched = true;
    }
    this.phase = this.usesBowlers && (swap || overComplete) ? 'chooseBowler' : 'bowl';
  }

  nextInnings() {
    if (this.phase !== 'inningsOver') throw new Error('First innings is not over');
    this.startInnings(1 - this.innings[0].battingPlayer);
  }

  computeResult() {
    const [a, b] = this.innings;
    if (a.runs === b.runs) return { winner: null, margin: null, text: 'Match tied' };
    const [win, lose] = a.runs > b.runs ? [a, b] : [b, a];
    const name = this.players[win.battingPlayer];
    let margin;
    if (win.chased) {
      const left = this.options.wickets - win.wickets;
      margin = `${left} wicket${left === 1 ? '' : 's'}`;
    } else {
      const by = win.runs - lose.runs;
      margin = `${by} run${by === 1 ? '' : 's'}`;
    }
    return { winner: win.battingPlayer, margin, text: `${name} won by ${margin}` };
  }
}
