// Computer players for the simulator (and, later, maybe a computer opponent).
//
// A strategy is a function (game, params) => an action:
//   { type: 'chooseBowler', index } | { type: 'bowl', index } | { type: 'bowlBlind' }
//   { type: 'bat', index } | { type: 'batBlind', pile }
//   { type: 'refill', pile } | { type: 'discard', index }   (choices owed after a ball)
// It only gets to look at what that player could see at the table.

import { createRng, shuffle } from '../src/rng.js';

function pick(n, rng) {
  return Math.floor(rng() * n);
}

// ------------------------------------------------------------- random ----

export function randomBowler(game, { blindChance = 0.2 } = {}) {
  if (game.phase === 'chooseBowler') {
    const ok = game.availableBowlers();
    return { type: 'chooseBowler', index: ok[pick(ok.length, game.rng)] };
  }
  const hand = game.current.bowlerHand;
  if (game.canBowlBlind() && (game.rng() < blindChance || !hand.length)) return { type: 'bowlBlind' };
  return { type: 'bowl', index: pick(hand.length, game.rng) };
}

export function randomBatter(game, { blindChance = 0.2 } = {}) {
  if (game.pendingBatting) return randomSettle(game);
  if (game.phase === 'chooseBatter') {
    const ok = game.availableBatters();
    return { type: 'chooseBatter', index: ok[pick(ok.length, game.rng)] };
  }
  const inn = game.current;
  if (game.turnOver) {
    const piles = inn.battingPiles.map((_, i) => i).filter((i) => game.canReveal(i));
    if (piles.length && !game.canPlayRevealed()) return { type: 'reveal', pile: piles[pick(piles.length, game.rng)] };
    return { type: 'playRevealed', index: pick(inn.revealed.length, game.rng) };
  }
  // Look at a face-down card first, if allowed.
  const peekable = inn.batterHand.map((_, i) => i).filter((i) => game.canPeek(i));
  if (peekable.length) return { type: 'peek', index: peekable[pick(peekable.length, game.rng)] };
  const piles = inn.battingPiles ? inn.battingPiles.length : 1;
  const playable = inn.batterHand.map((c, i) => i).filter((i) => game.isFaceUp(inn.batterHand[i]) || game.options.threeChoices);
  const blind = [...Array(piles).keys()].filter((i) => game.canBatBlind(i));
  if (game.options.threeChoices) {
    // One choice per shot type: pick one of them at random.
    const options = [...playable.map((index) => ({ type: 'bat', index })), ...blind.map((pile) => ({ type: 'batBlind', pile }))];
    return options[pick(options.length, game.rng)];
  }
  const p = pick(piles, game.rng);
  if (game.canBatBlind(p) && (game.rng() < blindChance || !playable.length)) return { type: 'batBlind', pile: p };
  if (!playable.length) return { type: 'batBlind', pile: blind[0] };
  return { type: 'bat', index: playable[pick(playable.length, game.rng)] };
}

function randomSettle(game) {
  const pending = game.pendingBatting;
  if (pending.discard) {
    return { type: 'discard', index: pick(game.innings[pending.innings].batterHand.length, game.rng) };
  }
  const choices = game.refillChoices();
  return { type: 'refill', pile: choices[pick(choices.length, game.rng)] };
}

// -------------------------------------------------------------- smart ----
// Written for the Basic game's cards: score out of 10; delivery `result`;
// shot `win` (runs) and `lose` (dot / chance / W); fielding cards for chances.

/** What a result is worth to the batter, in runs; a wicket costs wicketValue. */
function resultValue(result, ctx) {
  if (typeof result === 'number') return result;
  if (result === 'dot') return 0;
  if (result === 'W') return -ctx.wicketValue;
  if (result === 'stumps') return ctx.stumpsOut * -ctx.wicketValue;
  if (result === 'chance') return ctx.catchChance * -ctx.wicketValue + (1 - ctx.catchChance) * ctx.safeRuns;
  return Number(result) || 0;
}

/** Expected value to the batter of `shot` against `delivery` (bowled by ctx.bowler). */
export function shotValue(shot, delivery, ctx) {
  const args = { delivery, shot, options: ctx.options, batter: ctx.batter, bowler: ctx.bowler };
  if (ctx.options.scoring !== 'dice') return resultValue(ctx.contest(args).result, ctx);
  // Dice: average over all 36 rolls (memoised per decision).
  const key = `${delivery.uid ?? delivery.name}|${delivery.score}|${delivery.result}|${shot.uid ?? shot.name}|${ctx.batter?.id}|${ctx.bowler?.id}`;
  const memo = (ctx.memo ||= new Map());
  if (memo.has(key)) return memo.get(key);
  let total = 0;
  for (let a = 1; a <= 6; a++) for (let b = 1; b <= 6; b++) total += resultValue(ctx.contest({ ...args, dice: [a, b] }).result, ctx);
  memo.set(key, total / 36);
  return total / 36;
}

/** What a player can work out: fielding odds, who is batting and bowling, the rules. */
function context(game, wicketValue, inn = game.current) {
  const cards = game.fieldingDeck ? [...game.fieldingDeck.drawPile, ...game.fieldingDeck.discardPile] : [];
  const safe = cards.filter((c) => c.result !== 'caught');
  const stumpsCards = game.stumpsDeck ? [...game.stumpsDeck.drawPile, ...game.stumpsDeck.discardPile] : [];
  return {
    wicketValue,
    options: game.options,
    contest: (args) => game.ruleset.contest(args),
    batter: game.batterAt(inn).player || null,
    bowler: inn.currentBowler != null ? inn.bowlers[inn.currentBowler] : null,
    loseRule: game.options.loseRule || 'worse',
    catchChance: cards.length ? (cards.length - safe.length) / cards.length : 0.5,
    stumpsOut: stumpsCards.length ? stumpsCards.filter((c) => c.result === 'out').length / stumpsCards.length : 0.5,
    safeRuns: safe.length ? safe.reduce((a, c) => a + (c.runs || 0), 0) / safe.length : 0,
  };
}

const allCards = (deck) => [...deck.drawPile, ...deck.discardPile];

/** True when the batter sees only the front of a delivery (line and length) before choosing. */
const frontOnly = (game) => game.options.deliveryFace === 'front';

/** A bowler's whole pack: what the front of one of their cards could be hiding. */
function packOf(game, inn, bowler) {
  return [...allCards(bowler.deck), ...(inn.bowlers[inn.currentBowler] === bowler ? inn.bowlerHand : []), ...(game.pendingDelivery && game.pendingDelivery.bowler === bowler.id ? [game.pendingDelivery] : [])];
}

/** Deliveries with the same front (line and length) as `delivery`, from that bowler's pack. */
function lookalikes(game, inn, bowler, delivery) {
  if (!frontOnly(game) || !bowler || delivery.line == null) return [delivery];
  const same = packOf(game, inn, bowler).filter((d) => d.length === delivery.length && d.line === delivery.line);
  return same.length ? same : [delivery];
}

const mean = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;

/** Every delivery the fielding side could still bowl at this innings. */
function possibleDeliveries(inn) {
  return inn.bowlers.flatMap((b) => [...allCards(b.deck), ...(b.index === inn.currentBowler ? inn.bowlerHand : [])]);
}

/** Average value of an unseen card from a batting pile against a delivery. */
function pileAverage(pile, delivery, ctx) {
  const cards = allCards(pile.deck);
  return cards.reduce((sum, c) => sum + shotValue(c, delivery, ctx), 0) / cards.length;
}

/** Average value of a shot card against every delivery that could come. */
function averageValue(shot, deliveries, ctx) {
  return deliveries.reduce((a, d) => a + shotValue(shot, d, ctx), 0) / deliveries.length;
}

/**
 * Smart batter: needs to see the delivery (bowlerCardVisible). Plays the hand
 * card or unseen pile draw with the best expected value, where a wicket costs
 * `wicketValue` runs and a chance is valued from the fielding pack's odds.
 * After the ball it draws from the pile whose cards do best on average against
 * the deliveries still to come, and throws away its weakest card.
 */
export function smartBatter(game, { wicketValue = 6, blindChance = 0.2 } = {}) {
  const ctx = context(game, wicketValue);
  if (game.pendingBatting) return smartSettle(game, ctx);
  if (game.phase === 'chooseBatter') return smartChooseBatter(game);
  const delivery = game.options.bowlerCardVisible ? game.pendingDelivery : null;
  if (!delivery || delivery.score == null) return randomBatter(game, { blindChance });
  const inn = game.current;
  // What the batter can tell about the delivery: the card itself, or (front only)
  // every card in the bowler's pack with the same line and length.
  const seen = lookalikes(game, inn, game.currentBowler, delivery);
  const val = (c) => mean(seen.map((d) => shotValue(c, d, ctx)));
  const pileVal = (p) => mean(seen.map((d) => pileAverage(p, d, ctx)));
  if (game.turnOver) {
    // Turn over the pile that does best against this delivery, then play the best card showing.
    const piles = inn.battingPiles.map((_, i) => i).filter((i) => game.canReveal(i));
    if (piles.length && !game.canPlayRevealed()) {
      const pile = piles.reduce((a, b) => (pileVal(inn.battingPiles[b]) > pileVal(inn.battingPiles[a]) ? b : a));
      return { type: 'reveal', pile };
    }
    let best = 0;
    inn.revealed.forEach((c, i) => {
      if (val(c) > val(inn.revealed[best])) best = i;
    });
    return { type: 'playRevealed', index: best };
  }

  let best = null;
  const consider = (value, action) => {
    if (!best || value > best.value) best = { value, action };
  };
  // Look at the face-down card whose type does best against this delivery.
  const peekable = inn.batterHand.map((_, i) => i).filter((i) => game.canPeek(i));
  if (peekable.length) {
    const typeValue = (i) => pileVal(inn.battingPiles.find((p) => p.id === inn.batterHand[i].pile));
    const index = peekable.reduce((a, b) => (typeValue(b) > typeValue(a) ? b : a));
    return { type: 'peek', index };
  }
  // Swap: throw away one card and draw from a pile, if that beats the best card held
  // (the batter sees the new card before playing, so it's worth the better of the two).
  if (inn.batterHand.length && game.canSwap(0)) {
    const vals = inn.batterHand.map((c) => (game.isFaceUp(c) ? val(c) : -Infinity));
    const bestNow = Math.max(...vals);
    let swap = null;
    inn.batterHand.forEach((c, i) => {
      const others = Math.max(-Infinity, ...vals.filter((_, j) => j !== i));
      for (const pi of game.swapPiles(i)) {
        const cards = allCards(inn.battingPiles[pi].deck);
        const ev = cards.reduce((a, x) => a + Math.max(others, val(x)), 0) / cards.length;
        if (ev > bestNow + 0.05 && (!swap || ev > swap.ev)) swap = { ev, index: i, pile: pi };
      }
    });
    if (swap) return { type: 'swap', index: swap.index, pile: swap.pile };
  }
  inn.batterHand.forEach((shot, index) => {
    if (game.isFaceUp(shot)) consider(val(shot), { type: 'bat', index });
    // Three choices: a face-down card is that type's choice, worth the pile's average.
    else if (game.options.threeChoices) {
      consider(pileVal(inn.battingPiles.find((p) => p.id === shot.pile)), { type: 'bat', index });
    }
  });
  if ((game.options.allowBlindDraw || game.options.threeChoices) && inn.battingPiles) {
    inn.battingPiles.forEach((p, pile) => {
      if (!game.canBatBlind(pile)) return;
      consider(pileVal(p), { type: 'batBlind', pile });
    });
  }
  return best.action;
}

/** Sends in the player with the most batting cards (ties: the earlier-dealt player). */
function smartChooseBatter(game) {
  const inn = game.current;
  const cards = (i) => game.ruleset.battingSlots(inn.squad[i], game.options).length;
  const index = game.availableBatters().reduce((a, b) => (cards(b) > cards(a) ? b : a));
  return { type: 'chooseBatter', index };
}

function smartSettle(game, ctx) {
  const pending = game.pendingBatting;
  const inn = game.innings[pending.innings];
  const deliveries = possibleDeliveries(inn);
  if (pending.discard) {
    let worst = 0;
    inn.batterHand.forEach((c, i) => {
      if (averageValue(c, deliveries, ctx) < averageValue(inn.batterHand[worst], deliveries, ctx)) worst = i;
    });
    return { type: 'discard', index: worst };
  }
  // Draw the card that most improves the hand: for a spread of deliveries the
  // batter might face, how much better is the best answer with this card added?
  const ds = spread(deliveries, 60);
  const handBest = ds.map((d) => Math.max(-Infinity, ...inn.batterHand.map((c) => shotValue(c, d, ctx))));
  let best = null;
  for (const i of game.refillChoices()) {
    const cards = spread(allCards(inn.battingPiles[i].deck), 15);
    let total = 0;
    for (const c of cards) ds.forEach((d, k) => (total += Math.max(handBest[k], shotValue(c, d, ctx))));
    const v = total / (cards.length * ds.length);
    if (!best || v > best.v) best = { v, pile: i };
  }
  return { type: 'refill', pile: best.pile };
}

/** Up to n items spread evenly through a list (a cheap, repeatable sample). */
function spread(list, n) {
  if (list.length <= n) return list;
  return Array.from({ length: n }, (_, i) => list[Math.floor((i * list.length) / n)]);
}

// ------------------------------------------------------- smart bowler ----
// Sees what a bowler at the table sees: its own hand and pile, the type
// (colour) of each card in the batter's hand and which are face up, and what
// each batting pile contains. It assumes the batter plays like smartBatter.

const valueMemo = new Map();

/** The batting cards a pile can produce (its whole composition). */
function pileCards(inn, pileId) {
  const p = inn.battingPiles.find((x) => x.id === pileId);
  return [...allCards(p.deck), ...inn.batterHand.filter((c) => c.pile === pileId)];
}

/**
 * Expected value to a smart batter of `delivery`, given the batter's hand
 * types, how many are face up, and whether unseen draws are allowed.
 * Monte Carlo over the unknown card faces; memoised.
 */
function batterReply(game, inn, delivery, ctx, state) {
  const three = !!game.options.threeChoices;
  const turnOver = game.options.battingStyle === 'turnOver';
  const slots = turnOver ? game.revealSlots(inn) : null;
  // The batter chooses from what they can see: the card, or (front only) every
  // card in the bowler's pack with the same line and length. The result is
  // scored against the real card.
  const seen = lookalikes(game, inn, ctx.bowler, delivery);
  const key = [game.ruleset.id, turnOver ? `t:${slots.map((x) => x || '_').join(',')}` : '', ctx.batter?.id, ctx.bowler?.id, delivery.name, delivery.length, delivery.line, delivery.score, delivery.result, seen.map((d) => `${d.score}${d.result}`).sort().join(''), state.up.join('+'), state.down.join('+'), ctx.loseRule, game.options.allowBlindDraw, three, ctx.wicketValue].join('|');
  if (valueMemo.has(key)) return valueMemo.get(key);
  const piles = inn.battingPiles.map((p) => ({ id: p.id, cards: pileCards(inn, p.id) }));
  const est = (c) => (seen.length === 1 ? shotValue(c, delivery, ctx) : mean(seen.map((d) => shotValue(c, d, ctx))));
  const tru = (c) => shotValue(c, delivery, ctx);
  const avgEst = Object.fromEntries(piles.map((p) => [p.id, mean(p.cards.map(est))]));
  const avgTrue = Object.fromEntries(piles.map((p) => [p.id, mean(p.cards.map(tru))]));
  // The batter looks at the face-down card whose type looks best against this delivery.
  const peekType = !turnOver && state.down.length ? state.down.reduce((a, b) => (avgEst[b] > avgEst[a] ? b : a)) : null;
  let known = peekType ? [...state.up, peekType] : state.up;
  if (turnOver) {
    // No hand: the batter's fixed slots, plus the piles that look best for the free ones.
    const fixed = slots.filter(Boolean);
    const order = piles.map((p) => p.id).sort((a, b) => avgEst[b] - avgEst[a]);
    const picks = Array.from({ length: slots.length - fixed.length }, (_, i) => order[i % order.length]);
    known = [...fixed, ...picks];
  }
  // Unseen options: with three choices, one per shot type whose card isn't known
  // (face down, or not held); otherwise any pile when unseen draws are allowed.
  let blind = [];
  if (turnOver) blind = [];
  else if (three) blind = piles.filter((p) => !known.includes(p.id)).map((p) => p.id);
  else if (game.options.allowBlindDraw) blind = piles.map((p) => p.id);
  const samples = known.length ? 300 : 1;
  const rng = createRng(key);
  let total = 0;
  for (let s = 0; s < samples; s++) {
    let best = null;
    const offer = (e, t) => {
      if (!best || e > best.e) best = { e, t };
    };
    for (const id of blind) offer(avgEst[id], avgTrue[id]);
    for (const type of known) {
      const cards = piles.find((p) => p.id === type).cards;
      const c = cards[Math.floor(rng() * cards.length)];
      offer(est(c), tru(c));
    }
    total += best ? best.t : 0;
  }
  const v = total / samples;
  valueMemo.set(key, v);
  return v;
}

/** What the bowler can see of the batter's hand: types face up and face down. */
function batterState(game, inn) {
  const up = [];
  const down = [];
  for (const c of inn.batterHand) {
    if (!game.options.eyeIn || inn.faceUp.has(c.uid)) up.push(c.pile);
    else down.push(c.pile);
  }
  return { up: up.sort(), down: down.sort() };
}

/** Expected batter value per ball from an over by this bowler (greedy play, sampled hands). */
function overValue(game, inn, bowler, ctx, state) {
  const pile = [...bowler.deck.drawPile];
  const h = Math.min(game.bowlerHandSizeOf(bowler) || pile.length, pile.length);
  const ctxB = { ...ctx, bowler };
  const ev = (d) => batterReply(game, inn, d, ctxB, state);
  let total = 0;
  const samples = 12;
  const rng = createRng(`${bowler.id}|${pile.length}|${state.up}|${state.down}`);
  for (let s = 0; s < samples; s++) {
    const deck = shuffle([...pile], rng);
    const hand = deck.splice(0, h);
    for (let ball = 0; ball < 6 && (hand.length || deck.length); ball++) {
      const blind = deck.length ? deck.reduce((a, d) => a + ev(d), 0) / deck.length : Infinity;
      let bi = -1;
      hand.forEach((d, i) => {
        if (ev(d) < (bi < 0 ? blind : ev(hand[bi]))) bi = i;
      });
      if (bi >= 0) total += ev(hand.splice(bi, 1)[0]);
      else total += ev(deck.pop());
    }
  }
  return total / samples / 6;
}

/**
 * Smart bowler: picks each delivery to give a smart batter the least expected
 * value (comparing each hand card with the average unseen card from the pile),
 * and picks each over's bowler where they gain most over a "set" batter.
 */
export function smartBowler(game, { wicketValue = 6, blindChance = 0.2 } = {}) {
  const inn = game.current;
  if (!inn.battingPiles || !inn.bowlers) return randomBowler(game, { blindChance });
  const ctx = context(game, wicketValue);
  const state = batterState(game, inn);

  if (game.phase === 'chooseBowler') {
    const set = { up: [...state.up, ...state.down].sort(), down: [] };
    let best = null;
    for (const i of game.availableBowlers()) {
      const b = inn.bowlers[i];
      const gain = overValue(game, inn, b, ctx, state) - 0.5 * overValue(game, inn, b, ctx, set);
      if (!best || gain < best.gain) best = { gain, index: i };
    }
    return { type: 'chooseBowler', index: best.index };
  }

  const bowler = game.currentBowler;
  const ev = (d) => batterReply(game, inn, d, ctx, state);
  let best = null;
  inn.bowlerHand.forEach((d, index) => {
    const v = ev(d);
    if (!best || v < best.v) best = { v, action: { type: 'bowl', index } };
  });
  if (game.canBowlBlind()) {
    const pile = bowler.deck.drawPile.length ? bowler.deck.drawPile : bowler.deck.discardPile;
    const v = pile.reduce((a, d) => a + ev(d), 0) / pile.length;
    if (!best || v < best.v) best = { v, action: { type: 'bowlBlind' } };
  }
  return best.action;
}

export const BOWLERS = { random: randomBowler, smart: smartBowler };
export const BATTERS = { random: randomBatter, smart: smartBatter };

/** Applies an action returned by a strategy. */
export function apply(game, action) {
  switch (action.type) {
    case 'chooseBowler':
      return game.chooseBowler(action.index);
    case 'bowl':
      return game.bowl(action.index);
    case 'bowlBlind':
      return game.bowlBlind();
    case 'bat':
      return game.bat(action.index);
    case 'batBlind':
      return game.batBlind(action.pile);
    case 'peek':
      return game.peek(action.index);
    case 'chooseBatter':
      return game.chooseBatter(action.index);
    case 'reveal':
      return game.reveal(action.pile);
    case 'swap':
      return game.swapCard(action.index, action.pile);
    case 'playRevealed':
      return game.playRevealed(action.index);
    case 'refill':
      return game.refillBatter(action.pile);
    case 'discard':
      return game.discardBatter(action.index);
    default:
      throw new Error(`Unknown action ${action.type}`);
  }
}

/** Plays a whole game with the given strategies. */
export function playGame(game, { bowler = randomBowler, batter = randomBatter, params = {} } = {}) {
  let guard = 0;
  while (game.phase !== 'gameOver') {
    if (++guard > 5000) throw new Error('Game did not finish');
    if (game.pendingBatting) apply(game, batter(game, params));
    else if (game.phase === 'inningsOver') game.nextInnings();
    else if (game.phase === 'chooseBowler' || game.phase === 'bowl') apply(game, bowler(game, params));
    else if (game.phase === 'bat' || game.phase === 'chooseBatter') apply(game, batter(game, params));
  }
  return game;
}
