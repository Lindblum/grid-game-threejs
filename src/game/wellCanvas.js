// A well (Options → About, and round Controls' drawing) on the XR panel's canvas (as earth-threejs's): a
// dark framed box; About's rows [name, value] with names dimmed on the left and values wrapped beside them.

const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
/** From a well's edge to what's in it. */
export const PAD = 18;
const ROW = 42;
const NAME_GAP = 28;
const NAME_FONT = `600 28px ${FONT}`;
const BAR = 280; // a row's bar, at its right: the sliders' track's length...
const BAR_H = 10;
const BAR_GAP = 24; // ...and from the value to it
const VALUE_FONT = `400 28px ${FONT}`;

let measureCtx;
function textWidth(text, font) {
  measureCtx ??= document.createElement('canvas').getContext('2d');
  measureCtx.font = font;
  return measureCtx.measureText(text).width;
}

/** `text` in lines no wider than `maxWidth` (a longer word, an address, is broken where it must be). */
function wrap(text, maxWidth) {
  const out = [];
  let current = '';
  for (const word of text.split(' ')) {
    const next = current ? `${current} ${word}` : word;
    if (current && textWidth(next, VALUE_FONT) > maxWidth) {
      out.push(current);
      current = word;
    } else current = next;
    while (current.length > 1 && textWidth(current, VALUE_FONT) > maxWidth) {
      let n = current.length - 1;
      while (n > 1 && textWidth(current.slice(0, n), VALUE_FONT) > maxWidth) n--;
      out.push(current.slice(0, n));
      current = current.slice(n);
    }
  }
  return [...out, current];
}

/** `rows` ([name, value, { meter, warn }?]) laid out in a well `w` wide: { valueX (from its left), rows: [{ name, lines, meter, warn }], h }. */
export function layoutWell(rows, w) {
  const nameW = Math.min(w * 0.45, Math.max(0, ...rows.map(([name]) => textWidth(name, NAME_FONT))));
  const valueX = PAD + nameW + NAME_GAP;
  const laid = rows.map(([name, value, { meter, warn } = {}]) => ({ name, meter, warn, lines: wrap(String(value), w - PAD - valueX - (meter != null ? BAR + BAR_GAP : 0)) }));
  return { valueX, rows: laid, h: 2 * PAD + laid.reduce((n, row) => n + row.lines.length, 0) * ROW };
}

/** A well's dark box, on rect `r`. */
export function drawWellFrame(ctx, r) {
  ctx.beginPath();
  ctx.roundRect(r.x, r.y, r.w, r.h, 18);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.lineWidth = 2;
  ctx.stroke();
}

/** Draws `well` (layoutWell's) in rect `r`; `shown(name)`: a row's bar as eased so far (undefined: as it is). */
export function drawWell(ctx, r, well, shown = () => undefined) {
  drawWellFrame(ctx, r);
  ctx.save();
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  let y = r.y + PAD + ROW / 2;
  for (const { name, lines, meter, warn } of well.rows) {
    if (meter != null) {
      const x = r.x + r.w - PAD - BAR;
      const track = (w, fill) => {
        ctx.beginPath();
        ctx.roundRect(x, y - BAR_H / 2, w, BAR_H, BAR_H / 2);
        ctx.fillStyle = fill;
        ctx.fill();
      };
      track(BAR, 'rgba(255, 255, 255, 0.25)');
      const full = Math.min(1, shown(name) ?? meter) * BAR;
      if (full > 1) track(full, warn ? '#ff5a5a' : '#5aa0ff');
    }
    ctx.font = NAME_FONT;
    ctx.fillStyle = 'rgba(232, 236, 246, 0.6)';
    ctx.fillText(name, r.x + PAD, y);
    ctx.font = VALUE_FONT;
    ctx.fillStyle = warn ? '#ff8a8a' : '#e8ecf6';
    for (const line of lines) {
      ctx.fillText(line, r.x + well.valueX, y);
      y += ROW;
    }
  }
  ctx.restore();
}
