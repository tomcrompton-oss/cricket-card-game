import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Game, resolveOptions, COMMON_OPTIONS, canCompleteOvers } from '../src/engine.js';
import bowlersAndShots from '../src/rulesets/bowlers-and-shots.js';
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
  for (let i = 0; i < 6; i++) playBall(game); // A scores 24
  game.nextInnings();
  assert.equal(game.batterName, 'B');
  for (let i = 0; i < 6; i++) playBall(game); // B also scores 24 from the last available ball
  assert.equal(game.phase, 'gameOver');
  assert.equal(game.result.text, 'Match tied');
});

test('chasing win by wickets and defending win by runs', () => {
  // First innings: 6 x 1 run. Second: 4s, so B passes 6 on the 2nd ball.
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

test('hands stay full as decks recycle', () => {
  const game = new Game({ ruleset: stubRuleset({ runs: 0 }), options: { overs: 5, handSize: 4 } });
  for (let i = 0; i < 25; i++) playBall(game);
  assert.equal(game.current.bowlerHand.length, 4);
  assert.equal(game.current.batterHand.length, 4);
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

for (const ruleset of RULESETS) {
  test(`ruleset "${ruleset.id}" plays full games to a result`, () => {
    for (let g = 0; g < 50; g++) {
      const game = new Game({ ruleset, seed: g, options: { overs: 3 } });
      let guard = 0;
      while (game.phase !== 'gameOver') {
        if (game.phase === 'chooseBowler') {
          const ok = game.availableBowlers();
          game.chooseBowler(ok[Math.floor(game.rng() * ok.length)]);
        } else if (game.phase === 'bowl') game.bowl(Math.floor(game.rng() * game.current.bowlerHand.length));
        else if (game.phase === 'bat') game.bat(Math.floor(game.rng() * game.current.batterHand.length));
        else game.nextInnings();
        assert.ok(++guard < 1000, 'game did not finish');
      }
      assert.ok(game.result.text);
    }
  });

  test(`ruleset "${ruleset.id}" has a rules description`, () => {
    const game = new Game({ ruleset });
    assert.match(ruleset.rulesHtml(game.options), /\S/);
  });
}

function playRandomInnings(game) {
  const order = [];
  while (game.phase !== 'inningsOver' && game.phase !== 'gameOver') {
    if (game.phase === 'chooseBowler') {
      const ok = game.availableBowlers();
      const pick = ok[Math.floor(game.rng() * ok.length)];
      order.push(pick);
      game.chooseBowler(pick);
    } else if (game.phase === 'bowl') game.bowl(Math.floor(game.rng() * game.current.bowlerHand.length));
    else game.bat(Math.floor(game.rng() * game.current.batterHand.length));
  }
  return order;
}

test('bowlers & shots: 10 overs, 5 bowlers x 12 cards, 2 overs each, never consecutive', () => {
  for (let seed = 0; seed < 100; seed++) {
    // Wickets set high so innings always go the full 10 overs.
    const game = new Game({ ruleset: bowlersAndShots, seed, options: { wickets: 10 } });
    assert.equal(game.options.overs, 10);
    assert.equal(game.current.bowlers.length, 5);
    for (const b of game.current.bowlers) assert.equal(b.deck.drawPile.length, 12);
    const order = playRandomInnings(game);
    const inn = game.current;
    if (inn.wickets < 10) {
      assert.equal(order.length, 10);
      for (const b of inn.bowlers) assert.equal(b.overs, 2, `${b.name} bowled ${b.overs} overs`);
    }
    for (let i = 1; i < order.length; i++) assert.notEqual(order[i], order[i - 1]);
    for (const b of inn.bowlers) assert.ok(b.overs <= 2);
  }
});

test('bowlers & shots: a bowler only delivers their own cards', () => {
  const game = new Game({ ruleset: bowlersAndShots, seed: 1 });
  game.chooseBowler(game.availableBowlers()[0]);
  const bowler = game.currentBowler;
  assert.equal(game.current.bowlerHand.length, 12);
  assert.ok(game.current.bowlerHand.every((c) => c.bowler === bowler.id));
  game.bowl(0);
  const ball = game.bat(0);
  assert.equal(ball.bowler, bowler.name);
  assert.equal(game.current.bowlerHand.length, 11);
});

test('cannot choose the bowler who bowled the previous over', () => {
  const game = new Game({ ruleset: bowlersAndShots, seed: 2, options: { wickets: 10 } });
  game.chooseBowler(0);
  for (let i = 0; i < 6 && game.phase !== 'inningsOver'; i++) {
    game.bowl(0);
    game.bat(Math.max(0, game.current.batterHand.findIndex((c) => c.category === 'defensive')));
  }
  if (game.phase === 'chooseBowler') {
    assert.ok(!game.availableBowlers().includes(0));
    assert.throws(() => game.chooseBowler(0));
  }
});

test('over planning avoids dead ends', () => {
  assert.equal(canCompleteOvers([2, 0, 0, 0, 0], null, 2), false); // same bowler twice in a row
  assert.equal(canCompleteOvers([2, 1, 0, 0, 0], null, 3), true); // A B A
  assert.equal(canCompleteOvers([2, 1, 0, 0, 0], 0, 3), false);
});
