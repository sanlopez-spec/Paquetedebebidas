#!/usr/bin/env node
// Humo de la ronda Home: la home nueva (mosaico kraft) y /locales (local, sobre dist/; nada en producción).
//
//   NODE_OPTIONS=--max-old-space-size=8192 npx vite build && node scripts/check-home.mjs
//
// Sirve dist/ en este equipo con /api/tienda simulado (precios de ejemplo, una box sin stock; o caído) y /api/cava y /api/auth
// como check-landing2 (datos de ejemplo, sin sesión). Lo de afuera (tienda, analytics, Google Fonts) no sale del equipo.
// Chequeos:
//   1. computadora (1100 × 700, 1280 × 632, 1366 × 657, 1440 × 800, 1920 × 969): una sola pantalla, las cuatro baldosas a la vista
//      y la fila de botellas de 70 px o más;
//   2. celular (390 × 664, 360 × 672, 430 × 739 en Chromium y en el Safari de iPhone): sin scroll y los cuatro mosaicos enteros
//      a la vista, con el rótulo de EDB Box; 375 × 548 puede bajar, nunca de costado;
//   3. títulos, los tres renglones del club, los renglones de Locales, el rótulo de EDB Box, Degustaciones y el pie, sin partirse,
//      cortarse ni pisarse;
//   4. abierto/cerrado con ?ahora=, también en las fiestas (24 y 31/12 de 10 a 19; 25/12 y 1/1 cerrado); los días especiales
//      en /locales; y las excepciones directo sobre src/comun/horarios.ts;
//   5. el botón de PedidosYa: solo con link y con el local abierto;
//   6. adónde lleva cada link (tienda con las tres UTM, /club, /locales, WhatsApp) y el buscador;
//   7. las EDB Box: nombre y precio de la tienda, sin la que no tiene stock; con la función caída, sin precios y sin errores;
//   8. /locales con las secciones nuevas, los links viejos /#local-… y el link "Locales" del club;
//   9. la medición: home_vista, home_clic y home_busqueda;
//  10. letra mínima: en computadora (1280 × 632, 1366 × 657, 1100 × 700), 12 px salvo "Desde 2013" y el pie (10), "Degustaciones"
//      (10,5), "Nuevo" y el envío gratis (11); en el celular (390 × 664, 360 × 672, 430 × 739), 10 px;
//  11. tablet apaisada (1024 × 768): la versión de celular (sin botellas ni píldora de estado, Degustaciones al lado de Locales),
//      sin scroll;
//  12. un mosaico, un destino (1366 × 657 y 390 × 664): grilla de puntos cada 6 px sobre cada mosaico; Club, Locales y
//      Degustaciones llevan a su destino en el 100 %; en Tienda nada queda sin respuesta salvo los huecos de los carruseles; el
//      centro de cada flecha cae sobre el link de su mosaico; un clic (y un toque) real en la foto de Locales abre /locales;
//  13. el celular en mosaico (390 × 664, 360 × 672, 430 × 739): Locales y Degustaciones a la par, las tres flechas iguales, tres
//      tarjetas enteras a 390, "Desde" en el celular y "Comienzan en" en computadora, el punto de cada local y PedidosYa en el
//      renglón del nombre;
//  14. arrastre: a 390 × 664, un gesto táctil que empieza en un hueco mueve el carrusel de box y el de categorías;
//  15. bordes completos: a 390 × 664, cada categoría y cada tarjeta de box a la vista termina dentro de su contenedor con scroll,
//      con aire abajo y arriba (sin aire, el recorte del scroll, que va a píxeles enteros, se come la línea del borde);
//  16. Club sin solapes: a 390 × 664 y 360 × 672, cada renglón de la lista del Club termina a la izquierda del teléfono.
// El iPhone usa WebKit de Playwright; si este equipo no lo tiene, ese tramo corre con el iPhone 13 emulado en Chromium y lo avisa.
import { chromium, devices } from 'playwright';
import http from 'http';
import { readFileSync, existsSync, statSync } from 'fs';
import { join, dirname, extname } from 'path';
import { fileURLToPath } from 'url';
import { reglaDeLayout, sinInfracciones, textoInfracciones, abrirIphone } from './lib/layout.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DIST = join(ROOT, 'dist');
if (!existsSync(join(DIST, 'index.html'))) { console.error('Falta dist/: corré antes npx vite build'); process.exit(1); }
const PUERTO = 4206, BASE = `http://localhost:${PUERTO}`;
const TIENDA = 'https://www.estaciondebebidas.com';

// ---------- servidor: dist/ + /api simulada ----------
const PRODUCTOS = {
  'box-spritz': ['Box Spritz', 41500, true],
  'box-malbec-en-tres-regiones': ['Box Malbec en tres regiones', 99100, true],
  'box-whisky-irlandes': ['Box Whisky irlandés', 57000, true],
  'box-tres-trapenses': ['Box La Trappe', 34000, true],
  'box-brindis-para-dos': ['Box Brindis para dos', 41000, false],              // sin stock: no se muestra
  'box-la-hora-del-vermut': ['Box La hora del vermut (nueva)', 75000, true],   // el nombre de la tienda pisa al de datos.ts
};
let modoTienda = 'ok';          // 'ok' | 'caida'
let pedidosYaDePrueba = false;  // true: los dos locales con link de PedidosYa (se reemplaza en el JS servido)
const CAVA = { ...JSON.parse(readFileSync(join(ROOT, 'src/club/data/cava-001.json'), 'utf8')), dolar: { mes: '2026-12', valor: 1630 } };
const TIPOS = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.mp4': 'video/mp4', '.webp': 'image/webp' };
const servidor = http.createServer((req, res) => {
  const u = new URL(req.url, BASE);
  const json = (e, b) => { res.writeHead(e, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(b)); };
  if (u.pathname === '/api/tienda') {
    if (modoTienda === 'caida') return json(500, { error: 'caída simulada' });
    const productos = (u.searchParams.get('slugs') ?? '').split(',').filter(s => PRODUCTOS[s])
      .map(s => ({ slug: s, nombre: PRODUCTOS[s][0], precio: PRODUCTOS[s][1], disponible: PRODUCTOS[s][2], imagen: '' }));
    return json(200, { productos, al: new Date().toISOString() });
  }
  if (u.pathname === '/api/cava') return json(200, CAVA);
  if (u.pathname === '/api/auth') return json(200, { sesion: false });
  if (u.pathname.startsWith('/api/')) return json(404, { error: 'no simulado' });
  let f = join(DIST, decodeURIComponent(u.pathname));
  if (!f.startsWith(DIST) || !existsSync(f) || statSync(f).isDirectory()) f = join(DIST, 'index.html');
  let cuerpo = readFileSync(f);
  if (pedidosYaDePrueba && extname(f) === '.js') cuerpo = cuerpo.toString().replaceAll('pedidosYa:""', 'pedidosYa:"https://www.pedidosya.com.ar/prueba"');
  res.writeHead(200, { 'Content-Type': TIPOS[extname(f)] ?? 'application/octet-stream' });
  res.end(cuerpo);
});
await new Promise(r => servidor.listen(PUERTO, r));

const results = [];
const check = (n, ok, d = '') => { results.push(ok); console.log(`  ${ok ? 'OK   ' : 'FALLA'}  ${n}${ok || !d ? '' : '  →  ' + d}`); };

const browser = await chromium.launch();
const ESCRITORIO = [[1100, 700], [1280, 632], [1366, 657], [1440, 800], [1920, 969]];
const CELULAR = [[390, 664], [360, 672], [430, 739]];

// nada sale del equipo: la tienda contesta una página vacía (y se anota adónde se fue), el resto se corta
async function preparar(ctx) {
  ctx.navegaciones = [];
  await ctx.route(u => !u.href.startsWith(BASE), r => {
    const url = r.request().url(), tipo = r.request().resourceType();
    if (url.startsWith(TIENDA) && r.request().isNavigationRequest()) { ctx.navegaciones.push(url); return r.fulfill({ contentType: 'text/html', body: '<p>tienda</p>' }); }
    // hojas y scripts de afuera (Google Fonts, medición) se contestan vacíos: un @import cortado rompe la carga del CSS del club
    if (tipo === 'stylesheet') return r.fulfill({ contentType: 'text/css', body: '' });
    if (tipo === 'script') return r.fulfill({ contentType: 'text/javascript', body: '' });
    return r.abort();
  });
}
async function abrir(ruta, ancho = 1440, alto = 800, extra = {}) {
  const movil = ancho < 1100;
  const ctx = await browser.newContext({ viewport: { width: ancho, height: alto }, isMobile: movil, hasTouch: movil, ...extra });
  await preparar(ctx);
  const page = await ctx.newPage();
  page.errores = [];
  page.on('pageerror', e => page.errores.push(e.message));
  await page.goto(BASE + ruta, { waitUntil: 'networkidle' });
  await page.waitForSelector('.hm-cab, #barracas, .lnd-h1');
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(200);
  return { ctx, page };
}
const textos = (page, sel) => page.$$eval(sel, els => els.map(e => (e.textContent ?? '').replace(/\s+/g, ' ').trim()));
const LAYOUT = {
  enUnaLinea: '.hm-titulo, .hm-club-lista li > span, .hm-renglones > strong, .hm-renglones > span, .hm-pie h1, .hm-pie > span, .hm-pildora, .hm-chip, .hm-estado > span, .hm-desde, .hm-nuevo, .hm-avisame, .hm-degu-chico, .hm-envio, .hm-boxes-cab p, .hm-ver-todas, .hm-degu h2',
  sinRecortar: '.hm-titulo, .hm-club-lista li, .hm-degu-fecha, .hm-renglones > span, .hm-pie > *, .hm-boxes-cab p, .hm-degu h2',
  sinPisar: ['.hm-cab > *', '.hm-tienda > :not(.hm-go)', '.hm-boxes-cab > *', '.hm-club-txt > *', '.hm-locales > .hm-estado, .hm-locales > .hm-titulo, .hm-locales > .hm-renglones', '.hm-renglones > *', '.hm-degu > *', '.hm-degu-txt > *', '.hm-pie > *'],
};
// los cuatro mosaicos enteros dentro de la pantalla
const mosaicosALaVista = page => page.evaluate(() => ['.hm-tienda', '.hm-club', '.hm-locales', '.hm-degu'].filter(sel => {
  const b = document.querySelector(sel)?.getBoundingClientRect();
  return !!b && b.width > 50 && b.height > 50 && b.top >= 0 && b.left >= 0 && b.bottom <= innerHeight + 0.5 && b.right <= innerWidth + 0.5;
}).length);

try {
  // 1. computadora: una sola pantalla
  {
    const malas = [];
    for (const [w, h] of ESCRITORIO) {
      const { ctx, page } = await abrir('/', w, h);
      const r = await page.evaluate(() => {
        const vista = sel => { const b = document.querySelector(sel)?.getBoundingClientRect(); return !!b && b.width > 50 && b.height > 50 && b.top >= 0 && b.left >= 0 && b.bottom <= innerHeight + 0.5 && b.right <= innerWidth + 0.5; };
        const tienda = document.querySelector('.hm-tienda').getBoundingClientRect();
        const botellas = [...document.querySelectorAll('.hm-botella')].map(e => e.getBoundingClientRect());
        return {
          alto: document.documentElement.scrollHeight, ancho: document.documentElement.scrollWidth, iw: innerWidth, ih: innerHeight,
          baldosas: ['.hm-tienda', '.hm-club', '.hm-locales', '.hm-degu'].filter(vista).length,
          fila: Math.round(document.querySelector('.hm-botellas').getBoundingClientRect().height),
          botellasAdentro: botellas.length === 9 && botellas.every(b => b.left >= tienda.left && b.right <= tienda.right && b.height > 20),
        };
      });
      if (r.alto > r.ih || r.ancho > r.iw || r.baldosas !== 4 || r.fila < 70 || !r.botellasAdentro) malas.push(`${w}×${h} ${JSON.stringify(r)}`);
      await ctx.close();
    }
    check('1. computadora: una pantalla, las cuatro baldosas a la vista y la fila de botellas de 70 px o más', malas.length === 0, malas.join(' · '));
  }

  // 2. celular: sin scroll y los cuatro mosaicos a la vista (375 × 548 puede bajar, nunca de costado)
  {
    const malas = [];
    const medir = async page => ({
      ...await page.evaluate(() => {
        const cab = document.querySelector('.hm-boxes-cab')?.getBoundingClientRect();
        return { alto: document.documentElement.scrollHeight, ancho: document.documentElement.scrollWidth, iw: innerWidth, ih: innerHeight, rotuloBox: !!cab && cab.height > 0 && cab.bottom <= innerHeight };
      }),
      mosaicos: await mosaicosALaVista(page),
    });
    const mal = (r, corto = false) => r.ancho > r.iw || (!corto && (r.alto > r.ih || r.mosaicos !== 4 || !r.rotuloBox));
    for (const [w, h] of [...CELULAR, [375, 548]]) {
      const { ctx, page } = await abrir('/', w, h);
      const r = await medir(page);
      if (mal(r, w === 375)) malas.push(`Chromium ${w}×${h} ${JSON.stringify(r)}`);
      await ctx.close();
    }
    let iphone = 'Safari de iPhone 13';
    try {
      const { browser: wk, ctx } = await abrirIphone();
      try {
        await preparar(ctx);
        const page = await ctx.newPage();
        await page.goto(BASE + '/', { waitUntil: 'networkidle' });
        await page.waitForSelector('.hm-cab');
        await page.evaluate(() => document.fonts.ready);
        const r = await medir(page);
        if (mal(r)) malas.push(`iPhone ${JSON.stringify(r)}`);
      } finally { await wk.close(); }
    } catch (e) {
      if (!/Executable doesn't exist|browserType\.launch/i.test(String(e?.message))) throw e;
      iphone = 'iPhone 13 emulado en Chromium (este equipo no tiene WebKit)';
      const { ctx, page } = await abrir('/', 390, 664, devices['iPhone 13']);
      const r = await medir(page);
      if (mal(r)) malas.push(`iPhone emulado ${JSON.stringify(r)}`);
      await ctx.close();
    }
    check(`2. celular: sin scroll y los cuatro mosaicos a la vista (con el rótulo de EDB Box) en 390 × 664, 360 × 672, 430 × 739 y ${iphone}; 375 × 548 sin scroll de costado`, malas.length === 0, malas.join(' · '));
  }

  // 3. nada partido, cortado ni pisado
  {
    const malas = [];
    for (const [w, h] of [...ESCRITORIO, ...CELULAR, [375, 548]]) for (const ahora of ['2026-12-17T19:30', '2026-12-19T23:30']) {
      const { ctx, page } = await abrir(`/?ahora=${ahora}`, w, h);
      const r = await reglaDeLayout(page, LAYOUT);
      if (!sinInfracciones(r)) malas.push(`${w}×${h} ${ahora}: ${textoInfracciones(r)}`);
      await ctx.close();
    }
    check('3. títulos, los tres renglones del club, Locales, el rótulo de EDB Box, Degustaciones y el pie: sin partirse, cortarse ni pisarse', malas.length === 0, malas.slice(0, 4).join(' · '));
  }

  // 4. abierto / cerrado
  {
    const ver = async ahora => {
      const { ctx, page } = await abrir(`/?ahora=${ahora}`);
      const r = {
        estado: (await textos(page, '.hm-estado'))[0],
        renglones: await page.$$eval('.hm-renglones > strong', els => els.map(e => `${e.textContent} ${e.nextElementSibling.textContent}`)),
        atributo: await page.getAttribute('.hm-locales', 'data-abierto'),
        filtro: await page.$eval('.hm-foto', e => getComputedStyle(e).filter),
      };
      await ctx.close();
      return r;
    };
    const jueves = await ver('2026-12-17T19:30');
    check('4a. jueves 19:30: "Abierto ahora" y los dos "abierto hasta las 22"',
      jueves.estado === 'Abierto ahora' && jueves.atributo === 'si' && jueves.renglones.join('|') === 'Barracas abierto hasta las 22|Flores abierto hasta las 22', JSON.stringify(jueves));
    const domingo = await ver('2026-12-20T12:00');
    check('4b. domingo 12:00: Barracas "abierto hasta las 20", Flores "abre mañana a las 12"',
      domingo.estado === 'Abierto ahora' && domingo.renglones.join('|') === 'Barracas abierto hasta las 20|Flores abre mañana a las 12', JSON.stringify(domingo));
    const lunes = await ver('2026-12-21T08:00');
    check('4c. lunes 8:00: "Cerrado ahora", "abre a las 10" y "abre a las 12", foto oscurecida',
      lunes.estado === 'Cerrado ahora' && lunes.atributo === 'no' && lunes.renglones.join('|') === 'Barracas abre a las 10|Flores abre a las 12'
      && /grayscale/.test(lunes.filtro), JSON.stringify(lunes));
    const sabado = await ver('2026-12-19T23:30');
    check('4d. sábado 23:30: Flores "abre el lunes a las 12"', sabado.renglones[1] === 'Flores abre el lunes a las 12', JSON.stringify(sabado));
    const { ahoraBA, estadoDe, textoHorarios, textoExcepciones } = await import('../src/comun/horarios.ts');
    const { LOCALES } = await import('../src/comun/locales.ts');
    const conFeriado = { horarios: LOCALES.barracas.horarios, excepciones: { '2026-12-25': null } };
    const nochebuena = estadoDe(conFeriado, ahoraBA('?ahora=2026-12-24T23:00')).texto;
    check('4e. con { "2026-12-25": null }, el 24/12 a las 23: "abre el sábado a las 10"', nochebuena === 'abre el sábado a las 10', nochebuena);

    // las fiestas cargadas en src/comun/locales.ts: [?ahora=, píldora, Barracas, Flores]
    const FIESTAS = [
      ['2026-12-23T22:30', 'Cerrado ahora', 'abre mañana a las 10', 'abre mañana a las 10'],
      ['2026-12-24T18:00', 'Abierto ahora', 'abierto hasta las 19', 'abierto hasta las 19'],
      ['2026-12-24T19:30', 'Cerrado ahora', 'abre el sábado a las 10', 'abre el sábado a las 10'],
      ['2026-12-25T12:00', 'Cerrado ahora', 'abre mañana a las 10', 'abre mañana a las 10'],
      ['2026-12-31T11:00', 'Abierto ahora', 'abierto hasta las 19', 'abierto hasta las 19'],
      ['2027-01-01T12:00', 'Cerrado ahora', 'abre mañana a las 10', 'abre mañana a las 10'],
    ];
    const malasFiestas = [];
    for (const [ahora, estado, barracas, flores] of FIESTAS) {
      const r = await ver(ahora);
      if (r.estado !== estado || r.renglones.join('|') !== `Barracas ${barracas}|Flores ${flores}`) malasFiestas.push(`${ahora}: ${JSON.stringify(r)}`);
    }
    check('4f. fiestas: la píldora y los renglones de Barracas y Flores el 23/12 22:30, 24/12 18:00 y 19:30, 25/12 12:00, 31/12 11:00 y 1/1 12:00',
      malasFiestas.length === 0, malasFiestas.join(' · '));

    // /locales: los renglones del bloque de horario de cada local (★ = en dorado)
    const bloques = async ahora => {
      const { ctx, page } = await abrir(`/locales?ahora=${ahora}`);
      const primeros = { barracas: textoHorarios(LOCALES.barracas.horarios)[0], flores: textoHorarios(LOCALES.flores.horarios)[0] };
      const r = await page.evaluate(primeros => Object.fromEntries(Object.entries(primeros).map(([id, primero]) => {
        const p = [...document.querySelectorAll(`#${id} p`)].find(e => e.textContent.trim() === primero);
        return [id, p ? [...p.parentElement.children].map(e => (e.classList.contains('text-edb-gold-readable') ? '★ ' : '') + e.textContent.trim()) : null];
      })), primeros);
      await ctx.close();
      return r;
    };
    const DIAS_ESPECIALES = ['Jueves 24/12 de 10 a 19 h', 'Viernes 25/12 cerrado', 'Jueves 31/12 de 10 a 19 h', 'Viernes 1/1 cerrado'];
    const conFiestas = await bloques('2026-12-20T12:00');
    const sinFiestas = await bloques('2027-01-02T10:00');
    const esperado = (id, especiales) => [...textoHorarios(LOCALES[id].horarios), ...especiales.map(t => '★ ' + t)].join('|');
    check('4g. /locales: el 20/12, debajo del horario de cada local y en dorado, 24/12 de 10 a 19 h, 25/12 cerrado, 31/12 de 10 a 19 h y 1/1 cerrado; el 2/1, ninguno',
      ['barracas', 'flores'].every(id => conFiestas[id]?.join('|') === esperado(id, DIAS_ESPECIALES) && sinFiestas[id]?.join('|') === esperado(id, [])),
      JSON.stringify({ conFiestas, sinFiestas }));

    // la cuenta de días, directo sobre horarios.ts: 21 días antes aparece, 22 no; 10:30 se escribe así
    const unaFecha = { horarios: LOCALES.barracas.horarios, excepciones: { '2026-12-24': [10.5, 19] } };
    const a21 = textoExcepciones(unaFecha, ahoraBA('?ahora=2026-12-03T10:00')), a22 = textoExcepciones(unaFecha, ahoraBA('?ahora=2026-12-02T10:00'));
    check('4h. textoExcepciones: una excepción aparece 21 días antes ("Jueves 24/12 de 10:30 a 19 h") y no 22',
      a21.join('|') === 'Jueves 24/12 de 10:30 a 19 h' && a22.length === 0, JSON.stringify({ a21, a22 }));
  }

  // 5. PedidosYa
  {
    const botones = async ahora => {
      const { ctx, page } = await abrir(`/?ahora=${ahora}`);
      const r = await page.$$eval('.hm-py', els => els.map(e => ({ local: e.closest('.hm-py-lugar').previousElementSibling.previousElementSibling.textContent, href: e.href, target: e.target, rel: e.rel, ev: e.dataset.ev })));
      await ctx.close();
      return r;
    };
    const sinLink = await botones('2026-12-17T19:30');
    pedidosYaDePrueba = true;
    const abiertos = await botones('2026-12-17T19:30');
    const domingo = await botones('2026-12-20T12:00');
    const cerrados = await botones('2026-12-21T08:00');
    pedidosYaDePrueba = false;
    check('5. PedidosYa: sin link no hay botón (aunque esté abierto); con link y abierto, sí (pestaña nueva); con link y cerrado, no',
      sinLink.length === 0 && abiertos.length === 2 && abiertos.every(b => b.target === '_blank' && /noopener/.test(b.rel) && /noreferrer/.test(b.rel) && b.href.startsWith('https://www.pedidosya.com.ar/'))
      && abiertos.map(b => b.ev).join('|') === 'pedidosya:barracas|pedidosya:flores'
      && domingo.length === 1 && domingo[0].local === 'Barracas' && cerrados.length === 0,
      JSON.stringify({ sinLink, abiertos, domingo, cerrados }));
  }

  // 6. links y buscador
  {
    const conUtm = (href, ruta) => {
      try {
        const u = new URL(href);
        return u.origin === TIENDA && (!ruta || u.pathname + (u.searchParams.get('q') ? `?q=${u.searchParams.get('q')}` : '') === ruta)
          && u.searchParams.get('utm_source') === 'edb.com.ar' && u.searchParams.get('utm_medium') === 'home' && !!u.searchParams.get('utm_content');
      } catch { return false; }
    };
    const { ctx, page } = await abrir('/');
    const l = await page.evaluate(() => {
      const a = sel => [...document.querySelectorAll(sel)].map(e => ({ href: e.getAttribute('href'), abs: e.href, target: e.target, rel: e.rel, texto: e.textContent.trim() }));
      return {
        titulo: a('.hm-tienda .hm-cover')[0], categorias: a('.hm-chip'), boxes: a('.hm-box'), botellas: a('.hm-botella'),
        todas: a('.hm-ver-todas'), club: a('.hm-club .hm-cover')[0], locales: a('.hm-locales .hm-cover')[0],
        avisame: a('.hm-avisame'), instagram: a('.hm-pildora')[0], whatsapp: a('.hm-pildora-negra')[0],
      };
    });
    const misma = x => !x.target;
    const nueva = x => x.target === '_blank' && /noopener/.test(x.rel) && /noreferrer/.test(x.rel);
    const tienda = conUtm(l.titulo.abs, '/') && misma(l.titulo)
      && l.categorias.length === 6 && l.categorias.every(c => conUtm(c.abs, `/${c.texto.toLowerCase()}/`) && misma(c))
      && l.boxes.length > 0 && l.boxes.every(b => conUtm(b.abs) && /^\/productos\/box-[a-z0-9-]+\/$/.test(new URL(b.abs).pathname) && misma(b))
      && l.botellas.length === 9 && l.botellas.every(b => conUtm(b.abs) && new URL(b.abs).pathname === '/search/' && !!new URL(b.abs).searchParams.get('q') && misma(b))
      && l.todas.length === 1 && l.todas.every(t => conUtm(t.abs, '/regalos/edb-box1/') && misma(t));
    check('6a. tienda: título, las seis categorías, las box, las botellas y "Ver todas" van a www.estaciondebebidas.com con las tres UTM, en la misma pestaña',
      tienda, JSON.stringify({ titulo: l.titulo, categorias: l.categorias.map(c => c.abs), boxes: l.boxes.slice(0, 2), botellas: l.botellas.slice(0, 2), todas: l.todas }));
    const msj = encodeURIComponent('Hola, quiero que me avisen cuando empiecen las degustaciones.');
    check('6b. Club EDB → /club; Locales → /locales; Avisame → WhatsApp de la tienda con el mensaje; Instagram y WhatsApp en pestaña nueva',
      l.club.href === '/club' && l.locales.href === '/locales' && l.avisame.length === 1
      && l.avisame.every(a => a.href === `https://wa.me/5491128833566?text=${msj}` && nueva(a))
      && l.instagram.href === 'https://www.instagram.com/estaciondebebidas/' && nueva(l.instagram)
      && l.whatsapp.href === 'https://wa.me/5491128833566' && nueva(l.whatsapp),
      JSON.stringify({ club: l.club, locales: l.locales, avisame: l.avisame, instagram: l.instagram, whatsapp: l.whatsapp }));

    await page.click('.hm-locales .hm-cover');
    await page.waitForURL(BASE + '/locales');
    const enLocales = await page.waitForSelector('#barracas').then(() => true, () => false);
    await ctx.close();

    const b = await abrir('/');
    await b.page.click('.hm-lupa');
    await b.page.waitForTimeout(400);
    const vacio = { url: b.page.url(), foco: await b.page.evaluate(() => document.activeElement?.id), fue: b.ctx.navegaciones.length };
    await b.page.fill('#hm-q', 'malbec');
    await Promise.all([b.page.waitForURL(u => u.href.startsWith(TIENDA)), b.page.press('#hm-q', 'Enter')]);
    const buscada = new URL(b.page.url());
    await b.ctx.close();
    check('6c. el link de Locales abre /locales; buscar "malbec" lleva a /search/?q=malbec con las UTM; vacío no se va y deja el foco en el campo',
      enLocales && vacio.url === BASE + '/' && vacio.foco === 'hm-q' && vacio.fue === 0
      && buscada.origin === TIENDA && buscada.pathname === '/search/' && buscada.searchParams.get('q') === 'malbec'
      && buscada.searchParams.get('utm_source') === 'edb.com.ar' && buscada.searchParams.get('utm_medium') === 'home' && buscada.searchParams.get('utm_content') === 'busqueda',
      JSON.stringify({ enLocales, vacio, buscada: buscada.href }));
  }

  // 7. EDB Box
  {
    const leer = page => page.$$eval('.hm-box', els => els.map(e => ({
      slug: new URL(e.href).pathname.split('/')[2], nombre: e.querySelector('.hm-box-nombre').textContent, precio: e.querySelector('.hm-box-precio').textContent,
    })));
    const a = await abrir('/');
    await a.page.waitForFunction(() => /\$\d/.test(document.querySelector('.hm-box-precio')?.textContent ?? ''), null, { timeout: 8000 }).catch(() => {});
    const conTienda = await leer(a.page);
    await a.ctx.close();
    const trappe = conTienda.find(b => b.slug === 'box-tres-trapenses');
    check('7a. con la tienda: nombre y precio de la tienda ("$34.000"), y la box sin stock no aparece',
      conTienda.length === 5 && trappe?.precio === '$34.000' && trappe?.nombre === 'Box La Trappe'
      && conTienda.some(b => b.nombre === 'Box La hora del vermut (nueva)') && !conTienda.some(b => b.slug === 'box-brindis-para-dos'),
      JSON.stringify(conTienda));

    modoTienda = 'caida';
    const c = await abrir('/');
    await c.page.waitForTimeout(800);
    const sinTienda = await leer(c.page);
    const carteles = await c.page.evaluate(() => /error|undefined|NaN/i.test(document.querySelector('.hm-tienda').textContent));
    const errores = c.page.errores;
    await c.ctx.close();
    modoTienda = 'ok';
    check('7b. con la función caída: las seis box sin precio, sin carteles ni errores',
      sinTienda.length === 6 && sinTienda.every(b => b.precio === '') && !carteles && errores.length === 0,
      JSON.stringify({ sinTienda, carteles, errores }));
  }

  // 8. /locales, links viejos y el club
  {
    const a = await abrir('/locales');
    const ids = await a.page.$$eval('main section[id]', els => els.map(e => e.id));
    await a.ctx.close();
    const b = await abrir('/#local-barracas', 1440, 800);
    await b.page.waitForURL(u => u.pathname === '/locales');
    await b.page.waitForSelector('#barracas');
    await b.page.waitForTimeout(500);
    const viejo = await b.page.evaluate(() => ({ ruta: location.pathname + location.hash, top: Math.round(document.getElementById('barracas').getBoundingClientRect().top) }));
    await b.ctx.close();
    const f = await abrir('/#local-flores', 1440, 800);
    await f.page.waitForURL(u => u.pathname === '/locales');
    const viejoF = await f.page.evaluate(() => location.pathname + location.hash);
    await f.ctx.close();
    const c = await abrir('/club', 1440, 800);
    const club = await c.page.$$eval('a', els => els.filter(e => e.textContent.trim() === 'Locales').map(e => e.getAttribute('href')));
    await c.ctx.close();
    check('8. /locales tiene #barracas y #flores; /#local-barracas y /#local-flores llevan a /locales#…; en /club, "Locales" va a /locales',
      ids.join('|') === 'barracas|flores' && viejo.ruta === '/locales#barracas' && viejo.top >= 0 && viejo.top <= 120 && viejoF === '/locales#flores'
      && club.length === 2 && club.every(h => h === '/locales'), JSON.stringify({ ids, viejo, viejoF, club }));
  }

  // 9. medición
  {
    const { ctx, page } = await abrir('/');
    await page.evaluate(() => document.addEventListener('click', e => e.preventDefault()));   // que el clic se mida pero no se vaya
    await page.click('.hm-chip >> nth=0');
    await page.click('.hm-box >> nth=0');
    await page.click('.hm-club .hm-cover');
    const capas = await page.evaluate(() => (window.dataLayer ?? []).map(a => [...a]).filter(a => a[0] === 'event').map(a => `${a[1]}${a[2] && Object.keys(a[2]).length ? ' ' + JSON.stringify(a[2]) : ''}`));
    await page.fill('#hm-q', 'malbec');
    const busqueda = await page.evaluate(() => {
      const f = document.querySelector('.hm-busca');
      f.addEventListener('submit', e => e.preventDefault());
      f.requestSubmit();
      return (window.dataLayer ?? []).map(a => [...a]).filter(a => a[0] === 'event' && a[1] === 'home_busqueda').map(a => JSON.stringify(a[2]));
    });
    await ctx.close();
    check('9. medición: home_vista al entrar, home_clic con destino y detalle, home_busqueda con el término',
      capas.includes('home_vista') && capas.includes('home_clic {"destino":"tienda","detalle":"categoria:vinos"}')
      && capas.includes('home_clic {"destino":"tienda","detalle":"box:box-spritz"}') && capas.includes('home_clic {"destino":"club"}')
      && busqueda.includes('{"termino":"malbec"}'), JSON.stringify({ capas, busqueda }));
  }

  // 10. letra mínima (con los botones de PedidosYa a la vista, para medirlos también)
  {
    const malas = [];
    const EXCEPCIONES = [['.hm-desde, .hm-pie', 10], ['.hm-degu h2', 10.5], ['.hm-nuevo, .hm-envio', 11]];
    pedidosYaDePrueba = true;
    for (const [w, h, piso] of [[1280, 632, 12], [1366, 657, 12], [1100, 700, 12], [390, 664, 10], [360, 672, 10], [430, 739, 10]]) {
      const { ctx, page } = await abrir('/?ahora=2026-12-17T19:30', w, h);
      const chicas = await page.evaluate(({ piso, excepciones }) => {
        const fuera = [];
        const recorrido = document.createTreeWalker(document.querySelector('.hm'), NodeFilter.SHOW_TEXT);
        while (recorrido.nextNode()) {
          const nodo = recorrido.currentNode, el = nodo.parentElement, texto = nodo.textContent.replace(/\s+/g, ' ').trim();
          if (!texto || el.closest('.hm-oculto')) continue;
          const r = document.createRange(); r.selectNodeContents(nodo);
          if (![...r.getClientRects()].some(x => x.width > 0 && x.height > 0)) continue;   // no se ve
          const minimo = excepciones.find(([sel]) => el.closest(sel))?.[1] ?? piso;
          const tam = parseFloat(getComputedStyle(el).fontSize);
          if (tam < minimo - 0.01) fuera.push(`"${texto.slice(0, 30)}" ${Math.round(tam * 100) / 100} px (mínimo ${minimo})`);
        }
        return fuera;
      }, { piso, excepciones: piso === 12 ? EXCEPCIONES : [] });
      if (chicas.length) malas.push(`${w}×${h}: ${chicas.join(', ')}`);
      await ctx.close();
    }
    pedidosYaDePrueba = false;
    check('10. letra mínima: 12 px en computadora (10 "Desde 2013" y el pie, 10,5 "Degustaciones", 11 "Nuevo" y el envío gratis); 10 px en el celular',
      malas.length === 0, malas.join(' · '));
  }

  // 11. tablet apaisada: la versión de celular
  {
    const { ctx, page } = await abrir('/', 1024, 768);
    const r = await page.evaluate(() => {
      const loc = document.querySelector('.hm-locales').getBoundingClientRect(), degu = document.querySelector('.hm-degu').getBoundingClientRect();
      return {
        botellas: getComputedStyle(document.querySelector('.hm-botellas')).display,
        estado: getComputedStyle(document.querySelector('.hm-estado')).display,
        deguAlLado: Math.abs(loc.top - degu.top) <= 0.5 && degu.left >= loc.right,
        alto: document.documentElement.scrollHeight, ancho: document.documentElement.scrollWidth, iw: innerWidth, ih: innerHeight,
      };
    });
    await ctx.close();
    check('11. tablet apaisada (1024 × 768): versión de celular (sin botellas ni píldora de estado, Degustaciones al lado de Locales) y sin scroll',
      r.botellas === 'none' && r.estado === 'none' && r.deguAlLado && r.alto <= r.ih && r.ancho <= r.iw, JSON.stringify(r));
  }

  // 12. un mosaico, un destino. Se mide con los locales cerrados, para que un link de PedidosYa cargado en locales.ts no cuente
  //     como un punto que no lleva a /locales (el botón solo aparece con el local abierto).
  {
    const grilla = page => page.evaluate(() => {
      const adentro = (x, y, b, r) => {   // dentro del rectángulo redondeado
        const cx = Math.min(Math.max(x, b.left + r), b.right - r), cy = Math.min(Math.max(y, b.top + r), b.bottom - r);
        return (x - cx) ** 2 + (y - cy) ** 2 <= (r - 1) ** 2;
      };
      const carruseles = innerWidth < 1100 ? '.hm-pista, .hm-chips' : '.hm-pista';   // se arrastran: capturan el toque en sus huecos
      const out = {};
      for (const sel of ['.hm-tienda', '.hm-club', '.hm-locales', '.hm-degu']) {
        const t = document.querySelector(sel), b = t.getBoundingClientRect(), destino = t.querySelector('.hm-cover');
        const radio = parseFloat(getComputedStyle(t).borderTopLeftRadius) || 0;
        let puntos = 0, alDestino = 0, enCarrusel = 0; const mudos = [];
        for (let y = b.top + 3; y < b.bottom - 1; y += 6) for (let x = b.left + 3; x < b.right - 1; x += 6) {
          if (y >= innerHeight || x >= innerWidth || !adentro(x, y, b, radio)) continue;
          puntos++;
          const e = document.elementFromPoint(x, y), c = e?.closest('a, button, input');
          if (c === destino) alDestino++;
          else if (c && t.contains(c)) continue;                              // un control propio (buscador, categoría, box, botella)
          else if (e?.closest(carruseles) && t.contains(e)) enCarrusel++;
          else mudos.push(`${Math.round(x - b.left)},${Math.round(y - b.top)}:${e?.className || e?.tagName || '-'}`);
        }
        const go = t.querySelector('.hm-go');
        let flecha = null;
        if (go && getComputedStyle(go).display !== 'none') {
          const g = go.getBoundingClientRect();
          flecha = document.elementFromPoint(g.left + g.width / 2, g.top + g.height / 2)?.closest('a') === destino;
        }
        out[sel] = { puntos, alDestino, enCarrusel, mudos: mudos.length, ejemplos: mudos.slice(0, 3), flecha };
      }
      return out;
    });
    const evaluar = r => {
      const malas = [];
      for (const sel of ['.hm-club', '.hm-locales', '.hm-degu']) if (r[sel].alDestino !== r[sel].puntos) malas.push(`${sel}: ${r[sel].alDestino}/${r[sel].puntos} al destino`);
      for (const sel of ['.hm-tienda', '.hm-club', '.hm-locales', '.hm-degu']) if (r[sel].mudos) malas.push(`${sel}: ${r[sel].mudos} puntos sin respuesta (${r[sel].ejemplos.join(', ')})`);
      for (const sel of ['.hm-tienda', '.hm-club', '.hm-locales']) if (r[sel].flecha !== true) malas.push(`${sel}: el centro de la flecha no cae sobre el link`);
      return malas;
    };
    for (const [etiqueta, w, h] of [['12a. computadora (1366 × 657)', 1366, 657], ['12b. celular (390 × 664)', 390, 664]]) {
      const { ctx, page } = await abrir('/?ahora=2026-12-21T08:00', w, h);
      const r = await grilla(page);
      await ctx.close();
      const malas = evaluar(r);
      const t = r['.hm-tienda'];
      check(`${etiqueta}: Club, Locales y Degustaciones llevan a su destino en el 100 % de los puntos; en Tienda, sin respuesta solo los huecos de los carruseles (${String(Math.round(1000 * t.enCarrusel / t.puntos) / 10).replace('.', ',')} %); las flechas, sobre el link`,
        malas.length === 0, malas.join(' · '));
    }
    // un clic real (computadora) y un toque real (celular) en el medio de la foto de Locales
    const llega = [];
    let siempre = true;
    for (const [w, h] of [[1366, 657], [390, 664]]) {
      const { ctx, page } = await abrir('/?ahora=2026-12-21T08:00', w, h);
      const { x, y } = await page.evaluate(() => {
        const f = document.querySelector('.hm-locales .hm-foto').getBoundingClientRect(), t = document.querySelector('.hm-locales').getBoundingClientRect();
        const izq = Math.max(f.left, t.left), der = Math.min(f.right, t.right), arr = Math.max(f.top, t.top), aba = Math.min(f.bottom, t.bottom);
        return { x: (izq + der) / 2, y: (arr + aba) / 2 };
      });
      const fue = await Promise.all([
        page.waitForURL(BASE + '/locales', { timeout: 5000 }).then(() => true, () => false),
        w < 1100 ? page.touchscreen.tap(x, y) : page.mouse.click(x, y),
      ]).then(([ok]) => ok);
      llega.push(`${w}×${h} ${w < 1100 ? 'toque' : 'clic'} en (${Math.round(x)}, ${Math.round(y)}): ${fue ? '/locales' : page.url()}`);
      siempre &&= fue;
      await ctx.close();
    }
    check('12c. un clic real en el medio de la foto de Locales (y un toque en el celular) abre /locales', siempre, llega.join(' · '));
  }

  // 13. el celular en mosaico
  {
    const malas = [];
    const forma = page => page.evaluate(() => {
      const rc = s => document.querySelector(s).getBoundingClientRect();
      const loc = rc('.hm-locales'), degu = rc('.hm-degu'), tienda = rc('.hm-tienda');
      const flechas = ['.hm-tienda', '.hm-club', '.hm-locales'].map(s => {
        const t = rc(s), g = rc(`${s} .hm-go`);
        return { ancho: g.width, alto: g.height, arriba: g.top - t.top, derecha: t.right - g.right };
      });
      const iguales = flechas.every(f => ['ancho', 'alto', 'arriba', 'derecha'].every(k => Math.abs(f[k] - flechas[0][k]) <= 0.5));
      const enteras = [...document.querySelectorAll('.hm-box')].map(e => e.getBoundingClientRect())
        .filter(c => c.width > 0 && c.left >= tienda.left - 0.5 && c.right <= tienda.right + 0.5 && c.top >= 0 && c.bottom <= innerHeight + 0.5).length;
      const r1 = v => Math.round(v * 10) / 10;
      return {
        aLaPar: Math.abs(loc.top - degu.top) <= 0.5 && loc.right <= degu.left,
        barra: !!document.querySelector('.hm-degu-barra'), boxTodas: !!document.querySelector('.hm-box-todas'),
        iguales, flechas: flechas.map(f => `${r1(f.ancho)}×${r1(f.alto)} a ${r1(f.arriba)}/${r1(f.derecha)}`).join(' '),
        enteras, chico: document.querySelector('.hm-degu-chico').innerText.trim(),
      };
    });
    for (const [w, h] of CELULAR) {
      const { ctx, page } = await abrir('/', w, h);
      const r = await forma(page);
      await ctx.close();
      if (!r.aLaPar || r.barra || r.boxTodas || !r.iguales || r.chico !== 'Desde' || (w === 390 && r.enteras !== 3)) malas.push(`${w}×${h} ${JSON.stringify(r)}`);
    }
    {
      const { ctx, page } = await abrir('/', 1366, 657);
      const chico = await page.$eval('.hm-degu-chico', e => e.innerText.trim());
      await ctx.close();
      if (chico !== 'Comienzan en') malas.push(`1366×657: "${chico}"`);
    }
    check('13a. celular: Locales y Degustaciones a la par (Locales a la izquierda), sin barra de Degustaciones ni "Ver todas" aparte, las tres flechas iguales y a la misma distancia del borde, tres tarjetas enteras a 390 × 664; "Desde" en el celular y "Comienzan en" en computadora',
      malas.length === 0, malas.join(' · '));

    // el punto de cada local (verde abierto, gris cerrado) y su estado, sin salirse del mosaico
    const COLOR = { si: 'rgb(91, 227, 140)', no: 'rgb(184, 175, 165)' };
    const PUNTOS = [
      ['2026-12-19T16:29', 'Barracas si abierto hasta las 22|Flores si abierto hasta las 22'],
      ['2026-12-24T19:30', 'Barracas no abre el sábado a las 10|Flores no abre el sábado a las 10'],
      ['2026-12-20T12:00', 'Barracas si abierto hasta las 20|Flores no abre mañana a las 12'],
    ];
    const renglones = page => page.evaluate(() => {
      const t = document.querySelector('.hm-locales').getBoundingClientRect();
      const adentro = [...document.querySelectorAll('.hm-renglones > *')].every(e => {
        const r = e.getBoundingClientRect();
        return !r.width || (r.left >= t.left - 0.5 && r.right <= t.right + 0.5 && r.bottom <= t.bottom + 0.5 && e.scrollWidth <= e.clientWidth + 1);
      });
      return {
        filas: [...document.querySelectorAll('.hm-renglones > strong')].map(s => {
          const p = getComputedStyle(s, '::before');
          return { texto: `${s.textContent} ${s.dataset.abierto} ${s.nextElementSibling.textContent}`, color: p.backgroundColor, ancho: parseFloat(p.width) || 0, abierto: s.dataset.abierto };
        }),
        adentro, desborda: document.documentElement.scrollWidth > innerWidth,
      };
    });
    const malasPuntos = [];
    for (const [w, h] of CELULAR) for (const [ahora, esperado] of PUNTOS) {
      const { ctx, page } = await abrir(`/?ahora=${ahora}`, w, h);
      const r = await renglones(page);
      await ctx.close();
      if (r.filas.map(f => f.texto).join('|') !== esperado || !r.filas.every(f => f.color === COLOR[f.abierto] && f.ancho > 0) || !r.adentro || r.desborda)
        malasPuntos.push(`${w}×${h} ${ahora}: ${JSON.stringify(r)}`);
    }
    check('13b. celular: el punto de cada local, verde abierto y gris cerrado, con su estado y sin salirse del mosaico (19/12 16:29, 24/12 19:30 y 20/12 12:00)',
      malasPuntos.length === 0, malasPuntos.join(' · '));

    // PedidosYa de prueba: en el renglón del nombre, a la derecha, dentro del mosaico
    const malasPy = [];
    pedidosYaDePrueba = true;
    for (const [w, h] of CELULAR) {
      const { ctx, page } = await abrir('/?ahora=2026-12-19T16:29', w, h);
      const r = await page.evaluate(() => {
        const t = document.querySelector('.hm-locales').getBoundingClientRect();
        return {
          botones: [...document.querySelectorAll('.hm-py')].map(b => {
            const p = b.getBoundingClientRect(), n = b.closest('.hm-py-lugar').previousElementSibling.previousElementSibling.getBoundingClientRect();
            return {
              enRenglon: Math.abs((p.top + p.bottom) / 2 - (n.top + n.bottom) / 2) <= 1.5 && p.left >= n.right,
              adentro: p.left >= t.left && p.right <= t.right && p.top >= t.top && p.bottom <= t.bottom,
            };
          }),
          desborda: document.documentElement.scrollWidth > innerWidth,
        };
      });
      await ctx.close();
      if (r.botones.length !== 2 || !r.botones.every(b => b.enRenglon && b.adentro) || r.desborda) malasPy.push(`${w}×${h} ${JSON.stringify(r)}`);
    }
    pedidosYaDePrueba = false;
    check('13c. celular, con PedidosYa de prueba: el botón va en el renglón del nombre, a la derecha y dentro del mosaico', malasPy.length === 0, malasPy.join(' · '));
  }

  // 14. arrastre: un gesto táctil que empieza en un hueco (no sobre una tarjeta ni una categoría) mueve el carrusel
  {
    const { ctx, page } = await abrir('/', 390, 664);
    const cdp = await ctx.newCDPSession(page);
    const r = {};
    for (const [cont, hijo] of [['.hm-pista', '.hm-box'], ['.hm-chips', '.hm-chip']]) {
      const p = await page.evaluate(([cont, hijo]) => {
        const c = document.querySelector(cont); c.scrollLeft = 0;
        const [a, b] = [...c.querySelectorAll(hijo)].map(e => e.getBoundingClientRect());
        const x = (a.right + b.left) / 2, y = a.top + a.height / 2;
        return { x, y, hueco: document.elementFromPoint(x, y) === c };
      }, [cont, hijo]);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: p.x, y: p.y }] });
      for (let i = 1; i <= 12; i++) {
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: p.x - i * 10, y: p.y }] });
        await page.waitForTimeout(16);
      }
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await page.waitForTimeout(500);
      r[cont] = { hueco: p.hueco, scrollLeft: await page.$eval(cont, e => e.scrollLeft) };
    }
    await ctx.close();
    check('14. arrastre (390 × 664): un gesto táctil desde el hueco entre dos tarjetas mueve las box, y uno desde el hueco entre dos categorías mueve las categorías',
      Object.values(r).every(x => x.hueco && x.scrollLeft > 20), JSON.stringify(r));
  }

  // 15. bordes completos: .hm-chips y .hm-pista tienen scroll de costado, que también recorta arriba y abajo. Si una categoría o
  //     una tarjeta toca el borde del contenedor (0 px de aire), el recorte, que va a píxeles enteros, se come la línea de su borde
  //     (en WebKit a 3x se perdía el de arriba de las tarjetas). Con padding-block: 1px queda 1 px de aire de cada lado.
  {
    const { ctx, page } = await abrir('/', 390, 664);
    const r = await page.evaluate(() => {
      const medir = (cont, hijo) => {
        const c = document.querySelector(cont).getBoundingClientRect();
        const hijos = [...document.querySelectorAll(`${cont} > ${hijo}`)].map(e => e.getBoundingClientRect())
          .filter(x => x.right > c.left && x.left < Math.min(c.right, innerWidth));   // las que están a la vista
        return { aLaVista: hijos.length, abajo: Math.min(...hijos.map(x => c.bottom - x.bottom)), arriba: Math.min(...hijos.map(x => x.top - c.top)) };
      };
      return { categorias: medir('.hm-chips', '.hm-chip'), tarjetas: medir('.hm-pista', '.hm-box') };
    });
    await ctx.close();
    const px = v => String(Math.round(v * 100) / 100).replace('.', ',');
    check(`15. bordes completos (390 × 664): las categorías y las tarjetas de box a la vista terminan dentro de su contenedor con scroll, con aire abajo y arriba (${px(r.categorias.abajo)} y ${px(r.tarjetas.abajo)} px)`,
      Object.values(r).every(x => x.aLaVista > 0 && x.abajo >= 0.5 && x.arriba >= 0.5), JSON.stringify(r));
  }

  // 16. Club sin solapes: el final de cada renglón de la lista queda a la izquierda del teléfono (de su caja, ya girada)
  {
    const malas = [], aire = [];
    for (const [w, h] of [[390, 664], [360, 672]]) {
      const { ctx, page } = await abrir('/', w, h);
      const r = await page.evaluate(() => {
        const tel = document.querySelector('.hm-tel-1').getBoundingClientRect();
        return [...document.querySelectorAll('.hm-club-lista li > span')].map(s => {
          const rg = document.createRange(); rg.selectNodeContents(s);
          return { renglon: s.textContent.trim(), aire: Math.round((tel.left - Math.max(...[...rg.getClientRects()].map(x => x.right))) * 10) / 10 };
        });
      });
      await ctx.close();
      const minimo = Math.min(...r.map(x => x.aire));
      aire.push(`${w} × ${h}, ${String(minimo).replace('.', ',')} px`);
      if (r.length !== 3 || !(minimo > 0)) malas.push(`${w}×${h} ${JSON.stringify(r)}`);
    }
    check(`16. Club sin solapes: cada renglón de la lista termina a la izquierda del teléfono (aire mínimo: ${aire.join('; ')})`, malas.length === 0, malas.join(' · '));
  }
} catch (e) {
  check('el humo corrió entero', false, e?.stack ?? String(e));
} finally {
  await browser.close();
  servidor.close();
}

const fallas = results.filter(ok => !ok).length;
console.log(fallas ? `\n${fallas} chequeo(s) con falla` : `\nTodo OK (${results.length} chequeos)`);
process.exit(fallas ? 1 : 0);
