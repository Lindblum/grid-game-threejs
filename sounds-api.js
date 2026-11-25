import fs from 'node:fs';

/**
 * Connect-style middleware for the dev server only (tools/effects.html): edits the sound effects
 * table, src/data/sounds.json, so a candidate sound can be tried in the game or dropped.
 *   GET  /api/sounds         -> { ok: true } (the page shows Apply / Delete when this answers)
 *   POST /api/sounds/apply   { name, index }: candidates[name][index] becomes sounds[name]; the
 *                            sound it replaces (if any) becomes a candidate ("Previous"), so
 *                            nothing is lost
 *   POST /api/sounds/delete  { name, index }: candidates[name][index] is removed
 * The file is written back in its usual layout (one sound per line, a generated sound's tones
 * one per line). Vite sees it change and reloads the game and the page.
 */
export function createSoundsMiddleware(file) {
  return (req, res, next) => {
    if (!req.url.startsWith('/api/sounds')) return next();
    const send = (code, body) => {
      res.statusCode = code;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify(body));
    };
    const action = req.url.replace(/^\/api\/sounds\/?/, '').split('?')[0];
    if (!action) return req.method === 'GET' ? send(200, { ok: true }) : send(405, { error: 'Method not allowed' });
    if (req.method !== 'POST' || !['apply', 'delete'].includes(action)) return send(404, { error: 'Not found' });
    let body = '';
    req.on('data', (c) => (body += c));
    req.on('end', () => {
      try {
        const { name, index } = JSON.parse(body);
        const data = JSON.parse(fs.readFileSync(file, 'utf8'));
        const list = data.candidates?.[name];
        const cand = list?.[index];
        if (!cand) return send(400, { error: `no candidate ${name}[${index}]` });
        list.splice(index, 1);
        if (action === 'apply') {
          const old = data.sounds[name];
          const { label, note, ...sound } = cand;
          data.sounds[name] = { note: label === 'Previous' ? note : note ? `${label}: ${note}` : label, ...sound }; // (a sound put back: its own note as it was)
          if (old) {
            const { note: oldNote, ...rest } = old;
            list.push({ label: 'Previous', note: oldNote ?? '', ...rest });
          }
        }
        if (!list.length) delete data.candidates[name];
        fs.writeFileSync(file, formatSounds(data), 'utf8');
        send(200, { ok: true, action, name });
      } catch (e) {
        send(500, { error: String(e) });
      }
    });
  };
}

/** sounds.json in its usual layout: a sound (or a candidate) per line, a generated one's tones a line each. */
export function formatSounds(data) {
  const entry = (o, indent) => {
    if (!o.tones) return JSON.stringify(o);
    const { tones, ...rest } = o;
    const head = JSON.stringify(rest).slice(0, -1);
    return `${head}${head.length > 1 ? ',' : ''}"tones":[\n${tones.map((t) => `${indent}  ${JSON.stringify(t)}`).join(',\n')}\n${indent}]}`;
  };
  const sounds = Object.entries(data.sounds).map(([k, v]) => `    ${JSON.stringify(k)}: ${entry(v, '    ')}`);
  const cands = Object.entries(data.candidates ?? {}).map(([k, list]) => `    ${JSON.stringify(k)}: [\n${list.map((c) => `      ${entry(c, '      ')}`).join(',\n')}\n    ]`);
  let text = `{\n  "sounds": {\n${sounds.join(',\n')}\n  }`;
  if (cands.length) text += `,\n  "candidates": {\n${cands.join(',\n')}\n  }`;
  text += '\n}\n';
  JSON.parse(text); // (never write a broken file)
  return text;
}
