// Card illustrations, drawn as inline SVG (no image files).
//
//   deliveryArt(card) - the pitch from the bowler's end: the ball's dotted path,
//                       bouncing at the card's length, swinging or turning by
//                       its type, and ending by its result: wickets hit the
//                       stumps, chances take an edge to slip, dots pass the
//                       stumps into the keeper's gloves.
//   shotArt(card)     - a silhouetted batter playing the shot, with the ball's
//                       path when it wins.
//   fieldingArt(card) - caught, dropped or lands safe.
//   faceArt(id, role) - a cartoon trading-card portrait, the same for the same id.

import { LENGTHS } from './rulesets/basic-cards.js';

const f = (n) => Math.round(n * 10) / 10;

// ------------------------------------------------------------- deliveries ----
// View from behind the bowler: stumps at the far (top) end. A right-hander's
// off side is on the left of the picture, so slips are top left.

// Sideways movement in the air (swing) and off the pitch (seam, spin).
// Negative moves towards the off side (left of the picture).
const MOVEMENT = {
  Outswinger: { air: -7 },
  Inswinger: { air: 7 },
  'Wobble Seam': { air: -3, pitch: 3 },
  'Off-Cutter': { pitch: 5 },
  'Leg-Cutter': { pitch: -5 },
  'Slower Ball': { air: 2 },
  'Off Break': { pitch: 7 },
  'Arm Ball': { air: -3 },
  'Carrom Ball': { pitch: -5 },
  Drifter: { air: 4, pitch: 3 },
  'Leg Break': { pitch: -8 },
  Googly: { pitch: 7 },
  Flipper: { pitch: 0 },
  'Top-Spinner': { pitch: 0 },
};
const TYPE_MOVEMENT = { swing: { air: -4 }, seam: { pitch: 3 }, offspin: { pitch: 5 }, legspin: { pitch: -6 } };

export function deliveryArt(c) {
  const length = c.length || LENGTHS[c.base || c.name] || 'good';
  const line = c.line || 'middle';
  const lx = { off: -3, middle: 0, leg: 3 }[line] || 0; // which stump, left to right
  const move = MOVEMENT[c.base || c.name] || TYPE_MOVEMENT[c.type] || {};
  const air = move.air || 0;
  const pitch = move.pitch || 0;
  const noBounce = (c.base || c.name) === 'Full Toss';
  const yorker = (c.base || c.name) === 'Yorker';
  const bounceY = yorker ? 15 : { full: 21, good: 31, short: 44 }[length];
  const R = [55, 60]; // release, right-arm over

  // Where the ball ends up, by result.
  let end;
  let after = null; // deflection after an edge
  if (c.result === 'W') end = [50 + lx, 10];
  else if (c.result === 'chance') {
    // An edge: towards slip, or to leg slip off a leg-side ball.
    end = [line === 'leg' ? 54.5 : 45.5 + lx * 0.4, 9];
    after = line === 'leg' ? [70, 1] : [31, 1];
  } else if (line === 'leg') end = [58, 1];
  else if (line === 'middle' || length === 'short') end = [49, -1];
  else end = [42, 1];

  // Work back from the end to the bounce point, taking off the movement off the pitch.
  const frac = noBounce ? 0 : (bounceY - end[1]) / (R[1] - end[1]);
  const bounce = noBounce ? null : [end[0] - pitch + (R[0] - end[0]) * frac * 0.6, bounceY];
  const first = bounce || end;
  const ctrl = [(R[0] + first[0]) / 2 + air, (R[1] + first[1]) / 2];

  let path = `M${R[0]} ${R[1]} Q${f(ctrl[0])} ${f(ctrl[1])} ${f(first[0])} ${f(first[1])}`;
  if (bounce) path += ` L${f(end[0])} ${f(end[1])}`;
  if (after) path += ` L${after[0]} ${after[1]}`;

  const hit = c.result === 'W';
  const stumps = hit
    ? `<g class="stumps hit"><line x1="47" y1="14" x2="45.5" y2="4.5"/><line x1="50" y1="14" x2="51.5" y2="4.6"/><line x1="53" y1="14" x2="55" y2="5"/>
       <line class="bail" x1="43" y1="1.5" x2="46" y2="0.2"/><line class="bail" x1="54" y1="0.5" x2="57.5" y2="1.8"/>
       <path class="burst" d="M${50 + lx} 9 l-6 -3 M${50 + lx} 9 l6 -4 M${50 + lx} 9 l-7 2 M${50 + lx} 9 l7 1.5"/></g>`
    : `<g class="stumps"><line x1="47" y1="14" x2="47" y2="4.5"/><line x1="50" y1="14" x2="50" y2="4.5"/><line x1="53" y1="14" x2="53" y2="4.5"/>
       <line class="bail" x1="46.5" y1="4.3" x2="50" y2="4.3"/><line class="bail" x1="50" y1="4.3" x2="53.5" y2="4.3"/></g>`;
  const ball = after || end;
  const edge = c.result === 'chance' ? `<path class="spark" d="M${end[0]} 9 l-2 -1.6 M${end[0]} 9 l0.4 -2.6 M${end[0]} 9 l-2.6 0.6"/>` : '';
  const gloves = c.result === 'dot' ? `<g class="gloves"><ellipse cx="${f(end[0] - 0.5)}" cy="1.5" rx="3" ry="2"/></g>` : '';
  return `<svg class="art art-delivery" viewBox="0 0 100 64" aria-hidden="true">
    <rect class="grass" x="0" y="0" width="100" height="64"/>
    <polygon class="strip" points="38,0 62,0 79,64 21,64"/>
    <line class="crease" x1="38" y1="14" x2="62" y2="14"/><line class="crease" x1="24" y1="54" x2="76" y2="54"/>
    ${gloves}${stumps}
    <path class="flight" d="${path}"/>
    ${bounce ? `<ellipse class="pitch-mark" cx="${f(bounce[0])}" cy="${f(bounce[1])}" rx="2.4" ry="0.9"/>` : ''}
    ${edge}
    <circle class="ball" cx="${f(ball[0])}" cy="${f(ball[1])}" r="2.2"/>
  </svg>`;
}

/**
 * The front of a two-faced delivery card: just where it pitches (length) and
 * its line, with no path or result.
 */
export function deliveryFrontArt(c) {
  const length = c.length || 'good';
  const lx = { off: -6, middle: 0, leg: 6 }[c.line] || 0;
  const y = { full: 21, good: 31, short: 44 }[length];
  const x = 50 + lx * (0.6 + y / 64); // the strip widens towards the bowler
  return `<svg class="art art-delivery art-front" viewBox="0 0 100 64" aria-hidden="true">
    <rect class="grass" x="0" y="0" width="100" height="64"/>
    <polygon class="strip" points="38,0 62,0 79,64 21,64"/>
    <rect class="zone" x="${f(50 - (12 + (y / 64) * 17))}" y="${y - 5}" width="${f(2 * (12 + (y / 64) * 17))}" height="10" rx="2"/>
    <line class="crease" x1="38" y1="14" x2="62" y2="14"/><line class="crease" x1="24" y1="54" x2="76" y2="54"/>
    <g class="stumps"><line x1="47" y1="14" x2="47" y2="4.5"/><line x1="50" y1="14" x2="50" y2="4.5"/><line x1="53" y1="14" x2="53" y2="4.5"/></g>
    <path class="flight" d="M55 60 L${f(x)} ${y}"/>
    <circle class="target" cx="${f(x)}" cy="${y}" r="3.4"/>
  </svg>`;
}

// ------------------------------------------------------------------ shots ----
// Poses: head, neck, hip, two legs (knee, foot), hands, bat toe, and where the
// ball goes when the shot wins (a list of points for a dotted path).

const POSES = {
  defence: { head: [53, 15], neck: [51, 21], hip: [46, 39], legs: [[[56, 50], [62, 62]], [[40, 51], [36, 62]]], hands: [59, 33], toe: [61, 57], ball: [[62, 55], [70, 60], [80, 61]] },
  leave: { head: [48, 15], neck: [48, 21], hip: [48, 39], legs: [[[54, 50], [57, 62]], [[42, 50], [39, 62]]], hands: [43, 10], toe: [30, 2], ball: [] },
  drive: { head: [57, 16], neck: [54, 22], hip: [46, 39], legs: [[[60, 49], [69, 62]], [[38, 51], [31, 62]]], hands: [41, 13], toe: [25, 22], ball: [[70, 55], [84, 48], [98, 42]] },
  pull: { head: [50, 14], neck: [50, 20], hip: [50, 39], legs: [[[45, 50], [42, 62]], [[57, 50], [61, 62]]], hands: [64, 24], toe: [86, 19], ball: [[86, 20], [60, 10], [6, 4]] },
  cut: { head: [55, 19], neck: [52, 25], hip: [47, 41], legs: [[[56, 52], [60, 62]], [[40, 52], [37, 62]]], hands: [64, 32], toe: [85, 41], ball: [[85, 42], [92, 44], [99, 46]] },
  sweep: { head: [45, 27], neck: [44, 33], hip: [40, 46], legs: [[[52, 53], [55, 62]], [[34, 57], [26, 62]]], hands: [56, 44], toe: [77, 57], ball: [[60, 56], [30, 50], [3, 46]] },
  glance: { head: [52, 15], neck: [50, 21], hip: [47, 39], legs: [[[55, 50], [60, 62]], [[40, 51], [37, 62]]], hands: [55, 36], toe: [44, 58], ball: [[44, 59], [24, 61], [3, 62]] },
  loft: { head: [52, 14], neck: [50, 20], hip: [46, 39], legs: [[[56, 50], [63, 62]], [[38, 51], [33, 62]]], hands: [60, 8], toe: [70, -6], ball: [[66, 10], [82, 0], [98, 6]] },
};

const SHOT_POSE = {
  Leave: 'leave',
  'Forward Defence': 'defence',
  'Back-Foot Defence': 'defence',
  Block: 'defence',
  'Soft Hands': 'defence',
  Push: 'defence',
  Tuck: 'glance',
  Dab: 'glance',
  Nudge: 'glance',
  Glance: 'glance',
  Flick: 'glance',
  Clip: 'glance',
  Work: 'glance',
  Steer: 'cut',
  'Late Cut': 'cut',
  Cut: 'cut',
  'Square Drive': 'cut',
  Punch: 'cut',
  'Upper Cut': 'cut',
  'On Drive': 'drive',
  'Cover Drive': 'drive',
  'Straight Drive': 'drive',
  'Inside-Out Drive': 'drive',
  Charge: 'drive',
  Pull: 'pull',
  Hook: 'pull',
  Paddle: 'sweep',
  Sweep: 'sweep',
  'Reverse Sweep': 'sweep',
  'Slog Sweep': 'sweep',
  Ramp: 'sweep',
  Loft: 'loft',
  Slog: 'loft',
  'Shoulder Arms': 'leave',
  'Dead Bat': 'defence',
  'Pad Away': 'defence',
  'Drop and Run': 'defence',
  'Back-Foot Drive': 'cut',
  Drive: 'drive',
  Heave: 'loft',
  Scoop: 'sweep',
  'Switch Hit': 'pull',
  'Upper Cut for Six': 'loft',
};

export function shotArt(c) {
  const p = POSES[SHOT_POSE[c.name] || 'defence'];
  const pt = (a) => `${a[0]} ${a[1]}`;
  const legs = p.legs.map(([knee, foot]) => `<polyline points="${pt(p.hip)} ${pt(knee)} ${pt(foot)}"/>`).join('');
  const shoulder = [(p.neck[0] * 2 + p.hip[0]) / 3, (p.neck[1] * 2 + p.hip[1]) / 3];
  const runs = typeof c.win === 'number' ? c.win : 0;
  const reach = runs >= 4 ? 1 : runs >= 2 ? 0.75 : 0.5;
  const ball = p.ball.length
    ? (() => {
        const pts = p.ball.map((q, i) => (i === 0 ? q : [q[0] * reach + p.ball[0][0] * (1 - reach), q[1] * reach + p.ball[0][1] * (1 - reach)]));
        const last = pts[pts.length - 1];
        return `<polyline class="flight" points="${pts.map((q) => `${f(q[0])} ${f(q[1])}`).join(' ')}"/><circle class="ball" cx="${f(last[0])}" cy="${f(last[1])}" r="2.2"/>`;
      })()
    : '';
  return `<svg class="art art-shot" viewBox="0 0 100 64" aria-hidden="true">
    <rect class="sky" x="0" y="0" width="100" height="64"/>
    <rect class="turf" x="0" y="58" width="100" height="6"/>
    <g class="batter">
      <g class="limbs legs">${legs}</g>
      <line class="torso" x1="${p.neck[0]}" y1="${p.neck[1]}" x2="${p.hip[0]}" y2="${p.hip[1]}"/>
      <line class="limbs arms" x1="${f(shoulder[0])}" y1="${f(shoulder[1])}" x2="${p.hands[0]}" y2="${p.hands[1]}"/>
      <line class="bat" x1="${p.hands[0]}" y1="${p.hands[1]}" x2="${p.toe[0]}" y2="${p.toe[1]}"/>
      <circle class="head" cx="${p.head[0]}" cy="${p.head[1]}" r="5.2"/>
      <path class="helmet-peak" d="M${p.head[0] - 1} ${p.head[1] - 1} h8"/>
    </g>
  </svg>`;
}

// --------------------------------------------------------------- fielding ----

export function fieldingArt(c) {
  const hands = (dy = 0, open = 0) => `<g class="hands">
      <path d="M${36 - open} ${34 + dy} q4 14 14 14 q-2 -10 -6 -16 z"/>
      <path d="M${64 + open} ${34 + dy} q-4 14 -14 14 q2 -10 6 -16 z"/>
    </g>`;
  let body;
  if (c.result === 'caught') {
    body = `${hands()}<circle class="ball" cx="50" cy="40" r="5"/>
      <path class="flight" d="M88 4 Q70 6 55 36"/>`;
  } else if (c.result === 'dropped') {
    body = `${hands(0, 4)}<circle class="ball" cx="52" cy="57" r="5"/>
      <path class="flight" d="M86 4 Q66 8 50 30 Q51 44 52 52"/>
      <path class="spark" d="M44 46 l-4 -2 M60 46 l4 -2 M45 52 l-5 1"/>`;
  } else {
    body = `<path class="flight" d="M6 8 Q40 -4 62 52 Q70 38 84 54"/>
      <ellipse class="pitch-mark" cx="62" cy="54" rx="4" ry="1.4"/>
      <circle class="ball" cx="84" cy="54" r="4"/>`;
  }
  return `<svg class="art art-fielding" viewBox="0 0 100 64" aria-hidden="true">
    <rect class="sky" x="0" y="0" width="100" height="64"/>
    <rect class="turf" x="0" y="56" width="100" height="8"/>
    ${body}
  </svg>`;
}

// ------------------------------------------------------------------ faces ----

function hash(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

const SKIN = ['#f5d0b5', '#e8b48f', '#d19a6e', '#a86f48', '#7d4e2d', '#5a3720'];
const HAIR = ['#2b1d14', '#5b3a21', '#a0643a', '#d9b46a', '#1c1c1c', '#8a8a8a'];
const KIT = { batter: '#1f4a87', allrounder: '#7a2e8c', bowler: '#a83228' };

/**
 * A cartoon portrait for a trading card. `role` is 'batter', 'allrounder' or
 * 'bowler' (sets headgear and shirt colour); the same id always gives the same face.
 */
export function faceArt(id, role = 'batter') {
  const h = hash(String(id));
  const pick = (arr, shift) => arr[(h >>> shift) % arr.length];
  const skin = pick(SKIN, 0);
  const hair = pick(HAIR, 3);
  const eyes = (h >>> 6) % 4; // 0 dots, 1 ovals, 2 sleepy, 3 sunglasses
  const mouth = (h >>> 9) % 4; // smile, grin, flat, smirk
  const facial = (h >>> 12) % 5; // none, none, moustache, beard, stubble
  const brows = (h >>> 15) % 3;
  const kit = KIT[role] || KIT.batter;
  const eyeSvg = [
    `<circle cx="40" cy="52" r="3"/><circle cx="60" cy="52" r="3"/>`,
    `<ellipse cx="40" cy="52" rx="3" ry="4.2"/><ellipse cx="60" cy="52" rx="3" ry="4.2"/><circle class="shine" cx="41" cy="50.5" r="1"/><circle class="shine" cx="61" cy="50.5" r="1"/>`,
    `<path d="M36 53 q4 -3 8 0 M56 53 q4 -3 8 0" class="line"/>`,
    `<rect class="shades" x="31" y="47" width="16" height="9" rx="3"/><rect class="shades" x="53" y="47" width="16" height="9" rx="3"/><path class="line" d="M47 50 h6"/>`,
  ][eyes];
  const mouthSvg = [
    `<path class="line" d="M41 68 q9 8 18 0"/>`,
    `<path class="teeth" d="M40 66 q10 12 20 0 z"/>`,
    `<path class="line" d="M42 69 h16"/>`,
    `<path class="line" d="M42 70 q10 2 16 -4"/>`,
  ][mouth];
  const facialSvg = ['', '', `<path class="hairfill" d="M38 63 q12 -6 24 0 q-4 4 -12 2 q-8 2 -12 -2 z"/>`, `<path class="hairfill" d="M30 58 q2 26 20 26 q18 0 20 -26 q-4 14 -20 14 q-16 0 -20 -14 z"/>`, `<path class="stubble" d="M32 62 q18 26 36 0"/>`][facial];
  const browSvg = brows === 0 ? '' : `<path class="line ${brows === 2 ? 'thick' : ''}" d="M35 45 q5 -3 10 0 M55 45 q5 -3 10 0"/>`;

  let head;
  if (role === 'batter') {
    // Helmet with a peak and a grille.
    head = `<path class="helmet" d="M24 50 q0 -32 26 -32 q26 0 26 32 z"/><path class="helmet" d="M22 48 h56 l-2 5 h-52 z"/>
      <path class="grille" d="M27 58 q23 10 46 0 M28 64 q22 9 44 0 M50 54 v18"/>`;
  } else if (role === 'bowler') {
    head = `<path class="hairfill" d="M27 52 q-2 -16 6 -22 M73 52 q2 -16 -6 -22"/><path class="cap" d="M26 42 q0 -24 24 -24 q24 0 24 24 z"/><path class="cap brim" d="M44 40 h34 q6 0 8 3 q-20 3 -42 0 z"/>`;
  } else {
    head = `<path class="cap" d="M28 42 q0 -24 22 -24 q22 0 22 24 z"/><ellipse class="cap" cx="50" cy="43" rx="36" ry="6"/>`;
  }
  return `<svg class="art art-face" viewBox="0 0 100 100" aria-hidden="true" style="--skin:${skin};--hair:${hair};--kit:${kit}">
    <rect class="bg" x="0" y="0" width="100" height="100"/>
    <path class="shirt" d="M14 100 q4 -18 22 -22 h28 q18 4 22 22 z"/>
    <path class="collar" d="M38 78 l12 10 l12 -10"/>
    <rect class="skin" x="42" y="70" width="16" height="10"/>
    <ellipse class="skin" cx="25" cy="56" rx="4" ry="6"/><ellipse class="skin" cx="75" cy="56" rx="4" ry="6"/>
    <ellipse class="skin" cx="50" cy="56" rx="24" ry="27"/>
    <g class="features">${browSvg}${eyeSvg}<path class="line" d="M50 56 q-3 6 1 7"/>${mouthSvg}${facialSvg}</g>
    ${head}
  </svg>`;
}

// ------------------------------------------------- shot card: zones + batter ----
// The bowler's view of a right-handed batter with the 3x3 grid of where the
// ball passes them: rows short (head), good (waist), full (feet); columns
// off (left), middle, leg (right). The stumps stand in the bottom-right four
// squares. The batter's bat is drawn over the card's target zones.

const GRID = { w: 90, h: 96, col: 30, row: 32 };
const COL = { off: 0, middle: 1, leg: 2 };
const ROW = { short: 0, good: 1, full: 2 };

function zoneCells(zones = []) {
  return zones.map((z) => {
    const [length, line] = z.split('-');
    return { c: COL[line], r: ROW[length] };
  });
}

const add = (a, b) => [a[0] + b[0], a[1] + b[1]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
const mul = (a, k) => [a[0] * k, a[1] * k];
const len = (a) => Math.hypot(a[0], a[1]);
const unit = (a) => (len(a) ? mul(a, 1 / len(a)) : [0, 1]);
const pt = (p) => `${f(p[0])} ${f(p[1])}`;

/**
 * Where the blade goes: centred on the zone, lying along it (tall zones
 * upright, wide zones flat). Returns { mid, dir } with dir pointing from the
 * handle to the toe.
 */
function bladeFor(cells, name) {
  const cx = cells.reduce((a, x) => a + x.c, 0) / cells.length;
  const cy = cells.reduce((a, x) => a + x.r, 0) / cells.length;
  const mid = [(cx + 0.5) * GRID.col, (cy + 0.5) * GRID.row];
  const spanC = Math.max(...cells.map((x) => x.c)) - Math.min(...cells.map((x) => x.c));
  const spanR = Math.max(...cells.map((x) => x.r)) - Math.min(...cells.map((x) => x.r));
  let dir;
  if (spanR > spanC) dir = [0.25, 1]; // upright: glances, leg-side work
  else if (spanC > spanR) dir = [1, 0.3]; // flat across: drives along the ground, punches
  else if (cells.length > 1) dir = [0.55, 1]; // a block of cells: a defensive face
  else {
    // one cell: by height - pull/hook flat, cut slashing down, drives and slogs swinging up
    dir = cells[0].r === 0 ? [1, -0.15] : cells[0].r === 2 ? [0.8, 0.6] : [1, 0.35];
  }
  if (/Sweep|Paddle|Scoop|Ramp/.test(name || '')) dir = [1, 0.1];
  return { mid, dir: unit(dir) };
}

export function shotZoneArt(c) {
  const cells = zoneCells(c.zones);
  const edges = zoneCells(c.edges || []);
  const leave = /Leave|Shoulder Arms/.test(c.name);
  const kneel = /Sweep|Paddle|Scoop/.test(c.name);

  // Body: a right-hander, standing across the middle and leg columns in front
  // of the stumps.
  const feet = kneel ? [[42, 94], [72, 95]] : [[46, 95], [70, 95]];
  let hip = kneel ? [57, 72] : [58, 58];
  let neck = kneel ? [58, 42] : [59, 27];

  // The bat: over the zone (or held up out of the way for a leave).
  let mid;
  let dir;
  if (leave || !cells.length) {
    mid = [76, 4];
    dir = unit([0.2, -1]);
  } else ({ mid, dir } = bladeFor(cells, c.name));
  const half = 15;
  let handle = sub(mid, mul(dir, half));
  let toe = add(mid, mul(dir, half));
  // The handle is the end nearer the batter's shoulders.
  if (len(sub(toe, neck)) < len(sub(handle, neck))) [handle, toe] = [toe, handle];
  const grip = sub(handle, mul(unit(sub(toe, handle)), 7));

  // Lean the upper body towards the hands if they're out of reach.
  const reach = 30;
  if (!kneel && grip[1] > 70) {
    // A low ball: bend the knees and step out rather than fold in half.
    hip = add(hip, [2, 10]);
    neck = add(neck, [3, 10]);
    feet[0] = [38, 95];
  }
  const far = len(sub(grip, neck)) - reach;
  if (far > 0) {
    const lean = mul(unit(sub(grip, neck)), far * 0.85);
    neck = add(neck, lean);
    hip = add(hip, mul(lean, 0.35));
  }
  // Keep the shoulders well above the hips.
  if (neck[1] > hip[1] - 24) neck = [neck[0], hip[1] - 24];
  const head = add(neck, [0.5, -8]);
  const shoulderL = add(neck, [-6, 3]);
  const shoulderR = add(neck, [6, 3]);
  const kneeL = kneel ? [feet[0][0] + 2, feet[0][1] - 16] : [(hip[0] + feet[0][0]) / 2 - 3, (hip[1] + feet[0][1]) / 2];
  const kneeR = kneel ? [feet[1][0] - 2, feet[1][1] - 1] : [(hip[0] + feet[1][0]) / 2 + 3, (hip[1] + feet[1][1]) / 2];

  // Green: the shot's hit zone (compare scores). Yellow: an edge (a chance).
  // Red: the stumps (good/full, middle/leg) - a stumps card. White: a dot.
  const grid = [];
  for (let r = 0; r < 3; r++) {
    for (let col = 0; col < 3; col++) {
      const on = cells.some((x) => x.c === col && x.r === r);
      const edge = edges.some((x) => x.c === col && x.r === r);
      const kind = on ? 'hit' : edge ? 'edge' : r >= 1 && col >= 1 ? 'stumps' : 'dot';
      grid.push(`<rect class="zcell ${kind}" x="${col * GRID.col}" y="${r * GRID.row}" width="${GRID.col}" height="${GRID.row}"/>`);
    }
  }
  const lines = [1, 2].map((i) => `<line class="zline" x1="${i * GRID.col}" y1="0" x2="${i * GRID.col}" y2="${GRID.h}"/>`).join('') +
    [1, 2].map((i) => `<line class="zline" x1="0" y1="${i * GRID.row}" x2="${GRID.w}" y2="${i * GRID.row}"/>`).join('');

  // Stumps: in the bottom-right four squares, about half their width.
  const stumpTop = 44;
  const stumps = [47, 58.5, 70]
    .map((x) => `<rect class="stump" x="${x}" y="${stumpTop}" width="4" height="${GRID.h - stumpTop}" rx="1"/>`)
    .join('');
  const bails = `<rect class="bail" x="46.5" y="${stumpTop - 2}" width="13" height="2" rx="1"/><rect class="bail" x="61" y="${stumpTop - 2}" width="13" height="2" rx="1"/>`;

  const limb = (a, b, w, cls = '') => `<line class="ink ${cls}" x1="${f(a[0])}" y1="${f(a[1])}" x2="${f(b[0])}" y2="${f(b[1])}" stroke-width="${w}"/>`;
  const leg = (h, k, ft) => limb(h, k, 9) + limb(k, ft, 11) + `<ellipse class="fill" cx="${f(ft[0])}" cy="${f(ft[1])}" rx="6" ry="2.6"/>`;
  const torso = `<polygon class="fill" points="${pt(add(shoulderL, [-2, 0]))} ${pt(add(shoulderR, [2, 0]))} ${pt(add(hip, [7, 0]))} ${pt(add(hip, [-7, 0]))}"/>`;
  const helmet = `<circle class="fill" cx="${f(head[0])}" cy="${f(head[1])}" r="7.2"/><path class="ink" stroke-width="2.2" d="M${f(head[0] - 8)} ${f(head[1] + 0.5)} h16"/>`;
  return `<svg class="art art-shot-zones" viewBox="-2 -2 94 100" role="img" aria-label="${esc(c.name)}: target ${esc((c.zones || []).join(', '))}">
    <rect class="zbg" x="0" y="0" width="${GRID.w}" height="${GRID.h}"/>
    ${grid.join('')}
    ${stumps}${bails}
    <g class="batter-shape">
      ${leg(hip, kneeR, feet[1])}
      ${leg(hip, kneeL, feet[0])}
      ${torso}
      ${limb(shoulderR, grip, 5.5)}
      ${limb(shoulderL, grip, 5.5)}
      ${limb(grip, handle, 3)}
      ${limb(handle, toe, 9)}
      ${limb(handle, toe, 6.2, 'blade')}
      <circle class="fill" cx="${f(grip[0])}" cy="${f(grip[1])}" r="3.6"/>
      ${helmet}
    </g>
    ${lines}
  </svg>`;
}

function esc(s) {
  return String(s).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]);
}
