// "Four shots" ruleset: Squads with four batting piles and line and length.
//
// - Batting piles: Defensive (leaves, blocks), Controlled (drop and run,
//   nudges), Attacking (drives, cuts, pulls) and Slog (lofts, hooks, slog
//   sweeps). Defensive cards score highest and make few runs; slogs score
//   lowest, win 4s and 6s, and are often out when beaten.
// - Every delivery has a length (short / good / full) and a line (off /
//   middle / leg). Shot cards carry +1 / -1 against lines and lengths;
//   good length and middle line never change a score.
// - Bowlers have 24 cards each (2 overs use 12), so a second over isn't made
//   of leftovers.
// - Batting forms (settings): a hand with one swap per ball; turn over (no
//   hand); and dice scoring, where cards have no numbers and each player
//   rolls a die after both cards are down.
//
// Players, strengths and weaknesses, chances and fielding are the Squads rules.

import squads, { battingMod, bowlingMod, playersDeck } from './squads.js';
import { shuffle } from '../rng.js';
import { contest, resolveContest, resultLabel } from './basic.js';
import { STYLE } from './basic-cards.js';
import { BOWLERS, BATTING_PILES, BATTING_CLASSES, STARS, BUNNIES, MAKEUPS, TWO_TYPES, TWO_TYPE_OF, twoTypePack, parseMakeup, parseMods, parseZones, qualityName, STUMPS, EDGE_ZONES } from './four-shots-cards.js';

const LENGTH_NAMES = { full: 'Full', good: 'Good length', short: 'Short' };
const LINE_NAMES = { off: 'Off', middle: 'Middle', leg: 'Leg' };
const TAG_NAMES = { ...LENGTH_NAMES, ...LINE_NAMES };
const TYPES = Object.fromEntries(BOWLERS.map((b) => [b.id, b]));

/** +1 / -1 from a shot card against the delivery's line and length. */
export function shotMod(shot, delivery) {
  const m = shot.mods || {};
  return (m[delivery.length] || 0) + (m[delivery.line] || 0);
}

/** e.g. '+1 Full · -1 Short' */
export function modsText(mods) {
  return Object.entries(mods || {})
    .sort((a, b) => b[1] - a[1])
    .map(([k, v]) => `${v > 0 ? '+1' : '-1'} ${TAG_NAMES[k] || k}`)
    .join(' · ');
}

// For player traits that name a shot type, a slog counts as an attacking shot.
const traitShot = (shot) => ({ pile: shot.pile === 'slog' ? 'attacking' : shot.pile || shot.category });

const PILE_ORDER = ['defensive', 'controlled', 'attacking', 'slog'];

/** Per-shot-type modifier from the typeMods option, e.g. "2,1,0,-1" (Defensive, Controlled, Attacking, Slog). */
export function typeMod(shot, options = {}) {
  const parts = String(options.typeMods || '0,0,0,0').split(',').map((x) => Number(x) || 0);
  const i = PILE_ORDER.indexOf(shot.pile || shot.category);
  return i >= 0 ? parts[i] || 0 : 0;
}

/** Is the delivery in one of the shot's target zones (its cell of the line-and-length grid)? */
export function inZone(shot, delivery) {
  return !shot.zones || shot.zones.includes(`${delivery.length}-${delivery.line}`);
}

/** Does this shot lose automatically (zones model, delivery outside its zones)? */
export function outOfZone(shot, delivery, options = {}) {
  return options.shotModel !== 'mods' && !inZone(shot, delivery);
}

function mods({ delivery, shot, batter, bowler, options }) {
  const traits = options.traits !== false;
  return {
    dMod: traits ? bowlingMod(bowler?.player, delivery, traitShot(shot)) : 0,
    sMod: (traits ? battingMod(batter, delivery) : 0) + (options.shotModel === 'mods' ? shotMod(shot, delivery) : 0) + typeMod(shot, options),
  };
}

/**
 * A delivery hitting the stumps - full or good length on a middle or leg line
 * (the four squares the stumps fill in the bowler's view) - is a wicket;
 * anything else is a chance. With `middleOnly`, only the middle line hits.
 */
export function onStumps(length, line, middleOnly = false) {
  return (line === 'middle' || (line === 'leg' && !middleOnly)) && (length === 'full' || length === 'good');
}

/**
 * The stumps-pack rules (deliveryResults 'stumpsPack'): who wins and the
 * result before any stumps or fielding card.
 *   In the shot's zone (green): scores compared - batter higher: the shot's
 *   runs; level: dot; bowler higher: a catching chance.
 *   Outside it, on the stumps (red): draw a stumps card (bowled, LBW or missing).
 *   Outside it, off the stumps (yellow): dot ball.
 */
export function stumpsPackContest({ delivery, shot, miss, d, s }) {
  if (miss && (shot.edges || []).includes(`${delivery.length}-${delivery.line}`)) {
    return { winner: 'bowler', result: 'chance', card: 'delivery', edge: true, d, s };
  }
  if (miss) {
    return onStumps(delivery.length, delivery.line)
      ? { winner: 'bowler', result: 'stumps', card: 'delivery', d, s }
      : { winner: null, result: 'dot', card: 'delivery', d, s };
  }
  if (s > d) return { winner: 'batter', result: shot.win, card: 'shot', d, s };
  if (s === d) return { winner: null, result: 'dot', card: 'shotLoss', d, s };
  return { winner: 'bowler', result: 'chance', card: 'delivery', d, s };
}

export function stumpsResult(length, line, middleOnly = false) {
  const onStumps = line === 'middle' || (line === 'leg' && !middleOnly);
  return onStumps && (length === 'full' || length === 'good') ? 'W' : 'chance';
}

// A shot outside its zones loses whatever the scores: it plays as if it scored nothing.
const OUT_OF_ZONE = -99;

const sign = (n) => (n > 0 ? `+${n}` : `${n}`);

/** A bowler's pack at the chosen size: the 24 cards, or for 48 each card twice (same mix). */
function packOf(cards, size) {
  return String(size) === '48' ? [...cards, ...cards] : cards;
}

/** The batting class of a players-deck player. */
function classOf(p) {
  if (p.kind === 'batter') return STARS.includes(p.name) ? 'star' : 'top';
  if (p.kind === 'bowler') return BUNNIES.includes(p.name) ? 'bunny' : 'bowler';
  return p.roleName === 'Batting all-rounder' ? 'battingAllrounder' : 'bowlingAllrounder';
}

/** The players deck with batting classes: each player's batting score is their class's cards. */
export function classedDeck() {
  const deck = playersDeck();
  const all = [...deck.batter, ...deck.allrounder, ...deck.bowler];
  const seen = {};
  return all.map((p) => {
    const cls = BATTING_CLASSES.find((c) => c.id === classOf(p));
    const list = MAKEUPS[cls.id];
    const n = (seen[cls.id] = (seen[cls.id] ?? -1) + 1);
    const makeupText = list[n % list.length];
    const makeup = parseMakeup(makeupText);
    return { ...p, batClass: cls.id, roleName: cls.name, bat: makeup.forced.length + makeup.free, makeup, makeupText };
  });
}

export default {
  ...squads,
  id: 'four-shots',
  name: 'Four shots (line and length)',
  description:
    'Squads with four batting piles (Defensive, Controlled, Attacking, Slog), deliveries with a line and length, shots that are +1/-1 against them, 24-card bowling packs, and a choice of batting forms.',

  defaults: {
    ...squads.defaults,
    battingStyle: 'turnOver',
    eyeIn: false,
    threeChoices: false,
    allowBlindDraw: false,
    swapPerBall: true,
    scoring: 'cards',
    deliveryFace: 'front',
    shotModel: 'zones',
    traits: false,
    deliveryResults: 'stumpsPack',
    zoneSet: 'edges',
    shotLoss: 'dot',
    makeups: true,
    pileCaps: true,
    bowlingTypes: 'two',
  },
  hideOptions: [...squads.hideOptions, 'threeChoices'],

  options: [
    ...squads.options,
    {
      key: 'shotModel',
      label: 'How line and length affect shots',
      type: 'select',
      default: 'zones',
      choices: [
        { value: 'zones', label: 'Target zones on a 3x3 grid: a shot only scores in its zones, and loses outside them' },
        { value: 'mods', label: 'Each shot is +1 or -1 against some lines and lengths' },
      ],
    },
    { key: 'traits', label: "Players' strengths and weaknesses", type: 'boolean', default: false },
    {
      key: 'bowlingTypes',
      label: 'Bowling types',
      type: 'select',
      default: 'two',
      choices: [
        { value: 'two', label: 'Fast and Slow (60-card packs)' },
        { value: 'five', label: 'Pace, Swing, Seam, Off Spinner, Leg Spinner (24 or 48-card packs)' },
      ],
    },
    {
      key: 'packSize',
      label: "Cards in each bowler's pack (24 suits 2-over spells; 48 for 4 overs in T20)",
      type: 'select',
      default: '24',
      choices: [
        { value: '24', label: '24 cards' },
        { value: '48', label: '48 cards' },
      ],
    },
    {
      key: 'makeups',
      label: "Hand makeups: each player's forced shot types plus free cards (e.g. 'defensive, controlled +2')",
      type: 'boolean',
      default: true,
    },
    {
      key: 'zoneSet',
      label: 'Shot zones',
      type: 'select',
      default: 'edges',
      choices: [
        { value: 'edges', label: 'Narrow: 2 green cells (Slog 1), plus yellow edge cells (chance): Controlled 1, Attacking 2' },
        { value: 'wide', label: 'Wide: Defensive 4, Controlled 3, Attacking 2, Slog 1; no edges' },
      ],
    },
    {
      key: 'deliveryResults',
      label: "A delivery's result (if it wins)",
      type: 'select',
      default: 'stumpsPack',
      choices: [
        { value: 'stumpsPack', label: 'Stumps pack: in the shot\'s zone compare scores (bowler wins: a chance); outside it, on the stumps draw a stumps card (bowled / LBW / missing), else a dot' },
        { value: 'stumps', label: 'Hitting the stumps (full or good length, middle or leg line) is a wicket; everything else is a chance' },
        { value: 'middleStumps', label: 'As above, but only the middle line hits the stumps' },
        { value: 'printed', label: 'As printed on each card (wicket, chance or dot)' },
      ],
    },
    {
      key: 'shotLoss',
      label: "A shot card's bottom result",
      type: 'select',
      default: 'dot',
      choices: [
        { value: 'dot', label: 'Always a dot ball, used only for ties (a beaten shot takes the delivery\'s result)' },
        { value: 'printed', label: 'As printed (dot, chance or wicket when the shot loses)' },
      ],
    },
    {
      key: 'scoring',
      label: 'How a ball is decided',
      type: 'select',
      default: 'cards',
      choices: [
        { value: 'cards', label: 'Card scores (1-5) plus strengths, weaknesses and line/length' },
        { value: 'dice', label: 'Dice: cards have no numbers; each player rolls a die, plus the same +1/-1s' },
      ],
    },
    {
      key: 'deliveryFace',
      label: 'What the batter sees of the delivery before choosing a shot',
      type: 'select',
      default: 'front',
      choices: [
        { value: 'front', label: 'The front only: bowler type, line and length (quality and result are turned over after the shot)' },
        { value: 'full', label: 'The whole card' },
      ],
    },
    {
      key: 'typeMods',
      label: 'Score change printed on each shot type (Defensive, Controlled, Attacking, Slog)',
      type: 'text',
      default: '0,0,0,0',
      pattern: '^\\s*-?\\d+(\\s*,\\s*-?\\d+){3}\\s*$',
    },
  ],

  /** Deals each side its batting classes: 2 stars, 4 top-order, 1 + 1 all-rounders, 2 bowlers, 1 bunny. */
  buildSquads(options, rng) {
    const deck = classedDeck();
    const piles = Object.fromEntries(BATTING_CLASSES.map((c) => [c.id, shuffle(deck.filter((p) => p.batClass === c.id), rng)]));
    const deal = () => BATTING_CLASSES.flatMap((c) => piles[c.id].splice(0, c.perSide));
    return [deal(), deal()];
  },

  /** Hand or turn-over slots: one free pick per batting point, plus a "+1 card" strength's pile. */
  battingSlots(p, options = {}) {
    // Hand makeup: forced shot types (fixed slots) then free cards.
    if (p.makeup && options.makeups !== false) return [...p.makeup.forced, ...Array(p.makeup.free).fill(null)];
    const base = Array(p.bat).fill(null);
    return p.strength.extra && options.traits !== false ? [...base, p.strength.extra] : base;
  },

  buildBattingPiles(options = {}) {
    const zonesModel = options.shotModel !== 'mods';
    return BATTING_PILES.map((p) => ({
      id: p.id,
      name: p.name,
      color: p.color,
      cards: p.cards.map(([name, score, win, printedLose, modText, zoneText], i) => {
        const m = zonesModel ? {} : parseMods(modText);
        const edgeRow = options.zoneSet !== 'wide' && EDGE_ZONES[p.id] ? EDGE_ZONES[p.id][i] : null;
        const [green, yellow] = edgeRow ? edgeRow.split('|') : [zoneText, ''];
        const lose = options.shotLoss === 'printed' ? printedLose : 'dot';
        return {
          zones: zonesModel ? parseZones(green) : null,
          edges: zonesModel ? parseZones(yellow) : [],
          name,
          score,
          win,
          lose,
          runs: win,
          mods: m,
          category: p.id,
          corner: resultLabel(win),
          cornerLose: resultLabel(lose),
          text: modsText(m),
        };
      }),
    }));
  },

  buildBowlers(options, rng, { squad } = {}) {
    return squad
      .filter((p) => p.bowlType)
      .map((p) => {
        const two = options.bowlingTypes !== 'five';
        const type = two ? TWO_TYPES.find((t) => t.id === TWO_TYPE_OF[p.bowlType]) : TYPES[p.bowlType];
        const middleOnly = options.deliveryResults === 'middleStumps';
        const resultOf = (length, line) =>
          options.deliveryResults === 'stumpsPack' ? (onStumps(length, line) ? 'stumps' : 'dot') : stumpsResult(length, line, middleOnly);
        const rows = two ? twoTypePack(type, resultOf) : packOf(type.cards, options.packSize);
        return {
          id: p.id,
          name: p.name,
          typeName: type.name,
          color: type.color,
          handSize: p.bowl,
          player: p,
          text: `${type.name} · hand of ${p.bowl}${options.traits !== false ? ` · ${p.strength.text}, ${p.weakness.text}` : ''}`,
          cards: rows.map(([name, score, printed, length, line]) => {
            const result = options.deliveryResults === 'printed' ? printed : resultOf(length, line);
            return {
            name: qualityName(name, score, type.id),
            base: name, // the delivery itself, e.g. "Outswinger" (used for its art)
            front: `${LENGTH_NAMES[length]} · ${LINE_NAMES[line]}`,
            score,
            result,
            length,
            line,
            style: STYLE[type.id] || (type.id === 'slow' ? 'spin' : 'pace'),
            type: type.id,
            corner: resultLabel(result),
            text: `${LENGTH_NAMES[length]} · ${LINE_NAMES[line]}`,
          };
          }),
        };
      });
  },

  scoreToBeat({ delivery, pile, batter, bowler, options = {} }) {
    if (options.traits === false) return delivery.score;
    const m = bowlingMod(bowler?.player, delivery, traitShot({ pile }));
    return delivery.score + m - battingMod(batter, delivery);
  },

  /**
   * Who wins and the result. With dice scoring, `dice` is [bowler's roll,
   * batter's roll] and replaces the card scores.
   */
  contest({ delivery, shot, options, batter, bowler, dice }) {
    const { dMod, sMod } = mods({ delivery, shot, batter, bowler, options });
    const miss = outOfZone(shot, delivery, options);
    if (options.deliveryResults === 'stumpsPack') {
      const [dd, sd] = options.scoring === 'dice' ? dice || [0, 0] : [delivery.score, shot.score];
      return stumpsPackContest({ delivery, shot, miss, d: dd + dMod, s: sd + sMod });
    }
    if (options.scoring === 'dice') {
      const [dd, sd] = dice || [0, 0];
      return contest({ delivery: { ...delivery, score: dd }, shot: { ...shot, score: miss ? OUT_OF_ZONE : sd }, options, dMod, sMod });
    }
    return contest({ delivery, shot: miss ? { ...shot, score: OUT_OF_ZONE } : shot, options, dMod, sMod });
  },

  buildStumpsDeck(options) {
    if (options.deliveryResults !== 'stumpsPack') return null;
    return STUMPS.map(([name, result]) => ({ name, result, corner: result === 'out' ? 'W' : 'Dot', text: result === 'out' ? 'Out' : 'Not out' }));
  },

  resolve({ delivery, shot, options, field, stumps, batter, bowler, rng }) {
    const { dMod, sMod } = mods({ delivery, shot, batter, bowler, options });
    const dice = options.scoring === 'dice' ? [1 + Math.floor(rng() * 6), 1 + Math.floor(rng() * 6)] : null;
    const miss = outOfZone(shot, delivery, options);
    if (options.deliveryResults === 'stumpsPack') {
      const c = this.contest({ delivery, shot, options, batter, bowler, dice });
      const where = `${LENGTH_NAMES[delivery.length]} · ${LINE_NAMES[delivery.line]}`;
      const pre = `${dice ? `Dice ${dice[0]} v ${dice[1]}. ` : ''}${delivery.name} v ${shot.name}`;
      if (c.result === 'stumps') {
        const card = stumps();
        const out = card.result === 'out';
        return { winner: 'bowler', wicket: out, runs: 0, rowCard: 'fielding', fielding: card, dice, text: `${pre}: outside its zone, on the stumps (${where})... ${card.name}${out ? '! OUT!' : ', not out. Dot ball.'}` };
      }
      if (miss && !c.edge) return { winner: null, runs: 0, rowCard: 'delivery', dice, text: `${pre}: outside its zone, missing the stumps (${where}). Dot ball.` };
      const out = resolveContest(c, { delivery: dice ? { ...delivery, score: dice[0] } : delivery, shot: dice ? { ...shot, score: dice[1] } : shot, field });
      return { ...out, dice };
    }
    const d = dice ? { ...delivery, score: dice[0] } : delivery;
    const s = dice ? { ...shot, score: dice[1] } : shot;
    const c = contest({ delivery: d, shot: miss ? { ...s, score: OUT_OF_ZONE } : s, options, dMod, sMod });
    const out = resolveContest(c, { delivery: d, shot: s, field, dNote: dMod ? ` ${sign(dMod)}` : '', sNote: sMod ? ` ${sign(sMod)}` : '' });
    if (miss) out.text = out.text.replace(/ = -9\d\)/, ')');
    if (miss) out.text = out.text.replace(/^(.*?\) v .*?\(.*?\))/, `$1, outside its zone (${LENGTH_NAMES[delivery.length]} · ${LINE_NAMES[delivery.line]})`);
    if (dice) out.text = `Dice ${dice[0]} v ${dice[1]}. ${out.text}`;
    return { ...out, dice };
  },

  rulesHtml(options) {
    const pileRows = BATTING_PILES.map(
      (p) =>
        `<tr><th><span class="swatch" style="background:${p.color}"></span>${p.name}</th>
         <td>${p.cards.map(([n, s, w, l, m]) => `${n} ${options.scoring === 'dice' ? '' : s}<b>/${w}</b>${l === 'W' ? '<b>W</b>' : l === 'chance' ? '<b>C</b>' : ''}${m ? ` <small>(${modsText(parseMods(m))})</small>` : ''}`).join(', ')}</td></tr>`,
    ).join('');
    const form = {
      hand: `<b>Batting from a hand:</b> a player holds as many cards as their batting score. Before each ball they may
        ${options.swapPerBall ? 'throw away one card and draw a replacement from any pile, then' : ''} play a card; after the ball they draw a
        replacement from a pile of their choice.`,
      turnOver: `<b>No batting hand:</b> after the delivery, the batter turns over as many cards as their batting class allows,
        each from a different pile until all four piles have been turned, then any pile; they play one and the rest are discarded.`,
    }[options.battingStyle];
    return `
      <ol>
        <li><b>Teams:</b> each side is dealt ${BATTING_CLASSES.map((c) => `${c.perSide} ${c.name.toLowerCase()}${c.perSide > 1 ? 's' : ''} (${c.cards} card${c.cards === 1 ? '' : 's'})`).join(', ')}
          at random; choose each batter as they come in. A player's batting class sets how many cards they hold or turn over.</li>
        <li><b>Bowling:</b> each bowler has a 24-card pack of their type (2 overs use 12). Every delivery has a <b>length</b>
          (short, good, full) and a <b>line</b> (off, middle, leg).
          ${options.deliveryFace === 'front' ? 'Delivery cards are two-faced: the bowler plays a card face up showing only its line and length; it is turned over to show its quality (e.g. "Late outswinger 4") and result once the batter has chosen their shot.' : ''}</li>
        <li>${form}</li>
        ${
          options.shotModel !== 'mods'
            ? `<li><b>Target zones:</b> every shot card shows a 3x3 grid of length (full, good, short) by line (off, middle, leg).
          A shot only scores in its marked zones; against a delivery outside them it loses automatically. The riskier the
          shot, the narrower its zone: Defensive 4 cells, Controlled 3, Attacking 2, Slog 1.</li>`
            : ''
        }
        ${options.traits === false ? "<li>Players' strengths and weaknesses are switched off.</li>" : ''}
        ${
          options.deliveryResults !== 'printed'
            ? `<li><b>Delivery results:</b> a delivery that wins is a <b>wicket</b> if it would hit the stumps (full or good length on a ${options.deliveryResults === 'middleStumps' ? 'middle line' : 'middle or leg line'}), otherwise a <b>chance</b> (draw a fielding card).</li>`
            : ''
        }
        ${
          options.shotLoss === 'dot'
            ? "<li><b>Shot cards</b> have no losing result: the bottom corner is always a dot ball, used only for ties. A beaten shot takes the delivery's result.</li>"
            : ''
        }
        <li><b>Four shot types:</b> Defensive (leaves and blocks), Controlled (drop and run, nudges), Attacking (drives, cuts,
          pulls) and Slog (lofts, hooks, slog sweeps). Shot cards are +1 or -1 against some lines and lengths; good length and
          middle line never change a score.</li>
        <li>${
          options.scoring === 'dice'
            ? '<b>Dice:</b> cards have no numbers. Once both cards are down, each player rolls a die; add the +1/-1s from line and length and from strengths and weaknesses.'
            : 'Card scores 1-5, plus line and length and strengths and weaknesses.'
        } Higher wins (the shot's runs); equal is a draw (the better of the delivery's result and the shot's loss result);
          lower loses (the worse of the two). A chance draws a fielding card.</li>
      </ol>
      <p><b>Batting piles</b> (name, score<b>/runs if it wins</b>, <b>W</b> or <b>C</b> if losing is a wicket or chance):</p>
      <div class="table-scroll"><table class="rules-table"><tbody>${pileRows}</tbody></table></div>`;
  },
};
