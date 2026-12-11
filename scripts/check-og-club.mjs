#!/usr/bin/env node
// Humo de la ronda Landing 3: la vista previa del Club EDB al compartir el link (local, sobre dist/; nada en producción).
//
//   NODE_OPTIONS=--max-old-space-size=8192 npx vite build && node scripts/check-og-club.mjs
//
// Chequeos: (1) public/club/og-club.jpg mide 1200 × 630 y pesa menos de 300 KB; (2) dist/club.html tiene las etiquetas del club y
// nada del cotizador; (3) dist/index.html sigue con las del cotizador; (4) un servidor local que imita vercel.json (archivos primero,
// después las reescrituras en el mismo orden) devuelve la página correcta en cada ruta; (5) en Chromium, /club muestra la landing
// y /club/cava la cava, sin errores en la consola. /api/cava va simulado (datos de ejemplo, dólar a 1630) y sin sesión;
// los scripts de medición de afuera (Google, Clarity, Meta) se contestan vacíos.
import { chromium } from 'playwright';
import http from 'http';
import { readFileSync, existsSync, statSync } from 'fs';
import { join, dirname, extname } from 'path';
import { fileURLToPath } from 'url';
import { execSync } from 'child_process';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DIST = join(ROOT, 'dist');
if (!existsSync(join(DIST, 'club.html'))) { console.error('Falta dist/club.html: corré antes npx vite build'); process.exit(1); }

const results = [];
const check = (n, ok, d = '') => { results.push(ok); console.log(`  ${ok ? 'OK   ' : 'FALLA'}  ${n}${ok || !d ? '' : '  →  ' + d}`); };

const TITULO = 'Club EDB · Una cava que crece sola';
const DESC = 'Elegí cuánto vino comprar por mes y conseguilo con hasta 40 % de descuento. Guardamos tus botellas y seguís tu colección desde el celular. Solo o con amigos.';
const IMG = 'https://edb.com.ar/club/og-club.jpg';
const meta = (html, attr, nombre) => html.match(new RegExp(`<meta\\s+${attr}="${nombre.replace(/[.:]/g, '\\$&')}"\\s+content="([^"]*)"`))?.[1] ?? null;
const titulo = html => html.match(/<title>([^<]*)<\/title>/)?.[1] ?? null;

// 1. la imagen: el tamaño sale de la cabecera del JPEG (marcador SOF)
{
  const b = readFileSync(join(ROOT, 'public/club/og-club.jpg'));
  let i = 2, ancho = 0, alto = 0;
  while (i < b.length) {
    if (b[i] !== 0xff) { i++; continue; }
    const m = b[i + 1];
    if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) { alto = b.readUInt16BE(i + 5); ancho = b.readUInt16BE(i + 7); break; }
    i += 2 + b.readUInt16BE(i + 2);
  }
  check('1. public/club/og-club.jpg mide 1200 × 630 y pesa menos de 300 KB', ancho === 1200 && alto === 630 && b.length < 300 * 1024,
    `${ancho} × ${alto}, ${Math.round(b.length / 1024)} KB`);
}

// 2. dist/club.html
{
  const h = readFileSync(join(DIST, 'club.html'), 'utf8');
  const r = {
    titulo: titulo(h), desc: meta(h, 'name', 'description'), ogTitle: meta(h, 'property', 'og:title'), ogDesc: meta(h, 'property', 'og:description'),
    ogImg: meta(h, 'property', 'og:image'), ogUrl: meta(h, 'property', 'og:url'), twImg: meta(h, 'name', 'twitter:image'),
    cotizador: /Bebidas para tu evento|barra libre/i.test(h),
  };
  check('2. dist/club.html tiene el título, la descripción, og:title, og:description, og:image y og:url del club, y nada del cotizador',
    r.titulo === TITULO && r.desc === DESC && r.ogTitle === TITULO && r.ogDesc === DESC && r.ogImg === IMG && r.twImg === IMG
    && r.ogUrl === 'https://edb.com.ar/club' && !r.cotizador, JSON.stringify(r));
}

// 3. dist/index.html: las mismas etiquetas que el index.html de antes de esta ronda (y el index.html del repo, sin tocar)
{
  const antes = execSync('git show 8dbc7086:index.html', { cwd: ROOT, encoding: 'utf8' });
  const h = readFileSync(join(DIST, 'index.html'), 'utf8');
  const etiquetas = x => [...x.matchAll(/<(?:title>[^<]*<\/title|meta\s[^>]*)>/g)].map(m => m[0].replace(/\s+/g, ' '));
  const sinTocar = execSync('git diff --name-only 8dbc7086 -- index.html', { cwd: ROOT, encoding: 'utf8' }).trim() === '';
  const igual = JSON.stringify(etiquetas(h)) === JSON.stringify(etiquetas(antes));
  check('3. dist/index.html sigue con la vista previa del cotizador', igual && sinTocar && titulo(h) === 'EDB Estación de Bebidas · Bebidas para tu evento',
    JSON.stringify({ igual, sinTocar, titulo: titulo(h) }));
}

// servidor que imita a Vercel: primero los archivos de dist/, después las reescrituras de vercel.json en orden
const CAVA = { ...JSON.parse(readFileSync(join(ROOT, 'src/club/data/cava-001.json'), 'utf8')), dolar: { mes: '2026-12', valor: 1630 } };
const REESCRITURAS = JSON.parse(readFileSync(join(ROOT, 'vercel.json'), 'utf8')).rewrites
  .map(r => ({ re: new RegExp('^' + r.source.replace(/\(\.\*\)/g, '(.*)') + '$'), destino: r.destination }));
const TIPOS = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.mp4': 'video/mp4', '.webp': 'image/webp' };
function resolver(ruta) {
  const f = join(DIST, decodeURIComponent(ruta));
  if (f.startsWith(DIST) && existsSync(f) && statSync(f).isFile()) return f;
  const r = REESCRITURAS.find(x => x.re.test(ruta));
  return r ? join(DIST, r.destino) : null;
}
const servidor = http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x');
  const json = (e, b) => { res.writeHead(e, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(b)); };
  if (u.pathname === '/api/cava') return json(200, CAVA);
  if (u.pathname === '/api/auth') return json(200, { sesion: false });
  if (u.pathname.startsWith('/api/')) return json(200, {});
  const f = resolver(u.pathname);
  if (!f) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': TIPOS[extname(f)] ?? 'application/octet-stream' });
  res.end(readFileSync(f));
});
await new Promise(r => servidor.listen(0, r));
const BASE = `http://localhost:${servidor.address().port}`;

try {
  // 4. ruteo
  {
    const pagina = async ruta => {
      const r = await fetch(BASE + ruta);
      const tipo = r.headers.get('content-type');
      if (!tipo.includes('html')) return `${r.status} ${tipo}`;
      const t = titulo(await r.text());
      return t === TITULO ? 'club' : t === 'Juntada · Club EDB' ? 'respuesta' : t?.includes('Bebidas para tu evento') ? 'index' : t;
    };
    const esperado = { '/club': 'club', '/club/cava': 'club', '/club/referidos': 'club', '/club/respuesta': 'respuesta', '/': 'index', '/paquetes': 'index',
      '/club/og-club.jpg': '200 image/jpeg', '/club/landing/cava0.jpg': '200 image/jpeg' };
    const visto = {};
    for (const ruta of Object.keys(esperado)) visto[ruta] = await pagina(ruta);
    check('4. con las reescrituras de vercel.json, cada ruta devuelve su página y las imágenes del club se sirven tal cual',
      JSON.stringify(visto) === JSON.stringify(esperado), JSON.stringify(visto));
  }

  // 5. la app anda servida desde club.html
  {
    const browser = await chromium.launch();
    try {
      const ctx = await browser.newContext({ viewport: { width: 390, height: 800 } });
      await ctx.route(u => !u.href.startsWith(BASE), r => r.fulfill({ status: 200, contentType: 'text/javascript', body: '' }));
      const page = await ctx.newPage();
      const errores = [];
      page.on('console', m => { if (m.type() === 'error') errores.push(m.text()); });
      page.on('pageerror', e => errores.push(e.message));
      await page.goto(BASE + '/club', { waitUntil: 'domcontentloaded' });
      await page.waitForSelector('.lnd-h1');
      const h1 = await page.$eval('.lnd-h1', e => e.textContent.trim());
      const tituloClub = await page.title();
      await page.goto(BASE + '/club/cava', { waitUntil: 'domcontentloaded' });
      const cava = await page.waitForSelector('.tablero-app', { timeout: 20000 }).then(() => true, () => false);
      await page.waitForTimeout(1500);
      const tituloCava = await page.title();
      await ctx.close();
      check('5. en Chromium, /club muestra la landing y /club/cava la cava, sin errores en la consola',
        h1 === 'Una cava que crece sola.' && tituloClub === TITULO && cava && tituloCava === TITULO && errores.length === 0,
        JSON.stringify({ h1, tituloClub, cava, tituloCava, errores }));
    } finally {
      await browser.close();
    }
  }
} finally {
  servidor.close();
}

const ok = results.filter(Boolean).length;
console.log(`\n  ${ok}/${results.length} chequeos OK`);
process.exit(ok === results.length ? 0 : 1);
