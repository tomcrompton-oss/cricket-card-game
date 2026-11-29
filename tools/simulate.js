#!/usr/bin/env node
// Plays many games with random card choices to get a quick feel for how a
// ruleset (and its options) balances: typical scores, wickets, win rates.
//
// Usage:
//   node tools/simulate.js                       # every ruleset, default options
//   node tools/simulate.js basic games=5000 bowlerHandSize=4 blindChance=0.3
//
// Any option key from the ruleset (or the common options) can be passed as key=value.

import { Game, oversText } from '../src/engine.js';
import { RULESETS, getRuleset } from '../src/rulesets/index.js';

const args = process.argv.slice(2);
const overrides = {};
const ids = [];
for (const a of args) {
  const m = a.match(/^([\w-]+)=(.*)$/);
  if (m) overrides[m[1]] = m[2];
  else ids.push(a);
}
const games = Number(overrides.games || 2000);
// Chance that a random player plays the top card of a pile unseen instead of from hand.
const blindChance = Number(overrides.blindChance ?? 0.2);
delete overrides.games;
delete overrides.blindChance;

const rulesets = ids.length ? ids.map((id) => getRuleset(id) || fail(`Unknown ruleset "${id}"`)) : RULESETS;

function fail(msg) {
  console.error(msg);
  console.error(`Known rulesets: ${RULESETS.map((r) => r.id).join(', ')}`);
  process.exit(1);
}

function randomIndex(n, rng) {
  return Math.floor(rng() * n);
}

for (const ruleset of rulesets) {
  const stats = { runs: [], wickets: 0, balls: 0, innings: 0, wins: [0, 0], ties: 0, chases: 0 };
  let options;
  for (let g = 0; g < games; g++) {
    const game = new Game({ ruleset, options: overrides, seed: `sim-${ruleset.id}-${g}` });
    options = game.options;
    while (game.phase !== 'gameOver') {
      const inn = game.current;
      if (game.phase === 'chooseBowler') {
        const ok = game.availableBowlers();
        game.chooseBowler(ok[randomIndex(ok.length, game.rng)]);
      } else if (game.phase === 'bowl') {
        if (game.canBowlBlind() && game.rng() < blindChance) game.bowlBlind();
        else game.bowl(randomIndex(inn.bowlerHand.length, game.rng));
      } else if (game.phase === 'bat') {
        const piles = inn.battingPiles ? inn.battingPiles.length : 1;
        const p = randomIndex(piles, game.rng);
        if (game.canBatBlind(p) && game.rng() < blindChance) game.batBlind(p);
        else game.bat(randomIndex(inn.batterHand.length, game.rng), { refillPile: randomIndex(piles, game.rng) });
      } else if (game.phase === 'inningsOver') game.nextInnings();
    }
    const first = game.innings[0];
    stats.runs.push(first.runs);
    stats.wickets += first.wickets;
    stats.balls += first.balls;
    stats.innings += 1;
    if (game.result.winner == null) stats.ties++;
    else {
      stats.wins[game.result.winner]++;
      if (game.result.winner === game.innings[1].battingPlayer) stats.chases++;
    }
  }
  const sorted = [...stats.runs].sort((a, b) => a - b);
  const pct = (p) => sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))];
  const mean = stats.runs.reduce((a, b) => a + b, 0) / stats.innings;

  console.log(`\n${ruleset.name} (${ruleset.id}) — ${games} games, random play`);
  console.log(`  options: ${JSON.stringify(options)}`);
  console.log(`  1st innings score: mean ${mean.toFixed(1)}, median ${pct(0.5)}, 10th–90th pct ${pct(0.1)}–${pct(0.9)}`);
  console.log(`  1st innings wickets: mean ${(stats.wickets / stats.innings).toFixed(2)} of ${options.wickets}`);
  console.log(`  1st innings length: mean ${oversText(Math.round(stats.balls / stats.innings))} of ${options.overs} overs`);
  console.log(
    `  results: batting first won ${((100 * (games - stats.chases - stats.ties)) / games).toFixed(1)}%, ` +
      `chasing won ${((100 * stats.chases) / games).toFixed(1)}%, ties ${((100 * stats.ties) / games).toFixed(1)}%`,
  );
}
