// Browser UI for local (hot-seat) two-player games.

import { Game, optionDefs, resolveOptions, oversText } from './engine.js';
import { RULESETS, getRuleset } from './rulesets/index.js';
import { deliveryArt, deliveryFrontArt, shotArt, fieldingArt, faceArt } from './art.js';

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

const reducedMotion = () => !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

function render() {
  const before = snapshotPositions();
  app.innerHTML = `
    ${tableView()}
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
  animateFrom(before);
}

// Cards carry data-uid (and piles data-origin), so after each redraw a card
// that moved slides from where it was, and one that was turned over flips.
function snapshotPositions() {
  const map = new Map();
  for (const el of app.querySelectorAll('[data-uid]')) map.set(`u${el.dataset.uid}`, { rect: el.getBoundingClientRect(), face: el.dataset.face });
  for (const el of app.querySelectorAll('[data-origin]')) map.set(`o${el.dataset.origin}`, { rect: el.getBoundingClientRect() });
  return map;
}

function animateFrom(before) {
  if (!before.size || reducedMotion()) return;
  for (const el of app.querySelectorAll('[data-uid]')) {
    if (!el.animate) continue;
    const was = before.get(`u${el.dataset.uid}`) || (el.dataset.from && before.get(`o${el.dataset.from}`));
    const now = el.getBoundingClientRect();
    const turn = el.classList.contains('upside-down') ? ' rotate(180deg)' : '';
    const end = turn ? 'rotate(180deg)' : 'none';
    if (!was) {
      el.animate([{ opacity: 0, transform: `translateY(14px)${turn}` }, { opacity: 1, transform: end }], { duration: 320, easing: 'ease-out' });
      continue;
    }
    const dx = was.rect.left + was.rect.width / 2 - (now.left + now.width / 2);
    const dy = was.rect.top + was.rect.height / 2 - (now.top + now.height / 2);
    const scale = now.width ? was.rect.width / now.width : 1;
    const fromPile = !was.face && !!el.dataset.from;
    const flipped = (!!was.face && !!el.dataset.face && was.face !== el.dataset.face) || (fromPile && el.dataset.face === 'up');
    if (Math.abs(dx) < 1 && Math.abs(dy) < 1 && Math.abs(scale - 1) < 0.02 && !flipped) continue;
    const start = `translate(${dx}px, ${dy}px) scale(${scale})${turn}`;
    const frames = flipped
      ? [{ transform: start }, { transform: `translate(${dx * 0.4}px, ${dy * 0.4}px) scaleX(0.03)${turn}`, offset: 0.45 }, { transform: end }]
      : [{ transform: start }, { transform: end }];
    el.animate(frames, { duration: flipped ? 560 : 440, easing: 'cubic-bezier(.2,.75,.25,1)' });
  }
}

/** The innings on screen: while a ball's result is showing, the innings that ball was in. */
function viewInnings() {
  return ui.showResult && game.lastBall ? game.innings[game.lastBall.innings] : game.current;
}

/** Can the player acting now see their own cards? */
function showsOwn(role) {
  return !ui.handoff && actingRole() === role;
}

/** The bowler on show: bowling now, or the one who bowled the ball whose result is up. */
function viewBowler(inn) {
  if (!inn.bowlers) return null;
  if (inn.currentBowler != null) return inn.bowlers[inn.currentBowler];
  if (ui.showResult && game.lastBall) return inn.bowlers.find((b) => b.name === game.lastBall.bowler) || null;
  return null;
}

function tableView() {
  const inn = viewInnings();
  return `<section class="table">
    <div class="zone bowling-zone">${bowlingZone(inn)}</div>
    <div class="pitch-zone">${centreView(inn)}</div>
    <div class="zone batting-zone">${battingZone(inn)}</div>
    <aside class="score-side">${scoreCorner(inn)}${overStack(inn)}</aside>
  </section>`;
}

/** Big total in the corner: 45/3, overs, and the other side's score or target. */
function scoreCorner(inn) {
  const other = game.innings.find((i) => i !== inn) || null;
  let need = '';
  if (other && other.done && game.phase !== 'gameOver') {
    const runs = other.runs + 1 - inn.runs;
    const balls = game.options.overs * 6 - inn.balls;
    if (runs > 0) need = `<div class="score-need">Need ${runs} from ${balls}</div>`;
  }
  const otherLine =
    other && (game.alternate || other.done)
      ? `<div class="score-other">${esc(game.players[other.battingPlayer])} ${other.runs}/${other.wickets} <span>(${oversText(other.balls)})</span></div>`
      : '';
  return `<div class="score-box">
    <div class="score-team">${esc(game.players[inn.battingPlayer])}</div>
    <div class="score-big">${inn.runs}/${inn.wickets}</div>
    <div class="score-overs">${oversText(inn.balls)} of ${game.options.overs} overs</div>
    ${need}${otherLine}
  </div>`;
}

/** The current over: its cards overlap so only each earlier card's top strip and result shows. */
function overStack(inn) {
  const overs = oversOf(inn);
  const completed = Math.floor(inn.balls / 6);
  const showing = ui.showResult && inn.balls % 6 === 0 && inn.balls > 0 ? completed - 1 : completed;
  const over = overs[showing] || null;
  // The ball whose result is up is still on the pitch; it joins the stack on "Next".
  const balls = (over ? over.balls : []).filter((b) => !(ui.showResult && b === game.lastBall));
  const b = viewBowler(inn);
  const cards = balls.map((ball) => stackCard(ball)).join('');
  const done = over ? over.balls.filter((x) => x.legal).length : 0;
  return `<div class="over-stack-wrap">
    <div class="over-stack-head">
      <span>Over ${Math.min(showing, game.options.overs - 1) + 1} <span class="muted">· ball ${done} of 6</span></span>
      <span class="muted">${over ? overTotals(over) : ''}</span>
    </div>
    <div class="over-stack">${cards || '<div class="stack-empty">This over\'s result cards go here</div>'}</div>
  </div>`;
}

/** The card that gave a ball's result, as laid in the over. */
function stackCard(ball) {
  const rc = ball.outcome.rowCard;
  const c = { shot: ball.shot, shotLoss: ball.shot, delivery: ball.delivery, fielding: ball.fielding }[rc];
  const label = resultLabel(ball.outcome);
  if (!c) return `<div class="card stack-card plain"><span class="card-top"><span></span><span class="corner ${cornerClass(label)}">${esc(label)}</span></span></div>`;
  const printed = rc === 'shotLoss' ? c.cornerLose : c.corner;
  const chip = printed && printed !== label ? `<span class="outcome-chip ${cornerClass(label)}" title="What happened">${esc(label)}</span>` : '';
  return card(c, { extraClass: `stack-card${rc === 'shotLoss' ? ' upside-down' : ''}`, chip, title: ball.outcome.text });
}

/** A portrait card: (Basic game) a generic bowler or batter with a cartoon face. */
function portrait({ faceId, role, title, sub, lines = [], color }) {
  const style = color ? ` style="--card-color:${esc(color)}"` : '';
  return `<div class="card portrait ${role}${color ? ' colored' : ''}"${style} data-uid="p-${esc(faceId)}" data-face="up">
    <span class="card-top"><span class="kind">${esc(sub)}</span></span>
    <span class="name">${esc(title)}</span>
    ${faceArt(faceId, role)}
    ${lines.map((l) => `<span class="text">${l}</span>`).join('')}
  </div>`;
}

function bowlerPortrait(b) {
  if (b.player) return playerCard(b.player, { asDiv: true, bowling: b });
  return portrait({
    faceId: `bowler-${b.id}`,
    role: 'bowler',
    title: b.name,
    sub: 'Bowler',
    color: b.color,
    lines: [`${esc(bowlerFigures(b))} · hand of ${game.bowlerHandSizeOf(b)}`],
  });
}

function bowlingZone(inn) {
  const b = viewBowler(inn);
  const mine = showsOwn('bowler') && game.phase === 'bowl';
  const hand = inn.bowlerHand
    .map((c, i) => (mine ? card(c, { button: true, index: i, extraClass: 'in-hand' }) : back({ uid: c.uid, color: c.color, label: b?.typeName || b?.name || 'Delivery' })))
    .join('');
  let pile = '';
  if (b || inn.bowlingDeck) {
    const count = b ? b.deck.drawPile.length || b.deck.size : inn.bowlingDeck.size;
    const can = mine && game.canBowlBlind();
    pile = pileCard({
      origin: 'bowl-pile',
      color: b?.color,
      label: b ? b.typeName || b.name : 'Deliveries',
      count,
      hint: can ? (inn.bowlerHand.length ? 'Bowl the top card unseen' : 'Hand empty: bowl from here') : '',
      attrs: can ? 'data-action="bowl-blind"' : '',
    });
  }
  const refill = game.usesBowlers && !game.options.bowlerRefill ? ' · hand not replaced this over' : '';
  return `<div class="zone-head"><span class="zone-title">${esc(game.players[inn.bowlingPlayer])} bowling</span>
      ${b ? `<span class="muted">${esc(b.name)} ${esc(bowlerFigures(b))}${refill}</span>` : ''}</div>
    <div class="zone-row">
      ${b ? bowlerPortrait(b) : inn.bowlers ? `<div class="card portrait empty"><span class="name">Choosing a bowler</span></div>` : ''}
      <div class="hand-row${mine ? ' own' : ''}">${hand || (b ? '<span class="muted small">No cards in hand</span>' : '')}</div>
      ${pile}
    </div>`;
}

function battingZone(inn) {
  const who = game.batterAt(inn);
  const mine = showsOwn('batter') && game.phase === 'bat';
  const turnOver = game.options.battingStyle === 'turnOver' && inn.battingPiles;
  const hand = turnOver
    ? turnedOver(inn, mine)
    : inn.batterHand
    .map((c, i) => {
      if (mine) return batterCard(c, i);
      const pile = inn.battingPiles?.find((p) => p.id === c.pile);
      return back({ uid: c.uid, color: pile?.color || c.color, label: pile?.name || 'Shot', mark: game.options.eyeIn && game.isFaceUp(c, inn) ? 'Face up' : '' });
    })
    .join('');
  const piles = (inn.battingPiles || [])
    .map((p, i) => {
      const reveal = mine && turnOver && game.canReveal(i);
      const swapTo = mine && ui.swap != null && game.canSwap(ui.swap) && game.swapPiles(ui.swap).includes(i);
      if (swapTo) {
        return pileCard({ origin: `bat-pile-${p.id}`, color: p.color, label: p.name, count: p.deck.size, hint: 'Draw the replacement from here', attrs: `data-swap-pile="${i}"` });
      }
      const can = mine && !turnOver && game.canBatBlind(i);
      return pileCard({
        origin: `bat-pile-${p.id}`,
        color: p.color,
        label: p.name,
        count: p.deck.size,
        hint: reveal ? 'Turn over the top card' : can ? 'Play the top card unseen' : '',
        attrs: reveal ? `data-reveal="${i}"` : can ? `data-action="bat-blind" data-pile="${i}"` : '',
      });
    })
    .join('');
  let face = '';
  if (game.squads) face = inn.batter ? playerCard(inn.batter, { asDiv: true }) : `<div class="card portrait empty"><span class="name">Choosing a batter</span></div>`;
  else if (who.role) {
    face = portrait({
      faceId: `${inn.battingPlayer}-bat-${who.number}`,
      role: 'batter',
      title: `No. ${who.number}`,
      sub: who.role,
      lines: [turnOver ? `Turns over ${who.handSize} card${who.handSize === 1 ? '' : 's'}` : `Holds ${who.handSize} card${who.handSize === 1 ? '' : 's'}`],
    });
  }
  const eye = !turnOver && game.options.eyeIn && (inn.batter || !game.squads) ? ` · eye in: ${inn.eyeIn} of ${who.handSize} face up` : '';
  return `<div class="zone-head"><span class="zone-title">${esc(game.players[inn.battingPlayer])} batting</span>
      <span class="muted">${inn.batter ? `${esc(inn.batter.name)} · ` : ''}${who.role ? `No. ${who.number}` : ''}${eye}</span></div>
    <div class="zone-row">
      ${face}
      <div class="hand-row${mine ? ' own' : ''}">${hand}</div>
      <div class="pile-row">${piles}</div>
    </div>`;
}

/** (turnOver) The batter's cards turned over this ball: on the table for both players to see. */
function turnedOver(inn, mine) {
  if (game.phase !== 'bat' || inn !== game.current) return '';
  const slots = game.revealSlots(inn);
  const play = mine && game.canPlayRevealed();
  const cards = inn.revealed.map((c, i) =>
    card(c, { button: play, attrs: play ? `data-revealed="${i}"` : '', extraClass: `turned${zoneClass(c)}`, from: `bat-pile-${c.pile}`, cell: ballCell() }),
  );
  const left = slots.length - inn.revealed.length;
  for (let i = 0; i < left; i++) cards.push('<div class="card slot-card"><span class="slot-label">Pick a pile</span></div>');
  return cards.join('');
}

/** The middle of the table: what is being played now, choices and results. */
function centreView(inn) {
  if (ui.showResult && game.lastBall) return resultView(game.lastBall);
  if (game.phase === 'inningsOver') {
    return `<div class="centre-msg"><h2>Innings break</h2>
      <p>${esc(game.batterName)} made <b>${inn.runs}/${inn.wickets}</b> in ${oversText(inn.balls)} overs. ${esc(game.bowlerName)} needs <b>${inn.runs + 1}</b> to win.</p>
      <div class="actions"><button data-action="next-innings">Start 2nd innings</button></div></div>`;
  }
  if (game.phase === 'gameOver') {
    return `<div class="centre-msg"><h2>${esc(game.result.text)}</h2>
      ${game.innings.map((i) => `<p>${esc(game.players[i.battingPlayer])}: <b>${i.runs}/${i.wickets}</b> (${oversText(i.balls)} overs)</p>`).join('')}
      <div class="actions"><button data-action="rematch">Rematch (same settings)</button><button class="secondary" data-action="setup">Change settings</button></div></div>`;
  }
  if (ui.handoff) {
    const name = ui.handoff === 'bowler' ? game.bowlerName : game.batterName;
    const role = game.phase === 'chooseBatter' ? 'to send in a batter' : ui.handoff === 'bowler' ? 'to bowl' : game.pendingBatting ? 'to pick their cards' : 'to bat';
    return `<div class="centre-msg handoff"><div class="muted">Pass the device to</div><div class="who">${esc(name)} ${role}</div>
      <button data-action="reveal-hand">I'm ${esc(name)}, show my cards</button></div>`;
  }
  if (game.pendingBatting) return `<div class="centre-msg"><h2>${esc(game.batterName)}, pick your cards</h2>${battingChoice()}</div>`;
  if (game.phase === 'chooseBatter') {
    const who = game.batterAt(inn);
    return `<div class="centre-msg"><h2>${esc(game.batterName)}, who comes in at No. ${who.number}?</h2>
      <div class="hand choose-row">${game.availableBatters().map((i) => playerCard(inn.squad[i], { attrs: `data-batter="${i}"` })).join('')}</div></div>`;
  }
  if (game.phase === 'chooseBowler') return chooseBowlerView(inn);

  const slots = (d, s) => `<div class="pitch-slots"><div class="slot">${d || '<span class="slot-label">Delivery</span>'}</div>
    <span class="vs">v</span><div class="slot">${s || '<span class="slot-label">Shot</span>'}</div></div>`;
  if (game.phase === 'bowl') {
    const emptyHand = !inn.bowlerHand.length;
    const msg = emptyHand
      ? 'Your hand is empty: bowl the top card of your pile, unseen.'
      : `Choose a delivery from your hand${game.options.allowBlindDraw ? ', or bowl the top card of your pile unseen' : ''}.`;
    return `<div class="centre-prompt"><h2>${esc(game.bowlerName)}, bowl</h2><p class="muted">${msg}</p></div>${slots()}`;
  }
  // phase === 'bat'
  const cb = game.currentBowler;
  const d = game.pendingDelivery;
  const del = game.options.deliveryFace === 'front' && d.front
    ? frontCard(d, cb)
    : game.options.bowlerCardVisible
      ? card(d, { extraClass: 'on-pitch', from: game.pendingDeliveryBlind ? 'bowl-pile' : '' })
      : back({ uid: d.uid, color: cb?.color, label: cb?.typeName || 'Delivery' });
  if (game.turnOver) {
    const left = game.picksLeft();
    const msg = left > 0
      ? `Pick ${left === 1 ? 'a pile' : `${left} piles`} to turn over${game.revealSlots(inn).filter(Boolean).length ? ' (your other cards are already turned over)' : ''}, then play one of the cards.`
      : game.revealSlots(inn).length === 1
        ? 'Play the card you turned over.'
        : 'Play one of the cards you turned over; the others are discarded.';
    const tgt =
      game.options.deliveryFace === 'front' && d.front
        ? `You can see its line and length (${esc(d.front)}), not its quality.${
            game.options.shotModel === 'zones' ? ' Only shots whose zone covers this ball can win.' : ''
          } `
        : d.score != null
          ? `To win, your shot must score more than ${scoreToBeatText(inn)}. `
          : '';
    return `<div class="centre-prompt"><h2>${esc(game.batterName)}, play a shot</h2>
      <p class="muted">${cb ? `${esc(cb.name)} bowls. ` : ''}${tgt}${msg}</p></div>${slots(del)}`;
  }
  const anyDown = game.options.eyeIn && inn.batterHand.some((c) => !game.isFaceUp(c));
  const choices = game.options.threeChoices
    ? 'You have three choices, one per shot type: the card you hold of that type (a face-down card is played unseen), or the top card of that pile.'
    : `Play a card from your hand${game.options.allowBlindDraw ? ', or the top card of a pile unseen' : ''}.${
        game.options.swapPerBall && !inn.swapped ? ' You may first swap one card: throw it away and draw a replacement from a pile.' : ''
      }`;
  const look = anyDown && inn.peeked == null ? ' You may look at one face-down card first.' : '';
  const target =
    game.options.deliveryFace === 'front' && d.front
      ? `You can see its line and length (${esc(d.front)}); its quality and result are turned over once you've played your shot.${
          game.options.shotModel === 'zones' ? ' Only shots whose zone covers this ball can win; the rest lose automatically.' : ''
        }`
      : game.options.bowlerCardVisible && d.score != null
        ? `To win, your shot must score more than ${scoreToBeatText(inn)}.`
        : 'The delivery is face down.';
  return `<div class="centre-prompt"><h2>${esc(game.batterName)}, play a shot</h2>
      <p class="muted">${cb ? `${esc(cb.name)} bowls. ` : ''}${target}${look} ${choices}</p></div>${slots(del)}`;
}

function resultView(b) {
  const rc = b.outcome.rowCard;
  let next = 'Next ball';
  if (game.phase === 'chooseBowler') next = 'Next over';
  if (b.switched) next = `Swap sides: ${game.batterName} to bat`;
  if (game.phase === 'inningsOver') next = 'End of innings';
  if (game.phase === 'gameOver') next = 'See result';
  const tag = (blind) => (blind ? '<span class="blind-tag">played unseen</span>' : '');
  return `<div class="pitch-slots result">
      <div class="slot">${card(b.delivery, { extraClass: rc === 'delivery' ? 'won' : 'lost', from: b.deliveryBlind ? 'bowl-pile' : '' })}${tag(b.deliveryBlind)}</div>
      <span class="vs">v</span>
      <div class="slot">${card(b.shot, { extraClass: rc === 'shot' ? 'won' : rc === 'shotLoss' ? 'won upside-down' : 'lost', from: b.shotBlind ? `bat-pile-${b.shot.pile}` : '' })}${tag(b.shotBlind)}</div>
      ${b.fielding ? `<span class="vs">chance</span><div class="slot">${card(b.fielding, { extraClass: rc === 'fielding' ? 'won' : 'lost' })}<span class="blind-tag">fielding card</span></div>` : ''}
    </div>
    <div class="centre-result">
      ${b.dice ? `<div class="dice-row"><span>Bowler</span>${die(b.dice[0])}<span class="vs">v</span>${die(b.dice[1])}<span>Batter</span></div>` : ''}
      <p class="outcome ${b.outcome.wicket ? 'w' : ''}">Ball ${esc(b.over)}: ${esc(b.outcome.text)}</p>
      ${endNotice(b)}
      ${game.pendingBatting ? battingChoice() : `<div class="actions"><button data-action="continue">${next}</button></div>`}
    </div>`;
}

function chooseBowlerView(inn) {
  const allowed = game.availableBowlers();
  const over = Math.floor(inn.balls / 6) + 1;
  const cards = inn.bowlers
    .map((b) => {
      const ok = allowed.includes(b.index);
      const left = game.options.maxOversPerBowler - b.overs;
      let why = `${left} over${left === 1 ? '' : 's'} left`;
      if (!ok) why = b.index === inn.lastOverBowler ? 'Bowled the last over' : left <= 0 ? 'Bowled out' : 'Needed later';
      if (b.player) return playerCard(b.player, { attrs: `data-bowler="${b.index}" ${ok ? '' : 'disabled'}`, bowling: b, note: why });
      return `<button class="card portrait bowler colored" style="--card-color:${esc(b.color)}" data-bowler="${b.index}" ${ok ? '' : 'disabled'}>
        <span class="card-top"><span class="kind">Bowler</span><span class="corner runs" title="Hand size">${game.bowlerHandSizeOf(b)}</span></span>
        <span class="name">${esc(b.name)}</span>${faceArt(`bowler-${b.id}`, 'bowler')}
        <span class="text">${bowlerFigures(b)} · ${esc(why)}</span></button>`;
    })
    .join('');
  return `<div class="centre-msg"><h2>${esc(game.bowlerName)}, who bowls over ${over}?</h2><div class="hand choose-row">${cards}</div></div>`;
}

/** The front of a two-faced delivery card: bowler type, line and length only. */
function frontCard(d, bowler) {
  const style = ` style="--card-color:${esc(d.color || bowler?.color || '#999')}"`;
  return `<div class="card delivery colored front on-pitch"${style} data-uid="${d.uid}" data-face="down">
    <span class="card-top"><span class="kind">${esc(bowler?.typeName || 'Delivery')}</span></span>
    <span class="name">${esc(d.front)}</span>
    ${deliveryFrontArt(d)}
    ${d.length && d.line ? zoneGrid([], `${d.length}-${d.line}`) : ''}
    <span class="text">Quality and result on the other side</span>
  </div>`;
}

/**
 * A 3x3 line-and-length grid: rows Full, Good, Short; columns Off, Middle, Leg.
 * `zones` are shaded (a shot's target zones); `cell` is outlined (this ball).
 */
function zoneGrid(zones = [], cell = null) {
  const rows = ['full', 'good', 'short'];
  const cols = ['off', 'middle', 'leg'];
  const cells = rows
    .flatMap((r, y) =>
      cols.map((c, x) => {
        const id = `${r}-${c}`;
        const cls = `${zones.includes(id) ? 'on' : ''} ${id === cell ? 'ball' : ''}`;
        return `<rect class="${cls}" x="${1 + x * 10}" y="${1 + y * 7}" width="9" height="6" rx="1"/>`;
      }),
    )
    .join('');
  return `<svg class="zone-grid" viewBox="0 0 31 22" role="img" aria-label="Zones: ${zones.join(', ') || 'none'}">${cells}</svg>`;
}

/** A die face, drawn with pips. */
function die(n) {
  const pips = { 1: [[2, 2]], 2: [[1, 1], [3, 3]], 3: [[1, 1], [2, 2], [3, 3]], 4: [[1, 1], [3, 1], [1, 3], [3, 3]], 5: [[1, 1], [3, 1], [2, 2], [1, 3], [3, 3]], 6: [[1, 1], [3, 1], [1, 2], [3, 2], [1, 3], [3, 3]] }[n] || [];
  return `<svg class="die" viewBox="0 0 4 4" role="img" aria-label="Rolled ${n}"><rect x="0.15" y="0.15" width="3.7" height="3.7" rx="0.7"/>${pips
    .map(([x, y]) => `<circle cx="${x}" cy="${y}" r="0.36"/>`)
    .join('')}</svg>`;
}

/** A face-down card (the back), optionally carrying a card's uid so it can move and flip. */
function back({ uid, color, label = '', mark = '' }) {
  const style = color ? ` style="--card-color:${esc(color)}"` : '';
  return `<div class="card facedown back ${color ? 'colored' : ''}"${style} ${uid != null ? `data-uid="${uid}" data-face="down"` : ''}>
    <span class="kind">${esc(label)}</span>${mark ? `<span class="facedown-sub">${esc(mark)}</span>` : ''}</div>`;
}

/** A pile of cards: face down, with how many are left. */
function pileCard({ origin, color, label, count, hint, attrs }) {
  const style = color ? ` style="--card-color:${esc(color)}"` : '';
  const tagName = attrs ? 'button' : 'div';
  return `<${tagName} class="card facedown pile ${color ? 'colored' : ''} ${attrs ? 'can-play' : ''}"${style} data-origin="${origin}" ${attrs || ''}>
    <span class="kind">${esc(label)}</span><span class="facedown-sub">${count} card${count === 1 ? '' : 's'}${hint ? `<br>${esc(hint)}` : ''}</span></${tagName}>`;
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

function cardArt(c) {
  if (c.kind === 'delivery' && c.result && c.type) return deliveryArt(c);
  if (c.kind === 'shot' && c.win !== undefined) return shotArt(c);
  if (c.kind === 'fielding' && c.result) return fieldingArt(c);
  return '';
}

function card(c, { button = false, index = -1, attrs = '', extraClass = '', chip = '', from = '', title = '', cell = null } = {}) {
  let kind = { delivery: 'Delivery', shot: 'Shot', fielding: 'Fielding' }[c.kind] || '';
  if (c.kind === 'delivery' && c.bowler) {
    const b = game.innings.flatMap((i) => i.bowlers || []).find((x) => x.id === c.bowler);
    if (b) kind = b.typeName || b.name;
  }
  if (c.kind === 'shot' && c.pile) kind = game.current.battingPiles?.find((p) => p.id === c.pile)?.name || kind;
  const style = c.color ? ` style="--card-color:${esc(c.color)}"` : '';
  const cls = `card ${c.kind} ${c.category || ''} ${c.color ? 'colored' : ''} ${extraClass}`;
  const corner = c.corner ? `<span class="corner ${cornerClass(c.corner)}">${esc(c.corner)}</span>` : '';
  const text = c.text && c.text !== kind ? `<span class="text">${esc(c.text)}</span>` : '';
  const score = c.score != null && game.options.scoring !== 'dice' ? `<span class="card-score">${esc(c.score)}<small>/${game.ruleset.maxScore || 10}</small></span>` : '';
  // A batting card's loss result sits bottom left, upside down, so the card can be laid in the scorecard either way up.
  const lose = c.cornerLose
    ? `<span class="lose" title="Loss result"><span class="corner ${cornerClass(c.cornerLose)}">${esc(c.cornerLose)}</span><small>loss</small></span>`
    : '';
  const inner = `<span class="card-top"><span class="kind">${esc(kind)}</span>${chip}${corner}</span>
    <span class="name">${esc(c.name)}</span>${cardArt(c)}${c.zones ? zoneGrid(c.zones, cell) : ''}${text}<span class="card-bottom">${lose}${score}</span>`;
  const data = `${c.uid != null ? `data-uid="${c.uid}" data-face="up"` : ''} ${from ? `data-from="${from}"` : ''} ${title ? `title="${esc(title)}"` : ''}`;
  return button
    ? `<button class="${cls}" ${index >= 0 ? `data-card="${index}"` : ''} ${attrs} ${data}${style}>${inner}</button>`
    : `<div class="${cls}" ${data}${style}>${inner}</div>`;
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

/** A player card from the players deck (squads), trading-card style. */
function playerCard(p, { attrs = '', asDiv = false, bowling = null, note = '' } = {}) {
  const slots = game.ruleset.battingSlots(p, game.options);
  const b = bowling || (p.bowlType ? game.innings.flatMap((i) => i.bowlers || []).find((x) => x.player === p) : null);
  const tagName = asDiv ? 'div' : 'button';
  const style = b ? ` style="--card-color:${esc(b.color)}"` : '';
  return `<${tagName} class="card player-card portrait ${p.kind}${b ? ' colored' : ''}" ${attrs}${style} data-uid="p-${esc(p.id)}" data-face="up">
    <span class="card-top"><span class="kind">${esc(p.roleName)}</span><span class="corner runs" title="Cards held when batting">${slots.length}</span></span>
    <span class="name">${esc(p.name)}</span>
    ${faceArt(p.id, p.kind)}
    ${b ? `<span class="text"><span class="swatch" style="background:${esc(b.color)}"></span>${esc(b.typeName)}, hand ${p.bowl}${b.balls ? ` · ${esc(bowlerFigures(b))}` : ''}</span>` : ''}
    ${
      game.options.traits === false
        ? ''
        : `<span class="text trait"><b>+</b> ${esc(p.strength.name)}: ${esc(p.strength.text)}</span>
    <span class="text trait"><b>&minus;</b> ${esc(p.weakness.name)}: ${esc(p.weakness.text)}</span>`
    }
    ${note ? `<span class="text note">${esc(note)}</span>` : ''}
  </${tagName}>`;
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

/** This ball's grid cell, e.g. 'good-off', when the batter can see line and length. */
function ballCell() {
  const d = game.pendingDelivery;
  return d && d.length && d.line ? `${d.length}-${d.line}` : null;
}

/** ' in-zone' / ' out-zone' for a shot card against this ball (zones model). */
function zoneClass(c) {
  const cell = ballCell();
  if (!c.zones || !cell) return '';
  return c.zones.includes(cell) ? ' in-zone' : ' out-zone';
}

/** A card in the batter's hand: face up (playable), looked at this ball, or face down. */
function batterCard(c, i) {
  const inn = game.current;
  if (game.isFaceUp(c)) {
    const looked = inn.peeked === c.uid;
    const face = card(c, { button: true, index: i, cell: ballCell(), extraClass: `in-hand${looked ? ' peeked' : ''}${ui.swap === i ? ' selected' : ''}${zoneClass(c)}` });
    if (!game.canSwap(i)) return face;
    return `<div class="hand-card">${face}<div class="facedown-actions">
      <button class="small secondary" data-swap="${i}">${ui.swap === i ? 'Cancel swap' : 'Swap'}</button></div></div>`;
  }
  const pile = inn.battingPiles.find((p) => p.id === c.pile);
  const peek = game.canPeek(i);
  const play = game.options.threeChoices;
  return `<div class="facedown-choice">
    ${back({ uid: c.uid, color: pile.color, label: pile.name, mark: 'Face down' })}
    <div class="facedown-actions">
      ${peek ? `<button class="small" data-peek="${i}">Look</button>` : ''}
      ${play ? `<button class="small secondary" data-card="${i}">Play unseen</button>` : ''}
    </div>
  </div>`;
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
  ui.swap = null;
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
  } else if (d.swap != null && game.phase === 'bat') {
    ui.swap = ui.swap === Number(d.swap) ? null : Number(d.swap);
  } else if (d.swapPile != null && game.phase === 'bat' && ui.swap != null) {
    game.swapCard(ui.swap, Number(d.swapPile));
    ui.swap = null;
  } else if (d.reveal != null && game.phase === 'bat') {
    game.reveal(Number(d.reveal));
  } else if (d.revealed != null && game.phase === 'bat') {
    game.playRevealed(Number(d.revealed));
    afterBat();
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
