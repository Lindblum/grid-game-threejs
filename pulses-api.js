import fs from 'node:fs';

/**
 * Connect-style middleware for the dev server only (tools/effects.html → Pulse shape → Save):
 * writes a ripple shape into src/game/painPulses.js as the game's pulse style.
 *   GET  /api/pulses        -> { ok: true } (the page enables Save when this answers)
 *   POST /api/pulses/save   { params }: painPulses.js SAVED_PULSE (between its `<saved-pulse>`
 *                           markers) becomes those settings; PULSE_STYLE uses it
 * Vite sees the file change and reloads the game and the page.
 */
export function createPulsesMiddleware(file) {
  return (req, res, next) => {
    if (!req.url.startsWith('/api/pulses')) return next();
    const send = (code, body) => {
      res.statusCode = code;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify(body));
    };
    const action = req.url.replace(/^\/api\/pulses\/?/, '').split('?')[0];
    if (!action) return req.method === 'GET' ? send(200, { ok: true }) : send(405, { error: 'Method not allowed' });
    if (req.method !== 'POST' || action !== 'save') return send(404, { error: 'Not found' });
    let body = '';
    req.on('data', (c) => (body += c));
    req.on('end', () => {
      try {
        const { params } = JSON.parse(body);
        const clean = Object.fromEntries(Object.entries(params ?? {}).filter(([k, v]) => /^[a-zA-Z]+$/.test(k) && typeof v === 'number' && Number.isFinite(v)));
        const text = fs.readFileSync(file, 'utf8');
        const re = /(\/\/ <saved-pulse>\n)[\s\S]*?(\n\/\/ <\/saved-pulse>)/;
        if (!re.test(text)) return send(500, { error: 'painPulses.js has no <saved-pulse> markers' });
        const line = `export const SAVED_PULSE = ${JSON.stringify(clean).replace(/,"/g, ', "').replace(/":/g, '": ')};`;
        fs.writeFileSync(file, text.replace(re, (_, a, b) => a + line + b), 'utf8');
        send(200, { ok: true });
      } catch (e) {
        send(500, { error: String(e) });
      }
    });
  };
}
