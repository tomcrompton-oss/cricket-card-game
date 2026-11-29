import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Game, resolveOptions, COMMON_OPTIONS, canCompleteOvers } from '../src/engine.js';
import basic from '../src/rulesets/basic.js';
import { BOWLERS, BATTING_PILES } from '../src/rulesets/basic-cards.js';
import { RULESETS } from '../src/rulesets/index.js';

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
    if (game.phase === 'chooseBowler') {
      const ok = game.availableBowlers();
      const b = ok[pick(ok.length)];
      order.push(b);
      game.chooseBowler(b);
    } else if (game.phase === 'bowl') {
      if (game.canBowlBlind() && game.rng() < blindChance) game.bowlBlind();
      else game.bowl(pick(inn.bowlerHand.length));
    } else if (game.phase === 'bat') {
      const piles = inn.battingPiles ? inn.battingPiles.length : 1;
      const p = pick(piles);
      if (game.canBatBlind(p) && game.rng() < blindChance) game.batBlind(p);
      else game.bat(pick(inn.batterHand.length), { refillPile: pick(piles) });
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

test('basic: card data has 5 bowlers x 12 cards, even bowling and odd batting scores', () => {
  assert.equal(BOWLERS.length, 5);
  for (const b of BOWLERS) {
    assert.equal(b.cards.length, 12, `${b.name} has ${b.cards.length} cards`);
    for (const [name, score, result] of b.cards) {
      assert.ok(score % 2 === 0 && score >= 2 && score <= 10, `${b.name} ${name} score ${score} must be even 2-10`);
      assert.ok(['W', '0'].includes(result), `${b.name} ${name} result ${result}`);
    }
  }
  const allowedRuns = { defensive: [0, 1], controlled: [1, 2, 3, 4], attacking: [4, 6] };
  for (const p of BATTING_PILES) {
    for (const [name, score, runs] of p.cards) {
      assert.ok(score % 2 === 1 && score >= 1 && score <= 9, `${p.name} ${name} score ${score} must be odd 1-9`);
      assert.ok(allowedRuns[p.id].includes(runs), `${p.name} ${name} runs ${runs}`);
    }
  }
});

test('basic: higher score wins and the winning card decides the result', () => {
  const game = new Game({ ruleset: basic });
  const r = (d, s) => basic.resolve({ delivery: d, shot: s, options: game.options });
  const wicketBall = { name: 'Yorker', score: 8, result: 'W' };
  const dotBall = { name: 'Good Length', score: 8, result: '0' };
  const six = { name: 'Loft', score: 3, runs: 6 };
  const bigSix = { name: 'Loft', score: 9, runs: 6 };
  assert.deepEqual([r(wicketBall, six).wicket, r(wicketBall, six).winner], [true, 'bowler']);
  assert.deepEqual([r(dotBall, six).runs, r(dotBall, six).wicket], [0, undefined]);
  assert.deepEqual([r(wicketBall, bigSix).runs, r(wicketBall, bigSix).winner], [6, 'batter']);
});

test('basic: 10 overs, 2 per bowler, never consecutive, every delivery bowled once', () => {
  for (let seed = 0; seed < 100; seed++) {
    const game = new Game({ ruleset: basic, seed, options: { format: 'innings' } });
    assert.equal(game.options.overs, 10);
    assert.equal(game.current.batterHand.length, 3);
    const order = playRandom(game, { until: ['inningsOver'] });
    const inn = game.current;
    for (let i = 1; i < order.length; i++) assert.notEqual(order[i], order[i - 1]);
    for (const b of inn.bowlers) assert.ok(b.overs <= 2);
    const bowled = inn.log.map((b) => b.delivery.uid);
    assert.equal(new Set(bowled).size, bowled.length, 'a delivery card was bowled twice');
    if (inn.balls === 60) {
      for (const b of inn.bowlers) assert.equal(b.overs, 2);
      assert.equal(bowled.length, 60);
    }
  }
});

test('basic: bowler draws a hand of 3 from their own pile and refills it', () => {
  const game = new Game({ ruleset: basic, seed: 1 });
  game.chooseBowler(game.availableBowlers()[0]);
  const bowler = game.currentBowler;
  const inn = game.current;
  assert.equal(inn.bowlerHand.length, 3);
  assert.ok(inn.bowlerHand.every((c) => c.bowler === bowler.id));
  assert.equal(bowler.deck.drawPile.length, 9);
  game.bowl(0);
  game.bat(0, { refillPile: 0 });
  assert.equal(inn.bowlerHand.length, 3);
  assert.equal(bowler.deck.drawPile.length, 8);
  game.bowlBlind();
  game.bat(0, { refillPile: 0 });
  assert.equal(inn.bowlerHand.length, 3);
  assert.equal(bowler.deck.drawPile.length, 7);
});

test('basic: unplayed cards go back to the bowler at the end of the over', () => {
  const game = new Game({ ruleset: basic, seed: 3, options: { wickets: 10, format: 'innings' } });
  game.chooseBowler(game.availableBowlers()[0]);
  const bowler = game.currentBowler;
  while (game.phase !== 'chooseBowler' && game.phase !== 'inningsOver') {
    if (game.phase === 'bowl') game.bowl(0);
    else game.bat(0, { refillPile: 0 });
  }
  if (game.phase === 'chooseBowler') {
    assert.equal(game.current.bowlerHand.length, 0);
    assert.equal(bowler.deck.drawPile.length, 6);
    assert.ok(!game.availableBowlers().includes(bowler.index));
    assert.throws(() => game.chooseBowler(bowler.index));
  }
});

test('basic: batter always holds one card of each type, and sees the delivery', () => {
  for (let seed = 0; seed < 20; seed++) {
    const game = new Game({ ruleset: basic, seed });
    assert.equal(game.options.bowlerCardVisible, true);
    const check = () => {
      for (const inn of game.innings) {
        assert.deepEqual(inn.batterHand.map((c) => c.pile), ['defensive', 'controlled', 'attacking']);
      }
    };
    check();
    let guard = 0;
    while (game.phase !== 'gameOver' && guard++ < 500) {
      if (game.phase === 'chooseBowler') game.chooseBowler(game.availableBowlers()[0]);
      else if (game.phase === 'bowl') game.bowl(0);
      else if (guard % 4 === 0) game.batBlind(guard % 3);
      else game.bat(guard % 3);
      check();
    }
  }
});

test('basic: with "choose", the batter picks the replacement pile after the ball', () => {
  const game = new Game({ ruleset: basic, seed: 5, options: { batterRefill: 'choose' } });
  game.chooseBowler(game.availableBowlers()[0]);
  game.bowl(0);
  const ball = game.bat(0);
  assert.ok(ball.outcome);
  assert.equal(game.innings[0].batterHand.length, 2);
  assert.ok(game.pendingRefill);
  const attacking = game.innings[0].battingPiles.findIndex((p) => p.id === 'attacking');
  game.refillBatter(attacking);
  assert.equal(game.pendingRefill, null);
  assert.equal(game.innings[0].batterHand.length, 3);
  assert.equal(game.innings[0].batterHand.filter((c) => c.pile === 'attacking').length >= 1, true);
});

test('basic: batter refills from the chosen pile', () => {
  const game = new Game({ ruleset: basic, seed: 4, options: { batterRefill: 'choose' } });
  game.chooseBowler(game.availableBowlers()[0]);
  game.bowl(0);
  const attacking = game.current.battingPiles.findIndex((p) => p.id === 'attacking');
  const before = game.current.battingPiles[attacking].deck.drawPile.length;
  game.bat(0, { refillPile: attacking });
  assert.equal(game.current.batterHand.length, 3);
  assert.equal(game.current.batterHand.filter((c) => c.pile === 'attacking').length >= 1, true);
  assert.equal(game.current.battingPiles[attacking].deck.drawPile.length, before - 1);
});

test('basic: every ball has a winner (no draws)', () => {
  for (let seed = 0; seed < 30; seed++) {
    const game = new Game({ ruleset: basic, seed });
    playRandom(game);
    for (const inn of game.innings) for (const b of inn.log) assert.ok(['bowler', 'batter'].includes(b.outcome.winner));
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

test('smart batter plays a winning card when it has one, and avoids losing to a wicket card', async () => {
  const { smartBatter } = await import('../tools/strategies.js');
  const game = new Game({ ruleset: basic, seed: 9, options: { allowBlindDraw: false } });
  game.chooseBowler(game.availableBowlers()[0]);
  game.bowl(0);
  const inn = game.current;
  game.pendingDelivery = { kind: 'delivery', name: 'Yorker', score: 6, result: 'W' };
  inn.batterHand = [
    { pile: 'defensive', name: 'Block', score: 7, runs: 0 },
    { pile: 'controlled', name: 'Glance', score: 7, runs: 2 },
    { pile: 'attacking', name: 'Slog', score: 1, runs: 6 },
  ];
  assert.deepEqual(smartBatter(game, { wicketValue: 6 }), { type: 'bat', index: 1 });
  inn.batterHand[1].score = 5; // now only the Block beats the yorker
  assert.deepEqual(smartBatter(game, { wicketValue: 6 }), { type: 'bat', index: 0 });
});

test('simulated games with the smart batter finish', async () => {
  const { playGame, smartBatter } = await import('../tools/strategies.js');
  for (let seed = 0; seed < 20; seed++) {
    const game = playGame(new Game({ ruleset: basic, seed }), { batter: smartBatter });
    assert.equal(game.phase, 'gameOver');
  }
});
