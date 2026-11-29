#!/usr/bin/env node
// Plays many computer-vs-computer games to get a quick feel for how a
// ruleset (and its options) balances: typical scores, wickets, win rates.
//
// Usage:
//   node tools/simulate.js                                  # every ruleset, random play
//   node tools/simulate.js basic batter=smart               # smart batter v random bowler
//   node tools/simulate.js basic batter=smart bowler=smart  # both smart
//   node tools/simulate.js basic batter=smart wicketValue=10 games=5000 bowlerCardVisible=false
//
// Simulator settings:
//   games=N           number of games (default 2000)
//   batter=NAME       batting strategy: random | smart (default random)
//   bowler=NAME       bowling strategy: random | smart (default random)
//   wicketValue=N     (smart batter) how many runs it thinks a wicket is worth (default 6)
//   blindChance=P     (random players) chance of playing a pile's top card unseen (default 0.2)
// Any other key=value is a game option (see docs/RULESETS.md), e.g. overs=5.

import { Game } from '../src/engine.js';
import { RULESETS, getRuleset } from '../src/rulesets/index.js';
import { BATTERS, BOWLERS, playGame } from './strategies.js';

const args = process.argv.slice(2);
const options = {};
const ids = [];
for (const a of args) {
  const m = a.match(/^([\w-]+)=(.*)$/);
  if (m) options[m[1]] = m[2];
  else ids.push(a);
}
const take = (key, fallback) => {
  const v = options[key] ?? fallback;
  delete options[key];
  return v;
};
const games = Number(take('games', 2000));
const batterName = take('batter', 'random');
const bowlerName = take('bowler', 'random');
const params = { wicketValue: Number(take('wicketValue', 6)), blindChance: Number(take('blindChance', 0.2)) };
const batter = BATTERS[batterName] || fail(`Unknown batter "${batterName}" (${Object.keys(BATTERS).join(', ')})`);
const bowler = BOWLERS[bowlerName] || fail(`Unknown bowler "${bowlerName}" (${Object.keys(BOWLERS).join(', ')})`);

const rulesets = ids.length ? ids.map((id) => getRuleset(id) || fail(`Unknown ruleset "${id}"`)) : RULESETS;

function fail(msg) {
  console.error(msg);
  console.error(`Known rulesets: ${RULESETS.map((r) => r.id).join(', ')}`);
  process.exit(1);
}

const mean = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;

for (const ruleset of rulesets) {
  const runs = [];
  const wickets = [];
  const balls = [];
  const fours = [];
  const sixes = [];
  const counts = { batterWins: 0, balls: 0, blindShots: 0 };
  const batting = {}; // by role: { innings, runs, balls, outs }
  const bowling = {}; // by bowler kind or type: { balls, runs, wickets }
  const wins = [0, 0];
  let ties = 0;
  let resolved;
  for (let g = 0; g < games; g++) {
    const game = new Game({ ruleset, options, seed: `sim-${ruleset.id}-${g}` });
    resolved = game.options;
    playGame(game, { batter, bowler, params });
    for (const inn of game.innings) {
      runs.push(inn.runs);
      wickets.push(inn.wickets);
      balls.push(inn.balls);
      fours.push(inn.log.filter((b) => b.outcome.runs === 4).length);
      sixes.push(inn.log.filter((b) => b.outcome.runs === 6).length);
      const seen = new Set();
      for (const b of inn.log) {
        if (b.batterRole) {
          const role = b.batterRole.includes('all-rounder') ? 'All-rounder' : b.batterRole;
          const r = (batting[role] ||= { innings: 0, runs: 0, balls: 0, outs: 0 });
          if (!seen.has(b.batter)) {
            seen.add(b.batter);
            r.innings++;
          }
          r.runs += b.outcome.runs;
          r.balls += b.legal ? 1 : 0;
          r.outs += b.outcome.wicket ? 1 : 0;
        }
        if (b.bowler) {
          const kind = b.bowlerPlayer ? { bowler: 'Bowler', allrounder: 'All-rounder' }[b.bowlerPlayer.kind] || b.bowlerPlayer.kind : b.bowler;
          const w = (bowling[kind] ||= { balls: 0, runs: 0, wickets: 0 });
          w.balls += b.legal ? 1 : 0;
          w.runs += b.outcome.runs;
          w.wickets += b.outcome.wicket ? 1 : 0;
        }
        counts.balls++;
        if (b.outcome.winner === 'batter') counts.batterWins++;
        if (b.shotBlind) counts.blindShots++;
      }
    }
    if (game.result.winner == null) ties++;
    else wins[game.result.winner]++;
  }
  const sorted = [...runs].sort((a, b) => a - b);
  const pct = (p) => sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))];
  const avgBalls = Math.round(mean(balls));

  console.log(
    `\n${ruleset.name} (${ruleset.id}): ${games} games, batter=${batterName}, bowler=${bowlerName}` +
      (batterName === 'smart' || bowlerName === 'smart' ? `, wicketValue=${params.wicketValue}` : ''),
  );
  console.log(`  options: ${JSON.stringify(resolved)}`);
  console.log(`  innings score: mean ${mean(runs).toFixed(1)}, median ${pct(0.5)}, 10th-90th pct ${pct(0.1)}-${pct(0.9)}`);
  console.log(
    `  wickets: mean ${mean(wickets).toFixed(2)} of ${resolved.wickets} · overs batted: mean ${Math.floor(avgBalls / 6)}.${avgBalls % 6} of ${resolved.overs}`,
  );
  console.log(
    `  per innings: ${mean(fours).toFixed(1)} fours, ${mean(sixes).toFixed(1)} sixes · batter wins ${((100 * counts.batterWins) / counts.balls).toFixed(0)}% of balls · ${((100 * counts.blindShots) / counts.balls).toFixed(0)}% of shots played unseen`,
  );
  const order = ['Batter', 'All-rounder', 'Bowler'];
  const roles = Object.keys(batting).sort((a, b) => order.indexOf(a) - order.indexOf(b));
  if (roles.length) {
    console.log('  batting by role (per player innings):');
    for (const role of roles) {
      const r = batting[role];
      console.log(
        `    ${role.padEnd(12)} ${(r.runs / r.innings).toFixed(1).padStart(5)} runs per innings · average ${(r.outs ? r.runs / r.outs : r.runs).toFixed(1).padStart(5)} · strike rate ${((100 * r.runs) / Math.max(1, r.balls)).toFixed(0).padStart(3)} · ${(r.innings / games / 2).toFixed(1)} per side per game`,
      );
    }
  }
  const kinds = Object.keys(bowling);
  if (kinds.length) {
    console.log('  bowling:');
    for (const k of kinds.sort()) {
      const w = bowling[k];
      console.log(
        `    ${k.padEnd(12)} economy ${((6 * w.runs) / Math.max(1, w.balls)).toFixed(1).padStart(4)} per over · average ${(w.wickets ? w.runs / w.wickets : w.runs).toFixed(1).padStart(5)} runs per wicket`,
      );
    }
  }
  console.log(
    `  results: Player 1 won ${((100 * wins[0]) / games).toFixed(1)}%, Player 2 won ${((100 * wins[1]) / games).toFixed(1)}%, ties ${((100 * ties) / games).toFixed(1)}%`,
  );
}
