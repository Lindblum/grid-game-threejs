import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import basicSsl from '@vitejs/plugin-basic-ssl';
import { fileURLToPath } from 'node:url';
import { mediapipeWasm } from './src/eye/mediapipeWasm.js';
import { createSavesMiddleware } from './saves-api.js';
import { createSoundsMiddleware } from './sounds-api.js';
import { createBlocksMiddleware } from './blocks-api.js';
import { createPulsesMiddleware } from './pulses-api.js';

const SAVES_DIR = fileURLToPath(new URL('./saves', import.meta.url));
const SOUNDS_FILE = fileURLToPath(new URL('./src/data/sounds.json', import.meta.url));
const BLOCKS_FILE = fileURLToPath(new URL('./src/data/blocks.json', import.meta.url));
const PULSES_FILE = fileURLToPath(new URL('./src/game/painPulses.js', import.meta.url));
const ROOT = fileURLToPath(new URL('.', import.meta.url));
// GitHub Pages serves the site from /<repo>/: the build (and `vite preview`, which serves it) uses
// that path; the dev server runs at the root
const PAGES_BASE = '/grid-game-threejs/';

/** Serves /api/saves (see saves-api.js) from both `vite` and `vite preview`. */
function savesApi() {
  const handler = createSavesMiddleware(SAVES_DIR);
  return {
    name: 'grid-game-saves-api',
    configureServer(server) {
      server.middlewares.use(handler);
    },
    configurePreviewServer(server) {
      server.middlewares.use(handler);
    },
  };
}

/** Serves /api/sounds (sounds-api.js: tools/effects.html's Apply / Delete) and /api/blocks (blocks-api.js: tools/shaders.html's Apply), from the dev server only: they edit the project's own files. */
function soundsApi() {
  return {
    name: 'grid-game-sounds-api',
    configureServer(server) {
      server.middlewares.use(createSoundsMiddleware(SOUNDS_FILE));
      server.middlewares.use(createBlocksMiddleware(BLOCKS_FILE));
      server.middlewares.use(createPulsesMiddleware(PULSES_FILE)); // (tools/effects.html → Pulse shape → Save: pulses-api.js) // (tools/shaders.html → Shader → Apply: blocks-api.js)
    },
  };
}

// Files the dev server must never serve (it serves the project folder): Vite's own defaults (.env files with the secrets, certificates, git) plus the dev-server code.
const SERVER_ONLY = ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', 'vite.config.*', 'saves-api.js', 'sounds-api.js', 'blocks-api.js', 'pulses-api.js'];

// Options → About's Version (src/about.js): package.json's, the commit and the day it was built; in
// development no commit (the page is whatever the files are now).
function buildInfo(command) {
  const { version } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'));
  let commit = null;
  if (command === 'build') {
    try {
      commit = execSync('git rev-parse --short=7 HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
    } catch {
      commit = 'no commit'; // (built outside git)
    }
  }
  return { version, commit, date: new Date().toISOString().slice(0, 10) };
}

export default defineConfig(({ command, mode, isPreview }) => {
  const env = loadEnv(mode, ROOT, '');
  const BASE = command === 'build' || isPreview ? PAGES_BASE : '/';
  return {
    define: { __BUILD__: JSON.stringify(buildInfo(command)) },
    plugins: [react(), mediapipeWasm, savesApi(), soundsApi(), ...(mode === 'xr' ? [basicSsl()] : [])],
    base: BASE,
    // (tools/: pages for working on the game, served by the dev server only; not built, not in git)
    server: {
      host: mode === 'xr' ? true : 'localhost', port: 5172, allowedHosts: env.NGROK_HOST ? [env.NGROK_HOST] : [],
      fs: { deny: SERVER_ONLY },
    },
    preview: {
      host: mode === 'xr' ? true : 'localhost', port: 5272, allowedHosts: env.NGROK_HOST ? [env.NGROK_HOST] : [],
    },
  };
});
