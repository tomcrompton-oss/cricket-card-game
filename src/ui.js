// Browser UI for local (hot-seat) two-player games.

import { Game, optionDefs, resolveOptions, oversText } from './engine.js';
import { RULESETS, getRuleset } from './rulesets/index.js';

const app = document.getElementById('app');
const rulesetLabel = document.getElementById('ruleset-label');

let game = null;
// UI-only state: which "pass the device" screen is up, and whether we are
// showing the result of the last ball.
let ui = { handoff: null, showResult: false };
let lastSetup = null;

const esc = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

// ---------------------------------------------------------------- setup ----

function readUrlSetup() {
  const params = new URLSearchParams(location.search);
  const values = Object.fromEntries(params.entries());
  return {
    rulesetId: values.ruleset,
    players: [values.p1, values.p2],
    values,
  };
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
  ui = { handoff: game.options.passScreens ? 'bowler' : null, showResult: false };
  render();
}

// ----------------------------------------------------------------- game ----

function render() {
  const inn = game.current;
  app.innerHTML = `
    ${scoreboard()}
    <section class="panel" id="play">${playArea()}</section>
    ${bowlingCard()}
    <section class="panel">
      <details><summary>Rules</summary>${game.ruleset.rulesHtml ? game.ruleset.rulesHtml(game.options) : ''}</details>
    </section>
    <section class="panel">
      <details ${inn.log.length ? 'open' : ''}><summary>Ball-by-ball</summary>${ballLog()}</details>
    </section>
    <div class="actions"><button class="secondary" data-action="quit">Abandon match</button></div>`;
}

function scoreboard() {
  const inn = game.current;
  const target = game.target;
  const first = game.innings.length === 2 ? game.innings[0] : null;
  const cb = game.currentBowler;
  let sub = `${game.batterName} batting · ${game.bowlerName} bowling${cb ? ` (${cb.name})` : ''} · ${oversText(inn.balls)} / ${game.options.overs} overs`;
  if (target != null && game.phase !== 'gameOver') {
    const need = target - inn.runs;
    const ballsLeft = game.options.overs * 6 - inn.balls;
    sub += need > 0 ? ` · Need ${need} from ${ballsLeft} ball${ballsLeft === 1 ? '' : 's'}` : '';
  }
  return `
    <div class="scoreboard">
      <div>
        <div class="score">${esc(game.batterName)} ${inn.runs}/${inn.wickets}</div>
        <div class="sub">${esc(sub)}</div>
        <div class="this-over">${thisOver().map(chip).join('')}</div>
      </div>
      ${first ? `<div class="sub">1st innings: ${esc(game.players[first.battingPlayer])} ${first.runs}/${first.wickets} (${oversText(first.balls)})</div>` : ''}
    </div>`;
}

function thisOver() {
  const { log, balls } = game.current;
  // Keep showing a just-completed over while its last ball's result is up.
  const overStart = balls % 6 === 0 && balls > 0 && ui.showResult ? balls - 6 : balls - (balls % 6);
  let legalBefore = 0;
  const out = [];
  for (const ball of log) {
    if (legalBefore >= overStart) out.push(ball);
    if (ball.legal) legalBefore++;
  }
  return out;
}

function chip(ball) {
  const o = ball.outcome;
  let label = o.wicket ? 'W' : String(o.runs);
  if (o.extra) label = `${o.runs}${o.extra[0]}`;
  const cls = o.wicket ? 'w' : o.runs === 4 ? 'b4' : o.runs === 6 ? 'b6' : '';
  return `<span class="ball-chip ${cls}">${esc(label)}</span>`;
}

function card(c, { button = false, index = -1 } = {}) {
  let kind = c.kind === 'delivery' ? 'Delivery' : 'Shot';
  if (c.kind === 'delivery' && c.bowler) kind = game.current.bowlers?.find((b) => b.id === c.bowler)?.name || kind;
  const style = c.color ? ` style="--card-color:${esc(c.color)}"` : '';
  const cls = `card ${c.kind} ${c.category || ''} ${c.color ? 'colored' : ''}`;
  const inner = `<span class="kind">${esc(kind)}</span><span class="name">${esc(c.name)}</span>${c.text ? `<span class="text">${esc(c.text)}</span>` : ''}`;
  return button
    ? `<button class="${cls}" data-card="${index}"${style}>${inner}</button>`
    : `<div class="${cls}"${style}>${inner}</div>`;
}

function bowlerFigures(b) {
  const overs = b.balls % 6 ? oversText(b.balls) : String(b.balls / 6);
  return `${overs}-${b.runs}-${b.wickets}`;
}

function bowlingCard() {
  const inn = game.current;
  if (!inn.bowlers) return '';
  const rows = inn.bowlers
    .map(
      (b) => `<tr><th><span class="swatch" style="background:${esc(b.color)}"></span>${esc(b.name)}</th>
        <td>${bowlerFigures(b)}</td><td>${b.deck.drawPile.length + (b.index === inn.currentBowler ? inn.bowlerHand.length : 0)}</td></tr>`,
    )
    .join('');
  return `<section class="panel"><details open><summary>Bowling: ${esc(game.bowlerName)}</summary>
    <table class="rules-table"><thead><tr><th>Bowler</th><th>O-R-W</th><th>Cards left</th></tr></thead><tbody>${rows}</tbody></table>
    </details></section>`;
}

function playArea() {
  const inn = game.current;

  if (ui.showResult && game.lastBall) {
    const b = game.lastBall;
    let next = 'Next ball';
    if (game.phase === 'inningsOver') next = 'End of innings';
    if (game.phase === 'gameOver') next = 'See result';
    return `
      <h2>Ball ${esc(b.over)}</h2>
      <div class="reveal">${card(b.delivery)}<span class="vs">vs</span>${card(b.shot)}</div>
      <p class="outcome ${b.outcome.wicket ? 'w' : ''}">${esc(b.outcome.text)}</p>
      <div class="actions"><button data-action="continue">${next}</button></div>`;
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
    const role = ui.handoff === 'bowler' ? 'to bowl' : 'to bat';
    const name = ui.handoff === 'bowler' ? game.bowlerName : game.batterName;
    return `
      <div class="handoff">
        <div class="muted">Pass the device to</div>
        <div class="who">${esc(name)} ${role}</div>
        <button data-action="reveal-hand">I'm ${esc(name)}, show my cards</button>
      </div>`;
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
          return `<button class="card delivery colored bowler-choice" style="--card-color:${esc(b.color)}" data-bowler="${b.index}" ${ok ? '' : 'disabled'}>
            <span class="kind">Bowler</span><span class="name">${esc(b.name)}</span>
            <span class="text">${esc(b.text)}</span><span class="text">${bowlerFigures(b)} · ${esc(why)}</span></button>`;
        })
        .join('')}</div>`;
  }

  if (game.phase === 'bowl') {
    const b = game.currentBowler;
    const pile = b
      ? `${esc(b.name)}: ${6 - (inn.balls % 6)} ball${6 - (inn.balls % 6) === 1 ? '' : 's'} left this over · ${inn.bowlerHand.length} cards to choose from`
      : `Draw pile: ${inn.bowlingDeck.drawPile.length} · Discards: ${inn.bowlingDeck.discardPile.length}`;
    return `
      <h2>${esc(game.bowlerName)}, choose a delivery</h2>
      <div class="hand">${inn.bowlerHand.map((c, i) => card(c, { button: true, index: i })).join('')}</div>
      <p class="muted">${pile}</p>`;
  }

  // phase === 'bat'
  const cb = game.currentBowler;
  const delivery = game.options.bowlerCardVisible
    ? card(game.pendingDelivery)
    : `<div class="card facedown ${cb ? 'colored' : ''}" ${cb ? `style="--card-color:${esc(cb.color)}"` : ''} aria-label="Face-down delivery">${cb ? `<span class="kind">${esc(cb.name)}</span>` : ''}</div>`;
  return `
    <h2>${esc(game.batterName)}, choose a shot</h2>
    <div class="reveal">${delivery}<span class="muted">${cb ? `${esc(cb.name)} is bowling. ` : ''}${game.options.bowlerCardVisible ? 'The delivery' : 'The delivery is face down'}</span></div>
    <div class="hand">${inn.batterHand.map((c, i) => card(c, { button: true, index: i })).join('')}</div>
    <p class="muted">Draw pile: ${inn.battingDeck.drawPile.length} · Discards: ${inn.battingDeck.discardPile.length}</p>`;
}

function ballLog() {
  const items = [];
  game.innings.forEach((inn) => {
    items.push(`<li><b>Innings ${inn.number}: ${esc(game.players[inn.battingPlayer])}</b></li>`);
    inn.log.forEach((b) => {
      items.push(`<li><span class="ov">${esc(b.over)}</span>${esc(b.outcome.text)} <span class="muted">(${esc(b.score)})</span></li>`);
    });
  });
  return `<ul class="log">${items.join('')}</ul>`;
}

// --------------------------------------------------------------- events ----

app.addEventListener('click', (e) => {
  if (!game) return;
  const cardBtn = e.target.closest('[data-card]');
  const bowlerBtn = e.target.closest('[data-bowler]');
  if (bowlerBtn && game.phase === 'chooseBowler') {
    game.chooseBowler(Number(bowlerBtn.dataset.bowler));
    render();
    return;
  }
  const actionBtn = e.target.closest('[data-action]');
  const pass = game.options.passScreens;

  if (cardBtn) {
    const index = Number(cardBtn.dataset.card);
    if (game.phase === 'bowl') {
      game.bowl(index);
      ui.handoff = pass ? 'batter' : null;
    } else if (game.phase === 'bat') {
      game.bat(index);
      ui.showResult = true;
    }
    render();
    return;
  }
  if (!actionBtn) return;

  switch (actionBtn.dataset.action) {
    case 'reveal-hand':
      ui.handoff = null;
      break;
    case 'continue':
      ui.showResult = false;
      if (game.phase === 'bowl' || game.phase === 'chooseBowler') ui.handoff = pass ? 'bowler' : null;
      break;
    case 'next-innings':
      game.nextInnings();
      ui.handoff = pass ? 'bowler' : null;
      break;
    case 'rematch':
      startGame(lastSetup);
      return;
    case 'setup':
    case 'quit':
      if (actionBtn.dataset.action === 'quit' && !confirm('Abandon this match?')) return;
      renderSetup();
      return;
  }
  render();
});

renderSetup();
