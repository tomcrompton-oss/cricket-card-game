// Browser UI for local (hot-seat) two-player games.

import { Game, optionDefs, resolveOptions, oversText } from './engine.js';
import { RULESETS, getRuleset } from './rulesets/index.js';

const app = document.getElementById('app');
const rulesetLabel = document.getElementById('ruleset-label');

let game = null;
// UI-only state:
//   handoff      - which "pass the device" screen is up ('bowler' | 'batter' | null)
//   showResult   - showing the result of the last ball
let ui = { handoff: null, showResult: false };
let lastSetup = null;

const esc = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

// ---------------------------------------------------------------- setup ----

function readUrlSetup() {
  const values = Object.fromEntries(new URLSearchParams(location.search).entries());
  return { rulesetId: values.ruleset, players: [values.p1, values.p2], values };
}

function writeUrlSetup({ ruleset, players, options }) {
  const params = new URLSearchParams({ ruleset: ruleset.id, p1: players[0], p2: players[1] });
  for (const [k, v] of Object.entries(options)) params.set(k, String(v));
  history.replaceState(null, '', `${location.pathname}?${params}`);
}

function renderSetup(initial = readUrlSetup()) {
  game = null;
  rulesetLabel.textContent = '';
  const ruleset = getRuleset(initial.rulesetId) || RULESETS[0];
  const values = resolveOptions(optionDefs(ruleset), initial.values);
  const players = [initial.players?.[0] || 'Player 1', initial.players?.[1] || 'Player 2'];

  app.innerHTML = `
    <form id="setup" class="panel">
      <h2>New match</h2>
      <label class="field">Player 1 (bats first)
        <input type="text" name="p1" value="${esc(players[0])}" maxlength="24" /></label>
      <label class="field">Player 2
        <input type="text" name="p2" value="${esc(players[1])}" maxlength="24" /></label>
      <label class="field">Ruleset
        <select name="ruleset">
          ${RULESETS.map((r) => `<option value="${r.id}" ${r === ruleset ? 'selected' : ''}>${esc(r.name)}</option>`).join('')}
        </select></label>
      <p class="muted">${esc(ruleset.description || '')}</p>
      <h2>Options</h2>
      ${optionDefs(ruleset).map((d) => optionField(d, values[d.key])).join('')}
      <div class="actions"><button type="submit">Start match</button></div>
    </form>
    <div class="panel">
      <details><summary>How this ruleset works</summary>${ruleset.rulesHtml ? ruleset.rulesHtml(values) : ''}</details>
    </div>`;

  const form = document.getElementById('setup');
  form.ruleset.addEventListener('change', () => {
    const data = formValues(form);
    renderSetup({ rulesetId: form.ruleset.value, players: [data.p1, data.p2], values: data });
  });
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const data = formValues(form);
    startGame({
      ruleset: getRuleset(form.ruleset.value),
      players: [data.p1.trim() || 'Player 1', data.p2.trim() || 'Player 2'],
      options: data,
    });
  });
}

function optionField(def, value) {
  if (def.type === 'boolean') {
    return `<label class="field">${esc(def.label)}
      <input type="checkbox" name="${def.key}" ${value ? 'checked' : ''} /></label>`;
  }
  if (def.type === 'select') {
    return `<label class="field">${esc(def.label)}
      <select name="${def.key}">${def.choices
        .map((c) => `<option value="${esc(c.value)}" ${c.value === value ? 'selected' : ''}>${esc(c.label)}</option>`)
        .join('')}</select></label>`;
  }
  if (def.type === 'text') {
    return `<label class="field">${esc(def.label)}
      <input type="text" name="${def.key}" id="opt-${def.key}" value="${esc(value)}" /></label>`;
  }
  return `<label class="field">${esc(def.label)}
    <input type="number" name="${def.key}" value="${value}"
      ${def.min != null ? `min="${def.min}"` : ''} ${def.max != null ? `max="${def.max}"` : ''} /></label>`;
}

function formValues(form) {
  const data = {};
  for (const el of form.elements) {
    if (!el.name) continue;
    data[el.name] = el.type === 'checkbox' ? el.checked : el.value;
  }
  return data;
}

function startGame({ ruleset, players, options }) {
  game = new Game({ ruleset, players, options });
  lastSetup = { ruleset, players, options: game.options };
  writeUrlSetup(lastSetup);
  rulesetLabel.textContent = `Ruleset: ${ruleset.name}`;
  ui = { handoff: null, showResult: false };
  if (game.options.passScreens) ui.handoff = actingRole();
  render();
}

// ------------------------------------------------------------ rendering ----

function render() {
  app.innerHTML = `
    ${scoreboard()}
    ${overRowPanel()}
    <section class="panel" id="play">${playArea()}</section>
    ${scorecardPanel()}
    ${bowlingFiguresPanel()}
    ${teamsPanel()}
    <section class="panel">
      <details><summary>Rules</summary>${game.ruleset.rulesHtml ? game.ruleset.rulesHtml(game.options) : ''}</details>
    </section>
    <section class="panel">
      <details><summary>Ball-by-ball</summary>${ballLog()}</details>
    </section>
    <div class="actions"><button class="secondary" data-action="quit">Abandon match</button></div>`;
}

/** The innings on screen: while a ball's result is showing, the innings that ball was in. */
function viewInnings() {
  return ui.showResult && game.lastBall ? game.innings[game.lastBall.innings] : game.current;
}

function scoreboard() {
  const inn = viewInnings();
  const other = game.innings.find((i) => i !== inn) || null;
  const batter = game.players[inn.battingPlayer];
  const bowler = game.players[inn.bowlingPlayer];
  const cb = inn.currentBowler != null ? inn.bowlers[inn.currentBowler] : null;
  const who = game.batterAt(inn);
  const at = !inn.done && who.role ? ` (No. ${who.number}, ${who.role})` : '';
  let sub = `${batter} batting${at} · ${bowler} bowling${cb ? ` (${cb.name})` : ''} · ${oversText(inn.balls)} / ${game.options.overs} overs`;
  if (other && other.done && game.phase !== 'gameOver') {
    const need = other.runs + 1 - inn.runs;
    const ballsLeft = game.options.overs * 6 - inn.balls;
    if (need > 0) sub += ` · Need ${need} from ${ballsLeft} ball${ballsLeft === 1 ? '' : 's'}`;
  }
  const otherLine = other
    ? `${esc(game.players[other.battingPlayer])} ${other.runs}/${other.wickets} (${oversText(other.balls)}${other.done ? ', finished' : ''})`
    : '';
  return `
    <div class="scoreboard">
      <div>
        <div class="score">${esc(batter)} ${inn.runs}/${inn.wickets}</div>
        <div class="sub">${esc(sub)}</div>
      </div>
      ${other && (game.alternate || other.done) ? `<div class="sub other-score">${game.alternate ? '' : '1st innings: '}${otherLine}</div>` : ''}
    </div>`;
}

/** Groups an innings' balls into overs: [{ number, bowler, balls: [...] }]. */
function oversOf(inn) {
  const overs = [];
  let legal = 0;
  for (const ball of inn.log) {
    const n = Math.floor(legal / 6);
    if (!overs[n]) overs[n] = { number: n + 1, bowler: ball.bowler, balls: [] };
    overs[n].balls.push(ball);
    if (ball.legal) legal++;
  }
  return overs;
}

function resultLabel(outcome) {
  if (outcome.wicket) return 'W';
  const r = outcome.extra ? `${outcome.runs}${outcome.extra[0]}` : String(outcome.runs);
  return r === '0' ? 'Dot' : r;
}

function cornerClass(label) {
  if (label === 'W') return 'w';
  if (label === 'Dot') return 'dot';
  if (label === 'Chance') return 'chance';
  if (label === '4') return 'b4';
  if (label === '6') return 'b6';
  return 'runs';
}

/** The card that won the ball, laid in the over row. Falls back to a plain result slot. */
function rowSlot(ball) {
  const label = resultLabel(ball.outcome);
  const rc = ball.outcome.rowCard;
  const winner = { shot: ball.shot, shotLoss: ball.shot, delivery: ball.delivery, fielding: ball.fielding }[rc] || null;
  if (!winner) {
    return `<div class="mini-card plain" title="${esc(ball.outcome.text)}">
      <span class="corner ${cornerClass(label)}">${esc(label)}</span></div>`;
  }
  const style = winner.color ? ` style="--card-color:${esc(winner.color)}"` : '';
  return `<div class="mini-card ${winner.kind} ${rc === 'shotLoss' ? 'upside-down' : ''}"${style} title="${esc(ball.outcome.text)}${rc === 'shotLoss' ? ' (batting card upside down: its loss result)' : ''}">
    <span class="corner ${cornerClass(label)}">${esc(label)}</span>
    <span class="mini-name">${esc(winner.name)}</span>
    ${winner.score != null ? `<span class="mini-score">${esc(winner.score)}</span>` : ''}</div>`;
}

function overRow(over, { slots = 6 } = {}) {
  const cells = over ? over.balls.map(rowSlot) : [];
  const legal = over ? over.balls.filter((b) => b.legal).length : 0;
  for (let i = legal; i < slots; i++) cells.push('<div class="mini-card empty"></div>');
  return `<div class="over-row">${cells.join('')}</div>`;
}

function overTotals(over) {
  const runs = over.balls.reduce((a, b) => a + b.outcome.runs, 0);
  const wkts = over.balls.filter((b) => b.outcome.wicket).length;
  return `${runs} run${runs === 1 ? '' : 's'}${wkts ? `, ${wkts} wkt${wkts === 1 ? '' : 's'}` : ''}`;
}

function overRowPanel() {
  if (game.phase === 'gameOver' && !ui.showResult) return '';
  const inn = viewInnings();
  const overs = oversOf(inn);
  const completedOvers = Math.floor(inn.balls / 6);
  // While a just-finished over's last result is on screen, keep showing that over.
  const showing = ui.showResult && inn.balls % 6 === 0 && inn.balls > 0 ? completedOvers - 1 : completedOvers;
  if (showing >= game.options.overs) return '';
  const over = overs[showing] || null;
  const cb = inn.currentBowler != null ? inn.bowlers[inn.currentBowler] : null;
  const bowlerName = over?.bowler || cb?.name;
  const color = inn.bowlers?.find((b) => b.name === bowlerName)?.color;
  return `
    <section class="panel over-panel">
      <div class="over-head">
        <h2>${game.alternate ? `${esc(game.players[inn.battingPlayer])} · ` : ''}Over ${showing + 1}${bowlerName ? ` · <span class="swatch" style="background:${esc(color || '#999')}"></span>${esc(bowlerName)}` : ''}</h2>
        ${over ? `<span class="muted">${overTotals(over)}</span>` : ''}
      </div>
      ${overRow(over)}
    </section>`;
}

function scorecardPanel() {
  const blocks = game.innings
    .map((inn) => {
      const finished = inn !== game.current || game.phase === 'gameOver' || game.phase === 'inningsOver';
      const overs = oversOf(inn).filter((o) => finished || o.balls.filter((b) => b.legal).length === 6);
      if (!overs.length) return '';
      return `<h3>${esc(game.players[inn.battingPlayer])} batting · ${inn.runs}/${inn.wickets}</h3>
        ${overs
          .map(
            (o) => `<div class="scorecard-over">
              <div class="scorecard-label"><b>${o.number}</b> ${esc(o.bowler || '')}<br><span class="muted">${overTotals(o)}</span></div>
              ${overRow(o, { slots: o.balls.filter((b) => b.legal).length })}
            </div>`,
          )
          .join('')}`;
    })
    .join('');
  if (!blocks) return '';
  const open = game.phase === 'gameOver' || game.phase === 'inningsOver';
  return `<section class="panel"><details ${open ? 'open' : ''}><summary>Scorecard</summary>${blocks}</details></section>`;
}

function card(c, { button = false, index = -1, attrs = '', extraClass = '' } = {}) {
  let kind = { delivery: 'Delivery', shot: 'Shot', fielding: 'Fielding' }[c.kind] || '';
  if (c.kind === 'delivery' && c.bowler) {
    const b = game.innings.flatMap((i) => i.bowlers || []).find((x) => x.id === c.bowler);
    if (b) kind = b.typeName ? `${b.typeName} · ${b.name}` : b.name;
  }
  if (c.kind === 'shot' && c.pile) kind = game.current.battingPiles?.find((p) => p.id === c.pile)?.name || kind;
  const style = c.color ? ` style="--card-color:${esc(c.color)}"` : '';
  const cls = `card ${c.kind} ${c.category || ''} ${c.color ? 'colored' : ''} ${extraClass}`;
  const corner = c.corner ? `<span class="corner ${cornerClass(c.corner)}">${esc(c.corner)}</span>` : '';
  const text = c.text && c.text !== kind ? `<span class="text">${esc(c.text)}</span>` : '';
  const score = c.score != null ? `<span class="card-score">${esc(c.score)}<small>/${game.ruleset.maxScore || 10}</small></span>` : '';
  // A batting card's loss result sits bottom left, upside down, so the card can be laid in the scorecard either way up.
  const lose = c.cornerLose
    ? `<span class="lose" title="Loss result"><span class="corner ${cornerClass(c.cornerLose)}">${esc(c.cornerLose)}</span><small>loss</small></span>`
    : '';
  const inner = `<span class="card-top"><span class="kind">${esc(kind)}</span>${corner}</span>
    <span class="name">${esc(c.name)}</span>${text}<span class="card-bottom">${lose}${score}</span>`;
  return button
    ? `<button class="${cls}" ${index >= 0 ? `data-card="${index}"` : ''} ${attrs}${style}>${inner}</button>`
    : `<div class="${cls}"${style}>${inner}</div>`;
}

function facedown({ color, label, sub, attrs = '', disabled = false, button = true }) {
  const style = color ? ` style="--card-color:${esc(color)}"` : '';
  const inner = `<span class="kind">${esc(label)}</span>${sub ? `<span class="facedown-sub">${esc(sub)}</span>` : ''}`;
  return button
    ? `<button class="card facedown ${color ? 'colored' : ''}" ${attrs}${style} ${disabled ? 'disabled' : ''}>${inner}</button>`
    : `<div class="card facedown ${color ? 'colored' : ''}"${style}>${inner}</div>`;
}

function bowlerFigures(b) {
  const overs = b.balls % 6 ? oversText(b.balls) : String(b.balls / 6);
  return `${overs}-${b.runs}-${b.wickets}`;
}

function bowlingFiguresPanel() {
  const inn = viewInnings();
  if (!inn.bowlers) return '';
  const rows = inn.bowlers
    .map(
      (b) => `<tr><th><span class="swatch" style="background:${esc(b.color)}"></span>${esc(b.name)}</th>
        <td>${bowlerFigures(b)}</td><td>${b.deck.drawPile.length + (b.index === inn.currentBowler ? inn.bowlerHand.length : 0)}</td></tr>`,
    )
    .join('');
  return `<section class="panel"><details><summary>Bowling figures: ${esc(game.players[inn.bowlingPlayer])}</summary>
    <table class="rules-table"><thead><tr><th>Bowler</th><th>O-R-W</th><th>Cards left</th></tr></thead><tbody>${rows}</tbody></table>
    </details></section>`;
}

function playArea() {
  const inn = game.current;

  if (ui.showResult && game.lastBall) {
    const b = game.lastBall;
    const rc = b.outcome.rowCard;
    let next = 'Next ball';
    if (game.phase === 'chooseBowler') next = 'Next over';
    if (b.switched) next = `Swap sides: ${game.batterName} to bat`;
    if (game.phase === 'inningsOver') next = 'End of innings';
    if (game.phase === 'gameOver') next = 'See result';
    const tag = (blind) => (blind ? '<span class="blind-tag">played unseen</span>' : '');
    return `
      <h2>Ball ${esc(b.over)}</h2>
      <div class="reveal">
        <div class="reveal-slot">${card(b.delivery, { extraClass: rc === 'delivery' ? 'won' : 'lost' })}${tag(b.deliveryBlind)}</div>
        <span class="vs">vs</span>
        <div class="reveal-slot">${card(b.shot, { extraClass: rc === 'shot' ? 'won' : rc === 'shotLoss' ? 'won upside-down' : 'lost' })}${tag(b.shotBlind)}</div>
        ${
          b.fielding
            ? `<span class="vs">chance</span>
               <div class="reveal-slot">${card(b.fielding, { extraClass: rc === 'fielding' ? 'won' : '' })}<span class="blind-tag">fielding card</span></div>`
            : ''
        }
      </div>
      <p class="outcome ${b.outcome.wicket ? 'w' : ''}">${esc(b.outcome.text)}</p>
      ${endNotice(b)}
      ${
        game.pendingBatting
          ? battingChoice()
          : `<div class="actions"><button data-action="continue">${next}</button></div>`
      }`;
  }

  if (game.phase === 'inningsOver') {
    return `
      <h2>Innings break</h2>
      <p>${esc(game.batterName)} made <b>${inn.runs}/${inn.wickets}</b> in ${oversText(inn.balls)} overs.</p>
      <p>${esc(game.bowlerName)} needs <b>${inn.runs + 1}</b> to win.</p>
      <div class="actions"><button data-action="next-innings">Start 2nd innings</button></div>`;
  }

  if (game.phase === 'gameOver') {
    return `
      <h2>${esc(game.result.text)}</h2>
      ${game.innings
        .map((i) => `<p>${esc(game.players[i.battingPlayer])}: <b>${i.runs}/${i.wickets}</b> (${oversText(i.balls)} overs)</p>`)
        .join('')}
      <div class="actions">
        <button data-action="rematch">Rematch (same settings)</button>
        <button class="secondary" data-action="setup">Change settings</button>
      </div>`;
  }

  if (ui.handoff) {
    const name = ui.handoff === 'bowler' ? game.bowlerName : game.batterName;
    const role =
      game.phase === 'chooseBatter' ? 'to send in a batter' : ui.handoff === 'bowler' ? 'to bowl' : game.pendingBatting ? 'to pick their cards' : 'to bat';
    return `
      <div class="handoff">
        <div class="muted">Pass the device to</div>
        <div class="who">${esc(name)} ${role}</div>
        <button data-action="reveal-hand">I'm ${esc(name)}, show my cards</button>
      </div>`;
  }

  // Cards owed to the batting side (a new lower-order batter choosing piles).
  if (game.pendingBatting) return `<h2>${esc(game.batterName)}, pick your cards</h2>${battingChoice()}`;

  if (game.phase === 'chooseBatter') {
    const who = game.batterAt(inn);
    return `
      <h2>${esc(game.batterName)}, who comes in at No. ${who.number}?</h2>
      <div class="hand">${game
        .availableBatters()
        .map((i) => playerCard(inn.squad[i], { attrs: `data-batter="${i}"` }))
        .join('')}</div>`;
  }

  if (game.phase === 'chooseBowler') {
    const allowed = game.availableBowlers();
    const over = Math.floor(inn.balls / 6) + 1;
    return `
      <h2>${esc(game.bowlerName)}, who bowls over ${over}?</h2>
      <div class="hand">${inn.bowlers
        .map((b) => {
          const ok = allowed.includes(b.index);
          const left = game.options.maxOversPerBowler - b.overs;
          let why = `${left} over${left === 1 ? '' : 's'} left`;
          if (!ok) why = b.index === inn.lastOverBowler ? 'Bowled the last over' : left <= 0 ? 'Bowled out' : 'Needed later';
          return `<button class="card delivery colored" style="--card-color:${esc(b.color)}" data-bowler="${b.index}" ${ok ? '' : 'disabled'}>
            <span class="kind">${esc(b.typeName || 'Bowler')}</span><span class="name">${esc(b.name)}</span>
            ${b.text ? `<span class="text">${esc(b.text)}</span>` : ''}<span class="text">${bowlerFigures(b)} · ${esc(why)}</span></button>`;
        })
        .join('')}</div>`;
  }

  if (game.phase === 'bowl') {
    const b = game.currentBowler;
    const ballsLeft = 6 - (inn.balls % 6);
    const emptyHand = !inn.bowlerHand.length;
    const blind = game.options.allowBlindDraw || emptyHand
      ? facedown({
          color: b?.color,
          label: 'Top card',
          sub: game.canBowlBlind()
            ? `${emptyHand ? 'Hand empty: bowl' : 'Play'} unseen · ${b ? b.deck.drawPile.length || b.deck.size : inn.bowlingDeck.size} in pile`
            : 'Pile empty',
          attrs: 'data-action="bowl-blind"',
          disabled: !game.canBowlBlind(),
        })
      : '';
    return `
      <h2>${esc(game.bowlerName)}, choose a delivery</h2>
      <p class="muted">${b ? `${esc(b.name)} · ` : ''}${ballsLeft} ball${ballsLeft === 1 ? '' : 's'} left this over${
        b && !game.options.bowlerRefill ? `, ${inn.bowlerHand.length} card${inn.bowlerHand.length === 1 ? '' : 's'} in hand (not replaced this over)` : ''
      }.
        ${emptyHand ? 'Your hand is empty: bowl the top card of the pile without looking.' : `Play a card from your hand${game.options.allowBlindDraw ? ', or the top card of the pile without looking' : ''}.`}</p>
      <div class="hand">${inn.bowlerHand.map((c, i) => card(c, { button: true, index: i })).join('')}
        ${blind ? `${emptyHand ? '' : '<span class="hand-sep"></span>'}${blind}` : ''}</div>`;
  }

  // phase === 'bat'
  const cb = game.currentBowler;
  const delivery = game.options.bowlerCardVisible
    ? card(game.pendingDelivery)
    : facedown({ color: cb?.color, label: cb ? cb.name : 'Delivery', sub: 'Face down', button: false });

  const piles = inn.battingPiles;
  let pileButtons = '';
  if (piles) {
    pileButtons = piles
      .map((p, i) => {
        if (!game.options.allowBlindDraw) return '';
        return facedown({
          color: p.color,
          label: p.name,
          sub: game.canBatBlind(i) ? `Play top card unseen · ${p.deck.size}` : 'Empty',
          attrs: `data-action="bat-blind" data-pile="${i}"`,
          disabled: !game.canBatBlind(i),
        });
      })
      .join('');
  } else if (game.options.allowBlindDraw) {
    pileButtons = facedown({
      label: 'Top card',
      sub: `Play unseen · ${inn.battingDeck.size}`,
      attrs: 'data-action="bat-blind" data-pile="0"',
      disabled: !game.canBatBlind(0),
    });
  }

  const anyDown = game.options.eyeIn && inn.batterHand.some((c) => !game.isFaceUp(c));
  const instructions = anyDown && inn.peeked == null
    ? `You may look at one face-down card first. Then play a face-up card${game.options.allowBlindDraw ? ', or the top card of a pile without looking' : ''}.`
    : `Play a face-up card from your hand${game.options.allowBlindDraw ? ', or the top card of a pile without looking' : ''}.`;

  return `
    <h2>${esc(game.batterName)}, choose a shot</h2>
    ${(() => {
      const who = game.batterAt(inn);
      const eye = game.options.eyeIn
        ? ` · eye in: ${inn.eyeIn} of ${who.handSize} face up${inn.eyeIn === 0 ? ' (new batter)' : ''}`
        : '';
      const p = who.player;
      const traits = p ? `<br><span class="traits">${esc(p.strength.name)}: ${esc(p.strength.text)} · ${esc(p.weakness.name)}: ${esc(p.weakness.text)}</span>` : '';
      return who.role
        ? `<p class="batter-tag">${p ? `${esc(p.name)} · ` : ''}No. ${who.number} · ${esc(who.role)} · holds ${who.handSize} card${who.handSize === 1 ? '' : 's'}${eye}${traits}</p>`
        : '';
    })()}
    <div class="reveal">${delivery}<span class="muted">${cb ? `${esc(cb.name)} is bowling. ` : ''}${
      !game.options.bowlerCardVisible
        ? 'The delivery is face down.'
        : game.pendingDelivery.score != null
          ? `To win, your shot must score more than ${scoreToBeatText(inn)}.`
          : ''
    }</span></div>
    <p class="muted">${instructions}</p>
    <div class="hand">${inn.batterHand.map((c, i) => batterCard(c, i)).join('')}</div>
    ${pileButtons ? `<div class="hand piles">${pileButtons}</div>` : ''}`;
}

/** The score a shot must beat, by shot type when strengths or weaknesses make them differ. */
function scoreToBeatText(inn) {
  const d = game.pendingDelivery;
  if (!game.ruleset.scoreToBeat || !inn.battingPiles) return esc(d.score);
  const args = { delivery: d, batter: game.batterAt(inn).player, bowler: game.currentBowler };
  const per = inn.battingPiles.map((p) => ({ name: p.name, n: game.ruleset.scoreToBeat({ ...args, pile: p.id }) }));
  const note = per.some((x) => x.n !== d.score) ? ' (after strengths and weaknesses)' : '';
  if (per.every((x) => x.n === per[0].n)) return `${per[0].n}${note}`;
  return per.map((x) => `${x.n} (${esc(x.name)})`).join(', ') + note;
}

/** A player card from the players deck (squads). */
function playerCard(p, { attrs = '' } = {}) {
  const slots = game.ruleset.battingSlots(p, game.options);
  const bowling = p.bowlType ? game.innings[0].bowlers?.find((b) => b.player === p) || game.innings[1]?.bowlers?.find((b) => b.player === p) : null;
  return `<button class="card player-card ${p.kind}" ${attrs}>
    <span class="card-top"><span class="kind">${esc(p.roleName)}</span><span class="corner runs" title="Cards held when batting">${slots.length}</span></span>
    <span class="name">${esc(p.name)}</span>
    ${bowling ? `<span class="text"><span class="swatch" style="background:${esc(bowling.color)}"></span>${esc(bowling.typeName)}, hand ${p.bowl}</span>` : ''}
    <span class="text"><b>+</b> ${esc(p.strength.name)}: ${esc(p.strength.text)}</span>
    <span class="text"><b>&minus;</b> ${esc(p.weakness.name)}: ${esc(p.weakness.text)}</span>
  </button>`;
}

/** Team sheets: who has batted, who is in, and how each did (squads). */
function teamsPanel() {
  if (!game.squads) return '';
  const sheet = (inn) => {
    const rows = inn.squad
      .map((p, i) => {
        const order = inn.batted.indexOf(i);
        const balls = inn.log.filter((b) => b.batterName === p.name);
        const runs = balls.reduce((a, b) => a + b.outcome.runs, 0);
        let status = 'Yet to bat';
        if (order >= 0) status = inn.batter === p ? `${runs}* (${balls.length}) batting` : `${runs} (${balls.length}) out`;
        return `<tr><th>${order >= 0 ? order + 1 : ''}</th><td>${esc(p.name)}</td><td>${esc(p.roleName)}</td><td>${status}</td></tr>`;
      })
      .join('');
    return `<h3>${esc(game.players[inn.battingPlayer])}</h3>
      <div class="table-scroll"><table class="rules-table"><tbody>${rows}</tbody></table></div>`;
  };
  return `<section class="panel"><details><summary>Teams</summary>${game.innings.map(sheet).join('')}</details></section>`;
}

/** A card in the batter's hand: face up (playable), looked at this ball, or face down. */
function batterCard(c, i) {
  const inn = game.current;
  if (game.isFaceUp(c)) {
    const looked = inn.peeked === c.uid;
    return card(c, { button: true, index: i, extraClass: looked ? 'peeked' : '' });
  }
  const pile = inn.battingPiles.find((p) => p.id === c.pile);
  return game.canPeek(i)
    ? facedown({ color: pile.color, label: pile.name, sub: 'Face down · look at this card', attrs: `data-peek="${i}"` })
    : facedown({ color: pile.color, label: pile.name, sub: 'Face down', disabled: true });
}

/** After a ball: the batting player draws a card from a pile they choose, or throws cards away. */
function battingChoice() {
  const p = game.pendingBatting;
  const inn = game.innings[p.innings];
  const who = game.batterAt(inn);
  const name = esc(game.players[inn.battingPlayer]);
  const holds = `No. ${who.number}${who.role ? ` (${esc(who.role)})` : ''} holds ${who.handSize} card${who.handSize === 1 ? '' : 's'}`;
  if (p.discard) {
    return `<div class="choice"><p><b>${name}</b>: ${holds}. Choose ${p.discard === 1 ? 'a card' : `${p.discard} cards`} to throw away.</p>
      <div class="hand">${inn.batterHand.map((c, i) => card(c, { button: true, attrs: `data-discard="${i}"` })).join('')}</div></div>`;
  }
  return `<div class="choice"><p><b>${name}</b>: ${holds}. Which pile do you want your next card from?</p>
    <div class="hand piles">${inn.battingPiles
      .map((pile) =>
        facedown({
          color: pile.color,
          label: pile.name,
          sub: pile.deck.size ? `Draw from here · ${pile.deck.size}` : 'Empty',
          attrs: `data-refill="${pile.index}"`,
          disabled: !game.refillChoices().includes(pile.index),
        }),
      )
      .join('')}</div></div>`;
}

/** Explains innings ends and side swaps after a ball. */
function endNotice(ball) {
  const inn = game.innings[ball.innings];
  const name = game.players[inn.battingPlayer];
  const notes = [];
  const justFinished = inn.done && inn.log[inn.log.length - 1] === ball;
  if (game.options.eyeIn && ball.outcome.winner === 'batter' && !inn.done) {
    const who = game.batterAt(inn);
    if (inn.eyeIn > 0) notes.push(`Getting their eye in: ${name} can hold ${inn.eyeIn} of ${who.handSize} card${who.handSize === 1 ? '' : 's'} face up.`);
  }
  if (ball.outcome.wicket && !inn.done) {
    const who = game.batterAt(inn);
    if (who.role) notes.push(`New batter: No. ${who.number}, ${who.role}, holds ${who.handSize} card${who.handSize === 1 ? '' : 's'}.`);
  }
  if (justFinished) {
    const how = inn.chased ? 'reach their target' : inn.wickets >= game.options.wickets ? 'are all out' : 'have used all their overs';
    notes.push(`${name} ${how}: ${inn.runs}/${inn.wickets}.`);
  }
  if (ball.switched) {
    const other = game.current;
    notes.push(
      `End of the over. ${game.players[other.battingPlayer]} bats next${other.balls ? ` (${other.runs}/${other.wickets} after ${oversText(other.balls)})` : ''}.`,
    );
  } else if (game.alternate && justFinished && game.phase !== 'gameOver') {
    notes.push(`${game.batterName} keeps batting.`);
  }
  return notes.length ? `<p class="notice">${notes.map(esc).join(' ')}</p>` : '';
}

function ballLog() {
  const items = [];
  game.innings.forEach((inn) => {
    items.push(`<li><b>Innings ${inn.number}: ${esc(game.players[inn.battingPlayer])}</b></li>`);
    inn.log.forEach((b) => {
      const unseen = [b.deliveryBlind && 'delivery', b.shotBlind && 'shot'].filter(Boolean).join(' & ');
      items.push(`<li><span class="ov">${esc(b.over)}</span>${b.bowler ? `${esc(b.bowler)}: ` : ''}${esc(b.outcome.text)}${
        unseen ? ` <span class="muted">(${unseen} unseen)</span>` : ''
      } <span class="muted">${esc(b.score)}</span></li>`);
    });
  });
  return `<ul class="log">${items.join('')}</ul>`;
}

// --------------------------------------------------------------- events ----

function afterBat() {
  ui.showResult = true;
}

/** Which side must act now ('bowler' or 'batter'), or null while a result is showing. */
function actingRole() {
  if (!game || ui.showResult || game.phase === 'gameOver' || game.phase === 'inningsOver') return null;
  if (game.pendingBatting || game.phase === 'chooseBatter' || game.phase === 'bat') return 'batter';
  return 'bowler';
}

app.addEventListener('click', (e) => {
  if (!game) return;
  const target = e.target.closest('button');
  if (!target || target.disabled) return;
  const d = target.dataset;
  const before = actingRole();
  const beforeName = before && (before === 'batter' ? game.batterName : game.bowlerName);
  if (handle(target, d) === false) return;
  // Hand the device over whenever a different player has to act next.
  const after = actingRole();
  const afterName = after && (after === 'batter' ? game.batterName : game.bowlerName);
  if (game.options.passScreens && after && afterName !== beforeName) ui.handoff = after;
  render();
});

/** Applies a click. Returns false if nothing should be re-rendered. */
function handle(target, d) {
  if (d.bowler != null && game.phase === 'chooseBowler') {
    game.chooseBowler(Number(d.bowler));
  } else if (d.batter != null && game.phase === 'chooseBatter') {
    game.chooseBatter(Number(d.batter));
  } else if (d.card != null) {
    const index = Number(d.card);
    if (game.phase === 'bowl') {
      game.bowl(index);
    } else if (game.phase === 'bat') {
      game.bat(index);
      afterBat();
    }
  } else if (d.refill != null && game.pendingBatting) {
    game.refillBatter(Number(d.refill));
  } else if (d.peek != null && game.phase === 'bat') {
    game.peek(Number(d.peek));
  } else if (d.discard != null && game.pendingBatting) {
    game.discardBatter(Number(d.discard));
  } else {
    switch (d.action) {
      case 'bowl-blind':
        game.bowlBlind();
        break;
      case 'bat-blind':
        game.batBlind(Number(d.pile));
        afterBat();
        break;
      case 'reveal-hand':
        ui.handoff = null;
        break;
      case 'continue':
        ui.showResult = false;
        if (game.options.passScreens && actingRole()) ui.handoff = actingRole();
        break;
      case 'next-innings':
        game.nextInnings();
        if (game.options.passScreens) ui.handoff = actingRole();
        break;
      case 'rematch':
        startGame(lastSetup);
        return false;
      case 'quit':
        // Two-step confirm in the page itself (browser confirm dialogs are blocked in some hosts).
        if (target.dataset.armed !== 'yes') {
          target.dataset.armed = 'yes';
          target.textContent = 'Tap again to abandon the match';
          setTimeout(() => {
            if (target.isConnected) {
              target.dataset.armed = '';
              target.textContent = 'Abandon match';
            }
          }, 4000);
          return false;
        }
        renderSetup();
        return false;
      case 'setup':
        renderSetup();
        return false;
      default:
        return false;
    }
  }
  return true;
}

renderSetup();
