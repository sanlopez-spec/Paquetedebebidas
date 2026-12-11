#!/usr/bin/env node
// Humo de la ronda Landing 1: la landing nueva de /club (local en Chromium, nada en producción).
//
//   NODE_OPTIONS=--max-old-space-size=8192 npx vite build && node scripts/check-landing.mjs
//
// Sirve dist/ en este equipo, con /api/cava simulado (los datos de ejemplo de src/club/data y el dólar a 1630) y sin sesión.
// No llama a ninguna API real ni escribe en ningún lado.
// Chequeos: (1) formato: título, "entre todos" y mensaje de WhatsApp según Para vos / Con amigos, ?modo= y ?ref=; (2) precios y planes;
// (3) la app: pestañas, capturas, imágenes y videos; (4) capas: video, modal del tablero y panel de Entrar por encima de la cabecera;
// (5) a 320, 390 y 1280 px nada partido, cortado, superpuesto ni con scroll horizontal, y sin palabras prohibidas.
import { chromium } from 'playwright';
import http from 'http';
import { readFileSync, existsSync, statSync } from 'fs';
import { join, dirname, extname } from 'path';
import { fileURLToPath } from 'url';
import { reglaDeLayout, sinInfracciones } from './lib/layout.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DIST = join(ROOT, 'dist');
if (!existsSync(join(DIST, 'index.html'))) { console.error('Falta dist/: corré antes npx vite build'); process.exit(1); }
const PUERTO = 4199, BASE = `http://localhost:${PUERTO}`;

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
const MSJ = { vos: 'Hola, quiero empezar a coleccionar vinos con Club EDB.', amigos: 'Hola, queremos empezar una cava entre amigos con Club EDB.' };
const TITULO = { vos: 'Una cava que crece sola.', amigos: 'Los mejores vinos se abren con amigos.' };

const browser = await chromium.launch();
async function abrir(ruta, ancho = 390) {
  const ctx = await browser.newContext({ viewport: { width: ancho, height: ancho < 900 ? 800 : 860 } });
  const page = await ctx.newPage();
  const errores = [];
  page.on('pageerror', e => errores.push(e.message));
  await page.goto(BASE + ruta, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.lnd-h1');
  await page.waitForFunction(() => /\$\d/.test(document.querySelector('.lnd-tp-b')?.textContent ?? ''), null, { timeout: 15000 }).catch(() => {});
  await page.evaluate(() => document.fonts.ready);
  return { ctx, page, errores };
}
const textoWa = page => page.$$eval('a[href*="wa.me"]', as => as.map(a => decodeURIComponent(new URL(a.href).searchParams.get('text') ?? '')));
const h1 = page => page.$eval('.lnd-h1', e => e.textContent.trim());

try {
  // 1. formato
  {
    const { ctx, page } = await abrir('/club');
    const t0 = await h1(page);
    await page.locator('.lnd-hero .lnd-sw-b', { hasText: 'Con amigos' }).click();
    const t1 = await h1(page);
    const entre = await page.locator('.lnd-tp', { hasText: 'entre todos' }).count();
    const wa = await textoWa(page);
    const sel = await page.$$eval('.lnd-sw', ss => ss.map(s => s.querySelector('[aria-pressed="true"]')?.textContent));
    await ctx.close();
    const a = await abrir('/club?modo=amigos');
    const t2 = await h1(a.page), wa2 = await textoWa(a.page);
    await a.ctx.close();
    const r = await abrir('/club?ref=Juan');
    const wa3 = await textoWa(r.page);
    await r.ctx.close();
    check('1. formato: título, "entre todos" y WhatsApp cambian con Con amigos, ?modo=amigos y ?ref=',
      t0 === TITULO.vos && t1 === TITULO.amigos && entre === 1 && wa.length === 3 && wa.every(x => x === MSJ.amigos)
      && sel.length === 3 && sel.every(x => x === 'Con amigos')
      && t2 === TITULO.amigos && wa2.every(x => x === MSJ.amigos)
      && wa3.length === 3 && wa3.every(x => x === MSJ.vos + ' Me recomendó Juan.'),
      JSON.stringify({ t0, t1, entre, wa, sel, t2, wa2, wa3 }));
  }

  // 2. precios y planes
  {
    const { ctx, page } = await abrir('/club');
    const cab = await page.$eval('.lnd-cab', e => e.innerText.replace(/\s+/g, ' ').trim());
    const filas = await page.$$eval('.lnd-fila', fs => fs.map(f => [...f.children].map(c => c.textContent.trim()).join(' | ')));
    const total = await page.$eval('.lnd-total-n', e => e.textContent.trim());
    const planes = await page.$$eval('.lnd-tp-b', bs => bs.map(b => b.textContent.trim()));
    await ctx.close();
    const esperadas = ['El Enemigo Malbec | $34.500 | $20.700', 'Angélica Zapata Malbec | $49.900 | $29.940', 'Luca Malbec | $47.800 | $28.680', 'Salentein Numina Malbec | $20.800 | $12.480'];
    check('2. precios: cabecera, cuatro vinos, total $61.200 y planes $82.000 y $163.000',
      cab === 'Sugerido de bodega Para socios' && JSON.stringify(filas) === JSON.stringify(esperadas) && total === '$61.200'
      && JSON.stringify(planes) === JSON.stringify(['$82.000', '$163.000']),
      JSON.stringify({ cab, filas, total, planes }));
  }

  // 3. la app
  {
    const { ctx, page } = await abrir('/club');
    const tabs = {};
    const visible = () => page.$eval('.lnd-scr:not(.lnd-scr-off)', i => i.getAttribute('src'));
    tabs.vos = await page.$$eval('.lnd-tab', bs => bs.map(b => b.textContent.trim()));
    await page.locator('#app').scrollIntoViewIfNeeded();
    await page.locator('.lnd-tab', { hasText: 'Compras' }).click();
    const img1 = await visible();
    await page.locator('.lnd-tab', { hasText: 'Valor' }).click();
    const img2 = await visible();
    // baja toda la página para que carguen las imágenes diferidas, en los dos formatos
    const bajar = async () => { for (let y = 0; y < 9000; y += 500) { await page.evaluate(v => window.scrollTo(0, v), y); await page.waitForTimeout(60); } };
    await bajar();
    await page.locator('.lnd-sw-barra .lnd-sw-b', { hasText: 'Con amigos' }).click();
    tabs.amigos = await page.$$eval('.lnd-tab', bs => bs.map(b => b.textContent.trim()));
    const primera = await visible();
    await bajar();
    await page.waitForTimeout(800);
    const rotas = await page.$$eval('.lnd img', is => is.filter(i => !i.complete || !i.naturalWidth).map(i => i.getAttribute('src')));
    const urls = ['/club/landing/frente.jpg', ...[0, 1, 2, 3, 4, 5].map(i => `/club/landing/cava${i}.jpg`),
      ...['micava-vos', 'consumos-vos', 'club', 'valor-vos', 'micava-grupo', 'juntada', 'valor-grupo'].map(n => `/club/landing/pantallas/${n}.jpg`),
      '/club/landing/fonts/fraunces.woff2', '/club/landing/fonts/archivo.woff2', '/logo-edb-negro.png', '/logo-edb-blanco.png'];
    const malas = [];
    for (const u of urls) { const r = await page.request.get(BASE + u); if (r.status() !== 200 || (r.headers()['content-type'] ?? '').includes('html')) malas.push(u); }
    for (const v of ['asi-funciona', 'con-amigos']) { const r = await page.request.get(`${BASE}/club/landing/${v}.mp4`); if (r.status() !== 200 || r.headers()['content-type'] !== 'video/mp4' || (await r.body()).length < 500000) malas.push(v); }
    await ctx.close();
    check('3. la app: cuatro pestañas por formato, la captura cambia al tocar, imágenes y videos responden',
      JSON.stringify(tabs.vos) === JSON.stringify(['Mi cava', 'Consumos', 'Compras', 'Valor'])
      && JSON.stringify(tabs.amigos) === JSON.stringify(['Mi cava', 'Juntadas', 'Compras', 'Valor'])
      && img1.endsWith('/club.jpg') && img2.endsWith('/valor-vos.jpg') && primera.endsWith('/micava-grupo.jpg')
      && rotas.length === 0 && malas.length === 0,
      JSON.stringify({ tabs, img1, img2, primera, rotas, malas }));
  }

  // 4. capas
  {
    const { ctx, page, errores } = await abrir('/club');
    const capa = () => page.$eval('.lnd-capa video', v => v.getAttribute('src')).catch(() => null);
    await page.locator('.lnd-poster').click();
    const v1 = await capa();
    await page.keyboard.press('Escape');
    const cerrado = (await page.locator('.lnd-capa').count()) === 0;
    await page.locator('.lnd-hero .lnd-sw-b', { hasText: 'Con amigos' }).click();
    await page.locator('.lnd-poster').click();
    const v2 = await capa();
    await page.locator('.lnd-x').click();
    const cerrado2 = (await page.locator('.lnd-capa').count()) === 0;
    // lo que se ve en el medio de la cabecera, con algo abierto
    const arriba = sel => page.evaluate(s => { const r = document.querySelector('.lnd-top').getBoundingClientRect(); const e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !!e?.closest(s); }, sel);
    await page.evaluate(() => window.scrollTo(0, 1200));
    await page.locator('.lnd-app-pie .lnd-btn').click();
    await page.waitForSelector('.tablero-overlay');
    await page.waitForTimeout(400);
    const modal = await arriba('.tablero-overlay');
    await page.keyboard.press('Escape');
    await page.waitForSelector('.tablero-overlay', { state: 'detached' });
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.locator('.lnd-top .ses-entrar').click();
    await page.waitForSelector('.ses-back');
    const entrar = await arriba('.ses-back');
    const panelEnRoot = await page.$eval('.ses-back', e => e.parentElement?.classList.contains('club-root') && !e.closest('.lnd'));
    await ctx.close();
    check('4. capas: el video del formato abre y cierra; el modal del tablero y el panel de Entrar tapan la cabecera',
      v1?.endsWith('/asi-funciona.mp4') && cerrado && v2?.endsWith('/con-amigos.mp4') && cerrado2 && modal && entrar && panelEnRoot && errores.length === 0,
      JSON.stringify({ v1, cerrado, v2, cerrado2, modal, entrar, panelEnRoot, errores }));
  }

  // 5. pantalla y textos
  {
    const malas = [];
    const PROHIBIDAS = ['inversión', 'valuación', 'tasación', 'ganancia', 'rendimiento', '2021', 'armá tu cava', 'de a poco'];
    for (const ancho of [320, 390, 1280]) for (const modo of ['vos', 'amigos']) {
      const { ctx, page } = await abrir(`/club?modo=${modo}`, ancho);
      await page.evaluate(() => window.scrollTo(0, 400));
      await page.waitForTimeout(400);
      const r = await reglaDeLayout(page, {
        enUnaLinea: '.lnd-btn, .lnd-sw-b, .lnd-tab, .lnd-tp .lnd-hd, .lnd-nav-a, .lnd-tienda, .lnd-marca-b, .lnd-sug, .lnd-socio, .lnd-total-n, .lnd-tp-b, .lnd-dur, .lnd-pie-a, .ses-entrar',
        sinRecortar: '.lnd-btn, .lnd-sw-b, .lnd-tab, .lnd-nm, .lnd-tp .lnd-c, .lnd-total, .lnd-msj, .lnd-pie-a, .lnd-h1, .lnd-h2',
        sinPisar: ['.lnd-top-w > *', '.lnd-der > *', '.lnd-ctas > *', '.lnd-fila > *', '.lnd-cab > *', '.lnd-tp > .lnd-c', '.lnd-pie-ul > li', '.lnd-accion > *'],
      });
      if (!sinInfracciones(r)) malas.push(`${ancho}/${modo}: ${JSON.stringify(r)}`);
      const texto = (await page.$eval('.lnd', e => e.textContent)).toLowerCase();
      const hay = PROHIBIDAS.filter(p => texto.includes(p));
      if (hay.length) malas.push(`${ancho}/${modo}: dice ${hay.join(', ')}`);
      await ctx.close();
    }
    check('5. a 320, 390 y 1280 px nada partido, cortado, superpuesto ni con scroll horizontal; sin palabras prohibidas', malas.length === 0, malas.join(' || '));
  }
} finally {
  await browser.close();
  servidor.close();
}

const ok = results.filter(Boolean).length;
console.log(`\n  ${ok}/${results.length} chequeos OK`);
process.exit(ok === results.length ? 0 : 1);
