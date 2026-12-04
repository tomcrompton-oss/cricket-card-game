import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Game, resolveOptions, COMMON_OPTIONS, canCompleteOvers } from '../src/engine.js';
import basic from '../src/rulesets/basic.js';
import { BOWLERS, BATTING_PILES, FIELDING } from '../src/rulesets/basic-cards.js';
import { RULESETS } from '../src/rulesets/index.js';
import squads, { battingMod, bowlingMod, playersDeck } from '../src/rulesets/squads.js';
import { TRAITS } from '../src/rulesets/squads-cards.js';
import fourShots, { shotMod, typeMod, inZone, stumpsResult, onStumps } from '../src/rulesets/four-shots.js';
import { BOWLERS as FS_BOWLERS, BATTING_PILES as FS_PILES, parseMods, parseZones } from '../src/rulesets/four-shots-cards.js';

// Most Basic-game and Squads tests below cover batting hands; the turn-over
// batting style (the current default) has its own tests further down.
basic.defaults.battingStyle = 'hand';
squads.defaults.battingStyle = 'hand';

// A ruleset whose outcome is fully controlled by the test.
function stubRuleset(outcomes) {
  let i = 0;
  return {
    id: 'stub',
    name: 'Stub',
    buildBowlingDeck: () => Array.from({ length: 6 }, (_, n) => ({ kind: 'delivery', name: `B${n}` })),
    buildBattingDeck: () => Array.from({ length: 6 }, (_, n) => ({ kind: 'shot', name: `S${n}` })),
    resolve: () => (typeof outcomes === 'function' ? outcomes(i++) : outcomes),
  };
}

function playBall(game) {
  game.bowl(0);
  return game.bat(0);
}

/** Plays with random choices (including unseen draws) until the given phase set is reached. */
function playRandom(game, { until = ['gameOver'], blindChance = 0.2 } = {}) {
  const order = [];
  const pick = (n) => Math.floor(game.rng() * n);
  let guard = 0;
  while (!until.includes(game.phase)) {
    assert.ok(++guard < 2000, 'game did not finish');
    const inn = game.current;
    if (game.pendingBatting) {
      const p = game.pendingBatting;
      if (p.discard) game.discardBatter(pick(game.innings[p.innings].batterHand.length));
      else game.refillBatter(game.refillChoices()[pick(game.refillChoices().length)]);
      continue;
    }
    if (game.phase === 'chooseBatter') {
      const ok = game.availableBatters();
      game.chooseBatter(ok[pick(ok.length)]);
    } else if (game.phase === 'chooseBowler') {
      const ok = game.availableBowlers();
      const b = ok[pick(ok.length)];
      order.push(b);
      game.chooseBowler(b);
    } else if (game.phase === 'bowl') {
      if (game.canBowlBlind() && (game.rng() < blindChance || !inn.bowlerHand.length)) game.bowlBlind();
      else game.bowl(pick(inn.bowlerHand.length));
    } else if (game.phase === 'bat' && game.turnOver) {
      const can = inn.battingPiles.map((_, i) => i).filter((i) => game.canReveal(i));
      if (can.length && !game.canPlayRevealed()) game.reveal(can[pick(can.length)]);
      else game.playRevealed(pick(inn.revealed.length));
    } else if (game.phase === 'bat') {
      const piles = inn.battingPiles ? inn.battingPiles.length : 1;
      const p = pick(piles);
      const down = inn.batterHand.map((_, i) => i).filter((i) => game.canPeek(i));
      if (down.length && game.rng() < 0.7) game.peek(down[pick(down.length)]);
      const playable = inn.batterHand.map((_, i) => i).filter((i) => game.isFaceUp(inn.batterHand[i]) || game.options.threeChoices);
      if (game.canBatBlind(p) && (game.rng() < blindChance || !playable.length)) game.batBlind(p);
      else if (!playable.length) game.batBlind(inn.battingPiles.findIndex((_, i) => game.canBatBlind(i)));
      else game.bat(playable[pick(playable.length)], { refillPile: pick(piles) });
    } else if (game.phase === 'inningsOver') {
      game.nextInnings();
    }
  }
  return order;
}

// ------------------------------------------------------------ engine ----

test('innings ends when overs are used up', () => {
  const game = new Game({ ruleset: stubRuleset({ runs: 1 }), options: { overs: 2, handSize: 3 } });
  for (let i = 0; i < 12; i++) playBall(game);
  assert.equal(game.phase, 'inningsOver');
  assert.equal(game.current.runs, 12);
  assert.equal(game.current.balls, 12);
});

test('innings ends when all wickets fall', () => {
  const game = new Game({ ruleset: stubRuleset({ wicket: true }), options: { wickets: 3 } });
  for (let i = 0; i < 3; i++) playBall(game);
  assert.equal(game.phase, 'inningsOver');
  assert.equal(game.current.wickets, 3);
});

test('equal scores are a tie', () => {
  const game = new Game({ ruleset: stubRuleset({ runs: 4 }), options: { overs: 1, wickets: 5 }, players: ['A', 'B'] });
  for (let i = 0; i < 6; i++) playBall(game);
  game.nextInnings();
  assert.equal(game.batterName, 'B');
  for (let i = 0; i < 6; i++) playBall(game);
  assert.equal(game.phase, 'gameOver');
  assert.equal(game.result.text, 'Match tied');
});

test('chasing win by wickets and defending win by runs', () => {
  const chase = new Game({
    ruleset: stubRuleset((n) => (n < 6 ? { runs: 1 } : { runs: 4 })),
    options: { overs: 1, wickets: 5 },
    players: ['A', 'B'],
  });
  for (let i = 0; i < 6; i++) playBall(chase);
  chase.nextInnings();
  playBall(chase);
  playBall(chase);
  assert.equal(chase.phase, 'gameOver');
  assert.equal(chase.result.text, 'B won by 5 wickets');

  const defend = new Game({
    ruleset: stubRuleset((n) => (n < 6 ? { runs: 2 } : { runs: 0 })),
    options: { overs: 1 },
    players: ['A', 'B'],
  });
  for (let i = 0; i < 6; i++) playBall(defend);
  defend.nextInnings();
  for (let i = 0; i < 6; i++) playBall(defend);
  assert.equal(defend.result.text, 'A won by 12 runs');
});

test('extras add runs without using up a ball', () => {
  const game = new Game({ ruleset: stubRuleset({ runs: 1, extra: 'wide' }), options: { overs: 1 } });
  for (let i = 0; i < 10; i++) playBall(game);
  assert.equal(game.phase, 'bowl');
  assert.equal(game.current.balls, 0);
  assert.equal(game.current.runs, 10);
  assert.equal(game.current.extras, 10);
});

test('ball numbering follows cricket convention', () => {
  const game = new Game({ ruleset: stubRuleset({ runs: 0 }), options: { overs: 2 } });
  const labels = [];
  for (let i = 0; i < 7; i++) labels.push(playBall(game).over);
  assert.deepEqual(labels, ['0.1', '0.2', '0.3', '0.4', '0.5', '0.6', '1.1']);
});

test('hands stay full as decks recycle', () => {
  const game = new Game({ ruleset: stubRuleset({ runs: 0 }), options: { overs: 5, handSize: 4 } });
  for (let i = 0; i < 25; i++) playBall(game);
  assert.equal(game.current.bowlerHand.length, 4);
  assert.equal(game.current.batterHand.length, 4);
});

test('playing a card unseen leaves the hand unchanged', () => {
  const game = new Game({ ruleset: stubRuleset({ runs: 0 }), options: { handSize: 3 } });
  const bowlerHand = game.current.bowlerHand.map((c) => c.uid);
  const batterHand = game.current.batterHand.map((c) => c.uid);
  game.bowlBlind();
  const ball = game.batBlind();
  assert.ok(ball.deliveryBlind && ball.shotBlind);
  assert.deepEqual(game.current.bowlerHand.map((c) => c.uid), bowlerHand);
  assert.deepEqual(game.current.batterHand.map((c) => c.uid), batterHand);
});

test('with unseen draws off, a bowler with an empty hand still bowls from the pile', () => {
  const game = new Game({ ruleset: basic, seed: 8, options: { allowBlindDraw: false } });
  const inn = game.current;
  game.chooseBowler(inn.bowlers.find((b) => b.handSize === 1).index);
  assert.equal(game.canBowlBlind(), false);
  game.bowl(0);
  game.peek(0);
  game.bat(0);
  if (game.pendingBatting) game.refillBatter(game.refillChoices()[0]);
  if (game.phase === 'bowl') assert.equal(game.canBowlBlind(), true);
});

test('unseen draws can be switched off', () => {
  const game = new Game({ ruleset: stubRuleset({ runs: 0 }), options: { allowBlindDraw: false } });
  assert.equal(game.canBowlBlind(), false);
  assert.throws(() => game.bowlBlind());
});

test('playing out of turn throws', () => {
  const game = new Game({ ruleset: stubRuleset({ runs: 0 }) });
  assert.throws(() => game.bat(0));
  game.bowl(0);
  assert.throws(() => game.bowl(0));
});

test('options are typed and clamped', () => {
  const opts = resolveOptions(COMMON_OPTIONS, { overs: '99', wickets: 'abc', bowlerCardVisible: 'true' });
  assert.equal(opts.overs, 50);
  assert.equal(opts.wickets, 5);
  assert.equal(opts.bowlerCardVisible, true);
  assert.equal(opts.passScreens, true);
});

test('over planning avoids dead ends', () => {
  assert.equal(canCompleteOvers([2, 0, 0, 0, 0], null, 2), false); // same bowler twice in a row
  assert.equal(canCompleteOvers([2, 1, 0, 0, 0], null, 3), true); // A B A
  assert.equal(canCompleteOvers([2, 1, 0, 0, 0], 0, 3), false);
});

// -------------------------------------------------------- basic game ----

/** Plays one ball of the Basic game with fixed cards, bypassing the hands. */
function rigBall(game, delivery, shot) {
  if (game.phase === 'chooseBowler') game.chooseBowler(game.availableBowlers()[0]);
  if (game.current.bowlerHand.length) game.bowl(0);
  else game.bowlBlind();
  game.pendingDelivery = { kind: 'delivery', ...delivery };
  const inn = game.current;
  inn.batterHand[0] = { ...inn.batterHand[0], ...shot };
  if (!game.isFaceUp(inn.batterHand[0])) game.peek(0);
  return game.bat(0);
}

test('basic: card data follows the rules (sizes, scores 1-5, results)', () => {
  assert.equal(BOWLERS.length, 5);
  for (const b of BOWLERS) {
    assert.equal(b.cards.length, 12, `${b.name} has ${b.cards.length} cards`);
    for (const [name, score, result] of b.cards) {
      assert.ok(Number.isInteger(score) && score >= 1 && score <= 5, `${b.name} ${name} score ${score} must be 1-5`);
      assert.ok(['dot', 'chance', 'W'].includes(result), `${b.name} ${name} result ${result}`);
    }
    const count = (r) => b.cards.filter((c) => c[2] === r).length;
    assert.deepEqual([count('W'), count('chance'), count('dot')], [4, 4, 4], `${b.name}: a third each of W, chance, dot`);
  }
  const allowedRuns = { defensive: [0, 1], controlled: [1, 2, 3, 4], attacking: [4, 6] };
  for (const p of BATTING_PILES) {
    for (const [name, score, win, lose] of p.cards) {
      assert.ok(Number.isInteger(score) && score >= 1 && score <= 5, `${p.name} ${name} score ${score} must be 1-5`);
      assert.ok(allowedRuns[p.id].includes(win), `${p.name} ${name} win ${win}`);
      assert.ok(['dot', 'chance', 'W'].includes(lose), `${p.name} ${name} lose ${lose}`);
    }
  }
  for (const [name, result] of FIELDING) assert.ok(['caught', 'dropped', 'safe'].includes(result), name);
});

test('basic: shot wins scores its runs; delivery wins uses the more serious result', () => {
  const game = new Game({ ruleset: basic, seed: 1 });
  let b = rigBall(game, { name: 'Yorker', score: 4, result: 'W' }, { name: 'Drive', score: 5, win: 4, lose: 'chance' });
  assert.deepEqual([b.outcome.runs, b.outcome.winner], [4, 'batter']);
  b = rigBall(game, { name: 'Yorker', score: 8, result: 'W' }, { name: 'Block', score: 5, win: 0, lose: 'dot' });
  assert.deepEqual([b.outcome.wicket, b.outcome.winner], [true, 'bowler']);
  b = rigBall(game, { name: 'Length', score: 8, result: 'dot' }, { name: 'Ramp', score: 1, win: 6, lose: 'W' });
  assert.equal(b.outcome.wicket, true); // the shot's lose result is worse than the dot
});

test('basic: a draw gives the better result; a loss the worse; the batting card goes upside down for its loss result', () => {
  const game = new Game({ ruleset: basic, seed: 1 });
  const c = (d, s) => basic.contest({ delivery: d, shot: s, options: game.options });
  const wicketBall = { score: 3, result: 'W' };
  const dotBall = { score: 3, result: 'dot' };
  const riskyShot = { score: 3, win: 6, lose: 'chance' };
  const safeShot = { score: 3, win: 1, lose: 'dot' };
  // Draws: the better of the two
  assert.deepEqual([c(wicketBall, riskyShot).result, c(wicketBall, riskyShot).card], ['chance', 'shotLoss']);
  assert.deepEqual([c(dotBall, riskyShot).result, c(dotBall, riskyShot).card], ['dot', 'delivery']);
  assert.deepEqual([c(dotBall, safeShot).result, c(dotBall, safeShot).card], ['dot', 'shotLoss'], 'same result: batting card');
  assert.equal(c(dotBall, riskyShot).winner, null);
  // Losses: the worse of the two
  const lower = { ...riskyShot, score: 2 };
  assert.deepEqual([c(dotBall, lower).result, c(dotBall, lower).card], ['chance', 'shotLoss']);
  assert.deepEqual([c(wicketBall, lower).result, c(wicketBall, lower).card], ['W', 'delivery']);
  // Wins
  const higher = { ...riskyShot, score: 4 };
  assert.deepEqual([c(wicketBall, higher).result, c(wicketBall, higher).card, c(wicketBall, higher).winner], [6, 'shot', 'batter']);
});

test('basic: a chance draws a fielding card; a catch puts the fielding card in the row', () => {
  for (let seed = 0; seed < 30; seed++) {
    const game = new Game({ ruleset: basic, seed });
    const b = rigBall(game, { name: 'Outswinger', score: 8, result: 'chance' }, { name: 'Block', score: 5, win: 0, lose: 'dot' });
    assert.ok(b.fielding, 'a fielding card was drawn');
    assert.equal(b.outcome.winner, 'bowler');
    if (b.fielding.result === 'caught') {
      assert.equal(b.outcome.wicket, true);
      assert.equal(b.outcome.rowCard, 'fielding');
    } else {
      assert.equal(b.outcome.wicket, false);
      assert.equal(b.outcome.rowCard, 'delivery');
      assert.equal(b.outcome.runs, b.fielding.runs);
    }
  }
});

test('basic: the lose rule can be switched to the delivery or the shot alone', () => {
  const d = { name: 'Length', score: 8, result: 'dot' };
  const s = { name: 'Ramp', score: 1, win: 6, lose: 'W' };
  assert.equal(rigBall(new Game({ ruleset: basic, seed: 2, options: { loseRule: 'delivery' } }), d, s).outcome.wicket, false);
  assert.equal(rigBall(new Game({ ruleset: basic, seed: 2, options: { loseRule: 'shot' } }), d, s).outcome.wicket, true);
});

test('basic: batters 1-5 hold one card of each type; all-rounders 2; bowlers 1', () => {
  const game = new Game({ ruleset: basic, seed: 3 });
  const inn = game.innings[0];
  const order = game.battingOrder.map((b) => `${b.number}:${b.role}:${b.handSize}`);
  assert.deepEqual(order.slice(4, 6), ['5:Batter:3', '6:All-rounder:2']);
  assert.deepEqual(order.slice(8, 9), ['9:Bowler:1']);
  assert.deepEqual(inn.batterHand.map((c) => c.pile), ['defensive', 'controlled', 'attacking']);

  // Non-wicket ball for a batter: replacement comes from the same pile automatically.
  rigBall(game, { name: 'Length', score: 8, result: 'dot' }, { name: 'Block', score: 5, win: 0, lose: 'dot' });
  assert.equal(game.pendingBatting, null);
  assert.deepEqual(inn.batterHand.map((c) => c.pile), ['defensive', 'controlled', 'attacking']);
});

test('basic: when an all-rounder comes in, a played card is not replaced; blind play means a discard', () => {
  const game = new Game({ ruleset: basic, seed: 4, options: { format: 'innings', threeChoices: false } });
  const inn = game.innings[0];
  const wicket = () => rigBall(game, { name: 'Yorker', score: 8, result: 'W' }, { name: 'Block', score: 5, win: 0, lose: 'dot' });
  for (let i = 0; i < 4; i++) wicket(); // No. 5 now in
  assert.equal(game.batterAt(inn).number, 5);
  wicket(); // No. 6, an all-rounder, holds 2: the 2 cards left after playing one
  assert.equal(game.batterAt(inn).role, 'All-rounder');
  assert.equal(inn.batterHand.length, 2);
  assert.equal(game.pendingBatting, null);

  // All-rounder plays a card and survives: they choose the pile after the ball.
  rigBall(game, { name: 'Length', score: 8, result: 'dot' }, { name: 'Block', score: 5, win: 0, lose: 'dot' });
  assert.deepEqual(game.pendingBatting, { innings: 0, refill: 1, discard: 0 });
  assert.throws(() => game.bat(0));
  const attacking = inn.battingPiles.findIndex((p) => p.id === 'attacking');
  game.refillBatter(attacking);
  assert.equal(game.pendingBatting, null);
  assert.equal(inn.batterHand.length, 2);
  assert.ok(inn.batterHand.some((c) => c.pile === 'attacking'));

  // Out to a blind shot: hand still 2, the No. 7 all-rounder also holds 2, no change.
  wicket();
  game.refillBatter(0);
  // Through to No. 9 (a bowler, holds 1): must throw one away.
  wicket(); // No. 8
  game.refillBatter(0);
  if (game.phase === 'chooseBowler') game.chooseBowler(game.availableBowlers()[0]);
  game.bowl(0);
  game.pendingDelivery = { kind: 'delivery', name: 'Yorker', score: 10, result: 'W' };
  game.batBlind(0); // out with a blind shot: hand is still 2, the bowler holds 1
  assert.equal(game.batterAt(inn).role, 'Bowler');
  assert.deepEqual(game.pendingBatting, { innings: 0, refill: 0, discard: 1 });
  game.discardBatter(0);
  assert.equal(inn.batterHand.length, 1);
  assert.equal(game.pendingBatting, null);
});

test('basic: 10 overs, 2 per bowler, never consecutive, every delivery bowled once', () => {
  for (let seed = 0; seed < 60; seed++) {
    const game = new Game({ ruleset: basic, seed, options: { format: 'innings' } });
    assert.equal(game.options.overs, 10);
    const order = playRandom(game, { until: ['inningsOver', 'gameOver'] });
    const inn = game.innings[0];
    for (let i = 1; i < order.length; i++) assert.notEqual(order[i], order[i - 1]);
    for (const b of inn.bowlers) assert.ok(b.overs <= 2);
    const bowled = inn.log.map((b) => b.delivery.uid);
    assert.equal(new Set(bowled).size, bowled.length, 'a delivery card was bowled twice');
    if (inn.balls === 60) for (const b of inn.bowlers) assert.equal(b.overs, 2);
  }
});

test('basic: bowlers hold 5, 4, 3, 2 and 1 cards, not replaced during the over', () => {
  const game = new Game({ ruleset: basic, seed: 1, options: { wickets: 10 } });
  const inn = game.current;
  assert.deepEqual(inn.bowlers.map((b) => b.handSize), [5, 4, 3, 2, 1]);
  const pace = inn.bowlers.find((b) => b.id === 'pace');
  game.chooseBowler(pace.index);
  assert.equal(inn.bowlerHand.length, 5);
  assert.equal(pace.deck.drawPile.length, 7);
  const ball = () => {
    if (game.pendingBatting) game.refillBatter(game.refillChoices()[0]);
    if (!game.isFaceUp(inn.batterHand[0])) game.peek(0);
    game.bat(0);
  };
  game.bowl(0);
  ball();
  assert.equal(inn.bowlerHand.length, 4, 'played card not replaced');
  for (let i = 0; i < 4; i++) {
    game.bowl(0);
    ball();
  }
  assert.equal(inn.bowlerHand.length, 0);
  assert.equal(game.canBowlBlind(), true, 'last ball comes from the pile, unseen');
  game.bowlBlind();
  ball();
  assert.equal(pace.overs, 1);
  assert.equal(pace.deck.drawPile.length, 6, 'second over has the 6 cards left');
});

test('basic: getting your eye in', () => {
  const game = new Game({ ruleset: basic, seed: 6, options: { wickets: 10, threeChoices: false } });
  const inn = game.current;
  assert.equal(inn.eyeIn, 0);
  assert.ok(inn.batterHand.every((c) => !game.isFaceUp(c)), 'new batter: all cards face down');
  game.chooseBowler(game.availableBowlers()[0]);
  game.bowl(0);
  game.pendingDelivery = { kind: 'delivery', name: 'Long Hop', score: 2, result: 'dot' };
  assert.throws(() => game.bat(0), /face down/);
  game.peek(2);
  assert.throws(() => game.peek(1), 'only one look per ball');
  const looked = inn.batterHand[2];
  looked.score = 9; // make sure it wins
  game.bat(2); // play the card looked at, and win
  assert.equal(inn.eyeIn, 1);
  assert.equal(inn.faceUp.size, 1, 'one card face up after a win');

  // Lose a ball after looking at a card: it goes back face down.
  game.bowl(0);
  game.pendingDelivery = { kind: 'delivery', name: 'Yorker', score: 10, result: 'dot' };
  const down = inn.batterHand.findIndex((c) => !game.isFaceUp(c));
  game.peek(down);
  const lookedUid = inn.batterHand[down].uid;
  game.batBlind(0); // play an unseen card instead, and lose (10 beats any shot)
  assert.equal(inn.eyeIn, 1);
  assert.ok(!inn.faceUp.has(lookedUid), 'looked-at card goes back face down');

  // A wicket: the new batter starts with everything face down again.
  game.bowl(0);
  game.pendingDelivery = { kind: 'delivery', name: 'Yorker', score: 10, result: 'W' };
  game.batBlind(0);
  assert.equal(inn.wickets, 1);
  assert.equal(inn.eyeIn, 0);
  assert.ok(inn.batterHand.every((c) => !game.isFaceUp(c)));
});

test('three choices: one per shot type, from hand or the top of that pile', () => {
  const game = new Game({ ruleset: basic, seed: 11, options: { format: 'innings' } });
  assert.equal(game.options.threeChoices, true);
  const inn = game.current;
  game.chooseBowler(game.availableBowlers()[0]);
  game.bowl(0);
  // A batter holding all three types has no blind choice...
  assert.deepEqual(inn.battingPiles.map((_, i) => game.canBatBlind(i)), [false, false, false]);
  // ...and can play a face-down card unseen (it is that type's choice).
  const ball = game.bat(2);
  assert.equal(ball.shotBlind, true);
});

test('three choices: a 1-card batter sees one type and has the other two piles to play unseen', () => {
  const game = new Game({ ruleset: squads, seed: 12, options: { format: 'innings' } });
  const inn = game.current;
  const tail = inn.squad.findIndex((p) => p.kind === 'bowler' && !p.strength.extra);
  game.chooseBatter(tail);
  const attacking = inn.battingPiles.findIndex((p) => p.id === 'attacking');
  game.refillBatter(attacking);
  game.chooseBowler(game.availableBowlers()[0]);
  game.bowl(0);
  assert.deepEqual(
    inn.battingPiles.map((p, i) => [p.id, game.canBatBlind(i)]),
    [['defensive', true], ['controlled', true], ['attacking', false]],
  );
});

test('three choices: a lower-order batter can only draw a type they do not hold', () => {
  const game = new Game({ ruleset: squads, seed: 13, options: { format: 'innings' } });
  const inn = game.current;
  const ar = inn.squad.findIndex((p) => p.kind === 'allrounder' && !p.strength.extra && p.bat === 2);
  if (ar < 0) return;
  game.chooseBatter(ar);
  game.refillBatter(0);
  assert.ok(!game.refillChoices().includes(0), 'defensive already held');
  assert.throws(() => game.refillBatter(0));
  game.refillBatter(game.refillChoices()[0]);
  assert.equal(new Set(inn.batterHand.map((c) => c.pile)).size, 2);
});

test('basic: hands always match the batter at the crease, through whole games', () => {
  for (let seed = 0; seed < 40; seed++) {
    const game = new Game({ ruleset: basic, seed });
    let guard = 0;
    while (game.phase !== 'gameOver' && guard++ < 3000) {
      playRandom(game, { until: ['gameOver', 'bat'] });
      for (const inn of game.innings) {
        if (inn.done || game.pendingBatting?.innings === game.innings.indexOf(inn)) continue;
        const who = game.batterAt(inn);
        assert.equal(inn.batterHand.length, who.handSize, `No. ${who.number} holds ${inn.batterHand.length}`);
        if (who.role === 'Batter') assert.deepEqual(inn.batterHand.map((c) => c.pile), ['defensive', 'controlled', 'attacking']);
      }
      if (game.phase === 'bat') {
        const inn = game.current;
        const down = inn.batterHand.findIndex((c, i) => game.canPeek(i));
        if (down >= 0) game.peek(down);
        const up = inn.batterHand.findIndex((c) => game.isFaceUp(c));
        const blind = inn.battingPiles.findIndex((_, i) => game.canBatBlind(i));
        if (blind >= 0 && (game.rng() < 0.2 || up < 0)) game.batBlind(blind);
        else game.bat(up >= 0 ? up : 0);
      }
    }
    assert.equal(game.phase, 'gameOver');
  }
});

// ----------------------------------------------------------- squads ----

test('squads: players deck follows the rules', () => {
  const deck = playersDeck();
  const batting = (t) => !!(t.extra || t.vs);
  for (const p of deck.batter) {
    assert.ok(batting(p.strength) && batting(p.weakness), `${p.name}: batters have batting traits`);
    assert.ok(!p.bowlType);
  }
  for (const p of deck.bowler) {
    assert.ok(!batting(p.strength) && !batting(p.weakness), `${p.name}: bowlers have bowling traits`);
    assert.ok(p.bowlType && p.bowl >= 1);
  }
  for (const p of deck.allrounder) {
    assert.ok(batting(p.strength) !== batting(p.weakness), `${p.name}: one batting and one bowling trait`);
    assert.ok(p.bowlType && p.bowl >= 1);
  }
  for (const p of [...deck.batter, ...deck.allrounder, ...deck.bowler]) {
    assert.ok(p.bat >= 1 && p.bat <= 3, `${p.name}: batting score 1-3 (4 only with a +1 card strength)`);
    assert.ok(TRAITS[p.strength.key] && TRAITS[p.weakness.key]);
  }
  assert.ok(deck.batter.length >= 12 && deck.allrounder.length >= 4 && deck.bowler.length >= 6, 'enough for two sides');
});

test('squads: each side is dealt 6 batters, 2 all-rounders and 3 bowlers, all different', () => {
  for (let seed = 0; seed < 10; seed++) {
    const game = new Game({ ruleset: squads, seed });
    const ids = new Set();
    for (const team of game.squads) {
      const count = (k) => team.filter((p) => p.kind === k).length;
      assert.deepEqual([count('batter'), count('allrounder'), count('bowler')], [6, 2, 3]);
      for (const p of team) ids.add(p.id);
    }
    assert.equal(ids.size, 22);
    // The fielding side's 5 bowlers each have their own 12-card pile and hand size.
    const inn = game.innings[0];
    assert.equal(inn.bowlers.length, 5);
    for (const b of inn.bowlers) {
      assert.equal(b.deck.size, 12);
      assert.equal(b.handSize, b.player.bowl);
      assert.ok(game.squads[1].includes(b.player));
    }
  }
});

test('squads: the batting side chooses each batter; hands come from batting slots', () => {
  const game = new Game({ ruleset: squads, seed: 2, options: { format: 'innings' } });
  const inn = game.current;
  assert.equal(game.phase, 'chooseBatter');
  assert.throws(() => game.chooseBowler(0));
  const batterIdx = inn.squad.findIndex((p) => p.kind === 'batter' && p.bat === 3);
  game.chooseBatter(batterIdx);
  const p = inn.squad[batterIdx];
  const expected = ['defensive', 'controlled', 'attacking', ...(p.strength.extra ? [p.strength.extra] : [])];
  assert.deepEqual([...inn.batterHand.map((c) => c.pile)].sort(), expected.sort());
  assert.equal(game.pendingBatting, null);
  assert.equal(game.phase, 'chooseBowler');
  assert.ok(inn.batterHand.every((c) => !game.isFaceUp(c)), 'new batter: face down');
  assert.throws(() => game.chooseBatter(batterIdx), 'cannot bat twice');
});

test('squads: a lower-order batter chooses a pile for each card', () => {
  const game = new Game({ ruleset: squads, seed: 3, options: { format: 'innings' } });
  const inn = game.current;
  const idx = inn.squad.findIndex((p) => p.kind === 'bowler');
  game.chooseBatter(idx);
  assert.equal(inn.batterHand.length, 0);
  assert.deepEqual(game.pendingBatting.refill, inn.squad[idx].bat);
  game.refillBatter(inn.battingPiles.findIndex((x) => x.id === 'attacking'));
  assert.equal(game.pendingBatting, null);
  assert.deepEqual(inn.batterHand.map((c) => c.pile), ['attacking']);
});

test('squads: after a wicket the next batter is chosen before the next ball', () => {
  const game = new Game({ ruleset: squads, seed: 4, options: { format: 'innings' } });
  const inn = game.current;
  game.chooseBatter(0);
  game.chooseBowler(game.availableBowlers()[0]);
  game.bowl(0);
  game.pendingDelivery = { kind: 'delivery', name: 'Yorker', score: 10, result: 'W', length: 'full', style: 'pace' };
  game.bat(0); // a face-down card, played unseen (one of the batter's three choices)
  assert.equal(inn.wickets, 1);
  assert.equal(game.phase, 'chooseBatter');
  assert.equal(inn.batter, null);
  game.chooseBatter(1);
  assert.equal(game.phase, 'bowl', 'same over carries on');
  assert.equal(game.batterAt(inn).number, 2);
});

test('squads: strengths and weaknesses change scores; equal scores are a draw', () => {
  const short = { name: 'Bouncer', score: 6, result: 'W', length: 'short', style: 'pace' };
  const full = { name: 'Yorker', score: 6, result: 'W', length: 'full', style: 'pace' };
  const weakShort = { strength: { ...TRAITS.driver }, weakness: { ...TRAITS.shortBall } };
  assert.equal(battingMod(weakShort, short), -1);
  assert.equal(battingMod(weakShort, full), 1);
  const hostile = { strength: { ...TRAITS.hostile }, weakness: { ...TRAITS.expensive } };
  assert.equal(bowlingMod(hostile, short, { pile: 'defensive' }), 1);
  assert.equal(bowlingMod(hostile, full, { pile: 'attacking' }), -1);

  const game = new Game({ ruleset: squads, seed: 5 });
  const shot = { name: 'Hook', score: 7, win: 6, lose: 'chance', pile: 'attacking' };
  // 6 v 7 - 1 = 6: a draw, so the better of W (delivery) and chance (shot's loss result)
  const c = squads.contest({ delivery: short, shot, options: game.options, batter: weakShort, bowler: null });
  assert.deepEqual([c.winner, c.result, c.d, c.s], [null, 'chance', 6, 6]);
  // Against a full ball the same shot is 7 + 1 = 8 > 6: a win
  assert.equal(squads.contest({ delivery: full, shot, options: game.options, batter: weakShort }).winner, 'batter');
});

test('squads: full games finish with random and smart players', async () => {
  const { playGame, smartBatter, smartBowler, randomBatter, randomBowler } = await import('../tools/strategies.js');
  for (let seed = 0; seed < 10; seed++) {
    const g1 = playGame(new Game({ ruleset: squads, seed }), { batter: randomBatter, bowler: randomBowler });
    const g2 = playGame(new Game({ ruleset: squads, seed }), { batter: smartBatter, bowler: smartBowler });
    assert.equal(g1.phase, 'gameOver');
    assert.equal(g2.phase, 'gameOver');
    for (const inn of g2.innings) assert.ok(inn.batted.length <= 11 && inn.batted.length === new Set(inn.batted).size);
  }
});

// -------------------------------------------------------- turn over ----

test('turn over: batters turn over all three piles; no hand', () => {
  const game = new Game({ ruleset: basic, seed: 21, options: { battingStyle: 'turnOver', format: 'innings' } });
  const inn = game.current;
  assert.equal(inn.batterHand.length, 0);
  game.chooseBowler(game.availableBowlers()[0]);
  game.bowl(0);
  assert.deepEqual(inn.revealed.map((c) => c.pile), ['defensive', 'controlled', 'attacking']);
  assert.equal(game.canPlayRevealed(), true);
  assert.throws(() => game.bat(0));
  assert.equal(game.canBatBlind(0), false);
  const before = inn.battingPiles.map((p) => p.deck.discardPile.length);
  game.playRevealed(1);
  assert.equal(inn.revealed.length, 0);
  assert.deepEqual(inn.battingPiles.map((p) => p.deck.discardPile.length), before.map((n) => n + 1), 'all three cards end up discarded');
  assert.equal(inn.batterHand.length, 0);
});

test('turn over: all-rounders pick two piles, bowlers pick one and must play it', () => {
  const game = new Game({ ruleset: squads, seed: 22, options: { battingStyle: 'turnOver', format: 'innings' } });
  const inn = game.current;
  const ar = inn.squad.findIndex((p) => p.kind === 'allrounder' && !p.strength.extra && p.bat === 2);
  if (ar >= 0) {
    game.chooseBatter(ar);
    game.chooseBowler(game.availableBowlers()[0]);
    game.bowl(0);
    assert.equal(inn.revealed.length, 0);
    assert.equal(game.canPlayRevealed(), false);
    game.reveal(0);
    assert.equal(game.canReveal(0), false, 'each pile once');
    assert.equal(game.canPlayRevealed(), false, 'two picks before playing');
    game.reveal(2);
    assert.equal(game.canReveal(1), false, 'no third pick');
    assert.equal(game.canPlayRevealed(), true);
    game.playRevealed(0);
  }
  const g2 = new Game({ ruleset: squads, seed: 23, options: { battingStyle: 'turnOver', format: 'innings' } });
  const i2 = g2.current;
  const tail = i2.squad.findIndex((p) => p.kind === 'bowler' && !p.strength.extra);
  g2.chooseBatter(tail);
  g2.chooseBowler(g2.availableBowlers()[0]);
  g2.bowl(0);
  g2.reveal(1);
  assert.equal(g2.canReveal(0), false);
  assert.equal(i2.revealed.length, 1);
  g2.playRevealed(0);
});

test('turn over: a +1 card strength turns over an extra card of that type', () => {
  const game = new Game({ ruleset: squads, seed: 24, options: { battingStyle: 'turnOver', format: 'innings' } });
  const inn = game.current;
  const idx = inn.squad.findIndex((p) => p.kind === 'batter' && p.bat === 3 && p.strength.extra);
  if (idx < 0) return;
  game.chooseBatter(idx);
  game.chooseBowler(game.availableBowlers()[0]);
  game.bowl(0);
  assert.equal(inn.revealed.length, 4);
  assert.equal(inn.revealed.filter((c) => c.pile === inn.squad[idx].strength.extra).length, 2);
});

test('turn over: full games finish with every strategy, in both rulesets', async () => {
  const { playGame, smartBatter, smartBowler, randomBatter, randomBowler } = await import('../tools/strategies.js');
  for (const ruleset of [basic, squads]) {
    for (const [batter, bowler] of [[smartBatter, smartBowler], [randomBatter, randomBowler]]) {
      for (let seed = 0; seed < 6; seed++) {
        const game = playGame(new Game({ ruleset, seed, options: { battingStyle: 'turnOver' } }), { batter, bowler });
        assert.equal(game.phase, 'gameOver');
        for (const inn of game.innings) assert.equal(inn.batterHand.length, 0);
      }
    }
  }
});

// ------------------------------------------------------- four shots ----

test('four shots: 24-card bowling packs with a third each of W, chance, dot; every delivery has a line and length', () => {
  for (const b of FS_BOWLERS) {
    assert.equal(b.cards.length, 24, b.name);
    const count = (r) => b.cards.filter((c) => c[2] === r).length;
    assert.deepEqual([count('W'), count('chance'), count('dot')], [8, 8, 8], b.name);
    for (const [name, , , length, line] of b.cards) {
      assert.ok(['short', 'good', 'full'].includes(length), `${name} length`);
      assert.ok(['off', 'middle', 'leg'].includes(line), `${name} line`);
    }
  }
});

test('four shots: two-faced delivery cards (front: line and length; back: quality, score, result)', () => {
  const game = new Game({ ruleset: fourShots, seed: 4, options: { deliveryResults: 'stumps' } });
  assert.equal(game.options.deliveryFace, 'front');
  for (const b of game.innings[0].bowlers) {
    for (const c of b.deck.drawPile) {
      assert.match(c.front, /^(Full|Good length|Short) · (Off|Middle|Leg)$/);
      assert.match(c.name, /^(Loose|Steady|Testing|Sharp|Late|Clever|Unplayable) /);
      assert.ok(c.base && c.score >= 1 && ['W', 'chance', 'dot'].includes(c.result));
    }
  }
});

test('four shots: four batting piles; +/-1 only against off, leg, short or full', () => {
  assert.deepEqual(FS_PILES.map((p) => p.id), ['defensive', 'controlled', 'attacking', 'slog']);
  for (const p of FS_PILES) {
    for (const [name, score, , , m] of p.cards) {
      assert.ok(score >= 1 && score <= 5, name);
      for (const [k, v] of Object.entries(parseMods(m))) {
        assert.ok(['off', 'leg', 'short', 'full'].includes(k), `${name}: ${k}`);
        assert.ok(v === 1 || v === -1);
      }
    }
  }
  assert.deepEqual(parseMods('full+ good- middle+ short-'), { full: 1, short: -1 }, 'good and middle never count');
  const drive = { mods: { full: 1, short: -1 } };
  assert.equal(shotMod(drive, { length: 'full', line: 'middle' }), 1);
  assert.equal(shotMod(drive, { length: 'short', line: 'off' }), -1);
  assert.equal(shotMod(drive, { length: 'good', line: 'middle' }), 0);
  assert.equal(typeMod({ pile: 'slog' }, { typeMods: '2,1,0,-1' }), -1);
});

test('four shots (+/-1 model): line and length change the contest', () => {
  const game = new Game({ ruleset: fourShots, seed: 1, options: { shotModel: 'mods' } });
  const delivery = { name: 'Bouncer', score: 3, result: 'W', length: 'short', line: 'middle' };
  const pull = { name: 'Pull', score: 3, win: 4, lose: 'chance', pile: 'attacking', mods: { short: 1, full: -1 } };
  const drive = { name: 'Drive', score: 3, win: 4, lose: 'chance', pile: 'attacking', mods: { full: 1, short: -1 } };
  assert.equal(fourShots.contest({ delivery, shot: pull, options: game.options }).winner, 'batter');
  assert.equal(fourShots.contest({ delivery, shot: drive, options: game.options }).winner, 'bowler');
});

test('zones: Slog 1 cell, Attacking 2, Controlled 3, Defensive 4, all on the 3x3 grid', () => {
  const want = { slog: 1, attacking: 2, controlled: 3, defensive: 4 };
  const cells = ['full', 'good', 'short'].flatMap((l) => ['off', 'middle', 'leg'].map((x) => `${l}-${x}`));
  for (const p of FS_PILES) {
    for (const row of p.cards) {
      const zones = parseZones(row[5]);
      assert.equal(zones.length, want[p.id], `${p.name} ${row[0]}`);
      assert.equal(new Set(zones).size, zones.length, `${row[0]}: no repeated cells`);
      for (const z of zones) assert.ok(cells.includes(z), `${row[0]}: ${z}`);
    }
  }
});

test('zones: a shot only scores in its zones and loses automatically outside them', () => {
  const game = new Game({ ruleset: fourShots, seed: 5, options: { deliveryResults: 'stumps' } });
  assert.equal(game.options.shotModel, 'zones');
  assert.equal(game.options.traits, false);
  const hook = { name: 'Hook', score: 5, win: 6, lose: 'W', pile: 'slog', zones: ['short-leg'] };
  const weak = { name: 'Long Hop', score: 1, result: 'dot' };
  assert.equal(inZone(hook, { length: 'short', line: 'leg' }), true);
  const inside = fourShots.contest({ delivery: { ...weak, length: 'short', line: 'leg' }, shot: hook, options: game.options });
  assert.deepEqual([inside.winner, inside.result], ['batter', 6]);
  const outside = fourShots.contest({ delivery: { ...weak, length: 'short', line: 'off' }, shot: hook, options: game.options });
  assert.deepEqual([outside.winner, outside.result], ['bowler', 'W'], 'even a 5 loses to a 1 outside its zone');
});

test('zones: strengths and weaknesses are off, including +1 card', () => {
  const game = new Game({ ruleset: fourShots, seed: 6 });
  for (const p of game.squads[0]) assert.equal(fourShots.battingSlots(p, game.options).length, p.bat);
});

test('four shots: dice scoring uses the rolls, not the card numbers', () => {
  const game = new Game({ ruleset: fourShots, seed: 2, options: { scoring: 'dice' } });
  const delivery = { name: 'Yorker', score: 5, result: 'W', length: 'good', line: 'middle' };
  const shot = { name: 'Block', score: 1, win: 0, lose: 'dot', pile: 'defensive', mods: {} };
  const c = fourShots.contest({ delivery, shot, options: game.options, dice: [2, 6] });
  assert.equal(c.winner, 'batter');
  assert.deepEqual([c.d, c.s], [2, 6]);
});

test('four shots: hand batting with one swap per ball', () => {
  const game = new Game({ ruleset: fourShots, seed: 3, options: { battingStyle: 'hand', format: 'innings' } });
  const inn = game.current;
  const idx = inn.squad.findIndex((p) => p.kind === 'batter' && !p.strength.extra);
  game.chooseBatter(idx);
  while (game.pendingBatting) game.refillBatter(game.refillChoices()[0]);
  game.chooseBowler(game.availableBowlers()[0]);
  game.bowl(0);
  assert.equal(game.canSwap(0), true);
  const to = game.swapPiles(0)[0];
  const fresh = game.swapCard(0, to);
  assert.equal(fresh.pile, inn.battingPiles[to].id);
  assert.ok(inn.batterHand.includes(fresh));
  assert.equal(game.canSwap(0), false, 'once per ball');
  game.bat(0);
  if (game.pendingBatting) game.refillBatter(game.refillChoices()[0]);
  if (game.phase === 'bowl') {
    if (inn.bowlerHand.length) game.bowl(0);
    else game.bowlBlind();
    assert.equal(game.canSwap(0), true, 'a new ball allows a new swap');
  }
});

test('results: only deliveries hitting the stumps are wickets; the rest are chances', () => {
  assert.equal(stumpsResult('full', 'middle'), 'W');
  assert.equal(stumpsResult('good', 'middle'), 'W');
  assert.equal(stumpsResult('short', 'middle'), 'chance');
  assert.equal(stumpsResult('good', 'off'), 'chance');
  assert.equal(stumpsResult('full', 'leg'), 'W');
  assert.equal(stumpsResult('good', 'leg'), 'W');
  assert.equal(stumpsResult('short', 'leg'), 'chance');
  assert.equal(stumpsResult('full', 'leg', true), 'chance', 'middle stumps only');
  const game = new Game({ ruleset: fourShots, seed: 7, options: { deliveryResults: 'stumps' } });
  for (const b of game.innings[0].bowlers) for (const c of b.deck.drawPile) assert.equal(c.result, stumpsResult(c.length, c.line));
});

test('results: shot cards have no losing result - the bottom is a dot, used only for ties', () => {
  const game = new Game({ ruleset: fourShots, seed: 8, options: { deliveryResults: 'stumps' } });
  for (const p of game.innings[0].battingPiles) for (const c of p.deck.drawPile) assert.equal(c.lose, 'dot');
  const o = game.options;
  const shot = { name: 'Drive', score: 3, win: 4, lose: 'dot', pile: 'attacking', zones: ['full-off', 'full-middle'] };
  const d = (score, result) => ({ name: 'x', score, result, length: 'full', line: 'middle' });
  assert.deepEqual([fourShots.contest({ delivery: d(3, 'W'), shot, options: o }).result, fourShots.contest({ delivery: d(3, 'W'), shot, options: o }).card], ['dot', 'shotLoss'], 'tie: a dot, batting card upside down');
  assert.equal(fourShots.contest({ delivery: d(4, 'W'), shot, options: o }).result, 'W', 'beaten: the delivery\'s result');
  assert.equal(fourShots.contest({ delivery: d(2, 'W'), shot, options: o }).result, 4, 'wins: its runs');
});

test('batting classes: 6 to 1 cards, dealt 2/4/1/1/2/1 per side', async () => {
  const { classedDeck } = await import('../src/rulesets/four-shots.js');
  const want = { star: 6, top: 5, battingAllrounder: 4, bowlingAllrounder: 3, bowler: 2, bunny: 1 };
  for (const p of classedDeck()) assert.equal(p.bat, want[p.batClass], p.name);
  const game = new Game({ ruleset: fourShots, seed: 9 });
  for (const team of game.squads) {
    const count = (c) => team.filter((p) => p.batClass === c).length;
    assert.deepEqual(['star', 'top', 'battingAllrounder', 'bowlingAllrounder', 'bowler', 'bunny'].map(count), [2, 4, 1, 1, 2, 1]);
  }
});

test('makeups: forced types plus free cards; at most 1 of each type plus forced ones (turn over)', () => {
  const game = new Game({ ruleset: fourShots, seed: 10, options: { format: 'innings' } });
  const inn = game.current;
  const idx = inn.squad.findIndex((p) => p.batClass === 'star');
  const star = inn.squad[idx];
  game.chooseBatter(idx);
  game.chooseBowler(game.availableBowlers()[0]);
  if (inn.bowlerHand.length) game.bowl(0);
  else game.bowlBlind();
  assert.deepEqual(inn.revealed.map((c) => c.pile).sort(), [...star.makeup.forced].sort(), 'forced types turned over automatically');
  let guard = 0;
  while (game.picksLeft() > 0 && guard++ < 10) game.reveal(inn.battingPiles.findIndex((_, i) => game.canReveal(i)));
  assert.equal(inn.revealed.length, 6);
  for (const p of inn.battingPiles) {
    const cap = 1 + star.makeup.forced.filter((x) => x === p.id).length;
    assert.ok(inn.revealed.filter((c) => c.pile === p.id).length <= cap, `${p.id} within its cap`);
  }
});

test('makeups: a bunny who can only slog holds just a slog; caps limit drawing (hand)', () => {
  const game = new Game({ ruleset: fourShots, seed: 11, options: { format: 'innings', battingStyle: 'hand' } });
  const inn = game.current;
  const bunny = inn.squad.findIndex((p) => p.batClass === 'bunny');
  game.chooseBatter(bunny);
  const forced = inn.squad[bunny].makeup.forced;
  assert.deepEqual(inn.batterHand.map((c) => c.pile), forced, 'dealt the forced card, nothing to choose');
  assert.equal(game.pendingBatting, null);

  const g2 = new Game({ ruleset: fourShots, seed: 12, options: { format: 'innings', battingStyle: 'hand' } });
  const i2 = g2.current;
  const ar = i2.squad.findIndex((p) => p.makeupText === '+3' || p.makeupText === '+4');
  if (ar < 0) return;
  g2.chooseBatter(ar);
  g2.refillBatter(0);
  assert.ok(!g2.refillChoices().includes(0), 'only one card of a type with no forced card');
});

test('bowling packs: 48 cards is the 24-card pack twice (same mix)', () => {
  const count = (g) => {
    const c = {};
    for (const x of g.innings[0].bowlers[0].deck.drawPile) c[`${x.name}|${x.length}|${x.line}|${x.result}`] = (c[`${x.name}|${x.length}|${x.line}|${x.result}`] || 0) + 1;
    return c;
  };
  const a = count(new Game({ ruleset: fourShots, seed: 1, options: { bowlingTypes: 'five' } }));
  const b = count(new Game({ ruleset: fourShots, seed: 1, options: { bowlingTypes: 'five', packSize: '48' } }));
  assert.deepEqual(Object.keys(b).sort(), Object.keys(a).sort());
  for (const k of Object.keys(a)) assert.equal(b[k], 2 * a[k]);
});

test('two bowling types: Fast and Slow, 60 cards each, results from line and length', async () => {
  const { TWO_TYPES } = await import('../src/rulesets/four-shots-cards.js');
  for (const t of TWO_TYPES) {
    const total = Object.values(t.zones).flat().reduce((a, b) => a + b, 0);
    assert.equal(total, 60, t.name);
    assert.equal(Object.keys(t.zones).length, 9, `${t.name}: all nine zones`);
  }
  const game = new Game({ ruleset: fourShots, seed: 13, options: { deliveryResults: 'stumps' } });
  for (const b of game.innings[0].bowlers) {
    assert.ok(['Fast', 'Slow'].includes(b.typeName));
    assert.equal(b.deck.size, 60);
    for (const c of b.deck.drawPile) assert.equal(c.result, stumpsResult(c.length, c.line));
  }
});

test('a new batter cannot be chosen while the other side still owes a card draw', () => {
  const game = new Game({ ruleset: fourShots, seed: 0, options: { battingStyle: 'hand' } });
  game.pendingBatting = { innings: 1, refill: 1, discard: 0, slots: [0] };
  assert.equal(game.phase, 'chooseBatter');
  assert.throws(() => game.chooseBatter(0), /finish choosing/);
});

test('four shots: every batting form plays full games with smart players', async () => {
  const { playGame, smartBatter, smartBowler } = await import('../tools/strategies.js');
  for (const opts of [{ battingStyle: 'hand' }, { battingStyle: 'turnOver' }, { battingStyle: 'turnOver', scoring: 'dice' }]) {
    for (let seed = 0; seed < 3; seed++) {
      const game = playGame(new Game({ ruleset: fourShots, seed, options: opts }), { batter: smartBatter, bowler: smartBowler });
      assert.equal(game.phase, 'gameOver', JSON.stringify(opts));
    }
  }
});

// ------------------------------------------------- alternate overs ----

test('alternate: sides swap batting every over', () => {
  const game = new Game({ ruleset: stubRuleset({ runs: 1 }), options: { format: 'alternate', overs: 2 }, players: ['A', 'B'] });
  const batters = [];
  for (let i = 0; i < 24; i++) {
    if (i % 6 === 0) batters.push(game.batterName);
    playBall(game);
  }
  assert.deepEqual(batters, ['A', 'B', 'A', 'B']);
  assert.equal(game.phase, 'gameOver');
  assert.equal(game.result.text, 'Match tied');
});

test('alternate: when one side is all out the other bats on and wins by passing the total', () => {
  // A loses every wicket in its first over (3 wickets); B scores 1 a ball.
  const game = new Game({
    ruleset: stubRuleset(() => (game.batterName === 'A' ? { wicket: true } : { runs: 1 })),
    options: { format: 'alternate', overs: 5, wickets: 3 },
    players: ['A', 'B'],
  });
  for (let i = 0; i < 3; i++) playBall(game);
  assert.equal(game.innings[0].done, true);
  assert.equal(game.batterName, 'B'); // swapped straight away
  playBall(game);
  assert.equal(game.phase, 'gameOver');
  assert.equal(game.result.text, 'B won by 3 wickets');
});

test('alternate: if the side still batting is already ahead when the other finishes, it wins', () => {
  // A scores 2 a ball; B gets out every ball (1 wicket per innings).
  const game = new Game({
    ruleset: stubRuleset(() => (game.batterName === 'A' ? { runs: 2 } : { wicket: true })),
    options: { format: 'alternate', overs: 2, wickets: 1 },
    players: ['A', 'B'],
  });
  for (let i = 0; i < 6; i++) playBall(game); // A's first over: 12
  playBall(game); // B out first ball for 0: A is already ahead, so A wins
  assert.equal(game.phase, 'gameOver');
  assert.equal(game.result.text, 'A won by 1 wicket'); // A still had its 1 wicket in hand
});

test('alternate: basic game plays 20 overs with each side keeping its own bowlers', () => {
  for (let seed = 0; seed < 50; seed++) {
    const game = new Game({ ruleset: basic, seed, options: { wickets: 10 } });
    assert.equal(game.options.format, 'alternate');
    playRandom(game);
    for (const inn of game.innings) {
      for (const b of inn.bowlers) assert.ok(b.overs <= 2);
      const bowled = inn.log.map((x) => x.delivery.uid);
      assert.equal(new Set(bowled).size, bowled.length);
    }
    assert.ok(game.result.text);
  }
});

// ---------------------------------------------------- every ruleset ----

for (const ruleset of RULESETS) {
  test(`ruleset "${ruleset.id}" plays full games to a result`, () => {
    for (let g = 0; g < 30; g++) {
      const game = new Game({ ruleset, seed: g });
      playRandom(game);
      assert.ok(game.result.text);
    }
  });

  test(`ruleset "${ruleset.id}" has a rules description`, () => {
    const game = new Game({ ruleset });
    assert.match(ruleset.rulesHtml(game.options), /\S/);
  });
}

// ------------------------------------------------------- strategies ----

test('smart batter plays the shot that wins, and avoids a losing shot that gets out', async () => {
  const { smartBatter } = await import('../tools/strategies.js');
  const game = new Game({ ruleset: basic, seed: 9, options: { allowBlindDraw: false, eyeIn: false } });
  game.chooseBowler(game.availableBowlers()[0]);
  game.bowl(0);
  const inn = game.current;
  game.pendingDelivery = { kind: 'delivery', name: 'Yorker', score: 6, result: 'dot' };
  inn.batterHand = [
    { pile: 'defensive', name: 'Block', score: 7, win: 0, lose: 'dot' },
    { pile: 'controlled', name: 'Glance', score: 7, win: 2, lose: 'chance' },
    { pile: 'attacking', name: 'Slog', score: 1, win: 6, lose: 'W' },
  ];
  assert.deepEqual(smartBatter(game, { wicketValue: 6 }), { type: 'bat', index: 1 });
  inn.batterHand[1].score = 5; // the Glance now loses (a chance), the Slog loses (out): block it
  assert.deepEqual(smartBatter(game, { wicketValue: 6 }), { type: 'bat', index: 0 });
});

test('simulated games with each batter and bowler strategy finish', async () => {
  const { playGame, smartBatter, randomBatter, smartBowler, randomBowler } = await import('../tools/strategies.js');
  for (const batter of [smartBatter, randomBatter]) {
    for (const bowler of [smartBowler, randomBowler]) {
      for (let seed = 0; seed < 8; seed++) {
        const game = playGame(new Game({ ruleset: basic, seed }), { batter, bowler });
        assert.equal(game.phase, 'gameOver');
      }
    }
  }
});

test('smart bowler plays the delivery a smart batter does worst against', async () => {
  const { smartBowler } = await import('../tools/strategies.js');
  const game = new Game({ ruleset: basic, seed: 1, options: { allowBlindDraw: false, eyeIn: false } });
  game.chooseBowler(game.current.bowlers.findIndex((b) => b.id === 'pace'));
  const inn = game.current;
  inn.bowlerHand = [
    { kind: 'delivery', name: 'Half-Volley', score: 1, result: 'dot', bowler: 'pace' },
    { kind: 'delivery', name: 'Yorker', score: 5, result: 'W', bowler: 'pace' },
    { kind: 'delivery', name: 'Good Length', score: 3, result: 'dot', bowler: 'pace' },
  ];
  assert.deepEqual(smartBowler(game, {}), { type: 'bowl', index: 1 });
});

test('stumps pack: in the zone compare scores (bowler wins: a chance); on the stumps a stumps card; else a dot', () => {
  const game = new Game({ ruleset: fourShots, seed: 21 });
  assert.equal(game.options.deliveryResults, 'stumpsPack');
  const pack = game.stumpsDeck.drawPile;
  assert.equal(pack.filter((c) => c.result === 'out').length * 2, pack.length, 'half the stumps pack is out');
  for (const b of game.innings[0].bowlers) for (const c of b.deck.drawPile) assert.equal(c.result, onStumps(c.length, c.line) ? 'stumps' : 'dot');
  const shot = { name: 'Drive', score: 3, win: 4, lose: 'dot', pile: 'attacking', zones: ['full-off', 'full-middle'] };
  const d = (score, length, line) => ({ name: 'x', score, length, line });
  const c = (dl) => fourShots.contest({ delivery: dl, shot, options: game.options });
  assert.equal(c(d(2, 'full', 'off')).result, 4, 'green: batter higher scores the runs');
  assert.equal(c(d(3, 'full', 'off')).result, 'dot', 'green: level is a dot');
  assert.equal(c(d(4, 'full', 'middle')).result, 'chance', 'green: bowler higher is a chance, even on the stumps');
  assert.equal(c(d(1, 'good', 'leg')).result, 'stumps', 'red: a stumps card, whatever the scores');
  assert.equal(c(d(1, 'good', 'middle')).result, 'stumps');
  assert.equal(c(d(5, 'short', 'middle')).result, 'dot', 'yellow: a dot');
  assert.equal(c(d(5, 'good', 'off')).result, 'dot');
  // Resolving a red ball draws from the stumps pack.
  const before = game.stumpsDeck.drawPile.length;
  const out = fourShots.resolve({ delivery: d(1, 'full', 'leg'), shot, options: game.options, stumps: () => game.drawStumps(), field: () => game.drawFielding() });
  assert.equal(game.stumpsDeck.drawPile.length, before - 1);
  assert.equal(out.wicket, out.fielding.result === 'out');
  assert.equal(out.runs, 0);
});

test('narrow zones: 2 green (Slog 1); edges Defensive 0, Controlled 1, Attacking 2; an edge is a chance', () => {
  const game = new Game({ ruleset: fourShots, seed: 22 });
  const want = { defensive: [2, 0], controlled: [2, 1], attacking: [2, 2], slog: [1, 0] };
  for (const p of game.innings[0].battingPiles) {
    for (const c of [...p.deck.drawPile, ...p.deck.discardPile]) {
      assert.deepEqual([c.zones.length, c.edges.length], want[p.id], `${p.id} ${c.name}`);
      for (const e of c.edges) assert.ok(!c.zones.includes(e), `${c.name}: an edge is not also green`);
    }
  }
  const shot = { name: 'Cover Drive', score: 3, win: 4, zones: ['full-off', 'good-off'], edges: ['short-off', 'good-middle'] };
  const c = (length, line) => fourShots.contest({ delivery: { name: 'x', score: 1, length, line }, shot, options: game.options }).result;
  assert.equal(c('short-off'.split('-')[0], 'off'), 'chance', 'yellow edge');
  assert.equal(c('good', 'middle'), 'chance', 'an edge on the stumps is still a chance');
  assert.equal(c('full', 'leg'), 'stumps', 'red');
  assert.equal(c('short', 'leg'), 'dot', 'white');
});
