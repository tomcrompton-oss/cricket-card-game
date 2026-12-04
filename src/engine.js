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
    key: 'bowlerRefill',
    label: "Top up the bowler's hand after each ball (otherwise it isn't replaced during the over)",
    type: 'boolean',
    default: true,
  },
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
export const EYE_OPTIONS = [
  {
    key: 'pileCaps',
    label: 'A batter holds (or turns over) at most 1 card of each shot type, plus one per forced card of that type',
    type: 'boolean',
    default: false,
  },
  {
    key: 'swapPerBall',
    label: 'Batting from a hand: before each ball the batter may throw away one card and draw a replacement',
    type: 'boolean',
    default: false,
  },
  {
    key: 'battingStyle',
    label: 'How the batter gets their shot cards',
    type: 'select',
    default: 'hand',
    choices: [
      { value: 'hand', label: 'A hand of cards (batting score = cards held)' },
      {
        value: 'turnOver',
        label: 'No hand: batters turn over the top card of each pile, all-rounders of any two, bowlers of one, then play one',
      },
    ],
  },
  {
    key: 'threeChoices',
    label:
      'Batters always have exactly 3 choices, one per shot type: their card of that type, or the top card of that pile unseen',
    type: 'boolean',
    default: false,
  },
  {
    key: 'eyeIn',
    label: "Getting your eye in: a new batter's cards start face down; each ball they may look at one, and each ball they win lets them hold one more face up",
    type: 'boolean',
    default: false,
  },
];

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
  // A ruleset with a batting order sets hand sizes and refills per batter itself.
  const ordered = typeof ruleset.battingOrder === 'function';
  const defs = [
    ...COMMON_OPTIONS.filter((d) => !(ordered && d.key === 'handSize')),
    ...(ruleset.buildBowlers ? BOWLER_OPTIONS : []),
    ...(ruleset.buildBattingPiles && !ordered ? PILE_OPTIONS : []),
    ...(ruleset.buildBattingPiles ? EYE_OPTIONS : []),
    ...(ruleset.options || []),
  ].filter((d) => !(ruleset.hideOptions || []).includes(d.key));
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
    } else if (def.type === 'text') {
      v = String(v);
      if (def.pattern && !new RegExp(def.pattern).test(v)) v = def.default;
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
    // Choices the batting player owes after a ball: { innings, refill, discard }.
    this.pendingBatting = null;
    this.battingOrder = typeof ruleset.battingOrder === 'function' ? ruleset.battingOrder(this.options) : null;
    this.fieldingDeck = ruleset.buildFieldingDeck
      ? new Deck(instantiate(ruleset.buildFieldingDeck(this.options, this.rng), { kind: 'fielding' }), this.rng)
      : null;
    const stumpsCards = ruleset.buildStumpsDeck ? ruleset.buildStumpsDeck(this.options, this.rng) : null;
    this.stumpsDeck = stumpsCards ? new Deck(instantiate(stumpsCards, { kind: 'stumps' }), this.rng) : null;
    // Squads (rulesets with a players deck): one team of players per side.
    this.squads = typeof ruleset.buildSquads === 'function' ? ruleset.buildSquads(this.options, this.rng) : null;
    this.currentIndex = 0;
    this.startInnings(0);
    if (this.alternate) {
      this.startInnings(1);
      this.currentIndex = 0;
      this.phase = this.nextPhase();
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

  /** What happens next in the current innings: choose a batter, choose a bowler, or bowl. */
  nextPhase() {
    const inn = this.current;
    if (this.squads && !inn.batter) return 'chooseBatter';
    if (this.usesBowlers && inn.currentBowler == null) return 'chooseBowler';
    return 'bowl';
  }

  // --------------------------------------------------------------- squads ----

  /** (squads) Indexes into the batting side's squad of players yet to bat. */
  availableBatters(inn = this.current) {
    if (!inn.squad) return [];
    return inn.squad.map((_, i) => i).filter((i) => !inn.batted.includes(i));
  }

  /**
   * (squads) The batting player sends in the next batter. Any old hand is
   * discarded; the new batter's cards are dealt from their batting slots
   * (a slot is a pile id, or null for a pile the player chooses: see
   * pendingBatting / refillBatter).
   */
  chooseBatter(index) {
    if (this.phase !== 'chooseBatter') throw new Error(`Cannot choose a batter during phase "${this.phase}"`);
    if (this.pendingBatting) throw new Error('The batting player must finish choosing their cards first');
    const inn = this.current;
    if (!this.availableBatters().includes(index)) throw new Error(`Player ${index} cannot bat now`);
    const player = inn.squad[index];
    inn.batted.push(index);
    inn.batter = player;
    for (const c of inn.batterHand.splice(0)) inn.battingPiles.find((p) => p.id === c.pile).deck.discard(c);
    inn.slots = this.ruleset.battingSlots(player, this.options);
    if (this.options.battingStyle === 'turnOver') {
      // No hand: the batter turns over cards each ball instead.
      this.pendingBatting = null;
      this.phase = this.nextPhase();
      return;
    }
    const choose = [];
    inn.slots.forEach((pileId, slot) => {
      if (pileId) {
        const card = inn.battingPiles.find((p) => p.id === pileId).deck.draw();
        if (card) inn.batterHand.push({ ...card, slot });
      } else {
        choose.push(slot);
      }
    });
    sortByPile(inn);
    inn.eyeIn = 0;
    inn.faceUp.clear();
    inn.peeked = null;
    this.pendingBatting = choose.length ? { innings: this.currentIndex, refill: choose.length, discard: 0, slots: choose } : null;
    this.phase = this.nextPhase();
  }

  /** (squads) Refill after a ball: the played card's slot. */
  settleSlots(inn, shot, shotBlind, refillPile) {
    if (shotBlind || shot.slot == null) return;
    const pileId = inn.slots[shot.slot];
    let pile = pileId ? inn.battingPiles.find((p) => p.id === pileId) : refillPile != null ? inn.battingPiles[refillPile] : null;
    if (pile && !pileId && !this.allowedRefillPiles(inn).includes(pile)) pile = null;
    if (!pile && !pileId && refillPile != null) {
      const ok = this.allowedRefillPiles(inn);
      pile = ok[Math.floor(this.rng() * ok.length)] || null;
    }
    if (!pile) {
      this.pendingBatting = { innings: this.innings.indexOf(inn), refill: 1, discard: 0, slots: [shot.slot] };
      return;
    }
    if (pile.deck.size === 0) {
      const piles = inn.battingPiles.filter((p) => p.deck.size > 0);
      pile = piles[Math.floor(this.rng() * piles.length)];
    }
    if (pile) inn.batterHand.push({ ...pile.deck.draw(), slot: shot.slot });
    sortByPile(inn);
  }

  /**
   * The batter at the crease for an innings: { number, role, handSize, refill }.
   * Without a batting order every batter uses the handSize and batterRefill options.
   */
  batterAt(inn = this.current) {
    const number = inn.wickets + 1;
    if (this.squads) {
      if (!inn.batter) return { number, role: null, handSize: 0, refill: 'choose', player: null };
      return { number, role: inn.batter.roleName, handSize: inn.slots.length, refill: 'slots', player: inn.batter };
    }
    if (!this.battingOrder) {
      return { number, role: null, handSize: this.options.handSize, refill: this.options.batterRefill || 'samePile' };
    }
    return this.battingOrder[Math.min(inn.wickets, this.battingOrder.length - 1)];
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
      squad: this.squads ? this.squads[battingPlayer] : null, // (squads) batting side's players
      batted: [], // (squads) indexes of players who have come in, in order
      batter: null, // (squads) player at the crease
      slots: null, // (squads) the batter's hand slots: pile id, or null to choose
      eyeIn: 0, // (eyeIn option) how many hand cards the batter may hold face up
      faceUp: new Set(), // uids of face-up hand cards
      peeked: null, // uid of the card looked at this ball
      revealed: [], // (turnOver) shot cards turned over this ball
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
      // (With squads, each batter's hand is dealt when they come in.)
      const size = this.squads || options.battingStyle === 'turnOver' ? 0 : this.batterAt(inn).handSize;
      for (let i = 0; inn.batterHand.length < size && i < size * 4; i++) {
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
      const fielding = this.squads ? this.squads[1 - battingPlayer] : null;
      inn.bowlers = ruleset.buildBowlers(options, rng, { squad: fielding }).map((b, i) => ({
        index: i,
        id: b.id,
        name: b.name,
        color: b.color,
        text: b.text || '',
        handSize: b.handSize ?? null, // null: use the bowlerHandSize option
        player: b.player || null, // (squads) the player bowling
        typeName: b.typeName || null, // (squads) e.g. 'Pace'
        deck: new Deck(instantiate(b.cards, { kind: 'delivery', bowler: b.id, color: b.color }), rng),
        overs: 0, // completed overs
        balls: 0,
        runs: 0,
        wickets: 0,
      }));
      this.phase = this.nextPhase();
    } else {
      inn.bowlingDeck = new Deck(instantiate(ruleset.buildBowlingDeck(options, rng)), rng);
      for (let i = 0; i < options.handSize; i++) {
        const b = inn.bowlingDeck.draw();
        if (b) inn.bowlerHand.push(b);
      }
      this.phase = this.nextPhase();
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

  /** Hand size of a bowler (their own, or the bowlerHandSize option). */
  bowlerHandSizeOf(bowler) {
    return bowler.handSize ?? this.options.bowlerHandSize;
  }

  /** Tops up the current bowler's hand from their own pile. */
  fillBowlerHand() {
    const inn = this.current;
    const bowler = this.currentBowler;
    const size = this.bowlerHandSizeOf(bowler);
    const pile = bowler.deck.drawPile;
    if (size === 0) inn.bowlerHand.push(...pile.splice(0));
    else while (inn.bowlerHand.length < size && pile.length) inn.bowlerHand.push(pile.pop());
    if (inn.bowlerHand.length === 0 && size !== 0 && !this.options.bowlerRefill) {
      // Hand not replaced during the over: an empty hand means unseen cards from the pile.
      return;
    }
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
    if (this.phase !== 'bowl') return false;
    const bowler = this.currentBowler;
    // An empty hand (not replaced during the over) means bowling from the pile, unseen,
    // even when unseen draws are otherwise switched off.
    if (bowler && this.current.bowlerHand.length === 0) return bowler.deck.size > 0;
    if (!this.options.allowBlindDraw) return false;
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
    this.beginShot();
  }

  /** Bowler plays the top card of the pile without seeing it first. */
  bowlBlind() {
    if (!this.canBowlBlind()) throw new Error('Cannot draw a blind delivery now');
    const bowler = this.currentBowler;
    this.pendingDelivery = bowler ? bowler.deck.draw() : this.current.bowlingDeck.draw();
    this.pendingDeliveryBlind = true;
    this.phase = 'bat';
    this.beginShot();
  }

  // ------------------------------------------------ turn over (no batting hand) ----
  // With battingStyle 'turnOver' the batter holds no cards. Each ball their
  // slots are turned over: a slot with a pile id turns over that pile's top
  // card automatically; a null slot lets the batter pick a pile (different
  // piles). Then they play one of the turned-over cards; the rest are discarded.

  get turnOver() {
    return this.options.battingStyle === 'turnOver' && !!this.current.battingPiles;
  }

  /** The batter's slots: a pile id (turned over automatically) or null (the batter picks a pile). */
  revealSlots(inn = this.current) {
    if (this.squads) return inn.batter ? this.ruleset.battingSlots(inn.batter, this.options) : [];
    const who = this.batterAt(inn);
    if (who.refill === 'samePile') {
      const ids = inn.battingPiles.map((p) => p.id);
      return Array.from({ length: who.handSize }, (_, i) => ids[i % ids.length]);
    }
    return Array(who.handSize).fill(null);
  }

  beginShot() {
    const inn = this.current;
    inn.revealed = [];
    inn.swapped = false;
    if (!this.turnOver) return;
    this.revealSlots(inn).forEach((pileId, slot) => {
      if (pileId) this.revealFrom(inn, inn.battingPiles.find((p) => p.id === pileId), slot);
    });
  }

  revealFrom(inn, pile, slot) {
    const card = pile.deck.draw();
    if (card) {
      card.slot = slot;
      inn.revealed.push(card);
    }
  }

  /** How many piles the batter still gets to pick and turn over this ball. */
  picksLeft(inn = this.current) {
    const slots = this.revealSlots(inn);
    const free = slots.filter((x) => x === null).length;
    const used = inn.revealed.filter((c) => slots[c.slot] === null).length;
    return free - used;
  }

  canReveal(pileIndex) {
    if (this.phase !== 'bat' || !this.turnOver || this.picksLeft() <= 0) return false;
    const inn = this.current;
    const pile = inn.battingPiles[pileIndex];
    const slots = this.revealSlots(inn);
    if (!pile || pile.deck.size === 0) return false;
    if (this.options.pileCaps) {
      return inn.revealed.filter((c) => c.pile === pile.id).length < this.pileCap(inn, pile.id);
    }
    // Each pick takes a different pile, until every pile has been turned once
    // this ball (batters with more picks than piles then take a second card).
    const used = inn.revealed.filter((c) => slots[c.slot] === null).map((c) => c.pile);
    if (!used.includes(pile.id)) return true;
    return !inn.battingPiles.some((p) => p.deck.size > 0 && !used.includes(p.id));
  }

  /** The batter turns over the top card of a pile they picked. */
  reveal(pileIndex) {
    if (!this.canReveal(pileIndex)) throw new Error('Cannot turn over that pile now');
    const inn = this.current;
    const slots = this.revealSlots(inn);
    const used = new Set(inn.revealed.map((c) => c.slot));
    const slot = slots.findIndex((x, i) => x === null && !used.has(i));
    this.revealFrom(inn, inn.battingPiles[pileIndex], slot);
  }

  /** Can the batter play a turned-over card yet (all their picks made)? */
  canPlayRevealed() {
    if (this.phase !== 'bat' || !this.turnOver || !this.current.revealed.length) return false;
    return this.picksLeft() <= 0 || !this.current.battingPiles.some((_, i) => this.canReveal(i));
  }

  /** The batter plays one of the turned-over cards; the others are discarded. */
  playRevealed(index) {
    if (!this.canPlayRevealed()) throw new Error('Turn over your cards first');
    const inn = this.current;
    const shot = inn.revealed[index];
    if (!shot) throw new Error(`No turned-over card at index ${index}`);
    for (const c of inn.revealed) if (c !== shot) inn.battingPiles.find((p) => p.id === c.pile).deck.discard(c);
    inn.revealed = [];
    return this.resolveBall(shot, false, null);
  }

  /** Can the batter play the top card of a pile (or the deck) unseen? */
  canBatBlind(pileIndex = 0) {
    if (this.phase !== 'bat' || this.turnOver) return false;
    if (!this.options.allowBlindDraw && !(this.options.threeChoices && this.current.battingPiles)) return false;
    const inn = this.current;
    if (inn.battingPiles) {
      const pile = inn.battingPiles[pileIndex];
      if (!pile || pile.deck.size === 0) return false;
      // Three choices: a pile is a choice only for a shot type the batter doesn't hold.
      if (this.options.threeChoices) return !inn.batterHand.some((c) => c.pile === pile.id);
      return true;
    }
    return inn.battingDeck.size > 0;
  }

  // ------------------------------------------------- getting your eye in ----
  // With the eyeIn option, inn.faceUp holds the uids of hand cards the batter
  // can see. A new batter's cards are all face down (inn.eyeIn = 0). Each
  // ball the batter may look at one face-down card (peek). Winning a ball
  // raises inn.eyeIn by one (up to the hand size): the looked-at card stays
  // face up, or another card is turned up. Otherwise it goes face down again.

  /** Can the batter see (and so play) this hand card? */
  isFaceUp(card, inn = this.current) {
    return !this.options.eyeIn || inn.faceUp.has(card.uid) || inn.peeked === card.uid;
  }

  /** (swapPerBall) Can the batter throw away this hand card and draw a replacement this ball? */
  canSwap(index) {
    const inn = this.current;
    return !!(this.options.swapPerBall && this.phase === 'bat' && !this.turnOver && !inn.swapped && inn.batterHand[index]);
  }

  /** Piles a swapped card may be replaced from: its slot's pile if fixed, otherwise any. */
  swapPiles(index) {
    const inn = this.current;
    const card = inn.batterHand[index];
    const fixed = card && inn.slots && card.slot != null ? inn.slots[card.slot] : null;
    const count = (id) => inn.batterHand.filter((c, i) => i !== index && c.pile === id).length;
    return inn.battingPiles
      .filter((p) => p.deck.size > 0 && (!fixed || p.id === fixed))
      .filter((p) => fixed || !this.options.pileCaps || !inn.slots || count(p.id) < this.pileCap(inn, p.id))
      .map((p) => p.index);
  }

  /** The batter throws away a hand card and draws a replacement (once per ball). */
  swapCard(index, pileIndex) {
    if (!this.canSwap(index)) throw new Error('Cannot swap a card now');
    if (!this.swapPiles(index).includes(pileIndex)) throw new Error(`Cannot draw the replacement from pile ${pileIndex}`);
    const inn = this.current;
    const [old] = inn.batterHand.splice(index, 1);
    inn.battingPiles.find((p) => p.id === old.pile).deck.discard(old);
    const fresh = inn.battingPiles[pileIndex].deck.draw();
    if (old.slot != null) fresh.slot = old.slot;
    inn.batterHand.push(fresh);
    sortByPile(inn);
    inn.swapped = true;
    this.updateFaces(inn);
    return fresh;
  }

  /** Can the batter look at a face-down card now? */
  canPeek(index) {
    const inn = this.current;
    const card = inn.batterHand[index];
    return !!(this.options.eyeIn && this.phase === 'bat' && card && inn.peeked == null && !this.isFaceUp(card));
  }

  /** The batter looks at one face-down card this ball. */
  peek(index) {
    if (!this.canPeek(index)) throw new Error('Cannot look at that card now');
    this.current.peeked = this.current.batterHand[index].uid;
  }

  /** Re-applies face-up/face-down after the hand or eyeIn changed. */
  updateFaces(inn, { won = false, newBatter = false } = {}) {
    if (!this.options.eyeIn) return;
    const peeked = inn.peeked;
    inn.peeked = null;
    if (newBatter) {
      inn.eyeIn = 0;
      inn.faceUp.clear();
      return;
    }
    const inHand = new Set(inn.batterHand.map((c) => c.uid));
    for (const uid of [...inn.faceUp]) if (!inHand.has(uid)) inn.faceUp.delete(uid);
    if (won) inn.eyeIn = Math.min(inn.eyeIn + 1, this.batterAt(inn).handSize);
    const want = Math.min(inn.eyeIn, inn.batterHand.length);
    // Turn cards up: the one looked at first, then the newest.
    const order = [peeked, ...inn.batterHand.map((c) => c.uid).reverse()];
    for (const uid of order) {
      if (inn.faceUp.size >= want) break;
      if (uid != null && inHand.has(uid)) inn.faceUp.add(uid);
    }
    while (inn.faceUp.size > want) inn.faceUp.delete([...inn.faceUp].pop());
  }

  /**
   * Batter plays the card at `index` in their hand; the ball is resolved.
   *
   * Piles mode: after the ball the hand is brought to the size the batter at
   * the crease holds (see batterAt). A missing card is drawn by their refill rule:
   *   'samePile' - from the pile of the card just played.
   *   'random'   - from a random pile.
   *   'choose'   - from `refillPile` if given here; otherwise the player
   *                chooses after the ball with refillBatter(pileIndex).
   * If a new batter holds fewer cards, the player throws the extras away
   * with discardBatter(handIndex). Both show up in pendingBatting.
   */
  bat(index, { refillPile } = {}) {
    if (this.phase !== 'bat') throw new Error(`Cannot bat during phase "${this.phase}"`);
    if (this.turnOver) throw new Error('No batting hand: turn over cards and play one (playRevealed)');
    if (this.pendingBatting) throw new Error('The batting player must finish choosing their cards first');
    const inn = this.current;
    const unseen = inn.batterHand[index] && !this.isFaceUp(inn.batterHand[index]);
    // Three choices: a face-down card is that shot type's choice, played unseen.
    if (unseen && !this.options.threeChoices) {
      throw new Error('That card is face down: look at it first, or play an unseen card from a pile');
    }
    const [shot] = inn.batterHand.splice(index, 1);
    if (!shot) throw new Error(`No batting card at index ${index}`);
    return this.resolveBall(shot, false, refillPile, unseen);
  }

  /** Brings an innings' batting hand to the current batter's hand size. */
  settleBatterHand(inn, playedPile, refillPile) {
    const { handSize, refill: mode } = this.batterAt(inn);
    let refill = Math.max(0, handSize - inn.batterHand.length);
    const discard = Math.max(0, inn.batterHand.length - handSize);
    while (refill > 0) {
      let pile = null;
      if (mode === 'samePile' && playedPile) pile = inn.battingPiles.find((p) => p.id === playedPile);
      else if (mode === 'choose' && refillPile != null) pile = inn.battingPiles[refillPile];
      else if (mode === 'choose') break; // the player chooses after the ball
      if (pile && mode !== 'samePile' && !this.allowedRefillPiles(inn).includes(pile)) pile = null;
      playedPile = null;
      refillPile = null;
      if (!pile || pile.deck.size === 0) {
        const piles = this.allowedRefillPiles(inn);
        pile = piles.length ? piles[Math.floor(this.rng() * piles.length)] : null;
      }
      if (!pile) break;
      inn.batterHand.push(pile.deck.draw());
      refill--;
    }
    sortByPile(inn);
    this.pendingBatting = refill || discard ? { innings: this.innings.indexOf(inn), refill, discard } : null;
  }

  /** Piles that the batting player may draw a pending card from. */
  refillChoices() {
    if (!this.pendingBatting?.refill) return [];
    const inn = this.innings[this.pendingBatting.innings];
    return this.allowedRefillPiles(inn).map((p) => p.index);
  }

  /** (pileCaps) Most cards of a shot type the batter may hold or turn over: 1, plus their forced slots of it. */
  pileCap(inn, pileId) {
    const slots = (this.options.battingStyle === 'turnOver' ? this.revealSlots(inn) : inn.slots) || [];
    return 1 + slots.filter((x) => x === pileId).length;
  }

  /** Piles a batter may draw a chosen card from: with three choices, only types they don't hold. */
  allowedRefillPiles(inn) {
    let piles = inn.battingPiles.filter((p) => p.deck.size > 0);
    if (this.options.pileCaps && inn.slots) {
      const capped = piles.filter((p) => inn.batterHand.filter((c) => c.pile === p.id).length < this.pileCap(inn, p.id));
      if (capped.length) piles = capped;
    }
    if (!this.options.threeChoices) return piles;
    const fresh = piles.filter((p) => !inn.batterHand.some((c) => c.pile === p.id));
    return fresh.length ? fresh : piles;
  }

  /** The batting player draws a card they are owed, from the pile they choose. */
  refillBatter(pileIndex) {
    if (!this.pendingBatting?.refill) throw new Error('No card is due');
    const inn = this.innings[this.pendingBatting.innings];
    const pile = inn.battingPiles[pileIndex];
    if (!pile || !this.refillChoices().includes(pileIndex)) throw new Error(`Cannot draw from pile ${pileIndex}`);
    const slot = this.pendingBatting.slots ? this.pendingBatting.slots.shift() : undefined;
    inn.batterHand.push(slot != null ? { ...pile.deck.draw(), slot } : pile.deck.draw());
    sortByPile(inn);
    this.updateFaces(inn);
    this.pendingBatting.refill--;
    this.clearPendingBatting();
  }

  /** The batting player throws away a card (a new batter holds fewer cards). */
  discardBatter(handIndex) {
    if (!this.pendingBatting?.discard) throw new Error('No card needs to be thrown away');
    const inn = this.innings[this.pendingBatting.innings];
    const [card] = inn.batterHand.splice(handIndex, 1);
    if (!card) throw new Error(`No batting card at index ${handIndex}`);
    inn.battingPiles.find((p) => p.id === card.pile).deck.discard(card);
    this.updateFaces(inn);
    this.pendingBatting.discard--;
    this.clearPendingBatting();
  }

  clearPendingBatting() {
    const p = this.pendingBatting;
    if (p && !p.refill && !p.discard) this.pendingBatting = null;
  }

  /** Batter plays the top card of a pile (or the deck) without seeing it first. */
  batBlind(pileIndex = 0) {
    if (!this.canBatBlind(pileIndex)) throw new Error('Cannot draw a blind shot now');
    const inn = this.current;
    if (this.pendingBatting) throw new Error('The batting player must finish choosing their cards first');
    const shot = inn.battingPiles ? inn.battingPiles[pileIndex].deck.draw() : inn.battingDeck.draw();
    return this.resolveBall(shot, true, null);
  }

  /** Draws a fielding card (for a "chance"). */
  drawFielding() {
    if (!this.fieldingDeck) throw new Error('This ruleset has no fielding pack');
    const card = this.fieldingDeck.draw();
    this.fieldingDeck.discard(card);
    return card;
  }

  /** Draws a stumps card (bowled, LBW or missing) for a delivery on the stumps. */
  drawStumps() {
    if (!this.stumpsDeck) throw new Error('This ruleset has no stumps pack');
    const card = this.stumpsDeck.draw();
    this.stumpsDeck.discard(card);
    return card;
  }

  resolveBall(shot, shotBlind, refillPile, handUnseen = false) {
    const inn = this.current;
    const facing = this.batterAt(inn); // before any wicket changes who is in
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
      batter: this.batterAt(inn).player || null,
      field: () => this.drawFielding(),
      stumps: () => this.drawStumps(),
    });
    const outcome = {
      runs: raw.runs || 0,
      wicket: !!raw.wicket,
      extra: raw.extra || null, // e.g. 'wide' or 'no-ball': not a legal ball
      winner: raw.winner || null, // 'bowler' | 'batter' | null (a draw)
      // Card laid in the over row: 'shot', 'shotLoss' (batting card upside down), 'delivery' or 'fielding'.
      rowCard: raw.rowCard || { batter: 'shot', bowler: 'delivery', fielder: 'fielding' }[raw.winner] || null,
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
      fielding: raw.fielding || null,
      dice: raw.dice || null, // (dice scoring) [bowler's roll, batter's roll]
      batter: facing.number, // who faced the ball (batting position)
      batterRole: facing.role,
      batterName: inn.batter ? inn.batter.name : null,
      bowlerPlayer: bowler?.player || null,
      deliveryBlind: this.pendingDeliveryBlind,
      shotBlind: shotBlind || handUnseen,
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
      // No hand to sort out once the side is all out.
      if (this.options.battingStyle === 'turnOver') {
        if (this.squads && outcome.wicket) {
          inn.batter = null;
          inn.slots = null;
        }
      } else if (this.squads) {
        if (outcome.wicket) {
          inn.batter = null; // the next batter is chosen (and dealt a hand) before the next ball
          inn.slots = null;
        } else {
          this.settleSlots(inn, shot, shotBlind, refillPile);
          this.updateFaces(inn, { won: outcome.winner === 'batter' });
        }
      } else if (inn.wickets < this.options.wickets) {
        this.settleBatterHand(inn, shotBlind ? null : shot.pile, refillPile);
        this.updateFaces(inn, { won: outcome.winner === 'batter', newBatter: outcome.wicket });
      }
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
      } else if (this.options.bowlerRefill) {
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
      this.phase = inn.done ? 'inningsOver' : this.nextPhase();
      return;
    }

    // Alternate format: swap sides after every over, unless the other side has finished.
    const swap = (overComplete || inn.done) && !other.done;
    if (swap) {
      this.currentIndex = this.innings.indexOf(other);
      this.lastBall.switched = true;
    }
    this.phase = this.nextPhase();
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
