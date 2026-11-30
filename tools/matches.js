#!/usr/bin/env node
// Full T10 matches between two computer teams (one innings each), with the
// batting side's view of a wicket changing as the game goes on.
//
// How much a wicket is worth to the batter (in runs):
//   - resources: base x balls left / wickets in hand (early with wickets in hand
//     about 8 runs; late in the innings it falls so batters slog; after a
//     collapse it rises so they defend),
//   - chasing: scaled by par rate / required rate (behind the rate: take risks;
//     cruising: protect wickets),
//   - random: each team has an aggression factor for the match (x0.6-1.4) and
//     every ball has +-20% noise.
// The smart bowler assumes the batter thinks the same way.
//
// Usage:
//   node tools/matches.js                                 # four-shots, hand + swap
//   node tools/matches.js games=500 battingStyle=turnOver
// Settings: games=N (default 300), par=N (par runs per over, default 9),
// base=N (start-of-innings wicket value, default 8), workers=N (parallel
// processes, default: CPU count); other key=value are game options.

import { spawn } from 'node:child_process';
import { availableParallelism } from 'node:os';
import { fileURLToPath } from 'node:url';
import { Game, oversText } from '../src/engine.js';
import { getRuleset } from '../src/rulesets/index.js';
import { createRng } from '../src/rng.js';
import { smartBatter, smartBowler, apply } from './strategies.js';

const args = process.argv.slice(2);
const options = { battingStyle: 'hand', swapPerBall: 'true', allowBlindDraw: 'false' };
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
const games = Number(take('games', 300));
const par = Number(take('par', 9));
const base = Number(take('base', 8));
const seedBase = take('seed', 'match');
const workers = Number(take('workers', Math.max(1, availableParallelism())));
const shard = take('shard', null); // internal: "i/n" when run as a worker
const ruleset = getRuleset(rulesetId);

/** How many runs a wicket is worth to the side batting now. */
function wicketValue(game, aggression, noise) {
  const inn = game.current;
  const { overs, wickets } = game.options;
  const ballsLeft = Math.max(1, overs * 6 - inn.balls);
  const wicketsLeft = Math.max(1, wickets - inn.wickets);
  let v = (base / 6) * (ballsLeft / wicketsLeft); // = base at the start (60 balls, 10 wickets)
  const other = game.innings.find((i) => i !== inn);
  if (other && other.done) {
    const need = other.runs + 1 - inn.runs;
    const required = (6 * Math.max(0, need)) / ballsLeft;
    v *= Math.min(3, Math.max(0.25, par / Math.max(0.5, required)));
  }
  v *= aggression[inn.battingPlayer] * noise;
  return Math.max(1, Math.round(Math.min(40, v))); // whole runs keep the strategy's memo small
}

function newStats() {
  return {
  innings: [[], []], // per batting order: { runs, wickets, balls, allOut }
  firstWins: 0,
  secondWins: 0,
  ties: 0,
  runMargins: [],
  wicketMargins: [],
  aggressiveWins: 0,
  decided: 0,
  resolved: null,
  phases: [0, 1, 2].map(() => ({ runs: 0, wickets: 0, balls: 0 })), // powerplay, middle, death
  byType: {}, // bowling type -> { runs, wickets, balls }
  };
}

function play(stats, g) {
  const rng = createRng(`${seedBase}-${g}`);
  const aggression = [0.6 + 0.8 * rng(), 0.6 + 0.8 * rng()];
  const game = new Game({ ruleset, seed: `${seedBase}-${g}`, options: { ...options, format: 'innings' } });
  stats.resolved = game.options;
  let guard = 0;
  while (game.phase !== 'gameOver') {
    if (++guard > 20000) throw new Error('match did not finish');
    if (game.phase === 'inningsOver') {
      game.nextInnings();
      continue;
    }
    const params = { wicketValue: wicketValue(game, aggression, 0.8 + 0.4 * rng()) };
    const batting = game.pendingBatting || game.phase === 'bat' || game.phase === 'chooseBatter';
    apply(game, (batting ? smartBatter : smartBowler)(game, params));
  }
  const overs = game.options.overs;
  const phaseOf = (over) => (over < Math.round(overs * 0.3) ? 0 : over < Math.round(overs * 0.75) ? 1 : 2);
  for (const inn of game.innings) {
    let legal = 0;
    for (const b of inn.log) {
      const ty = (stats.byType[b.delivery.type || 'other'] ||= { runs: 0, wickets: 0, balls: 0 });
      ty.runs += b.outcome.runs;
      ty.wickets += b.outcome.wicket ? 1 : 0;
      ty.balls += b.legal ? 1 : 0;
      const ph = stats.phases[phaseOf(Math.floor(legal / 6))];
      ph.runs += b.outcome.runs;
      ph.wickets += b.outcome.wicket ? 1 : 0;
      if (b.legal) {
        ph.balls++;
        legal++;
      }
    }
  }
  game.innings.forEach((inn, i) => {
    stats.innings[i].push({ runs: inn.runs, wickets: inn.wickets, balls: inn.balls, allOut: inn.wickets >= game.options.wickets });
  });
  const r = game.result;
  const [first, second] = game.innings;
  if (r.winner == null) stats.ties++;
  else {
    stats.decided++;
    if (r.winner === first.battingPlayer) {
      stats.firstWins++;
      stats.runMargins.push(first.runs - second.runs);
    } else {
      stats.secondWins++;
      stats.wicketMargins.push(game.options.wickets - second.wickets);
    }
    const bolder = aggression[0] > aggression[1] ? 0 : 1;
    if (r.winner === bolder) stats.aggressiveWins++;
  }
}

function merge(a, b) {
  for (const k of ['firstWins', 'secondWins', 'ties', 'aggressiveWins', 'decided']) a[k] += b[k];
  for (const k of ['runMargins', 'wicketMargins']) a[k].push(...b[k]);
  a.innings[0].push(...b.innings[0]);
  a.innings[1].push(...b.innings[1]);
  a.resolved ||= b.resolved;
  for (const [k, v] of Object.entries(b.byType)) {
    const t = (a.byType[k] ||= { runs: 0, wickets: 0, balls: 0 });
    t.runs += v.runs;
    t.wickets += v.wickets;
    t.balls += v.balls;
  }
  a.phases.forEach((p, i) => {
    p.runs += b.phases[i].runs;
    p.wickets += b.phases[i].wickets;
    p.balls += b.phases[i].balls;
  });
  return a;
}

if (shard) {
  // Worker: play every n-th match and hand the raw numbers back.
  const [i, n] = shard.split('/').map(Number);
  const stats = newStats();
  for (let g = i; g < games; g += n) play(stats, g);
  process.stdout.write(JSON.stringify(stats));
  process.exit(0);
}

const n = Math.min(workers, games);
const self = fileURLToPath(import.meta.url);
const parts = await Promise.all(
  Array.from({ length: n }, (_, i) =>
    new Promise((resolve, reject) => {
      const child = spawn(process.execPath, [self, ...args, `shard=${i}/${n}`], { stdio: ['ignore', 'pipe', 'inherit'] });
      let out = '';
      child.stdout.on('data', (d) => (out += d));
      child.on('close', (code) => (code === 0 ? resolve(JSON.parse(out)) : reject(new Error(`worker ${i} failed`))));
    }),
  ),
);
const stats = parts.reduce(merge, newStats());
const resolved = stats.resolved;

const mean = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : NaN);
const pct = (n, d = games) => `${((100 * n) / d).toFixed(1)}%`;
const quant = (xs, q) => {
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor(q * s.length))];
};
const fmt = (n, d = 1) => (Number.isFinite(n) ? n.toFixed(d) : '-');

console.log(`\n${ruleset.name}: ${games} T${resolved.overs} matches, smart v smart, dynamic wicket value (base ${base}, par ${par}/over)`);
console.log(`  options: battingStyle=${resolved.battingStyle}, swapPerBall=${resolved.swapPerBall}, allowBlindDraw=${resolved.allowBlindDraw}, scoring=${resolved.scoring}`);
console.log('                 avg score  median  10th-90th  avg wkts  avg overs  bowled out');
['Batting first', 'Chasing'].forEach((label, i) => {
  const xs = stats.innings[i];
  const runs = xs.map((x) => x.runs);
  const avgBalls = Math.round(mean(xs.map((x) => x.balls)));
  console.log(
    `  ${label.padEnd(14)} ${fmt(mean(runs)).padStart(9)}  ${String(quant(runs, 0.5)).padStart(6)}  ${`${quant(runs, 0.1)}-${quant(runs, 0.9)}`.padStart(9)}  ${fmt(mean(xs.map((x) => x.wickets))).padStart(8)}  ${oversText(avgBalls).padStart(9)}  ${pct(xs.filter((x) => x.allOut).length).padStart(10)}`,
  );
});
const anyAllOut = stats.innings[0].filter((x, i) => x.allOut || stats.innings[1][i].allOut).length;
console.log(`  matches with a side bowled out: ${pct(anyAllOut)}`);
console.log(
  `  results: batting first won ${pct(stats.firstWins)} (avg margin ${fmt(mean(stats.runMargins))} runs), chasing won ${pct(stats.secondWins)} (avg ${fmt(mean(stats.wicketMargins))} wickets left), ties ${pct(stats.ties)} (would need a bowl-out)`,
);
{
  const o = resolved.overs;
  const cut1 = Math.round(o * 0.3);
  const cut2 = Math.round(o * 0.75);
  const names = [`overs 1-${cut1}`, `overs ${cut1 + 1}-${cut2}`, `overs ${cut2 + 1}-${o}`];
  console.log(
    `  by phase (runs per over, balls per wicket): ${stats.phases
      .map((p, i) => `${names[i]} ${fmt((6 * p.runs) / p.balls)} rpo, ${fmt(p.balls / p.wickets)} b/w`)
      .join(' · ')}`,
  );
}
console.log(
  `  bowling by type: ${Object.entries(stats.byType)
    .map(([k, t]) => `${k} ${fmt((6 * t.runs) / t.balls)} rpo, avg ${fmt(t.runs / t.wickets)}, ${fmt(t.balls / t.wickets)} b/w (${pct(t.balls, Object.values(stats.byType).reduce((a, x) => a + x.balls, 0))} of balls)`)
    .join(' · ')}`,
);
console.log(`  the more aggressive team won ${pct(stats.aggressiveWins, stats.decided)} of decided matches`);
