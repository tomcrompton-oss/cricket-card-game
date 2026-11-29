// "Basic game" ruleset.
//
// - 10 overs a side, 5 bowlers x 12 cards (2 overs each).
// - Bowling player picks a bowler each over and holds a hand drawn from
//   that bowler's pile; each ball they play a card from hand or the top
//   card of the bowler's pile unseen.
// - Batter holds a hand from Defensive / Controlled / Attacking piles; each
//   ball they play a card from hand or the top card of a pile unseen.
// - Every card has a score out of 10 and a result in its corner. The higher
//   score wins and the winning card's result happens: W or dot for a
//   delivery, runs for a shot.
//
// Card data lives in basic-cards.js.

import { BOWLERS, BATTING_PILES } from './basic-cards.js';

export function resultLabel(result) {
  if (result === 'W') return 'W';
  return Number(result) === 0 ? 'Dot' : String(result);
}

export default {
  id: 'basic',
  name: 'Basic game',
  description:
    'Pick a bowler each over. Play a card from hand or draw one unseen. Higher score out of 10 wins and its corner result happens.',

  defaults: {
    format: 'alternate',
    overs: 10,
    wickets: 10,
    handSize: 3,
    maxOversPerBowler: 2,
    bowlerHandSize: 3,
    allowBlindDraw: true,
    bowlerCardVisible: true,
    batterRefill: 'samePile',
  },

  buildBowlers() {
    return BOWLERS.map((b) => ({
      id: b.id,
      name: b.name,
      color: b.color,
      text: `${b.cards.filter((c) => c[2] === 'W').length} wicket cards`,
      cards: b.cards.map(([name, score, result]) => ({
        name,
        score,
        result,
        corner: resultLabel(result),
      })),
    }));
  },

  buildBattingPiles() {
    return BATTING_PILES.map((p) => ({
      id: p.id,
      name: p.name,
      color: p.color,
      cards: p.cards.map(([name, score, runs]) => ({
        name,
        score,
        runs,
        category: p.id,
        text: p.name,
        corner: resultLabel(runs),
      })),
    }));
  },

  resolve({ delivery, shot }) {
    // Bowling scores are even and batting scores odd, so there are no draws.
    // If edited card data ever makes them equal, treat it as a dot ball.
    const vs = `${delivery.name} (${delivery.score}) v ${shot.name} (${shot.score})`;
    if (delivery.score === shot.score) return { runs: 0, winner: null, text: `${vs}: level, dot ball.` };
    const winner = delivery.score > shot.score ? 'bowler' : 'batter';
    if (winner === 'bowler') {
      return delivery.result === 'W'
        ? { wicket: true, winner, text: `${vs}: bowler wins, WICKET!` }
        : { runs: 0, winner, text: `${vs}: bowler wins, dot ball.` };
    }
    const runs = shot.runs;
    return {
      runs,
      winner,
      text: `${vs}: batter wins, ${runs === 0 ? 'dot ball' : `${runs} run${runs === 1 ? '' : 's'}`}.`,
    };
  },

  rulesHtml(options) {
    const bowlerRows = BOWLERS.map(
      (b) =>
        `<tr><th><span class="swatch" style="background:${b.color}"></span>${b.name}</th>
         <td>${b.cards.map(([n, s, r]) => `${n} ${s}${r === 'W' ? '<b>W</b>' : ''}`).join(', ')}</td></tr>`,
    ).join('');
    const pileRows = BATTING_PILES.map(
      (p) =>
        `<tr><th><span class="swatch" style="background:${p.color}"></span>${p.name}</th>
         <td>${p.cards.map(([n, s, r]) => `${n} ${s}<b>/${r}</b>`).join(', ')}</td></tr>`,
    ).join('');
    return `
      <ol>
        <li>Each over the bowling player picks a bowler (max ${options.maxOversPerBowler} overs each, not two in a row)
          and draws ${options.bowlerHandSize || 'all their'} cards from that bowler's pile.</li>
        <li>The bowler plays a card${options.bowlerCardVisible ? ', face up' : ' face down'}: one from hand${options.allowBlindDraw ? ', or the top card of the bowler\'s pile unseen' : ''}.</li>
        <li>The batter (hand of ${options.handSize})${options.bowlerCardVisible ? ' sees the delivery, then' : ''} plays a shot: one from hand${options.allowBlindDraw ? ', or the top card of any pile unseen' : ''}.
          After playing from hand they draw a replacement ${
            { samePile: 'from the same pile, so they keep one card of each type', choose: 'from a pile of their choice once the ball is over', random: 'from a random pile' }[options.batterRefill]
          }.</li>
        <li>Higher score wins. The winner's corner result happens: <b>W</b> or <b>Dot</b> for a delivery, runs for a shot.
          Bowling cards have even scores and batting cards odd, so there are no draws.</li>
        <li>The winning card is laid in the over's row; six cards make the over. Then pick the next bowler.</li>
      </ol>
      <p><b>Bowlers</b> (name, score, <b>W</b> = wicket card):</p>
      <table class="rules-table"><tbody>${bowlerRows}</tbody></table>
      <p><b>Batting piles</b> (name, score<b>/runs</b>):</p>
      <table class="rules-table"><tbody>${pileRows}</tbody></table>`;
  },
};
