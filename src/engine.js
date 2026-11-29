// Generic two-player cricket card game engine.
//
// The engine knows about innings, overs, wickets, decks, hands and bowlers.
// Everything about *what the cards are* and *what happens when a delivery
// meets a shot* lives in a ruleset (see src/rulesets/ and docs/RULESETS.md).
//
// Bowling works in one of two modes, chosen by the ruleset:
//   - Single deck: the ruleset provides buildBowlingDeck(); the bowling player
//     holds a hand drawn from it.
//   - Bowlers: the ruleset provides buildBowlers(); each bowler has their own
//     cards. At the start of every over the bowling player chooses a bowler
//     (not the one who bowled the previous over, and within the per-bowler
//     over limit), then delivers that over from that bowler's cards.

import { createRng, shuffle } from './rng.js';

/** Options every ruleset gets. Rulesets can add their own on top. */
export const COMMON_OPTIONS = [
  { key: 'overs', label: 'Overs per innings', type: 'number', default: 2, min: 1, max: 50 },
  { key: 'wickets', label: 'Wickets per innings', type: 'number', default: 5, min: 1, max: 10 },
  { key: 'handSize', label: 'Batting hand size', type: 'number', default: 5, min: 1, max: 12 },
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
    label: "Bowler's hand each over (0 = all their remaining cards)",
    type: 'number',
    default: 0,
    min: 0,
    max: 20,
  },
];

/** All option definitions for a ruleset, with the ruleset's default overrides applied. */
export function optionDefs(ruleset) {
  const defs = [
    ...COMMON_OPTIONS,
    ...(ruleset.buildBowlers ? BOWLER_OPTIONS : []),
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

let nextUid = 1;
function instantiate(cards) {
  return cards.map((card) => ({ ...card, uid: nextUid++ }));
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
 *   'bowl'         - bowling player chooses a delivery card
 *   'bat'          - batting player chooses a shot card
 *   'inningsOver'  - first innings finished; call nextInnings()
 *   'gameOver'     - see game.result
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
    this.startInnings(0);
  }

  get usesBowlers() {
    return typeof this.ruleset.buildBowlers === 'function';
  }

  get current() {
    return this.innings[this.innings.length - 1];
  }

  /** Runs needed to win in the second innings, or null in the first. */
  get target() {
    return this.innings.length === 2 ? this.innings[0].runs + 1 : null;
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
    const battingDeck = new Deck(instantiate(ruleset.buildBattingDeck(options, rng)), rng);
    const inn = {
      number: this.innings.length + 1,
      battingPlayer,
      bowlingPlayer: 1 - battingPlayer,
      runs: 0,
      wickets: 0,
      balls: 0,
      extras: 0,
      log: [],
      battingDeck,
      batterHand: [],
      bowlerHand: [],
      bowlingDeck: null,
      bowlers: null,
      currentBowler: null,
      lastOverBowler: null,
    };
    for (let i = 0; i < options.handSize; i++) {
      const s = battingDeck.draw();
      if (s) inn.batterHand.push(s);
    }

    if (this.usesBowlers) {
      inn.bowlers = ruleset.buildBowlers(options, rng).map((b, i) => ({
        index: i,
        id: b.id,
        name: b.name,
        color: b.color,
        text: b.text || '',
        deck: new Deck(instantiate(b.cards.map((c) => ({ ...c, bowler: b.id, color: b.color }))), rng),
        overs: 0, // completed overs
        balls: 0,
        runs: 0,
        wickets: 0,
      }));
      this.innings.push(inn);
      this.pendingDelivery = null;
      this.phase = 'chooseBowler';
    } else {
      inn.bowlingDeck = new Deck(instantiate(ruleset.buildBowlingDeck(options, rng)), rng);
      for (let i = 0; i < options.handSize; i++) {
        const b = inn.bowlingDeck.draw();
        if (b) inn.bowlerHand.push(b);
      }
      this.innings.push(inn);
      this.pendingDelivery = null;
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
    const inn = this.current;
    inn.currentBowler = index;
    this.fillBowlerHand();
    this.phase = 'bowl';
  }

  fillBowlerHand() {
    const inn = this.current;
    const bowler = this.currentBowler;
    const size = this.options.bowlerHandSize;
    if (size === 0) {
      // Whole remaining set of this bowler's cards.
      inn.bowlerHand.push(...bowler.deck.drawPile.splice(0));
      if (inn.bowlerHand.length === 0) {
        // Every card used (e.g. extras ate some): recycle the bowler's discards.
        inn.bowlerHand.push(...shuffle(bowler.deck.discardPile.splice(0), this.rng));
      }
    } else {
      while (inn.bowlerHand.length < size) {
        const c = bowler.deck.draw();
        if (!c) break;
        inn.bowlerHand.push(c);
      }
    }
  }

  /** Bowler plays the card at `index` in their hand. */
  bowl(index) {
    if (this.phase !== 'bowl') throw new Error(`Cannot bowl during phase "${this.phase}"`);
    const inn = this.current;
    const [card] = inn.bowlerHand.splice(index, 1);
    if (!card) throw new Error(`No bowling card at index ${index}`);
    this.pendingDelivery = card;
    this.phase = 'bat';
  }

  /** Batter plays the card at `index` in their hand; the ball is resolved. */
  bat(index) {
    if (this.phase !== 'bat') throw new Error(`Cannot bat during phase "${this.phase}"`);
    const inn = this.current;
    const [shot] = inn.batterHand.splice(index, 1);
    if (!shot) throw new Error(`No batting card at index ${index}`);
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
      over: ballLabel(inn.balls, legal),
      bowler: bowler ? bowler.name : null,
      delivery,
      shot,
      outcome,
      legal,
      score: `${inn.runs}/${inn.wickets}`,
    };
    inn.log.push(ball);
    this.lastBall = ball;
    this.pendingDelivery = null;

    inn.battingDeck.discard(shot);
    const s = inn.battingDeck.draw();
    if (s) inn.batterHand.push(s);

    if (bowler) bowler.deck.discard(delivery);
    else {
      inn.bowlingDeck.discard(delivery);
      const b = inn.bowlingDeck.draw();
      if (b) inn.bowlerHand.push(b);
    }

    const overComplete = legal && inn.balls % 6 === 0;
    if (bowler && overComplete) {
      bowler.overs += 1;
      // Unplayed cards go back to that bowler's pile for their next over.
      bowler.deck.drawPile.push(...inn.bowlerHand.splice(0));
      inn.lastOverBowler = inn.currentBowler;
      inn.currentBowler = null;
    } else if (bowler) {
      this.fillBowlerHand();
    }

    this.checkEndOfInnings(overComplete);
    return ball;
  }

  checkEndOfInnings(overComplete) {
    const inn = this.current;
    const { overs, wickets } = this.options;
    const target = this.target;
    const done =
      inn.wickets >= wickets ||
      inn.balls >= overs * 6 ||
      (target != null && inn.runs >= target);
    if (!done) {
      this.phase = this.usesBowlers && overComplete ? 'chooseBowler' : 'bowl';
      return;
    }
    if (this.innings.length === 1) {
      this.phase = 'inningsOver';
    } else {
      this.phase = 'gameOver';
      this.result = this.computeResult();
    }
  }

  nextInnings() {
    if (this.phase !== 'inningsOver') throw new Error('First innings is not over');
    this.startInnings(1 - this.innings[0].battingPlayer);
  }

  computeResult() {
    const [first, second] = this.innings;
    const target = first.runs + 1;
    if (second.runs >= target) {
      const left = this.options.wickets - second.wickets;
      return {
        winner: second.battingPlayer,
        margin: `${left} wicket${left === 1 ? '' : 's'}`,
        text: `${this.players[second.battingPlayer]} won by ${left} wicket${left === 1 ? '' : 's'}`,
      };
    }
    if (second.runs === first.runs) {
      return { winner: null, margin: null, text: 'Match tied' };
    }
    const by = first.runs - second.runs;
    return {
      winner: first.battingPlayer,
      margin: `${by} run${by === 1 ? '' : 's'}`,
      text: `${this.players[first.battingPlayer]} won by ${by} run${by === 1 ? '' : 's'}`,
    };
  }
}
