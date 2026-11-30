#!/usr/bin/env node
// Batting and bowling averages by role, with no innings situation.
//
// Each trial sends one player (a batter, all-rounder or bowler) in to bat and
// plays until they are out. Every over a random bowler from the fielding side
// bowls with a freshly shuffled pack, so there is no benefit or handicap from
// coming in early or late (no tired bowlers, no leftover cards).
//
// Usage:
//   node tools/isolated.js                                   # four-shots, smart v smart
//   node tools/isolated.js four-shots trials=1000 battingStyle=hand
//   node tools/isolated.js four-shots scoring=dice batter=random
//
// Settings: trials=N (per role, default 600), batter=/bowler= smart|random,
// wicketValue=N; any other key=value is a game option.

import { Game } from '../src/engine.js';
import { getRuleset } from '../src/rulesets/index.js';
import { shuffle } from '../src/rng.js';
import { BATTERS, BOWLERS, apply } from './strategies.js';

const args = process.argv.slice(2);
const options = {};
let rulesetId = 'four-shots';
for (const a of args) {
  const m = a.match(/^([\w-]+)=(.*)$/);
  if (m) options[m[1]] = m[2];
  else rulesetId = a;
}
const take = (k, d) => {
  const v = options[k] ?? d;
  delete options[k];
  return v;
};
const trials = Number(take('trials', 600));
const batter = BATTERS[take('batter', 'smart')];
const bowler = BOWLERS[take('bowler', 'smart')];
const params = { wicketValue: Number(take('wicketValue', 6)) };
const ruleset = getRuleset(rulesetId);
if (!ruleset?.buildSquads) {
  console.error(`"${rulesetId}" has no players deck; use squads or four-shots.`);
  process.exit(1);
}

// Group by batting class when the ruleset has them (Four shots), otherwise by kind.
const probe = new Game({ ruleset, seed: 'probe', options: { ...options } });
const classed = probe.squads[0].some((p) => p.batClass);
const KINDS = classed ? [...new Set(probe.squads.flat().map((p) => p.batClass))] : ['batter', 'allrounder', 'bowler'];
const NAMES = classed
  ? Object.fromEntries(probe.squads.flat().map((p) => [p.batClass, p.roleName]))
  : { batter: 'Batters', allrounder: 'All-rounders', bowler: 'Bowlers' };
const keyOf = (p) => (classed ? p.batClass : p.kind);
const batting = Object.fromEntries(KINDS.map((k) => [k, { innings: 0, outs: 0, runs: 0, balls: 0, fours: 0, sixes: 0 }]));
const bowling = {};
const shots = {}; // by shot type: played, runs, wickets
const MAX_BALLS = 300;
let resolved;

/** Every bowler's played cards go back into their pack, shuffled. */
function freshPacks(game, inn) {
  for (const b of inn.bowlers) {
    b.deck.drawPile.push(...b.deck.discardPile.splice(0), ...(b.index === inn.currentBowler ? inn.bowlerHand.splice(0) : []));
    shuffle(b.deck.drawPile, game.rng);
  }
}

for (const kind of KINDS) {
  for (let t = 0; t < trials; t++) {
    const game = new Game({
      ruleset,
      seed: `iso-${kind}-${t}`,
      options: { ...options, format: 'innings', overs: 50, wickets: 1, maxOversPerBowler: 50 },
    });
    resolved = game.options;
    const inn = game.current;
    const candidates = inn.squad.map((p, i) => [p, i]).filter(([p]) => keyOf(p) === kind);
    const [, who] = candidates[Math.floor(game.rng() * candidates.length)];
    let guard = 0;
    while (inn.wickets < 1 && inn.balls < MAX_BALLS && game.phase !== 'inningsOver' && game.phase !== 'gameOver') {
      if (++guard > 5000) throw new Error('trial did not finish');
      if (game.phase === 'chooseBatter') game.chooseBatter(who);
      else if (game.pendingBatting) apply(game, batter(game, params));
      else if (game.phase === 'chooseBowler') {
        freshPacks(game, inn);
        const ok = game.availableBowlers();
        game.chooseBowler(ok[Math.floor(game.rng() * ok.length)]);
      } else if (game.phase === 'bowl') apply(game, bowler(game, params));
      else apply(game, batter(game, params));
    }
    const r = batting[kind];
    r.innings++;
    r.outs += inn.wickets;
    r.runs += inn.runs;
    r.balls += inn.balls;
    for (const b of inn.log) {
      const st = (shots[b.shot.pile || b.shot.category] ||= { played: 0, runs: 0, wickets: 0, won: 0 });
      st.played++;
      st.runs += b.outcome.runs;
      st.wickets += b.outcome.wicket ? 1 : 0;
      st.won += b.outcome.winner === 'batter' ? 1 : 0;
      if (b.outcome.runs === 4) r.fours++;
      if (b.outcome.runs === 6) r.sixes++;
      const bk = b.bowlerPlayer?.kind || 'bowler';
      const w = (bowling[bk] ||= { balls: 0, runs: 0, wickets: 0 });
      w.balls += b.legal ? 1 : 0;
      w.runs += b.outcome.runs;
      w.wickets += b.outcome.wicket ? 1 : 0;
    }
  }
}

const fmt = (n, d = 1) => (Number.isFinite(n) ? n.toFixed(d) : '-');
console.log(`\n${ruleset.name}: ${trials} innings per role, batter=${batter.name}, bowler=${bowler.name}`);
console.log(`  options: battingStyle=${resolved.battingStyle}, scoring=${resolved.scoring || 'cards'}, swapPerBall=${resolved.swapPerBall}`);
console.log(`  batting${' '.repeat(15)}average  strike rate  balls/innings  4s/inn  6s/inn`);
for (const k of KINDS) {
  const r = batting[k];
  console.log(
    `  ${NAMES[k].padEnd(21)} ${fmt(r.runs / Math.max(1, r.outs)).padStart(7)}  ${fmt((100 * r.runs) / r.balls, 0).padStart(11)}  ${fmt(r.balls / r.innings).padStart(13)}  ${fmt(r.fours / r.innings).padStart(6)}  ${fmt(r.sixes / r.innings).padStart(6)}`,
  );
}
console.log('  bowling       average  economy  strike rate (balls per wicket)');
const BOWL_NAMES = { bowler: 'Bowlers', allrounder: 'All-rounders' };
for (const k of ['bowler', 'allrounder']) {
  const w = bowling[k];
  if (!w) continue;
  console.log(`  ${BOWL_NAMES[k].padEnd(13)} ${fmt(w.runs / w.wickets).padStart(7)}  ${fmt((6 * w.runs) / w.balls).padStart(7)}  ${fmt(w.balls / w.wickets).padStart(5)}`);
}
const total = Object.values(shots).reduce((a, x) => a + x.played, 0);
console.log('  shots played  share  runs/ball  out %  won %');
for (const [k, x] of Object.entries(shots)) {
  console.log(
    `  ${k.padEnd(12)} ${fmt((100 * x.played) / total, 0).padStart(5)}%  ${fmt(x.runs / x.played, 2).padStart(9)}  ${fmt((100 * x.wickets) / x.played).padStart(5)}  ${fmt((100 * x.won) / x.played, 0).padStart(5)}`,
  );
}
