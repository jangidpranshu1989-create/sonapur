// Builds www/ for the native APK: copies the game, vendors three.js locally (offline-capable)
// and rewrites the import map so the APK never depends on a CDN.
import { cpSync, rmSync, mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
const out = 'www';
rmSync(out, { recursive: true, force: true }); mkdirSync(out);
for (const f of ['index.html', 'style.css', 'manifest.webmanifest']) cpSync(f, `${out}/${f}`);
cpSync('js', `${out}/js`, { recursive: true });
cpSync('assets', `${out}/assets`, { recursive: true });
const T = 'node_modules/three';
if (!existsSync(T)) throw new Error('run npm install first');
cpSync(`${T}/build`, `${out}/vendor/three/build`, { recursive: true });
cpSync(`${T}/examples/jsm`, `${out}/vendor/three/examples/jsm`, { recursive: true });
let html = readFileSync(`${out}/index.html`, 'utf8');
html = html.replace('https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js', './vendor/three/build/three.module.js')
  .replace('https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/', './vendor/three/examples/jsm/');
html = html.replace('<html', '<html data-native="1"');
writeFileSync(`${out}/index.html`, html);
console.log('www/ ready');
