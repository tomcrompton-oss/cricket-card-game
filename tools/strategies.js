// Computer players for the simulator (and, later, maybe a computer opponent).
//
// A strategy is a function (game, params) => an action:
//   { type: 'chooseBowler', index } | { type: 'bowl', index } | { type: 'bowlBlind' }
//   { type: 'bat', index } | { type: 'batBlind', pile }
//   { type: 'refill', pile } | { type: 'discard', index }   (choices owed after a ball)
// It only gets to look at what that player could see at the table.

import { losingResult } from '../src/rulesets/basic.js';

function pick(n, rng) {
  return Math.floor(rng() * n);
}

// ------------------------------------------------------------- random ----

export function randomBowler(game, { blindChance = 0.2 } = {}) {
  if (game.phase === 'chooseBowler') {
    const ok = game.availableBowlers();
    return { type: 'chooseBowler', index: ok[pick(ok.length, game.rng)] };
  }
  if (game.canBowlBlind() && game.rng() < blindChance) return { type: 'bowlBlind' };
  return { type: 'bowl', index: pick(game.current.bowlerHand.length, game.rng) };
}

export function randomBatter(game, { blindChance = 0.2 } = {}) {
  if (game.pendingBatting) return randomSettle(game);
  const inn = game.current;
  const piles = inn.battingPiles ? inn.battingPiles.length : 1;
  const p = pick(piles, game.rng);
  if (game.canBatBlind(p) && game.rng() < blindChance) return { type: 'batBlind', pile: p };
  return { type: 'bat', index: pick(inn.batterHand.length, game.rng) };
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
  if (result === 'chance') return ctx.catchChance * -ctx.wicketValue + (1 - ctx.catchChance) * ctx.safeRuns;
  return Number(result) || 0;
}

/** Expected value to the batter of `shot` against `delivery`. */
export function shotValue(shot, delivery, ctx) {
  if (shot.score > delivery.score) return resultValue(shot.win, ctx);
  return resultValue(losingResult(delivery, shot, ctx.loseRule), ctx);
}

/** Fielding odds the batter can work out from the fielding pack. */
function context(game, wicketValue) {
  const cards = game.fieldingDeck ? [...game.fieldingDeck.drawPile, ...game.fieldingDeck.discardPile] : [];
  const safe = cards.filter((c) => c.result !== 'caught');
  return {
    wicketValue,
    loseRule: game.options.loseRule || 'worse',
    catchChance: cards.length ? (cards.length - safe.length) / cards.length : 0.5,
    safeRuns: safe.length ? safe.reduce((a, c) => a + (c.runs || 0), 0) / safe.length : 0,
  };
}

const allCards = (deck) => [...deck.drawPile, ...deck.discardPile];

/** Every delivery the fielding side could still bowl at this innings. */
function possibleDeliveries(inn) {
  return inn.bowlers.flatMap((b) => [...allCards(b.deck), ...(b.index === inn.currentBowler ? inn.bowlerHand : [])]);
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
  const delivery = game.options.bowlerCardVisible ? game.pendingDelivery : null;
  if (!delivery || delivery.score == null) return randomBatter(game, { blindChance });
  const inn = game.current;

  let best = null;
  const consider = (value, action) => {
    if (!best || value > best.value) best = { value, action };
  };
  inn.batterHand.forEach((shot, index) => consider(shotValue(shot, delivery, ctx), { type: 'bat', index }));
  if (game.options.allowBlindDraw && inn.battingPiles) {
    inn.battingPiles.forEach((p, pile) => {
      if (!game.canBatBlind(pile)) return;
      const cards = allCards(p.deck);
      const avg = cards.reduce((sum, c) => sum + shotValue(c, delivery, ctx), 0) / cards.length;
      consider(avg, { type: 'batBlind', pile });
    });
  }
  return best.action;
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
  let best = null;
  for (const i of game.refillChoices()) {
    const cards = allCards(inn.battingPiles[i].deck);
    const v = cards.reduce((a, c) => a + averageValue(c, deliveries, ctx), 0) / cards.length;
    if (!best || v > best.v) best = { v, pile: i };
  }
  return { type: 'refill', pile: best.pile };
}

export const BOWLERS = { random: randomBowler };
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
    else if (game.phase === 'bat') apply(game, batter(game, params));
  }
  return game;
}
