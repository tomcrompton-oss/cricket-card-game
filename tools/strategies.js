// Computer players for the simulator (and, later, maybe a computer opponent).
//
// A strategy is a function (game, params) => an action:
//   { type: 'chooseBowler', index } | { type: 'bowl', index } | { type: 'bowlBlind' }
//   { type: 'bat', index } | { type: 'batBlind', pile }
// It only gets to look at what that player could see at the table.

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
  const inn = game.current;
  const piles = inn.battingPiles ? inn.battingPiles.length : 1;
  const p = pick(piles, game.rng);
  if (game.canBatBlind(p) && game.rng() < blindChance) return { type: 'batBlind', pile: p };
  return { type: 'bat', index: pick(inn.batterHand.length, game.rng) };
}

// -------------------------------------------------------------- smart ----

/**
 * Value of playing `shot` against a delivery the batter can see (Basic game rules):
 * the shot's runs if it scores higher, otherwise 0 for a dot ball or
 * -wicketValue if the delivery is a wicket card.
 */
function shotValue(shot, delivery, wicketValue) {
  if (shot.score > delivery.score) return shot.runs;
  return delivery.result === 'W' ? -wicketValue : 0;
}

/**
 * Smart batter: needs to see the delivery (bowlerCardVisible). Picks the hand
 * card or unseen pile draw with the best expected value, where losing a
 * wicket costs `wicketValue` runs. An unseen draw is valued as the average
 * over every card in that pile (the batter knows what each pile contains).
 * Falls back to random play if the delivery is face down.
 */
export function smartBatter(game, { wicketValue = 6, blindChance = 0.2 } = {}) {
  const delivery = game.options.bowlerCardVisible ? game.pendingDelivery : null;
  if (!delivery || delivery.score == null) return randomBatter(game, { blindChance });
  const inn = game.current;

  let best = null;
  const consider = (value, action) => {
    if (!best || value > best.value) best = { value, action };
  };
  inn.batterHand.forEach((shot, index) => consider(shotValue(shot, delivery, wicketValue), { type: 'bat', index }));
  if (game.options.allowBlindDraw && inn.battingPiles) {
    inn.battingPiles.forEach((p, pile) => {
      if (!game.canBatBlind(pile)) return;
      const cards = [...p.deck.drawPile, ...p.deck.discardPile];
      const avg = cards.reduce((sum, c) => sum + shotValue(c, delivery, wicketValue), 0) / cards.length;
      consider(avg, { type: 'batBlind', pile });
    });
  }
  return best.action;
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
      return game.bat(action.index, { refillPile: action.refillPile ?? pick(game.current.battingPiles?.length || 1, game.rng) });
    case 'batBlind':
      return game.batBlind(action.pile);
    default:
      throw new Error(`Unknown action ${action.type}`);
  }
}

/** Plays a whole game with the given strategies. */
export function playGame(game, { bowler = randomBowler, batter = randomBatter, params = {} } = {}) {
  let guard = 0;
  while (game.phase !== 'gameOver') {
    if (++guard > 5000) throw new Error('Game did not finish');
    if (game.phase === 'inningsOver') game.nextInnings();
    else if (game.phase === 'chooseBowler' || game.phase === 'bowl') apply(game, bowler(game, params));
    else if (game.phase === 'bat') apply(game, batter(game, params));
  }
  return game;
}
