// "Squads" ruleset: the Basic game played with a players deck.
//
// - Each side is dealt 6 batters, 2 all-rounders and 3 bowlers from the
//   players deck (see squads-cards.js).
// - The batting side chooses who comes in at the start and after each wicket.
//   A player's batting score is how many cards they hold. Batters hold one of
//   each type; all-rounders and bowlers choose the pile for each card. A "+1
//   card" strength adds a card that must come from that pile.
// - The 3 bowlers and 2 all-rounders are the side's bowlers. Bowling type sets
//   which delivery pile they use (each bowler has their own); bowling score is
//   their hand size.
// - Strengths and weaknesses change a card's score by +1 / -1, by delivery
//   length (full / good / short), pace or spin, or the type of shot.
//   Equal scores are a dot ball (tieResult setting).
//
// Everything else (results, chances and fielding, eye in, no bowler refills)
// is the Basic game's.

import basic, { contest, resolveContest, resultLabel } from './basic.js';
import { BOWLERS as DELIVERIES } from './basic-cards.js';
import { BATTERS, ALLROUNDERS, BOWLERS, TRAITS, LENGTHS, STYLE } from './squads-cards.js';
import { shuffle } from '../rng.js';

const TYPES = Object.fromEntries(DELIVERIES.map((b) => [b.id, b]));
const LENGTH_NAMES = { full: 'Full', good: 'Good length', short: 'Short' };
const lengthOf = (name) => LENGTHS[name] || 'good';

function player(kind, row, id) {
  const [name, bat, strength, weakness, bowlType, bowl] = row;
  const s = TRAITS[strength];
  const w = TRAITS[weakness];
  const battingAllrounder = kind === 'allrounder' && !!(s.extra || s.vs);
  return {
    id,
    name,
    kind, // 'batter' | 'allrounder' | 'bowler'
    roleName: kind === 'batter' ? 'Batter' : kind === 'bowler' ? 'Bowler' : battingAllrounder ? 'Batting all-rounder' : 'Bowling all-rounder',
    bat,
    bowlType: bowlType || null,
    bowl: bowl || 0,
    strength: { key: strength, ...s },
    weakness: { key: weakness, ...w },
  };
}

/** The whole players deck. */
export function playersDeck() {
  return {
    batter: BATTERS.map((r, i) => player('batter', r, `bat${i}`)),
    allrounder: ALLROUNDERS.map((r, i) => player('allrounder', r, `ar${i}`)),
    bowler: BOWLERS.map((r, i) => player('bowler', r, `bowl${i}`)),
  };
}

/** Sum of a player's batting score changes against a delivery. */
export function battingMod(p, delivery) {
  if (!p) return 0;
  const tags = [delivery.length, delivery.style];
  let m = 0;
  for (const t of [p.strength, p.weakness]) for (const tag of tags) m += t.vs?.[tag] || 0;
  return m;
}

/** Sum of a bowler's score changes for a delivery against a shot. */
export function bowlingMod(p, delivery, shot) {
  if (!p) return 0;
  let m = 0;
  for (const t of [p.strength, p.weakness]) {
    m += t.len?.[delivery.length] || 0;
    m += t.shot?.[shot.pile || shot.category] || 0;
  }
  return m;
}

function traitList(p) {
  return `${p.strength.name} (${p.strength.text}); ${p.weakness.name} (${p.weakness.text})`;
}

const sign = (n) => (n > 0 ? `+${n}` : `${n}`);

export default {
  ...basic,
  id: 'squads',
  name: 'Squads (players deck)',
  description:
    'The Basic game with a players deck: each side is dealt 6 batters, 2 all-rounders and 3 bowlers, each with a batting or bowling score and a strength and weakness. Choose your next batter at each wicket.',

  defaults: { ...basic.defaults },
  hideOptions: ['bowlerHandSize', 'bowlerHands', 'battersHand', 'allroundersHand', 'bowlersHand'],

  options: [
    ...basic.options,
    {
      key: 'tieResult',
      label: 'When scores are equal (strengths and weaknesses can make them equal)',
      type: 'select',
      default: 'dot',
      choices: [
        { value: 'dot', label: 'Dot ball' },
        { value: 'bowler', label: 'The delivery wins' },
        { value: 'batter', label: 'The shot wins' },
      ],
    },
  ],

  /** Deals each side 6 batters, 2 all-rounders and 3 bowlers at random. */
  buildSquads(options, rng) {
    const deck = playersDeck();
    const piles = Object.fromEntries(Object.entries(deck).map(([k, v]) => [k, shuffle([...v], rng)]));
    const deal = () => [...piles.batter.splice(0, 6), ...piles.allrounder.splice(0, 2), ...piles.bowler.splice(0, 3)];
    return [deal(), deal()];
  },

  /**
   * Batting hand slots: a pile id, or null for a pile the player chooses.
   * Batters with a score of 3: one of each type. Everyone else: free choice. A "+1 card" strength adds
   * a slot that must come from that pile.
   */
  battingSlots(p) {
    const base = p.kind === 'batter' && p.bat >= 3 ? ['defensive', 'controlled', 'attacking'] : Array(p.bat).fill(null);
    return p.strength.extra ? [...base, p.strength.extra] : base;
  },

  /** The fielding side's bowlers: its bowlers and all-rounders, each with their own pile. */
  buildBowlers(options, rng, { squad } = {}) {
    return squad
      .filter((p) => p.bowlType)
      .map((p) => {
        const type = TYPES[p.bowlType];
        return {
          id: p.id,
          name: p.name,
          typeName: type.name,
          color: type.color,
          handSize: p.bowl,
          player: p,
          text: `${type.name} · hand of ${p.bowl} · ${p.strength.text}, ${p.weakness.text}`,
          cards: type.cards.map(([name, score, result]) => ({
            name,
            score,
            result,
            length: lengthOf(name),
            style: STYLE[type.id],
            corner: resultLabel(result),
            text: LENGTH_NAMES[lengthOf(name)],
          })),
        };
      });
  },

  /** The printed shot score needed to beat a delivery, for a shot from this pile (for the UI). */
  scoreToBeat({ delivery, pile, batter, bowler }) {
    return delivery.score + bowlingMod(bowler?.player, delivery, { pile }) - battingMod(batter, delivery);
  },

  contest({ delivery, shot, options, batter, bowler }) {
    return contest({
      delivery,
      shot,
      options,
      dMod: bowlingMod(bowler?.player, delivery, shot),
      sMod: battingMod(batter, delivery),
    });
  },

  resolve({ delivery, shot, options, field, batter, bowler }) {
    const dMod = bowlingMod(bowler?.player, delivery, shot);
    const sMod = battingMod(batter, delivery);
    const c = contest({ delivery, shot, options, dMod, sMod });
    return resolveContest(c, { delivery, shot, field, dNote: dMod ? ` ${sign(dMod)}` : '', sNote: sMod ? ` ${sign(sMod)}` : '' });
  },

  rulesHtml(options) {
    const deck = playersDeck();
    const row = (p) =>
      `<tr><th>${p.name}</th><td>${p.roleName}</td><td>${p.bat}${p.strength.extra ? '+1' : ''}</td>
       <td>${p.bowlType ? `${TYPES[p.bowlType].name} ${p.bowl}` : ''}</td><td>${traitList(p)}</td></tr>`;
    const table = (list) =>
      `<div class="table-scroll"><table class="rules-table"><thead><tr><th>Player</th><th>Role</th><th>Bat</th><th>Bowl</th><th>Strength; weakness</th></tr></thead>
       <tbody>${list.map(row).join('')}</tbody></table></div>`;
    return `
      <ol>
        <li><b>Teams:</b> each side is dealt 6 batters, 2 all-rounders and 3 bowlers at random from the players deck.</li>
        <li><b>Batting order:</b> the batting side chooses who comes in at the start and after every wicket.
          A player's batting score is how many cards they hold. Batters hold one of each type; all-rounders and bowlers
          choose the pile for each card. "+1 card" strengths add a card that must come from that pile.</li>
        <li><b>Bowling:</b> the 3 bowlers and 2 all-rounders bowl, ${options.maxOversPerBowler} overs each. Bowling type sets the
          delivery pile (every bowler has their own); bowling score is their hand size. Deliveries show their length.</li>
        <li><b>Strengths and weaknesses</b> add or take 1 from a card's score: by length (full, good, short), pace or spin,
          or (bowlers) the type of shot. Equal scores: ${{ dot: 'dot ball', bowler: 'the delivery wins', batter: 'the shot wins' }[options.tieResult]}.</li>
      </ol>
      ${basic.rulesHtml.call(this, { ...options, bowlerHands: '' })
        .replace(/<li>Each over the bowling player picks a bowler[\s\S]*?<\/li>/, '')
        .replace(/<li><b>Batting order:<\/b>[\s\S]*?<\/li>/, '')}
      <p><b>Players deck: batters</b></p>${table(deck.batter)}
      <p><b>All-rounders</b></p>${table(deck.allrounder)}
      <p><b>Bowlers</b></p>${table(deck.bowler)}`;
  },
};
