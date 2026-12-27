// Debug → Graphs: how many blocks of each critter type, and of the ecology's plants and waste
// (Wood, Berry, Leaves, Glop, Slop, Plop), there are turn by turn: a live line graph, to watch
// the ecology's balance while tuning it (src/data). Recorded by the engine at the end of every
// turn (PopulationHistory.record); drawn on a canvas by drawPopGraph, in the browser's Debug
// panel (App.jsx) and the XR one (xrPanels.js) alike.
import { BLOCK, BLOCK_TYPES } from './blocks.js';
import { drawToolIcon } from './icons.js';
import { ui } from './theme.js';

/** The series graphed: every critter type, then these. */
const OTHER_KEYS = ['WOOD', 'BERRY', 'LEAVES', 'GLOP', 'SLOP', 'PLOP'];
/** How many turns the graph keeps (older ones scroll off). */
export const GRAPH_TURNS = 600;

/**
 * Debug → Graphs' zoom sliders (Engine.setGraphView; remembered in this browser): how many of the
 * latest turns are shown (across), and how far the counts are stretched (up: the axis tops out
 * at the highest count ÷ this; lines above it run off the top).
 */
export const GRAPH_VIEW = Object.freeze({
  turns: { label: 'Turns shown', min: 20, max: GRAPH_TURNS, step: 10, default: GRAPH_TURNS, icon: 'speed' },
  zoom: { label: 'Vertical zoom', min: 1, max: 20, step: 0.5, default: 1, icon: 'textSize' },
});
const GRAPH_VIEW_KEY = 'debugGraphView';
/** Debug → Graphs' zoom, as last set in this browser, else the defaults. */
export function loadGraphView() {
  let saved = {};
  try {
    saved = JSON.parse(localStorage.getItem(GRAPH_VIEW_KEY)) ?? {};
  } catch {}
  return Object.fromEntries(Object.entries(GRAPH_VIEW).map(([k, spec]) => [k, typeof saved[k] === 'number' ? saved[k] : spec.default]));
}
export function saveGraphView(view) {
  try {
    localStorage.setItem(GRAPH_VIEW_KEY, JSON.stringify(view));
  } catch {}
}

/**
 * Each series' line colour: near its block's colour, but set apart where blocks look alike
 * (the green Buzzy, Glowy, Slither and Leaves; the pink Crawly and Squirmy; Berry and Glop reds).
 */
const LINE_COLORS = {
  CRAWLY: '#e84ce8', BUZZY: '#2ccfc0', GLOWY: '#d8f060', SQUIRMY: '#ff9fbf', SLITHER: '#3fae4f',
  WOOD: '#f2cf8a', BERRY: '#ff3b30', LEAVES: '#8ed46a', GLOP: '#b48cff', SLOP: '#c9c25a', PLOP: '#c8743c',
};

/** The series: { id (block type), name, color (LINE_COLORS, else its block colour), critter }. */
export const GRAPH_SERIES = [
  ...BLOCK_TYPES.filter((t) => t.creature),
  ...OTHER_KEYS.map((k) => BLOCK_TYPES.find((t) => t.id === BLOCK[k])),
].map((t) => ({ id: t.id, name: t.name, color: LINE_COLORS[t.key] ?? t.color, critter: !!t.creature }));

export class PopulationHistory {
  constructor() {
    this.reset();
  }

  reset() {
    this.turns = []; // turn numbers
    this.counts = Object.fromEntries(GRAPH_SERIES.map((s) => [s.id, []]));
    this.version = 0; // bumped on every change (to redraw)
  }

  /** The end of turn `turn`: each series' block count now. A turn not after the last (a new or loaded world) starts over. */
  record(turn, world) {
    if (this.turns.length && turn <= this.turns[this.turns.length - 1]) this.reset();
    this.turns.push(turn);
    for (const s of GRAPH_SERIES) this.counts[s.id].push(world.ofType(s.id).size);
    if (this.turns.length > GRAPH_TURNS) {
      this.turns.shift();
      for (const s of GRAPH_SERIES) this.counts[s.id].shift();
    }
    this.version++;
  }

  /** Series id -> its latest count (0 before the first turn). */
  latest() {
    return Object.fromEntries(GRAPH_SERIES.map((s) => [s.id, this.counts[s.id].at(-1) ?? 0]));
  }
}

/** A "nice" axis step (1, 2 or 5 × a power of ten) for about `n` ticks up to `max`. */
function niceStep(max, n = 4) {
  const raw = Math.max(1, max / n);
  const p = 10 ** Math.floor(Math.log10(raw));
  return [1, 2, 5, 10].map((m) => m * p).find((s) => s >= raw);
}

/**
 * Draws `history` into a w × h px area of `ctx` at (x, y): a line per series (critters solid,
 * plants and waste dashed), each ending in its block's icon (as drawn in the game: `style`,
 * { materials, smooth }), a value axis (linear, or `log`: log scale, for the big counts beside
 * the small ones) and the turns along the bottom. `turns`: how many of the latest turns to show;
 * `zoom`: the counts stretched up that much (GRAPH_VIEW). `hidden`: series ids left out. `font`: px.
 */
export function drawPopGraph(ctx, history, { x = 0, y = 0, w, h, log = false, hidden = new Set(), font = 11, colors = {}, turns = GRAPH_TURNS, zoom = 1, style = {} } = {}) {
  // (its lines are the blocks' colours, made for a dark ground: in a light theme it has its own)
  if (ui.scheme === 'light') {
    ctx.save();
    ctx.fillStyle = '#1c2436';
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 8);
    ctx.fill();
    ctx.restore();
  }
  const C = { grid: 'rgba(255,255,255,0.08)', axis: 'rgba(255,255,255,0.45)', ...colors };
  const shown = GRAPH_SERIES.filter((s) => !hidden.has(s.id));
  const n = Math.min(history.turns.length, Math.max(2, Math.round(turns)));
  const from = history.turns.length - n; // (the latest n turns)
  const values = (id) => history.counts[id].slice(from);
  ctx.save();
  ctx.font = `${font}px ui-monospace, Consolas, monospace`;
  ctx.textBaseline = 'middle';
  const most = Math.max(1, ...shown.flatMap((s) => values(s.id))) / Math.max(1, zoom);
  const step = niceStep(most);
  const max = log ? Math.max(1, 10 ** Math.ceil(Math.log10(most + 1)) - 1) : Math.max(step, Math.ceil(most / step) * step); // (up to the tick above the highest line, zoomed)
  const top = log ? Math.log10(max + 1) : max;
  const icon = Math.round(font * 1.7);
  const padL = ctx.measureText(String(max)).width + 8, padB = font + 6, padT = font * 0.6, padR = icon + 6;
  const gx = x + padL, gy = y + padT, gw = Math.max(10, w - padL - padR), gh = Math.max(10, h - padT - padB);
  const yOf = (v) => gy + gh - ((log ? Math.log10(v + 1) : v) / (top || 1)) * gh;
  // value axis: grid lines and labels
  ctx.fillStyle = C.axis;
  ctx.textAlign = 'right';
  const ticks = log ? [0, 1, 10, 100, 1000, 10000, 100000].filter((v) => v <= max + 1) : Array.from({ length: Math.round(max / step) + 1 }, (_, i) => i * step);
  for (const v of ticks) {
    const ty = yOf(v);
    ctx.strokeStyle = C.grid;
    ctx.beginPath();
    ctx.moveTo(gx, ty);
    ctx.lineTo(gx + gw, ty);
    ctx.stroke();
    ctx.fillText(String(v), gx - 4, ty);
  }
  // turns along the bottom: the first and last shown
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  if (n) {
    ctx.fillText(`turn ${history.turns[from]}`, gx, gy + gh + 3);
    ctx.textAlign = 'right';
    ctx.fillText(String(history.turns.at(-1)), gx + gw, gy + gh + 3);
  } else ctx.fillText('waiting for the first turn…', gx, gy + gh / 2);
  // the lines, kept inside the graph (zoomed in, the big ones run off the top)
  const span = Math.max(1, n - 1);
  const xOf = (i) => gx + (i / span) * gw;
  ctx.save();
  ctx.beginPath();
  ctx.rect(gx, gy - 1, gw + 1, gh + 2);
  ctx.clip();
  ctx.lineWidth = Math.max(1.5, font / 7);
  ctx.lineJoin = 'round';
  for (const s of shown) {
    const v = values(s.id);
    if (!v.length) continue;
    ctx.strokeStyle = s.color;
    ctx.setLineDash(s.critter ? [] : [font * 0.5, font * 0.3]);
    ctx.beginPath();
    v.forEach((c, i) => (i ? ctx.lineTo(xOf(i), yOf(c)) : ctx.moveTo(xOf(i), yOf(c))));
    if (v.length === 1) ctx.lineTo(xOf(0) + 2, yOf(v[0]));
    ctx.stroke();
  }
  ctx.restore();
  // each line's block icon at its end (right of the graph), nudged apart where lines end close together
  if (n) {
    const ends = shown.map((s) => ({ s, y: Math.max(gy, Math.min(gy + gh, yOf(values(s.id).at(-1)))) })).sort((a, b) => a.y - b.y);
    // close ones pushed apart a little at a time, each pair evenly (so each stays as near its line as it can)
    const gap = Math.min(icon * 0.75, gh / Math.max(1, ends.length - 1));
    for (let pass = 0; pass < 60; pass++) {
      let moved = false;
      for (let i = 1; i < ends.length; i++) {
        const over = ends[i - 1].y + gap - ends[i].y;
        if (over <= 0.01) continue;
        ends[i - 1].y -= over / 2;
        ends[i].y += over / 2;
        moved = true;
      }
      for (const e of ends) e.y = Math.max(gy, Math.min(gy + gh, e.y));
      if (!moved) break;
    }
    for (const e of ends) drawToolIcon(ctx, { id: e.s.id, block: e.s.id }, gx + gw + 4 + icon / 2, e.y, icon, style);
  }
  ctx.restore();
}
