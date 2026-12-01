#!/usr/bin/env node
// Humo de "Socio nuevo 2: hora de Argentina, ajustes del primer mes y cava personal para cada socio". Local en Chromium, SIN Airtable real y con
// el reloj simulado el 30/11/2026 a las 23:30 de Argentina (2026-12-01 02:30 UTC) en el navegador y en las funciones: api/cava, api/montos,
// api/juntadas y api/admin-cavas corren de verdad sobre una base en memoria; sólo /api/auth está simulado.
//   NODE_OPTIONS=--max-old-space-size=8192 npx vite build && node scripts/check-socio-nuevo2.mjs
//   1. individual con cuota y cuotas pagas hasta noviembre: "Al día" (sin "Debe") y "ESTE MES · NOVIEMBRE 2026"; una con "Saldo desde"
//      diciembre: "TU PRIMER MES · DICIEMBRE 2026", "Estamos eligiendo tus vinos de diciembre." y ninguna deuda
//   2. Inicio con compras de otros meses y nada en noviembre: "Estamos eligiendo tus vinos de noviembre."; "Lo último que abriste" con el borde
//      de las tarjetas claras; con 1 cepa, 1 región y 1 bodega, las tarjetas dicen "1 cepa", "1 región" y "1 bodega"
//   3. Valor sin compras del club: sin cuota, "Quiero empezar" bordó y 14 px hasta la línea de botellas de afuera; con cuota, 10 px entre el
//      título y el texto y sin margen bajo el último renglón
//   4. Consumos de una individual: con botellas y sin aperturas, la tarjeta vacía; con aperturas, 16 px o menos entre "Tus aperturas" y el primer mes
//   5. Panel: "+ Sumar socio" con la casilla, a una persona sin cava personal, crea la membresía y una cava Individual sin cuota con el número
//      siguiente; a una que ya tiene, nada; una grupal nueva con 2 socios sin cava personal, 3 cavas con números seguidos.
//   Además, a 320, 390 y 1280 px nada se parte, se corta ni se superpone en las pantallas tocadas.
import { chromium } from 'playwright';
import { spawn } from 'child_process';
import { writeFileSync, existsSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath, pathToFileURL } from 'url';
import { tmpdir } from 'os';

// ── el reloj: 30/11/2026 23:30 en Argentina ──
const AHORA = Date.parse('2026-12-01T02:30:00Z');
const DateReal = Date;
class DateFijo extends DateReal { constructor(...a) { if (a.length) super(...a); else super(AHORA); } static now() { return AHORA; } }
globalThis.Date = DateFijo;

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const PUERTO = 4275, BASE = `http://localhost:${PUERTO}`;
Object.assign(process.env, { AIRTABLE_TOKEN: 'pat-de-prueba', AIRTABLE_WRITE_TOKEN: 'pat-de-prueba', SESSION_SECRET: 'clave-de-prueba-local-'.padEnd(40, 'x') });
const check = (n, ok, d = '') => { console.log(`  ${ok ? 'OK   ' : 'FALLA'}  ${n}${ok || !d ? '' : '  →  ' + d}`); return ok; };
const resultados = [];
async function cargarTs(ruta) {
  const { build } = await import('esbuild');
  const r = await build({ entryPoints: [join(ROOT, ruta)], bundle: true, platform: 'node', format: 'esm', write: false });
  const tmp = join(tmpdir(), `sn2-${DateReal.now()}-${Math.random().toString(36).slice(2)}.mjs`);
  writeFileSync(tmp, r.outputFiles[0].text, 'utf8');
  return import(pathToFileURL(tmp).href);
}

// ── la base en memoria ──
const T = { botellas: 'tblZIXNa2Ck3DNCwS', cavas: 'tblMlk7zZG5WreEL5', usuarios: 'tblrs54qDQH1JAHRW', membresias: 'tblETY9OBswoLrsxM', grupos: 'tblfSnuEMHR1Arqbj',
  cambio: 'tbl22foumsLmMopOs', pagos: 'tblcZzM0bfticDCMK', consumos: 'tblvfDCiHNUXo1ZFQ', cepas: 'tblbweXp5Dj6xKL5Q' };
const F = { vino: 'fldUZflAbSpmIdK20', cava: 'fldekIJ54IKI1gd2R', bodega: 'fldsFEvABrBwU5fBn', anada: 'fldKC7gp51yfg7wtF', cepa: 'fldL0kHShpmW0EHc1', region: 'fldB48PO4izRD88LR',
  provincia: 'fld4xdlvVVkMasePd', tipo: 'fldwvWtMUaBgKcsQP', formato: 'fld1BEs0Q3KVb3Na6', cantidad: 'fldm87g7J9lHhI8pM', enGuarda: 'fldMTLDQLjYDZQRa2', consumidas: 'fldD5WKffD2MD03z8',
  origen: 'fldA3mlzf0ZkPy3nM', fecha: 'fld9RAJzfNv0du6iW', pagadoUsd: 'fldv4njMaHOaG2yOY', sugeridoUsd: 'fldDzDpsRhlBVetGQ', pagadoArs: 'fld7kmHUsYsQrMPxv', eq: 'fldesdFFsrv9PXKIM' };
const CV = { nombre: 'fldg3OXbdsSUUX7BR', tipo: 'fld1U9iCxg0ZpHXCW', grupo: 'fldB25kKxMcB1SiHH', usuario: 'fld21IIvt8fvxpIe4', cuota: 'fldfcZ0QRQmCQkWYo', saldoDesde: 'fldspJQEGYiEkmr8J',
  cuotasDesde: 'fldHoennfWz2cEd5t', saldoInicial: 'fldMPx4VJUx6kHPPr', fundacion: 'fld7YahL0rR8m1EpM' };
const M = { usuario: 'fld0RfCA3DA1WMMsH', grupo: 'fldgzZDW42nHsMBpw', rol: 'fldm9E5sqb2n7ncqY', desde: 'flda7ZqecAcLHLyQz' };
const K = { botella: 'fldxtM9Sk5kjFthch', usuario: 'fldmQ1NU9iS7blDBF', cantidad: 'fldst9TObn0RlTmZQ', fecha: 'fld9C1dM0eAorQ2VG' };
const U = { ind: 'recUsrIndiv000002', cat: 'recUsrCatal000003', nuevo: 'recUsrNuevo000004', pres: 'recUsrPresi000005', sinp: 'recUsrSinPe000006', admin: 'recUsrAdmin000001' };
const C = { ind: 'recCavaIndiv00002', cat: 'recCavaCatal00003', nuevo: 'recCavaNuevo00004', grupal: 'recCavaGrupa00005' }, G = 'recGrupoPrueba005';
const usuario = (id, nombre, email, extra = {}) => ({ id, createdTime: '2026-01-01', fields: { fldCyrZEH75CRuq6x: nombre, fldp0uizp9t8JvXCS: email, ...extra } });
let n = 0;
const bot = (cava, vino, cant, origen, fecha, extra = {}) => ({ id: `recBot${String(++n).padStart(11, '0')}`, createdTime: '2026-01-01T00:00:00.000Z', fields: {
  [F.vino]: vino, [F.cava]: [cava], [F.bodega]: 'Bodega Única', [F.anada]: 2020, [F.cepa]: 'Malbec', [F.region]: 'Valle de Uco', [F.provincia]: 'Mendoza', [F.tipo]: 'Tinto',
  [F.formato]: '750', [F.cantidad]: cant, [F.enGuarda]: cant, [F.eq]: cant, [F.origen]: origen, [F.fecha]: fecha, ...extra } });
const compra = (cava, vino, cant, mes) => bot(cava, vino, cant, 'Compra club', `${mes}-05`, { [F.pagadoUsd]: 20, [F.sugeridoUsd]: 30, [F.pagadoArs]: 30000 });
const abierta = compra(C.ind, 'Malbec Abierto', 1, '2026-09');
Object.assign(abierta.fields, { [F.enGuarda]: 0, [F.consumidas]: 1 });
const DB = {
  [T.usuarios]: [usuario(U.ind, 'Socia Al Día', 'ind@example.com'), usuario(U.cat, 'Solo Catálogo', 'cat@example.com'), usuario(U.nuevo, 'Socio Nuevo', 'nuevo@example.com'),
    usuario(U.pres, 'Presi Grupal', 'pres@example.com'), usuario(U.sinp, 'Sin Personal', 'sinp@example.com'), usuario(U.admin, 'Admin Prueba', 'admin@example.com', { fldT2xWZIM0gJ9fMX: true })],
  [T.cavas]: [
    { id: C.ind, createdTime: '2026-01-01', fields: { [CV.nombre]: 'Cava #002', [CV.tipo]: 'Individual', [CV.usuario]: [U.ind], [CV.cuota]: 50, [CV.saldoDesde]: '2026-09-01', [CV.cuotasDesde]: '2026-09-01', [CV.saldoInicial]: 0, [CV.fundacion]: '2026-09-01' } },
    { id: C.cat, createdTime: '2026-01-01', fields: { [CV.nombre]: 'Cava #003', [CV.tipo]: 'Individual', [CV.usuario]: [U.cat], [CV.fundacion]: '2026-11-01' } },
    { id: C.nuevo, createdTime: '2026-01-01', fields: { [CV.nombre]: 'Cava #004', [CV.tipo]: 'Individual', [CV.usuario]: [U.nuevo], [CV.cuota]: 50, [CV.saldoDesde]: '2026-12-01', [CV.cuotasDesde]: '2026-12-01', [CV.saldoInicial]: 0, [CV.fundacion]: '2026-11-01' } },
    { id: C.grupal, createdTime: '2026-01-01', fields: { [CV.nombre]: 'Cava #005', [CV.tipo]: 'Grupal', [CV.grupo]: [G], [CV.cuota]: 100, [CV.saldoDesde]: '2026-10-01', [CV.cuotasDesde]: '2026-10-01', [CV.saldoInicial]: 0, [CV.fundacion]: '2026-10-01' } },
  ],
  [T.grupos]: [{ id: G, createdTime: '2026-01-01', fields: { fldjqRJpQIlTf59lm: 'Club EDB #005', fldAZwiCdDJ9GJ6jF: 'Los de Prueba' } }],
  [T.membresias]: [{ id: 'recMembPrueba0005', createdTime: '2026-01-01', fields: { [M.usuario]: [U.pres], [M.grupo]: [G], [M.rol]: 'Presidente', [M.desde]: '2026-10-01' } }],
  [T.botellas]: [compra(C.ind, 'Malbec Uno', 6, '2026-10'), abierta, ...[13, 12].map((c, i) => bot(C.cat, `De casa ${i + 1}`, c, 'Aporte socio', '2026-11-02'))],
  [T.consumos]: [{ id: 'recConsumo0000001', createdTime: '2026-10-10T00:00:00.000Z', fields: { [K.botella]: [abierta.id], [K.usuario]: [U.ind], [K.cantidad]: 1, [K.fecha]: '2026-10-10' } }],
  [T.pagos]: ['2026-09', '2026-10', '2026-11'].map((m, i) => ({ id: `recPagoPrueba0${i}0`, createdTime: '2026-01-01', fields: { fld9B3IZ66qOjuouE: [U.ind], fldciEiLnBClJtUkE: [C.ind], fld4JYsBwnHIm8Kzg: m, fld7jwNYiW1LOOGBv: 50 } })),
  [T.cepas]: [{ id: 'recCepaMalbec0001', createdTime: '2026-01-01', fields: { fldedJH3bv4izXH8q: 'Malbec', fldhH9LGqQuxblPlQ: true, fld2NfAjkEZfXCic1: '#6B1E2E' } }],
  [T.cambio]: ['2026-09', '2026-10', '2026-11', '2026-12'].map((m, i) => ({ id: `recCambio00000${i}0`, createdTime: '2026-01-01', fields: { fldQqnVlVgkMedg35: m, fldUQpfvTQ5CzYSDC: 1570 } })),
};
let seq = 0;
const fetchReal = globalThis.fetch;
globalThis.fetch = async (url, init = {}) => {
  const u = new URL(String(url));
  if (u.hostname === 'localhost') return fetchReal(url, init);
  const resp = (j, status = 200) => new Response(JSON.stringify(j), { status, headers: { 'Content-Type': 'application/json' } });
  if (u.hostname !== 'api.airtable.com') return resp({ error: 'sin red en la prueba' }, 503);
  if (u.pathname.includes('/meta/')) return resp({ tables: [] });
  const tabla = u.pathname.split('/')[3], metodo = init.method ?? 'GET';
  DB[tabla] ??= [];
  if (metodo === 'GET') {
    const fm = u.searchParams.get('filterByFormula') ?? '';
    const ids = [...fm.matchAll(/RECORD_ID\(\)='(rec\w+)'/g)].map(m => m[1]);
    return resp({ records: JSON.parse(JSON.stringify(DB[tabla].filter(r => (ids.length ? ids.includes(r.id) : true)))) });
  }
  if (metodo === 'DELETE') return resp({ error: 'la prueba no borra' }, 500);
  const out = [];
  for (const rec of JSON.parse(init.body).records) {
    let r;
    if (metodo === 'PATCH') { r = DB[tabla].find(x => x.id === rec.id); Object.assign(r.fields, rec.fields); }
    else { r = { id: `recNuevoPrueba${String(++seq).padStart(3, '0')}`, createdTime: new Date().toISOString(), fields: { ...rec.fields } }; DB[tabla].push(r); }
    out.push(r);
  }
  return resp({ records: out });
};
const S = await cargarTs('api/_lib/sesion.ts');
const H = { '/api/cava': (await cargarTs('api/cava.ts')).default, '/api/montos': (await cargarTs('api/montos.ts')).default, '/api/juntadas': (await cargarTs('api/juntadas.ts')).default,
  '/api/admin-cavas': (await cargarTs('api/admin-cavas.ts')).default };
const cookieDe = id => `${S.COOKIE_SESION}=${encodeURIComponent(S.firmar({ u: id, x: Date.now() + 3600_000 }, 'sesion'))}`;
async function llamar(ruta, quien, method, query, body) {
  let estado = 200, cuerpo = null;
  await H[ruta]({ method, query, headers: { cookie: cookieDe(quien) }, body }, { setHeader() {}, status(e) { estado = e; return this; }, json(b) { cuerpo = b; return this; }, end() { return this; } });
  return { estado, cuerpo };
}
const cavaDe = (nombre, id, tipo, dueno, titulo, propia = true) => ({ id, nombre, tipo, miembros: 1, propia, dueno, titulo, avatar: false, puedeAvatar: false });
const SESIONES = {
  [U.ind]: { sesion: true, usuario: { nombre: 'Socia Al Día', email: 'ind@example.com', admin: false }, cavas: [cavaDe('Cava #002', C.ind, 'Individual', 'Socia Al Día', 'Cava personal')] },
  [U.cat]: { sesion: true, usuario: { nombre: 'Solo Catálogo', email: 'cat@example.com', admin: false }, cavas: [cavaDe('Cava #003', C.cat, 'Individual', 'Solo Catálogo', 'Cava personal')] },
  [U.nuevo]: { sesion: true, usuario: { nombre: 'Socio Nuevo', email: 'nuevo@example.com', admin: false }, cavas: [cavaDe('Cava #004', C.nuevo, 'Individual', 'Socio Nuevo', 'Cava personal')] },
  [U.admin]: { sesion: true, usuario: { nombre: 'Admin Prueba', email: 'admin@example.com', admin: true }, cavas: [cavaDe('Cava #002', C.ind, 'Individual', 'Socia Al Día', 'Cava personal', false)] },
};

const srv = spawn(process.execPath, [join(ROOT, 'node_modules', 'vite', 'bin', 'vite.js'), 'preview', '--port', String(PUERTO), '--strictPort'], { cwd: ROOT, stdio: 'ignore' });
let browser;
try {
  for (let i = 0; i < 40; i++) { try { if ((await fetchReal(BASE)).ok) break; } catch {} await new Promise(r => setTimeout(r, 500)); }
  try { browser = await chromium.launch({ headless: true }); } catch (e) { if (existsSync('/opt/pw-browsers/chromium')) browser = await chromium.launch({ headless: true, executablePath: '/opt/pw-browsers/chromium' }); else throw e; }
  const abrir = async (quien, hash, espera, ancho = 390) => {
    const ctx = await browser.newContext({ viewport: { width: ancho, height: 900 }, timezoneId: 'America/Argentina/Buenos_Aires' });
    await ctx.clock.setFixedTime(new DateReal(AHORA));
    await ctx.addInitScript(id => { try { localStorage.setItem('edb_cava', id); } catch {} }, SESIONES[quien].cavas[0].id);
    await ctx.route('**/api/**', async r => {
      const u = new URL(r.request().url());
      if (u.pathname === '/api/auth') return r.fulfill({ json: SESIONES[quien] });
      if (H[u.pathname]) {
        const query = Object.fromEntries(u.searchParams), body = r.request().postData() ? JSON.parse(r.request().postData()) : undefined;
        const x = await llamar(u.pathname, quien, r.request().method(), query, body);
        return r.fulfill({ status: x.estado, json: x.cuerpo });
      }
      return r.fulfill({ status: 404, json: { error: 'no hay' } });
    });
    const p = await ctx.newPage();
    await p.goto(`${BASE}/club/cava${hash}`, { waitUntil: 'domcontentloaded' });
    await p.waitForSelector('.appbar, [data-pantalla="admin"]', { timeout: 40000 }).catch(() => {});
    await p.waitForTimeout(1500);
    if (hash && !p.url().endsWith(hash)) await p.evaluate(h => { location.hash = h; }, hash);
    await p.waitForSelector(espera, { timeout: 40000 });
    await p.waitForTimeout(800);
    return { ctx, p };
  };
  const ir = async (p, hash, espera) => { await p.evaluate(h => { location.hash = h; }, hash); await p.waitForSelector(espera, { timeout: 30000 }); await p.waitForTimeout(600); };
  const texto = (p, sel) => p.evaluate(s => document.querySelector(s)?.textContent ?? null, sel);
  const hay = (p, sel) => p.evaluate(s => !!document.querySelector(s), sel);
  // a un ancho: nada en dos renglones (de los que van en uno), nada cortado con "…", nada fuera de su caja y nada encimado
  const medir = (p, sels) => p.evaluate(sels => {
    const R = e => e.getBoundingClientRect();
    // un solo renglón: todos los pedazos de texto caben en el alto del más alto (un número grande y una palabra chica al lado son un renglón)
    const una = e => { const w = document.createTreeWalker(e, NodeFilter.SHOW_TEXT), rs = [];
      for (let t = w.nextNode(); t; t = w.nextNode()) { const rg = document.createRange(); rg.selectNodeContents(t); for (const r of rg.getClientRects()) if (r.width > 0) rs.push(r); }
      if (rs.length < 2) return true;
      const alto = Math.max(...rs.map(r => r.height)), arriba = Math.min(...rs.map(r => r.top)), abajo = Math.max(...rs.map(r => r.bottom));
      return abajo - arriba <= alto * 1.4; };
    const cajas = [...document.querySelectorAll(sels.cajas)];
    const fuera = cajas.flatMap(c => [...c.querySelectorAll('*')].filter(e => R(e).width > 0 && R(e).right > R(c).right + 1).map(e => (e.textContent || e.className).slice(0, 30)));
    const celdas = [...document.querySelectorAll('[data-cm="mes"] .cc-t')].map(R);
    return { partidos: [...document.querySelectorAll(sels.unaLinea)].filter(e => !una(e)).map(e => e.textContent),
      cortadas: [...document.querySelectorAll(sels.sinCortar)].filter(e => e.scrollWidth > e.clientWidth + 1).map(e => e.textContent), fuera,
      pisadas: celdas.some((a, i) => celdas.some((b, j) => i < j && a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1)),
      scroll: document.documentElement.scrollWidth > innerWidth };
  }, sels);

  // ── 1 · cuotas al día y el primer mes futuro ──
  const { ctx: c1, p: p1 } = await abrir(U.ind, '#compras', '[data-cm="mes"] [data-cm="rot"]');
  const ind = { rot: await texto(p1, '[data-cm="mes"] [data-cm="rot"]'), cuotas: await texto(p1, '[data-cm="cuotas"]') };
  await c1.close();
  const { ctx: c1b, p: p1b } = await abrir(U.nuevo, '#compras', '[data-cm="mes"] [data-cm="rot"]');
  const nue = { rot: await texto(p1b, '[data-cm="mes"] [data-cm="rot"]'), eligiendo: await texto(p1b, '[data-cm="eligiendo"]'), cuotas: await texto(p1b, '[data-cm="cuotas"]'), body: await p1b.evaluate(() => document.body.innerText) };
  await c1b.close();
  resultados.push(check('1. el 30/11 a las 23:30: la individual con cuotas pagas hasta noviembre está "al día" y dice "ESTE MES · NOVIEMBRE 2026"; la que arranca en diciembre dice "TU PRIMER MES · DICIEMBRE 2026", "Estamos eligiendo tus vinos de diciembre." y no debe nada',
    /^ESTE MES · NOVIEMBRE 2026/.test(ind.rot ?? '') && /al día/i.test(ind.cuotas ?? '') && !/Deb/.test(ind.cuotas ?? '')
      && /^TU PRIMER MES · DICIEMBRE 2026/.test(nue.rot ?? '') && nue.eligiendo === 'Estamos eligiendo tus vinos de diciembre.' && !/Deb[ei]s? \d|Debés|Debe /.test(nue.body),
    JSON.stringify({ ind, nue: { ...nue, body: undefined } })));

  // ── 2 · el Inicio ──
  const { ctx: c2, p: p2 } = await abrir(U.ind, '', '[data-compras-estado="eligiendo"]');
  const ini = await p2.evaluate(() => {
    const j = document.querySelector('.junta'), raiz = getComputedStyle(document.querySelector('.club-root'));
    const card = id => document.querySelector(`.sec-card.t-${id}`)?.innerText.replace(/\s+/g, ' ') ?? '';
    return { caja: document.querySelector('[data-compras-estado="eligiendo"]')?.textContent, titulo: document.querySelector('.junta-t')?.textContent,
      borde: j ? getComputedStyle(j).borderTopColor : null, linea: (() => { const d = document.createElement('div'); d.style.color = raiz.getPropertyValue('--card-linea'); document.body.appendChild(d); const c = getComputedStyle(d).color; d.remove(); return c; })(),
      foto: !!document.querySelector('.junta-foto'), cepas: card('bordo'), geo: card('oliva') };
  });
  await c2.close();
  resultados.push(check('2. Inicio: "Estamos eligiendo tus vinos de noviembre."; "Lo último que abriste" sin foto y con el borde de las tarjetas claras; las tarjetas dicen "1 cepa", "1 región" y "1 bodega de 1 país"',
    ini.caja === 'Estamos eligiendo tus vinos de noviembre.' && /^Lo último que abriste · octubre 2026/.test(ini.titulo ?? '') && !ini.foto && ini.borde === ini.linea
      && /\b1 cepa\b/.test(ini.cepas) && !/1 cepas/.test(ini.cepas) && /\b1 región\b/.test(ini.geo) && /\b1 bodega de 1 país\b/.test(ini.geo), JSON.stringify(ini)));

  // ── 3 · Valor sin compras del club ──
  const medirValor = p => p.evaluate(() => {
    const c = document.querySelector('[data-vi="sin-compras"]'), R = e => e.getBoundingClientRect(), hijos = [...c.children];
    const t = c.querySelector('.tv-t'), x = c.querySelector('.col-rel-txt'), b = c.querySelector('.col-rel-btn'), af = c.querySelector('[data-vi="afuera"]'), ult = hijos[hijos.length - 1];
    return { fondo: b ? getComputedStyle(b).backgroundColor : null, color: b ? getComputedStyle(b).color : null, icono: !!b?.querySelector('svg'), txtBoton: b?.textContent ?? null,
      btnAfuera: b && af ? Math.round(R(af).top - R(b).bottom) : null, tituloTexto: Math.round(R(x).top - R(t).bottom),
      ultMargen: getComputedStyle(ult).marginBottom, pie: Math.round(R(c).bottom - R(ult).bottom), relleno: Math.round(parseFloat(getComputedStyle(c).paddingBottom) + parseFloat(getComputedStyle(c).borderBottomWidth)) };
  });
  const { ctx: c3, p: p3 } = await abrir(U.cat, '#valor', '[data-vi="sin-compras"]');
  const sinCuota = await medirValor(p3);
  await c3.close();
  const { ctx: c3b, p: p3b } = await abrir(U.nuevo, '#valor', '[data-vi="sin-compras"]');
  const conCuota = await medirValor(p3b);
  await c3b.close();
  resultados.push(check('3. Valor sin compras: sin cuota, "Quiero empezar" bordó con letra crema y sin ícono, a 14 px de "Tus 25 botellas de afuera…"; con cuota, 10 px entre el título y el texto y el último renglón sin margen (queda el relleno)',
    sinCuota.fondo === 'rgb(107, 30, 46)' && sinCuota.color === 'rgb(255, 248, 236)' && !sinCuota.icono && sinCuota.txtBoton === 'Quiero empezar' && sinCuota.btnAfuera === 14
      && conCuota.tituloTexto === 10 && conCuota.ultMargen === '0px' && conCuota.pie === conCuota.relleno, JSON.stringify({ sinCuota, conCuota })));

  // ── 4 · Consumos de una individual ──
  const { ctx: c4, p: p4 } = await abrir(U.cat, '#consumos', '[data-cons="vacio-individual"]');
  const vacio = await texto(p4, '[data-cons="vacio-individual"]');
  await c4.close();
  const { ctx: c4b, p: p4b } = await abrir(U.ind, '#consumos', '.ji-mes');
  const hueco = await p4b.evaluate(() => { const cab = document.querySelector('[data-cons="cab-juntadas"]'), m = document.querySelector('.ji-mes'); return Math.round(m.getBoundingClientRect().top - cab.getBoundingClientRect().bottom); });
  const relleno = await p4b.evaluate(() => getComputedStyle(document.querySelector('.ji-mes')).paddingTop);
  await c4b.close();
  resultados.push(check('4. Consumos: con botellas y sin aperturas, la tarjeta vacía ("Todavía no abriste botellas. Cuando abras una, tocá «+ Abrir botella» y puntuala."); con aperturas, 16 px o menos entre "Tus aperturas" y el primer mes',
    vacio === 'Todavía no abriste botellas. Cuando abras una, tocá «+ Abrir botella» y puntuala.' && hueco >= 0 && hueco <= 16 && relleno === '0px', JSON.stringify({ vacio, hueco, relleno })));

  // ── 5 · el panel ──
  const cavasAntes = DB[T.cavas].length;
  const { ctx: c5, p: p5 } = await abrir(U.admin, `#admin/${C.grupal}`, 'button.cm-link');
  await p5.locator('button.cm-link', { hasText: '+ Sumar socio' }).click();
  await p5.waitForSelector('[data-adm="casilla-personal"]');
  const casilla = { tildada: await p5.locator('[data-adm="casilla-personal"] input').isChecked(), txt: await texto(p5, '[data-adm="casilla-personal"]') };
  await p5.locator('.ses-sheet select.ses-input').first().selectOption(U.sinp);
  await p5.locator('.ses-sheet button[type="submit"]').click();
  await p5.waitForFunction(() => !document.querySelector('.ses-sheet'), null, { timeout: 15000 }).catch(() => {});
  await p5.waitForTimeout(800);
  const memb = DB[T.membresias].some(m => m.fields[M.usuario]?.[0] === U.sinp && m.fields[M.grupo]?.[0] === G);
  const nuevaPersonal = DB[T.cavas].filter(c => c.fields[CV.usuario]?.[0] === U.sinp);
  const tambien = await p5.evaluate(() => [...document.querySelectorAll('.adm-socio-n')].map(e => e.textContent).find(t => /Sin Personal/.test(t)) ?? '');
  await c5.close();
  // a una persona que ya tiene cava personal (la de la cava #002): membresía sí, cava nueva no
  const cavasMedio = DB[T.cavas].length;
  const r2 = await llamar('/api/admin-cavas', U.admin, 'POST', { action: 'addSocio' }, { cava: C.grupal, usuario: U.ind, rol: 'Miembro', personal: true });
  const nadaNuevo = DB[T.cavas].length === cavasMedio && DB[T.membresias].some(m => m.fields[M.usuario]?.[0] === U.ind);
  // una grupal nueva con 2 socios nuevos: la grupal y las 2 personales, con números seguidos
  const r3 = await llamar('/api/admin-cavas', U.admin, 'POST', { action: 'createCava' }, { tipo: 'grupal', nombre: 'Los Nuevos', fundacion: '2026-11', cuotasDesde: '2026-12', saldoDesde: '2026-12', saldoInicial: 0, cuotaUsd: 100,
    personales: true, socios: [{ nuevo: { nombre: 'Ana Nueva', email: 'ana@example.com' }, rol: 'Presidente' }, { nuevo: { nombre: 'Beto Nuevo', email: 'beto@example.com' }, rol: 'Miembro' }] });
  const nuevas = DB[T.cavas].slice(cavasMedio).map(c => ({ nombre: c.fields[CV.nombre], tipo: c.fields[CV.tipo], cuota: c.fields[CV.cuota] ?? null, titular: c.fields[CV.usuario]?.[0] ?? null }));
  const nombresU = Object.fromEntries(DB[T.usuarios].map(u => [u.id, u.fields.fldCyrZEH75CRuq6x]));
  const p = nuevaPersonal[0]?.fields ?? {};
  resultados.push(check('5. Panel: la casilla viene tildada; "+ Sumar socio" a «Sin Personal» crea la membresía y la «Cava #006» Individual sin cuota (y la ficha dice "también en #006"); a quien ya tiene cava personal, nada; una grupal nueva con 2 socios: #007 (grupal), #008 y #009 (personales, en orden)',
    casilla.tildada && /Abrirle su cava personal \(solo catálogo\)/.test(casilla.txt ?? '') && /Si ya tiene una, no se abre otra\./.test(casilla.txt ?? '')
      && memb && nuevaPersonal.length === 1 && p[CV.nombre] === 'Cava #006' && p[CV.tipo] === 'Individual' && p[CV.cuota] == null && p[CV.fundacion] === '2026-11-01' && /también en #006/.test(tambien)
      && cavasMedio === cavasAntes + 1 && r2.estado === 200 && nadaNuevo && r3.estado === 200 && !r3.cuerpo.avisoPersonal
      && JSON.stringify(nuevas.map(c => [c.nombre, c.tipo, c.cuota, c.titular ? nombresU[c.titular] : null])) === JSON.stringify([['Cava #007', 'Grupal', 100, null], ['Cava #008', 'Individual', null, 'Ana Nueva'], ['Cava #009', 'Individual', null, 'Beto Nuevo']]),
    JSON.stringify({ casilla, memb, personal: p, tambien, r2: r2.estado, nadaNuevo, r3: r3.cuerpo, nuevas })));

  // ── los anchos ──
  const vistas = {};
  const PANTALLAS = [
    [U.ind, '', '[data-compras-estado="eligiendo"]', { unaLinea: '.junta-t, .compra-msg, .pf-name small', sinCortar: '.pf-name small', cajas: '.junta, .sum-cards, .ficha-fila' }, 'inicio'],
    [U.nuevo, '#compras', '[data-cm="mes"] [data-cm="rot"]', { unaLinea: '[data-cm="mes"] .cc-t span, [data-cm="mes"] .cc-t b', sinCortar: '[data-cm="mes"] .cc-t b', cajas: '[data-cm="mes"], [data-cm="cuotas"]' }, 'primer-mes'],
    [U.cat, '#valor', '[data-vi="sin-compras"]', { unaLinea: '.col-rel-btn', sinCortar: '.col-rel-btn', cajas: '[data-vi="sin-compras"]' }, 'valor'],
    [U.ind, '#consumos', '.ji-mes', { unaLinea: '.cs-titulo, .ji-mes h3', sinCortar: '.cs-titulo', cajas: '.ji' }, 'consumos'],
  ];
  for (const w of [320, 390, 1280]) for (const [quien, hash, espera, sels, k] of PANTALLAS) {
    const { ctx, p: pw } = await abrir(quien, hash, espera, w);
    vistas[`${k}${w}`] = await medir(pw, sels);
    await ctx.close();
  }
  // "Estamos eligiendo tus vinos de {mes}." de la caja del Inicio, como el de la tarjeta del mes: a 320 px puede ir en dos renglones
  const eligiendo320 = (vistas.inicio320?.partidos ?? []).filter(t => /^Estamos eligiendo/.test(t));
  if (vistas.inicio320) vistas.inicio320.partidos = vistas.inicio320.partidos.filter(t => !/^Estamos eligiendo/.test(t));
  const malas = Object.entries(vistas).filter(([, v]) => v.partidos.length || v.cortadas.length || v.fuera.length || v.pisadas || v.scroll);
  console.log(`  ${malas.length ? 'FALLA' : 'OK   '}  anchos: a 320, 390 y 1280 px nada se parte, se corta ni se superpone (Inicio, primer mes de Compras, Valor y Consumos)${eligiendo320.length ? ' · a 320 px «Estamos eligiendo…» del Inicio va en dos renglones, como el de la tarjeta del mes' : ''}${malas.length ? '  →  ' + JSON.stringify(malas) : ''}`);
  if (malas.length) resultados.push(false);
} finally { await browser?.close().catch(() => {}); srv.kill(); }
const ok = resultados.filter(Boolean).length, total = resultados.length;
console.log(`\n${ok}/${total}`);
process.exit(ok === 5 && total === 5 ? 0 : 1);
