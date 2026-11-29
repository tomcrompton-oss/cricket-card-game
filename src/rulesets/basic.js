// "Basic game" ruleset.
//
// - 10 overs a side, 5 bowlers x 12 cards (2 overs each).
// - Bowling player picks a bowler each over and holds a hand drawn from
//   that bowler's pile; each ball they play a card from hand or the top
//   card of the bowler's pile unseen.
// - Batter sees the delivery, then plays a shot from hand or the top card of
//   a Defensive / Controlled / Attacking pile unseen.
// - Every card has a score from 1 to 5. The higher score wins; equal is a draw.
//     Bowling card: one result (dot / chance / W) if the delivery wins.
//     Batting card: runs if the shot wins (top right), and a loss result (dot /
//     chance / W, bottom left). Draw: the better of the delivery's result and the
//     shot's loss result. Delivery higher: the worse of the two.
//   A "chance" means drawing a fielding card: caught (out), dropped or lands safe.
// - Batting order: batters 1-5 hold 3 cards (one of each type), all-rounders
//   6-8 hold 2 and bowlers 9-11 hold 1; the lower order choose which pile
//   to draw from.
//
// Card data lives in basic-cards.js.

import { BOWLERS, BATTING_PILES, FIELDING } from './basic-cards.js';

/** Label shown in a card's corner for a result. */
export function resultLabel(result) {
  if (result === 'W') return 'W';
  if (result === 'chance') return 'Chance';
  if (result === 'dot' || Number(result) === 0) return 'Dot';
  return String(result);
}

const SEVERITY = { dot: 0, chance: 1, W: 2 };

/**
 * The delivery's result or the shot's loss result, whichever is worse for the
 * batter (`pick` 'worse') or better ('better'). Returns { result, card } where
 * card is 'delivery' or 'shotLoss' (the batting card, placed upside down). When
 * both are the same, the batting card is used.
 */
function choose(delivery, shot, pick) {
  const d = SEVERITY[delivery.result];
  const s = SEVERITY[shot.lose];
  const useShot = pick === 'worse' ? s >= d : s <= d;
  return useShot ? { result: shot.lose, card: 'shotLoss' } : { result: delivery.result, card: 'delivery' };
}

/** What happens when the delivery wins, by the loseRule option (default: the worse result). */
export function losingResult(delivery, shot, loseRule) {
  return losingPick(delivery, shot, loseRule).result;
}

function losingPick(delivery, shot, loseRule) {
  if (loseRule === 'delivery') return { result: delivery.result, card: 'delivery' };
  if (loseRule === 'shot') return { result: shot.lose, card: 'shotLoss' };
  return choose(delivery, shot, 'worse');
}

/**
 * Compares a delivery and a shot. dMod and sMod adjust the scores (Squads
 * strengths and weaknesses). Returns { winner, result, card, d, s }:
 *   shot higher:     winner 'batter', the shot's win result (card 'shot')
 *   equal (a draw):  winner null, the better of the delivery's result and the shot's loss result
 *   delivery higher: winner 'bowler', the worse of the two (loseRule)
 * result is runs, 'dot', 'chance' or 'W'; card is the card that goes in the
 * over row: 'shot', 'shotLoss' (batting card upside down) or 'delivery'.
 */
export function contest({ delivery, shot, options, dMod = 0, sMod = 0 }) {
  const d = delivery.score + dMod;
  const s = shot.score + sMod;
  if (s > d) return { winner: 'batter', result: shot.win, card: 'shot', d, s };
  if (s === d) return { winner: null, ...choose(delivery, shot, 'better'), d, s };
  return { winner: 'bowler', ...losingPick(delivery, shot, options.loseRule), d, s };
}

/** Turns a contest into the ball's outcome, drawing a fielding card for a chance. */
export function resolveContest(c, { delivery, shot, field, dNote = '', sNote = '' }) {
  const score = (base, total, note) => (total === base ? `${base}` : `${base}${note} = ${total}`);
  const vs = `${delivery.name} (${score(delivery.score, c.d, dNote)}) v ${shot.name} (${score(shot.score, c.s, sNote)})`;
  const who = c.winner === 'batter' ? 'batter wins' : c.winner === 'bowler' ? 'bowler wins' : 'level';
  const base = { winner: c.winner, rowCard: c.card };
  if (c.result === 'chance') {
    const f = field();
    if (f.result === 'caught') {
      return { wicket: true, winner: c.winner, rowCard: 'fielding', fielding: f, text: `${vs}: ${who}, a chance... ${f.name}! OUT!` };
    }
    const runs = f.runs || 0;
    return {
      ...base,
      runs,
      fielding: f,
      text: `${vs}: ${who}, a chance... ${f.name}${runs ? `, ${runs} run${runs === 1 ? '' : 's'}` : ', dot ball'}.`,
    };
  }
  if (c.result === 'W') return { ...base, wicket: true, text: `${vs}: ${who}, WICKET!` };
  const runs = c.result === 'dot' ? 0 : Number(c.result);
  return { ...base, runs, text: `${vs}: ${who}, ${runs === 0 ? 'dot ball' : `${runs} run${runs === 1 ? '' : 's'}`}.` };
}

/** Per-bowler hand sizes from the bowlerHands option, e.g. "5,4,3,2,1". */
export function bowlerHands(options) {
  const parts = String(options.bowlerHands || '5,4,3,2,1').split(',').map((x) => Math.max(0, Math.min(12, Number(x) || 0)));
  return BOWLERS.map((_, i) => parts[i] ?? 3);
}

const ROLES = [
  { role: 'Batter', from: 1, to: 5, option: 'battersHand', refill: 'samePile' },
  { role: 'All-rounder', from: 6, to: 8, option: 'allroundersHand', refill: 'choose' },
  { role: 'Bowler', from: 9, to: 11, option: 'bowlersHand', refill: 'choose' },
];

export default {
  id: 'basic',
  name: 'Basic game',
  description:
    'Pick a bowler each over; the batter sees the delivery and answers. Scores 1-5: higher wins, equal is a draw; chances go to a fielding card. Batters, all-rounders and bowlers hold 3, 2 and 1 cards.',

  maxScore: 5,

  defaults: {
    format: 'alternate',
    overs: 10,
    wickets: 10,
    maxOversPerBowler: 2,
    bowlerRefill: false,
    allowBlindDraw: true,
    bowlerCardVisible: true,
    eyeIn: true,
    threeChoices: true,
    battingStyle: 'turnOver',
  },

  // Each bowler has their own hand size (bowlerHands below).
  hideOptions: ['bowlerHandSize'],

  options: [
    {
      key: 'bowlerHands',
      label: `Hand size of each bowler (${BOWLERS.map((b) => b.name).join(', ')})`,
      type: 'text',
      default: '5,4,3,2,1',
      pattern: '^\\s*\\d+(\\s*,\\s*\\d+){4}\\s*$',
    },
    {
      key: 'loseRule',
      label: 'When the delivery wins, the result is',
      type: 'select',
      default: 'worse',
      choices: [
        { value: 'worse', label: "The more serious of the delivery's result and the shot's lose result" },
        { value: 'delivery', label: "The delivery's result" },
        { value: 'shot', label: "The shot's lose result" },
      ],
    },
    { key: 'battersHand', label: 'Cards held by batters (No. 1-5)', type: 'number', default: 3, min: 1, max: 6 },
    { key: 'allroundersHand', label: 'Cards held by all-rounders (No. 6-8)', type: 'number', default: 2, min: 1, max: 6 },
    { key: 'bowlersHand', label: 'Cards held by bowlers (No. 9-11)', type: 'number', default: 1, min: 1, max: 6 },
  ],

  /** Who bats at each position: role, hand size and how they refill their hand. */
  battingOrder(options) {
    return Array.from({ length: 11 }, (_, i) => {
      const number = i + 1;
      const r = ROLES.find((x) => number >= x.from && number <= x.to);
      return { number, role: r.role, handSize: options[r.option], refill: r.refill };
    });
  },

  buildBowlers(options) {
    const hands = bowlerHands(options);
    return BOWLERS.map((b, i) => {
      const count = (r) => b.cards.filter((c) => c[2] === r).length;
      return {
        id: b.id,
        name: b.name,
        color: b.color,
        handSize: hands[i],
        text: `Hand of ${hands[i]} · ${count('W')} wicket, ${count('chance')} chance cards`,
        cards: b.cards.map(([name, score, result]) => ({ name, score, result, type: b.id, corner: resultLabel(result) })),
      };
    });
  },

  buildBattingPiles() {
    return BATTING_PILES.map((p) => ({
      id: p.id,
      name: p.name,
      color: p.color,
      cards: p.cards.map(([name, score, win, lose]) => ({
        name,
        score,
        win,
        lose,
        runs: win,
        category: p.id,
        corner: resultLabel(win),
        cornerLose: resultLabel(lose),
      })),
    }));
  },

  buildFieldingDeck() {
    return FIELDING.map(([name, result, runs]) => ({
      name,
      result,
      runs,
      corner: result === 'caught' ? 'W' : resultLabel(runs),
      text: result === 'caught' ? 'Out' : result === 'dropped' ? 'Not out' : `Not out, ${runs} run${runs === 1 ? '' : 's'}`,
    }));
  },

  /** Who wins and the result before any fielding card (shared with the simulator). */
  contest({ delivery, shot, options }) {
    return contest({ delivery, shot, options });
  },

  resolve({ delivery, shot, options, field }) {
    return resolveContest(contest({ delivery, shot, options }), { delivery, shot, field });
  },

  rulesHtml(options) {
    const tag = (r) => (r === 'W' ? '<b>W</b>' : r === 'chance' ? '<b>C</b>' : '');
    const bowlerRows = BOWLERS.map(
      (b) =>
        `<tr><th><span class="swatch" style="background:${b.color}"></span>${b.name}</th>
         <td>${b.cards.map(([n, s, r]) => `${n} ${s}${tag(r)}`).join(', ')}</td></tr>`,
    ).join('');
    const pileRows = BATTING_PILES.map(
      (p) =>
        `<tr><th><span class="swatch" style="background:${p.color}"></span>${p.name}</th>
         <td>${p.cards.map(([n, s, w, l]) => `${n} ${s}<b>/${w}</b>${tag(l)}`).join(', ')}</td></tr>`,
    ).join('');
    const fieldCounts = ['caught', 'dropped', 'safe'].map((r) => FIELDING.filter((f) => f[1] === r).length);
    const lose = {
      worse: "the more serious of the delivery's result and the shot's lose result (W, then Chance, then Dot)",
      delivery: "the delivery's result",
      shot: "the shot's lose result",
    }[options.loseRule];
    return `
      <ol>
        <li>Each over the bowling player picks a bowler (max ${options.maxOversPerBowler} overs each, not two in a row)
          and draws that bowler's hand: ${BOWLERS.map((b, i) => `${b.name} ${bowlerHands(options)[i]}`).join(', ')} cards.
          ${options.bowlerRefill ? 'Played cards are replaced from the pile.' : 'Played cards are not replaced during the over: once the hand is empty, deliveries come from the top of the pile, unseen.'}</li>
        <li>The bowler plays a card${options.bowlerCardVisible ? ', face up' : ' face down'}: one from hand${options.allowBlindDraw ? ", or the top card of the bowler's pile unseen" : ''}.</li>
        ${
          options.battingStyle === 'turnOver'
            ? `<li><b>No batting hand:</b> after the delivery, batters (No. 1-5) turn over the top card of each pile; all-rounders
          (No. 6-8) pick any two piles and turn over their top cards; bowlers (No. 9-11) pick one pile and must play that card.
          The batter plays one turned-over card; the others are discarded.</li>`
            : `<li>The batter${options.bowlerCardVisible ? ' sees the delivery, then' : ''} plays a shot: one from hand${options.allowBlindDraw ? ', or the top card of any pile unseen' : ''}.</li>`
        }
        ${
          options.eyeIn && options.battingStyle !== 'turnOver'
            ? `<li><b>Getting your eye in:</b> a new batter's cards all start face down (you can see their type, not the card).
          Each ball, after the delivery, you may look at one face-down card. Play a face-up card, the card you looked at, or an unseen card from a pile.
          Each ball you win lets you hold one more card face up (up to your hand size); otherwise the card you looked at goes back face down.</li>`
            : ''
        }
        <li>Every card scores 1 to 5. If the shot scores higher, its win result (top right) happens: its runs.
          If the delivery scores higher, the result is ${lose}.
          Equal scores are a draw: the batter gets the <b>better</b> of the delivery's result and the shot's loss result.</li>
        <li><b>Chance:</b> draw a fielding card. Caught: out, and the fielding card goes in the over row. Dropped: dot ball. Lands safe: the runs on the card.
          (Fielding pack: ${fieldCounts[0]} caught, ${fieldCounts[1]} dropped, ${fieldCounts[2]} lands safe.)</li>
        <li ${options.battingStyle === 'turnOver' ? 'hidden' : ''}><b>Batting order:</b> batters (No. 1-5) hold ${options.battersHand} cards and replace each card from the same pile;
          all-rounders (No. 6-8) hold ${options.allroundersHand} and bowlers (No. 9-11) hold ${options.bowlersHand},
          choosing which pile to draw from after each ball. When a new batter holds fewer cards, the player chooses which to throw away.</li>
        <li>The card whose result happened is laid in the over's row; six cards make the over. A batting card that gave its
          loss result goes in upside down, so its bottom-left result reads the right way up.</li>
      </ol>
      <p><b>Bowlers</b> (name, score, <b>W</b> wicket, <b>C</b> chance, otherwise dot):</p>
      <div class="table-scroll"><table class="rules-table"><tbody>${bowlerRows}</tbody></table></div>
      <p><b>Batting piles</b> (name, score<b>/runs if it wins</b>, then <b>W</b> or <b>C</b> if losing is a wicket or chance, otherwise dot):</p>
      <div class="table-scroll"><table class="rules-table"><tbody>${pileRows}</tbody></table></div>`;
  },
};
