#!/usr/bin/env node
// Humo de "Avances 1": la hoja de ruta en /club/avancesapp (local, con mocks: nada contra la base real ni producción).
//
//   NODE_OPTIONS=--max-old-space-size=8192 npx vite build && node scripts/check-avances.mjs
//
// (1) la función que arma la respuesta de hojaDeRuta agrupa por colección, saca meta de "estado" y cuenta las filas rotas;
// (2) GET /api/admin-cavas?action=hojaDeRuta: 401 sin sesión, 403 con un socio que no es Admin, 200 con el Admin;
// (3) un servidor que imita vercel.json devuelve avances.html en /club/avancesapp y club.html en /club/cava;
// (4) Chromium a 320 y 390 px con el endpoint simulado: título, sin scroll horizontal, sin errores; con 401, el botón "Entrar a la app";
// (5) el Panel Admin a 320 y 390 px: la pestaña "Hoja de ruta" entre "Vinos" y "Compras", igual a "Vinos", sin salirse; tocarla abre la hoja de ruta.
import { chromium } from 'playwright';
import http from 'http';
import { readFileSync, writeFileSync, existsSync, statSync } from 'fs';
import { join, dirname, extname } from 'path';
import { fileURLToPath, pathToFileURL } from 'url';
import { tmpdir } from 'os';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DIST = join(ROOT, 'dist');
if (!existsSync(join(DIST, 'avances.html'))) { console.error('Falta dist/avances.html: corré antes npx vite build'); process.exit(1); }
Object.assign(process.env, { AIRTABLE_TOKEN: 'pat-de-prueba', AIRTABLE_WRITE_TOKEN: 'pat-de-prueba', SESSION_SECRET: 'clave-de-prueba-local-'.padEnd(40, 'x') });

const results = [];
const check = (n, ok, d = '') => { results.push(ok); console.log(`  ${ok ? 'OK   ' : 'FALLA'}  ${n}${ok || !d ? '' : '  →  ' + d}`); };

async function cargar(ruta) {
  const { build } = await import('esbuild');
  const r = await build({ entryPoints: [join(ROOT, ruta)], bundle: true, platform: 'node', format: 'esm', write: false });
  const tmp = join(tmpdir(), `av-${Date.now()}-${Math.random().toString(36).slice(2)}.mjs`);
  writeFileSync(tmp, r.outputFiles[0].text, 'utf8');
  return import(pathToFileURL(tmp).href);
}

// ── Airtable simulado: dos usuarios (un Admin y un socio) y unas filas de la hoja de ruta ──
const ADMIN = 'recAdminPrueba001', SOCIO = 'recSocioPrueba001';
const U = { n: 'fldCyrZEH75CRuq6x', e: 'fldp0uizp9t8JvXCS', a: 'fldT2xWZIM0gJ9fMX' };
const USUARIOS = [{ id: ADMIN, fields: { [U.n]: 'Admin de prueba', [U.e]: 'admin@example.com', [U.a]: true } }, { id: SOCIO, fields: { [U.n]: 'Socio de prueba', [U.e]: 'socio@example.com' } }];
const HR = { c: 'fldjrDj13WOj296Dj', k: 'fldwmG2i3mxA81jGv', d: 'fldZgIgVfYrmHnrlL' };
const fila = (i, clave, coleccion, datos) => ({ id: `recHoja${String(i).padStart(9, '0')}`, fields: { [HR.c]: clave, [HR.k]: coleccion, [HR.d]: datos } });
const FILAS = [
  fila(1, 'a1', 'items', '{"titulo":"Uno","version":"v1","peso":3}'), fila(2, 'a2', 'items', '{"titulo":"Dos","version":"v2"}'),
  fila(3, 'b1', 'bloques', '{"nombre":"Bloque","version":"v1"}'), fila(4, 'h1', 'hitos', '{"titulo":"Hito","fecha":"2026-12-01"}'),
  fila(5, 'm1', 'movimientos', '{"texto":"Algo","fecha":"2026-12-02"}'), fila(6, 'estado', 'meta', '{"bajada":"Va bien"}'),
  fila(7, 'roto', 'items', '{"titulo": roto'),
];
const fetchReal = globalThis.fetch;
globalThis.fetch = async (url, init) => {
  const u = new URL(String(url));
  if (u.hostname !== 'api.airtable.com') return fetchReal(url, init);
  const resp = j => new Response(JSON.stringify(j), { status: 200, headers: { 'Content-Type': 'application/json' } });
  const tabla = u.pathname.split('/')[3];
  if (tabla === 'tblZ29fPyOumPgoHK') return resp({ records: FILAS });
  const id = /RECORD_ID\(\)='([A-Za-z0-9]+)'/.exec(u.searchParams.get('filterByFormula') ?? '')?.[1];
  return resp({ records: USUARIOS.filter(x => x.id === id) });
};

const { armarHojaDeRuta } = await cargar('api/_lib/hoja-ruta.ts');
const admin = (await cargar('api/admin-cavas.ts')).default;
const S = await cargar('api/_lib/sesion.ts');
const cookieDe = id => `${S.COOKIE_SESION}=${encodeURIComponent(S.firmar({ u: id, x: Date.now() + 3600_000 }, 'sesion'))}`;
async function llamar(cookie) {
  let estado = 200, cuerpo = null;
  const res = { setHeader() {}, status(e) { estado = e; return this; }, json(b) { cuerpo = b; return this; } };
  await admin({ method: 'GET', query: { action: 'hojaDeRuta' }, headers: cookie ? { cookie } : {}, body: {} }, res);
  return { estado, cuerpo };
}

// 1
{
  const r = armarHojaDeRuta(FILAS);
  check('1. armarHojaDeRuta agrupa por colección, saca meta de "estado" y cuenta la fila rota',
    r.items.length === 2 && r.items[0].id === 'a1' && r.items[0].peso === 3 && r.bloques.length === 1 && r.hitos.length === 1 && r.movimientos.length === 1
    && r.meta?.bajada === 'Va bien' && r.errores === 1, JSON.stringify(r));
}
// 2
{
  const sin = await llamar(''), socio = await llamar(cookieDe(SOCIO)), adm = await llamar(cookieDe(ADMIN));
  check('2. hojaDeRuta: 401 sin sesión, 403 con un socio (sin datos), 200 con el Admin',
    sin.estado === 401 && socio.estado === 403 && !socio.cuerpo?.items && adm.estado === 200 && adm.cuerpo?.items?.length === 2, JSON.stringify([sin.estado, socio.estado, adm.estado]));
}

// ── servidor que imita vercel.json ──
const CAVA = { ...JSON.parse(readFileSync(join(ROOT, 'src/club/data/cava-001.json'), 'utf8')), dolar: { mes: '2026-12', valor: 1630 } };
const REESCRITURAS = JSON.parse(readFileSync(join(ROOT, 'vercel.json'), 'utf8')).rewrites
  .map(r => ({ re: new RegExp('^' + r.source.replace(/\(\.\*\)/g, '(.*)') + '$'), destino: r.destination }));
const TIPOS = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.webp': 'image/webp' };
const resolver = ruta => {
  const f = join(DIST, decodeURIComponent(ruta));
  if (f.startsWith(DIST) && existsSync(f) && statSync(f).isFile()) return f;
  const r = REESCRITURAS.find(x => x.re.test(ruta));
  return r ? join(DIST, r.destino) : null;
};
// lo que contesta el endpoint simulado de la hoja de ruta (4 items de la v1: pesos 8 y 3 hechos, 3 y 1 pendientes; 11 de 15 = 73 %)
const HOJA = {
  items: [
    { id: 'i1', titulo: 'Tarea uno', version: 'v1', bloque: 'b1', peso: 8, estado: 'hecho', fecha: '2026-12-10', orden: 1 },
    { id: 'i2', titulo: 'Tarea dos', version: 'v1', bloque: 'b1', peso: 3, estado: 'hecho', fecha: '2026-12-11', orden: 2 },
    { id: 'i3', titulo: 'Tarea tres', version: 'v1', bloque: 'b1', peso: 3, estado: 'pend', quien: ['Santiago'], proximo: 1, plazo: '2026-12-20', orden: 3 },
    { id: 'i4', titulo: 'Tarea cuatro', version: 'v1', bloque: 'b1', peso: 1, estado: 'pend', quien: ['Claude'], orden: 4 },
  ],
  bloques: [{ id: 'b1', nombre: 'Bloque de prueba', version: 'v1', color: '#C8922A', orden: 1 }],
  hitos: [{ id: 'h1', titulo: 'Se armó la hoja', fecha: '2026-12-05', estado: 'hecho' }],
  movimientos: [{ id: 'm1', texto: 'Un movimiento', fecha: '2026-12-12' }],
  meta: { bajada: 'Falta poco.', hito: 'Abre la cava', hitoFecha: '2027-03-01T15:00:00', actualizado: '2026-12-18' }, errores: 0,
};
let hoja = () => ({ status: 200, body: HOJA });
const SESION_ADMIN = { sesion: true, usuario: { nombre: 'Admin de prueba', email: 'admin@example.com', admin: true }, cavas: [] };
const LISTA_VACIA = { dolar: { mes: '2026-12', valor: 1630 }, mesHoy: '2026-12', porRevisar: 0, vinosPorRevisar: 0, cavas: [], cambios: [], usuarios: [],
  totales: { cavas: 0, grupales: 0, individuales: 0, catalogo: 0, socios: 0, cuotaUsd: 0, deudaArs: 0, deudores: 0 } };
const servidor = http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x');
  const json = (e, b) => { res.writeHead(e, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(b)); };
  if (u.pathname === '/api/admin-cavas') { const a = u.searchParams.get('action'); if (a === 'hojaDeRuta') { const h = hoja(); return json(h.status, h.body); } return json(200, a === 'list' ? LISTA_VACIA : {}); }
  if (u.pathname === '/api/cava') return json(200, CAVA);
  if (u.pathname === '/api/auth') return json(200, SESION_ADMIN);
  if (u.pathname.startsWith('/api/')) return json(200, {});
  const f = resolver(u.pathname);
  if (!f) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': TIPOS[extname(f)] ?? 'application/octet-stream' });
  res.end(readFileSync(f));
});
await new Promise(r => servidor.listen(0, r));
const BASE = `http://localhost:${servidor.address().port}`;
const titulo = h => h.match(/<title>([^<]*)<\/title>/)?.[1] ?? null;

let browser;
try {
  // 3
  {
    const a = titulo(await (await fetch(BASE + '/club/avancesapp')).text());
    const c = (await (await fetch(BASE + '/club/cava')).text());
    const club = readFileSync(join(DIST, 'club.html'), 'utf8');
    check('3. /club/avancesapp devuelve avances.html y /club/cava sigue devolviendo club.html', a === 'Hoja de ruta · Club EDB' && c === club, a);
  }

  browser = await chromium.launch();
  const nuevo = async w => {
    const ctx = await browser.newContext({ viewport: { width: w, height: 800 } });
    await ctx.route(u => !u.href.startsWith(BASE), r => r.fulfill({ status: 200, contentType: 'text/javascript', body: '' }));
    const page = await ctx.newPage();
    const errores = [];
    page.on('console', m => { if (m.type() === 'error') errores.push(m.text()); });
    page.on('pageerror', e => errores.push(e.message));
    return { ctx, page, errores };
  };
  const sinScroll = page => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);

  // 4
  {
    const vistos = {};
    for (const w of [320, 390]) {
      const { ctx, page, errores } = await nuevo(w);
      hoja = () => ({ status: 200, body: HOJA });
      await page.goto(BASE + '/club/avancesapp', { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => !document.querySelector('#cuerpo').hidden, null, { timeout: 15000 }).catch(() => {});
      const tit = await page.$eval('#tit', e => e.textContent);
      const ok = await sinScroll(page);
      const erroresOk = errores.length;   // los de la parte con sesión; el 401 de la segunda parte es el esperado
      hoja = () => ({ status: 401, body: { error: 'Entrá con tu mail.' } });
      await page.goto(BASE + '/club/avancesapp', { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => !document.querySelector('#entrar').hidden, null, { timeout: 15000 }).catch(() => {});
      const btn = await page.$eval('#entrar', e => ({ visible: !e.hidden, href: e.getAttribute('href') }));
      await ctx.close();
      vistos[w] = { tit, ok, btn, errores: errores.slice(0, erroresOk) };
    }
    hoja = () => ({ status: 200, body: HOJA });
    const bien = Object.values(vistos).every(v => v.tit === 'La v1 está al 73\u00a0%' && v.ok && v.btn.visible && v.btn.href === '/club/cava' && v.errores.length === 0);
    check('4. la hoja de ruta a 320 y 390 px: "La v1 está al 73 %", sin scroll horizontal ni errores; con 401, el botón "Entrar a la app"', bien, JSON.stringify(vistos));
  }

  // 5
  {
    const vistos = {};
    for (const w of [320, 390]) {
      const { ctx, page, errores } = await nuevo(w);
      await page.goto(BASE + '/club/cava#admin', { waitUntil: 'domcontentloaded' });
      await page.waitForSelector('nav.adm-tabs', { timeout: 30000 });
      const r = await page.evaluate(() => {
        const nav = document.querySelector('nav.adm-tabs'), el = [...nav.children];
        const caja = e => { const b = e.getBoundingClientRect(); return { x: b.x, r: b.right, h: Math.round(b.height * 10) / 10 }; };
        const vinos = el.find(e => e.dataset.adm === 'tab-vinos'), hojaA = nav.querySelector('a[data-adm="tab-hoja"]');
        return { textos: el.map(e => e.textContent.trim()), href: hojaA?.getAttribute('href'), target: hojaA?.getAttribute('target'),
          hVinos: caja(vinos).h, hHoja: hojaA ? caja(hojaA).h : 0, cVinos: getComputedStyle(vinos).color, cHoja: hojaA ? getComputedStyle(hojaA).color : '',
          dentro: el.every(e => caja(e).x >= 0 && caja(e).r <= innerWidth), scrollOk: document.documentElement.scrollWidth <= innerWidth };
      });
      await page.click('a[data-adm="tab-hoja"]');
      await page.waitForURL('**/club/avancesapp');
      await page.waitForFunction(() => document.querySelector('#tit')?.textContent.includes('La v1'), null, { timeout: 15000 }).catch(() => {});
      r.abre = await page.$eval('#tit', e => e.textContent).catch(() => null);
      r.errores = errores;
      await ctx.close();
      vistos[w] = r;
    }
    const bien = Object.values(vistos).every(v => v.textos.join('|') === 'Cavas|Vinos|Hoja de ruta|Compras · Próximamente' && v.href === '/club/avancesapp' && !v.target
      && v.hVinos === v.hHoja && v.cVinos === v.cHoja && v.dentro && v.scrollOk && v.abre === 'La v1 está al 73\u00a0%' && v.errores.length === 0);
    check('5. Panel Admin a 320 y 390 px: "Hoja de ruta" entre Vinos y Compras, igual a "Vinos", sin salirse, y abre la hoja de ruta', bien, JSON.stringify(vistos));
  }
} finally {
  await browser?.close();
  servidor.close();
}

const ok = results.filter(Boolean).length;
console.log(`\n  ${ok}/${results.length} chequeos OK`);
process.exit(ok === results.length ? 0 : 1);
