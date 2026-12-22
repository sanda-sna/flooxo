#!/usr/bin/env node
/* Assembla src/ in un unico file HTML autonomo.
 *   node build.js                 → dist/index.html  e  dist/Flussi di produzione.html (identici)
 *   node build.js --out <cartella> → scrive in un'altra cartella
 * Nessuna dipendenza: serve solo Node 18+. Vedi README.md. */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = __dirname, SRC = path.join(ROOT, 'src');
const argv = process.argv.slice(2);
const outDir = argv.includes('--out') ? path.resolve(argv[argv.indexOf('--out') + 1]) : path.join(ROOT, 'dist');

const read = (...p) => fs.readFileSync(path.join(SRC, ...p), 'utf8');
const chunk = s => s.replace(/\n$/, '');                       // ogni file finisce con un solo a-capo
const manifest = JSON.parse(read('manifest.json'));
const fail = msg => { console.error('ERRORE: ' + msg); process.exit(1); };

/* ---------- core: un unico ambito (IIFE) con i moduli in ordine; l'elenco degli export sta in exports.txt ---------- */
const exportsList = read('core', 'exports.txt').split('\n').map(s => s.trim()).filter(Boolean);
const dupExp = exportsList.filter((n, i) => exportsList.indexOf(n) !== i);
if (dupExp.length) fail('exports.txt: nomi ripetuti: ' + dupExp.join(', '));
const coreParts = manifest.core.map(f => chunk(read('core', f)));
const coreBody = coreParts.join('\n');
const core = [
  chunk(read('core', 'header.js')),
  'var PMCore = (function(){',
  "'use strict';",
  coreBody,
  'return {',
  exportsList.map(n => '  ' + n + ':' + n).join(',\n'),
  '};',
  '})();',
  "if(typeof window!=='undefined') window.PMCore = PMCore;"
].join('\n');

/* controlli sul core: ogni export esiste; segnala le funzioni di primo livello non esportate */
{
  const ctx = { Intl, Math, JSON, Date, console };
  vm.createContext(ctx);
  try { vm.runInContext(core + '\nthis.__API = PMCore;', ctx); } catch (e) { fail('il core non si carica: ' + e.message); }
  const missing = exportsList.filter(n => typeof ctx.__API[n] === 'undefined');
  if (missing.length) fail('exports.txt cita nomi che non esistono nel core: ' + missing.join(', '));
  const top = [...coreBody.matchAll(/^function (\w+)/gm)].map(m => m[1]).filter(n => !exportsList.includes(n));
  if (top.length) console.log('nota: funzioni del core non esportate (ok se interne): ' + top.join(', '));
}

/* ---------- app (interfaccia, salvataggio, avvio) ---------- */
const NO_ALIAS = ['nodeH'];                                    // nodeH ha un wrapper in app/bootstrap.js
const aliasNames = exportsList.filter(n => !NO_ALIAS.includes(n));
const bindings = 'var ' + aliasNames.map(n => n + ' = PMCore.' + n).join(', ') + ';';
let appBody = manifest.app.map(f => chunk(read('app', f))).join('\n');
if (!appBody.includes('/*@CORE_BINDINGS*/')) fail('app/bootstrap.js: manca il segnaposto /*@CORE_BINDINGS*/');
appBody = appBody.replace('/*@CORE_BINDINGS*/', () => bindings);
{ // un nome importato dal core non può essere dichiarato di nuovo nell'interfaccia
  const declared = [...appBody.replace(bindings, '').matchAll(/^(?:function|var|let|const) (\w+)/gm)].map(m => m[1]);
  const clash = aliasNames.filter(n => declared.includes(n));
  if (clash.length) fail("nomi dichiarati sia nel core sia nell'interfaccia: " + clash.join(', '));
}
const main = ['(function(){', "'use strict';", appBody, '})();'].join('\n');

/* ---------- pagina ---------- */
let html = read('template.html');
const put = (key, text) => { if (!html.includes('{{' + key + '}}')) fail('template.html: manca {{' + key + '}}'); html = html.replace('{{' + key + '}}', () => chunk(text)); };
/* solver HiGHS (MIT, vendor/highs): il codice JS e il modulo wasm compresso (gzip + base64) stanno nel file; il wasm si decomprime solo quando serve */
{
  const zlib = require('zlib'), vdir = path.join(ROOT, 'vendor', 'highs');
  const hjs = fs.readFileSync(path.join(vdir, 'highs.js'), 'utf8').replace(/<\/script/gi, '<\\/script');
  const wasm = zlib.gzipSync(fs.readFileSync(path.join(vdir, 'highs.wasm')), { level: 9 }).toString('base64');
  const lic = fs.readFileSync(path.join(vdir, 'LICENSE'), 'utf8').split('\n')[0];
  html = html.replace('{{HIGHS}}', () => '<script id="pm-highs" data-own>\n/* HiGHS (' + lic.replace(/\*\//g, '') + ') · https://github.com/lovasoa/highs-js */\nwindow.__highsFactory=(function(){var module={exports:{}},exports=module.exports;\n' + hjs + '\n;return Module;})();\n</script>\n<script type="application/octet-stream" id="pm-highs-wasm" data-own>' + wasm + '</script>');
}
put('STYLES', read('styles.css')); put('BODY', read('body.html')); put('CORE', core); put('MAIN', main);

const crypto = require('crypto');
const PWA_HEAD = '<!--@PWA_HEAD-->';
if (!html.includes(PWA_HEAD)) fail('template.html: manca ' + PWA_HEAD);
const standalone = html.replace(PWA_HEAD, '');

fs.mkdirSync(outDir, { recursive: true });
for (const name of ['index.html', 'Flussi di produzione.html']) fs.writeFileSync(path.join(outDir, name), standalone);

/* ---------- versione PWA (dist/pwa/): la stessa app con manifest, service worker e icone, da pubblicare su https ---------- */
{
  const pwaDir = path.join(outDir, 'pwa'), icons = path.join(ROOT, 'pwa', 'icons');
  fs.mkdirSync(path.join(pwaDir, 'icons'), { recursive: true });
  const head = [
    '<meta name="pm-pwa" content="1" data-own>',
    '<meta name="description" content="FLOOXO: mappa, modella e pianifica i flussi di processo. Capacità, backlog, costi e scenari mese per mese." data-own>',
    '<link rel="manifest" href="manifest.webmanifest" data-own>',
    '<link rel="icon" type="image/png" sizes="192x192" href="icons/icon-192.png" data-own>',
    '<link rel="apple-touch-icon" href="icons/apple-touch-icon.png" data-own>',
    '<meta name="apple-mobile-web-app-capable" content="yes" data-own>',
    '<meta name="apple-mobile-web-app-title" content="FLOOXO" data-own>',
    '<meta property="og:title" content="FLOOXO" data-own>',
    '<meta property="og:description" content="Mappa, modella e pianifica i flussi di processo." data-own>',
    '<meta property="og:image" content="icons/social-preview.png" data-own>',
    '<meta name="twitter:card" content="summary_large_image" data-own>'
  ].join('\n');
  const pwaHtml = html.replace(PWA_HEAD, head).replace(/<script type="application\/json" id="claude-artifacts-manifest"[^\n]*<\/script>\n?/, '');
  const version = crypto.createHash('sha256').update(pwaHtml).digest('hex').slice(0, 12);
  fs.writeFileSync(path.join(pwaDir, 'index.html'), pwaHtml);
  fs.writeFileSync(path.join(pwaDir, 'manifest.webmanifest'), JSON.stringify({
    name: 'FLOOXO', short_name: 'FLOOXO', description: 'Mappa, modella e pianifica i flussi di processo.',
    lang: 'it', start_url: './', scope: './', display: 'standalone', background_color: '#000000', theme_color: '#000000',
    icons: [
      { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: 'icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }
    ]
  }, null, 2));
  const shell = ['./', 'index.html', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/maskable-512.png', 'icons/apple-touch-icon.png'];
  fs.writeFileSync(path.join(pwaDir, 'sw.js'), `/* FLOOXO · service worker (versione ${version}). Generato da build.js: non modificare a mano. */
const CACHE = 'flooxo-${version}';
const SHELL = ${JSON.stringify(shell)};
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('flooxo-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const req = e.request; if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const fonts = url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com';
  if (url.origin !== location.origin && !fonts) return;
  if (req.mode === 'navigate') { e.respondWith(caches.match('index.html').then(r => r || fetch(req))); return; }
  e.respondWith(caches.match(req).then(hit => hit || fetch(req).then(res => { if (res.ok || res.type === 'opaque') { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); } return res; })));
});
`);
  for (const f of ['icon-192.png', 'icon-512.png', 'maskable-512.png', 'apple-touch-icon.png', 'social-preview.png'])
    fs.copyFileSync(path.join(icons, f), path.join(pwaDir, 'icons', f));
  fs.writeFileSync(path.join(pwaDir, '.nojekyll'), '');
}
console.log('OK · ' + (standalone.length / 1024).toFixed(0) + ' KB · ' + exportsList.length + ' export del core · ' + path.relative(process.cwd(), outDir) + '/');
