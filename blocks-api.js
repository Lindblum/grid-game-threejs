import fs from 'node:fs';

/**
 * Connect-style middleware for the dev server only (tools/shaders.html → Shader → Apply): writes a
 * block type's look into the block table, src/data/blocks.json.
 *   GET  /api/blocks         -> { ok: true } (the page enables Apply when this answers)
 *   POST /api/blocks/apply   { key, color, color2?, shader? }: that type's `color`, `color2` (only
 *                            where it has one) and `shader` (geometry.js SHADER_TUNING fields; the
 *                            page sends only those that aren't as written in the GLSL: none, and
 *                            `shader` is dropped)
 * The file is written back in its usual layout (a block type per line; a critter a property per
 * line). Vite sees it change and reloads the game and the page.
 */
export function createBlocksMiddleware(file) {
  return (req, res, next) => {
    if (!req.url.startsWith('/api/blocks')) return next();
    const send = (code, body) => {
      res.statusCode = code;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify(body));
    };
    const action = req.url.replace(/^\/api\/blocks\/?/, '').split('?')[0];
    if (!action) return req.method === 'GET' ? send(200, { ok: true }) : send(405, { error: 'Method not allowed' });
    if (req.method !== 'POST' || action !== 'apply') return send(404, { error: 'Not found' });
    let body = '';
    req.on('data', (c) => (body += c));
    req.on('end', () => {
      try {
        const { key, color, color2, shader } = JSON.parse(body);
        const hex = /^#[0-9a-f]{6}$/i;
        if (!hex.test(color) || (color2 != null && !hex.test(color2))) return send(400, { error: 'colours must be #rrggbb' });
        const data = JSON.parse(fs.readFileSync(file, 'utf8'));
        const t = data.blockTypes.find((b) => b.key === key);
        if (!t) return send(400, { error: `no block type ${key}` });
        t.color = color;
        if (t.color2 && color2) t.color2 = color2;
        const fields = Object.entries(shader ?? {}).filter(([, v]) => typeof v === 'number' && Number.isFinite(v));
        if (fields.length) t.shader = Object.fromEntries(fields);
        else delete t.shader;
        fs.writeFileSync(file, formatBlocks(data), 'utf8');
        send(200, { ok: true, key });
      } catch (e) {
        send(500, { error: String(e) });
      }
    });
  };
}

/** blocks.json in its usual layout: a block type per line, a critter (and its long lists) a property per line. */
export function formatBlocks(data) {
  const type = (t) => (t.creature
    ? `{\n${Object.entries(t).map(([k, v]) => `      ${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(',\n')}\n    }`
    : JSON.stringify(t));
  const rest = Object.entries(data).filter(([k]) => k !== 'blockTypes' && k !== 'buffTypes');
  let text = '{\n';
  for (const [k, v] of rest) text += `  ${JSON.stringify(k)}: ${JSON.stringify(v)},\n`;
  text += `  "blockTypes": [\n${data.blockTypes.map((t) => `    ${type(t)}`).join(',\n')}\n  ]`;
  if (data.buffTypes) text += `,\n  "buffTypes": {\n${Object.entries(data.buffTypes).map(([k, b]) => `    ${JSON.stringify(k)}: ${JSON.stringify(b)}`).join(',\n')}\n  }`;
  text += '\n}\n';
  JSON.parse(text); // (never write a broken file)
  return text;
}
