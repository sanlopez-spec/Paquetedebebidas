#!/usr/bin/env node
// Humo de la ronda Landing 2: la landing de /club compacta en computadora, "Presupuesto mensual", la foto del cierre y el menú
// (local en Chromium, nada en producción).
//
//   NODE_OPTIONS=--max-old-space-size=8192 npx vite build && node scripts/check-landing2.mjs
//
// Sirve dist/ en este equipo, con /api/cava simulado (los datos de ejemplo de src/club/data y el dólar a 1630) y sin sesión.
// Chequeos: (1) en 1280 × 632, 1366 × 657 y 1920 × 969 cada sección entra en la pantalla menos la cabecera, sin scroll horizontal;
// (2) "Presupuesto mensual" (y "entre todos" en Con amigos), nunca "Vino por mes"; (3) el cierre usa local-flores-1.jpg y está centrado;
// (4) el menú de la cabecera (Inicio, Tienda online, Locales) y adónde llevan (Locales, a /locales); (5) el celular, sin cambios.
import { chromium } from 'playwright';
import http from 'http';
import { readFileSync, existsSync, statSync } from 'fs';
import { join, dirname, extname } from 'path';
import { fileURLToPath } from 'url';
import { reglaDeLayout, sinInfracciones } from './lib/layout.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DIST = join(ROOT, 'dist');
if (!existsSync(join(DIST, 'index.html'))) { console.error('Falta dist/: corré antes npx vite build'); process.exit(1); }
const PUERTO = 4205, BASE = `http://localhost:${PUERTO}`;

const CAVA = { ...JSON.parse(readFileSync(join(ROOT, 'src/club/data/cava-001.json'), 'utf8')), dolar: { mes: '2026-12', valor: 1630 } };
const TIPOS = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.mp4': 'video/mp4', '.webp': 'image/webp' };
const servidor = http.createServer((req, res) => {
  const u = new URL(req.url, BASE);
  const json = (e, b) => { res.writeHead(e, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(b)); };
  if (u.pathname === '/api/cava') return json(200, CAVA);
  if (u.pathname === '/api/auth') return json(200, { sesion: false });
  if (u.pathname.startsWith('/api/')) return json(404, { error: 'no simulado' });
  let f = join(DIST, decodeURIComponent(u.pathname));
  if (!f.startsWith(DIST) || !existsSync(f) || statSync(f).isDirectory()) f = join(DIST, 'index.html');
  res.writeHead(200, { 'Content-Type': TIPOS[extname(f)] ?? 'application/octet-stream' });
  res.end(readFileSync(f));
});
await new Promise(r => servidor.listen(PUERTO, r));

const results = [];
const check = (n, ok, d = '') => { results.push(ok); console.log(`  ${ok ? 'OK   ' : 'FALLA'}  ${n}${ok || !d ? '' : '  →  ' + d}`); };

const browser = await chromium.launch();
async function abrir(ruta, ancho = 390, alto = 800) {
  const ctx = await browser.newContext({ viewport: { width: ancho, height: alto } });
  const page = await ctx.newPage();
  await page.goto(BASE + ruta, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.lnd-h1');
  await page.waitForFunction(() => /\$\d/.test(document.querySelector('.lnd-tp-b')?.textContent ?? ''), null, { timeout: 15000 }).catch(() => {});
  await page.evaluate(() => document.fonts.ready);
  return { ctx, page };
}

try {
  // 1. una pantalla por sección
  {
    const malas = [];
    for (const [w, h] of [[1280, 632], [1366, 657], [1920, 969]]) for (const modo of ['vos', 'amigos']) {
      const { ctx, page } = await abrir(`/club?modo=${modo}`, w, h);
      await page.waitForTimeout(400);
      const r = await page.evaluate(() => {
        const cab = document.querySelector('.lnd-top').getBoundingClientRect().height;
        const secs = [...document.querySelectorAll('.lnd > section')].map(s => ({ s: s.id || s.className.split(' ').pop(), h: Math.round(s.getBoundingClientRect().height) }));
        return { cab, secs, altas: secs.filter(x => x.h > window.innerHeight - cab), scroll: document.documentElement.scrollWidth > document.documentElement.clientWidth };
      });
      if (r.altas.length || r.scroll) malas.push(`${w}×${h} ${modo}: ${JSON.stringify(r)}`);
      await ctx.close();
    }
    check('1. a 1280 × 632, 1366 × 657 y 1920 × 969 cada sección entra en la pantalla menos la cabecera, sin scroll horizontal', malas.length === 0, malas.join(' || '));
  }

  // 2. textos de la tabla de planes
  {
    const r = {};
    for (const modo of ['vos', 'amigos']) for (const w of [390, 1280]) {
      const { ctx, page } = await abrir(`/club?modo=${modo}`, w);
      r[`${modo}${w}`] = await page.evaluate(() => ({
        fila: document.querySelector('.lnd-tp .lnd-l').textContent.trim(),
        vino: document.querySelector('.lnd').textContent.includes('Vino por mes'),
      }));
      await ctx.close();
    }
    const ok = Object.entries(r).every(([k, v]) => v.fila === (k.startsWith('amigos') ? 'Presupuesto mensualentre todos' : 'Presupuesto mensual') && !v.vino);
    check('2. la tabla de planes dice "Presupuesto mensual" (con "entre todos" en Con amigos) y nunca "Vino por mes"', ok, JSON.stringify(r));
  }

  // 3. el cierre
  {
    const { ctx, page } = await abrir('/club', 1280, 800);
    await page.locator('#empezar').scrollIntoViewIfNeeded();
    const r = await page.evaluate(() => {
      const c = document.getElementById('empezar');
      const medio = document.documentElement.clientWidth / 2;
      const rng = document.createRange(); rng.selectNodeContents(c.querySelector('.lnd-h2'));
      const t = rng.getBoundingClientRect(), m = c.querySelector('.lnd-msj').getBoundingClientRect();
      return { fondo: getComputedStyle(c).backgroundImage, titulo: Math.abs(t.left + t.width / 2 - medio), burbuja: Math.abs(m.left + m.width / 2 - medio) };
    });
    const img = await page.request.get(BASE + '/local-flores-1.jpg');
    const carga = await page.evaluate(() => new Promise(ok => { const i = new Image(); i.onload = () => ok(i.naturalWidth > 0); i.onerror = () => ok(false); i.src = '/local-flores-1.jpg'; }));
    await ctx.close();
    check('3. el cierre usa local-flores-1.jpg, la imagen carga y a 1280 px el título y la burbuja están centrados',
      r.fondo.includes('/local-flores-1.jpg') && img.status() === 200 && img.headers()['content-type'] === 'image/jpeg' && carga && r.titulo < 2 && r.burbuja < 2,
      JSON.stringify({ ...r, estado: img.status(), carga }));
  }

  // 4. el menú
  {
    const { ctx, page } = await abrir('/club', 1280, 800);
    const menu = await page.$$eval('.lnd-top a:not(.lnd-marca)', as => as.filter(a => a.offsetParent).map(a => `${a.textContent.trim()}|${a.getAttribute('href')}|${a.target}`));
    const cel = await abrir('/club', 390);
    const enCelular = await cel.page.$$eval('.lnd-nav a', as => as.filter(a => a.offsetParent).length);
    await cel.ctx.close();
    await page.locator('.lnd-nav-a', { hasText: 'Locales' }).click();
    await page.waitForURL(u => u.pathname === '/locales');
    await page.waitForSelector('#barracas');
    await page.waitForTimeout(1000);
    const locales = await page.evaluate(() => ({ url: location.pathname + location.hash, top: Math.round(document.getElementById('barracas')?.getBoundingClientRect().top ?? -999), y: scrollY }));
    await page.goto(BASE + '/club', { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('.lnd-nav-a');
    await page.evaluate(() => window.scrollTo(0, 2000));
    await page.locator('.lnd-nav-a', { hasText: 'Inicio' }).click();
    await page.waitForURL(u => u.pathname === '/');
    await page.waitForTimeout(1000);
    const inicio = await page.evaluate(() => ({ url: location.pathname + location.hash, y: scrollY }));
    await ctx.close();
    check('4. menú: Inicio, Tienda online y Locales en orden, sin los links viejos; no se ven en celular; Locales lleva a /locales (arriba, con Barracas primero) e Inicio arranca arriba',
      JSON.stringify(menu) === JSON.stringify(['Inicio|/|', 'Tienda online|https://www.estaciondebebidas.com/|_blank', 'Locales|/locales|'])
      && enCelular === 0 && locales.url === '/locales' && locales.top >= 0 && locales.top <= 120 && locales.y === 0
      && inicio.url === '/' && inicio.y === 0,
      JSON.stringify({ menu, enCelular, locales, inicio }));
  }

  // 5. celular sin cambios
  {
    const malas = [];
    for (const ancho of [320, 390]) for (const modo of ['vos', 'amigos']) {
      const { ctx, page } = await abrir(`/club?modo=${modo}`, ancho);
      await page.evaluate(() => window.scrollTo(0, 400));
      await page.waitForTimeout(400);
      const r = await reglaDeLayout(page, {
        enUnaLinea: '.lnd-btn, .lnd-sw-b, .lnd-tab, .lnd-tp .lnd-hd, .lnd-marca-b, .lnd-sug, .lnd-socio, .lnd-total-n, .lnd-tp-b, .lnd-dur, .lnd-pie-a, .ses-entrar',
        sinRecortar: '.lnd-btn, .lnd-sw-b, .lnd-tab, .lnd-nm, .lnd-tp .lnd-c, .lnd-total, .lnd-msj, .lnd-pie-a, .lnd-h1, .lnd-h2',
        sinPisar: ['.lnd-top-w > *', '.lnd-der > *', '.lnd-ctas > *', '.lnd-fila > *', '.lnd-cab > *', '.lnd-tp > .lnd-c', '.lnd-pie-ul > li', '.lnd-accion > *'],
      });
      if (!sinInfracciones(r)) malas.push(`${ancho}/${modo}: ${JSON.stringify(r)}`);
      // el primer renglón del título
      const renglon = await page.evaluate(() => {
        const tn = document.querySelector('.lnd-h1').firstChild, txt = tn.textContent, rng = document.createRange();
        let top0 = null, fin = 0;
        for (let i = 0; i < txt.length; i++) {
          rng.setStart(tn, i); rng.setEnd(tn, i + 1);
          const rc = rng.getClientRects()[0]; if (!rc || !rc.width) continue;
          if (top0 === null) top0 = rc.top;
          if (Math.abs(rc.top - top0) > 3) break;
          fin = i + 1;
        }
        return txt.slice(0, fin).trim();
      });
      if (/(^|\s)se$/.test(renglon)) malas.push(`${ancho}/${modo}: el primer renglón termina en "se": "${renglon}"`);
      await ctx.close();
    }
    check('5. a 320 y 390 px nada partido, cortado, superpuesto ni con scroll horizontal; el título de Con amigos no deja "se" al final del renglón', malas.length === 0, malas.join(' || '));
  }
} finally {
  await browser.close();
  servidor.close();
}

const ok = results.filter(Boolean).length;
console.log(`\n  ${ok}/${results.length} chequeos OK`);
process.exit(ok === results.length ? 0 : 1);
