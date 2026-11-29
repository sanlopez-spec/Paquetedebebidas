#!/usr/bin/env node
// Humo de "Panel Admin 7: catálogo de vinos y «Pasa a {mes}»". Local en Chromium, SIN Airtable real: las APIs de admin-cavas (y el panel) corren
// de verdad sobre una base en memoria; /api/auth, /api/cava y /api/montos están simulados.
//   NODE_OPTIONS=--max-old-space-size=8192 npx vite build && node scripts/check-admin-vinos.mjs
//   1. la pestaña "Vinos" muestra el número de por completar; dos filas del mismo vino y añada en cavas distintas son un solo renglón con el total sumado
//   2. tocar el número abre la hoja con las dos cavas y sus cantidades
//   3. en la ficha, cambiar la cepa y guardar actualiza las dos filas y destilda Datos por revisar; "+ Escribir otra" en Región guarda una región nueva
//   4. catalogo y updateVino dan 403 sin Admin, y updateVino ignora un campo fuera de la lista (Pagado ARS)
//   5. la cuenta del mes en curso dice "Pasa a {mes siguiente}" en la app y en el panel; a 320, 390 y 1280 px nada se parte
import { chromium } from 'playwright';
import { spawn } from 'child_process';
import { readFileSync, writeFileSync, existsSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath, pathToFileURL } from 'url';
import { tmpdir } from 'os';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const PUERTO = 4273, BASE = `http://localhost:${PUERTO}`;
Object.assign(process.env, { AIRTABLE_TOKEN: 'pat-de-prueba', AIRTABLE_WRITE_TOKEN: 'pat-de-prueba', SESSION_SECRET: 'clave-de-prueba-local-'.padEnd(40, 'x') });
const check = (n, ok, d = '') => { console.log(`  ${ok ? 'OK   ' : 'FALLA'}  ${n}${ok || !d ? '' : '  →  ' + d}`); return ok; };
const resultados = [];
async function cargarTs(ruta) {
  const { build } = await import('esbuild');
  const r = await build({ entryPoints: [join(ROOT, ruta)], bundle: true, platform: 'node', format: 'esm', write: false });
  const tmp = join(tmpdir(), `cp-${Date.now()}-${Math.random().toString(36).slice(2)}.mjs`);
  writeFileSync(tmp, r.outputFiles[0].text, 'utf8');
  return import(pathToFileURL(tmp).href);
}
const hoyAR = () => { const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Argentina/Buenos_Aires', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date()).map(x => [x.type, x.value])); return `${p.year}-${p.month}-${p.day}`; };
const HOY = hoyAR();
const REV = 'fldcnmvmIIkUyyYHz';

const mesDe0 = d => { const [y, m] = HOY.slice(0, 7).split('-').map(Number); const i = y * 12 + (m - 1) + d; return `${Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}`; };
const PAGADO = 'fld7kmHUsYsQrMPxv';
// ── la base en memoria ──
const T = { botellas: 'tblZIXNa2Ck3DNCwS', cavas: 'tblMlk7zZG5WreEL5', usuarios: 'tblrs54qDQH1JAHRW', membresias: 'tblETY9OBswoLrsxM', grupos: 'tblfSnuEMHR1Arqbj',
  consumos: 'tblvfDCiHNUXo1ZFQ', puntajes: 'tblzC35aynQwytHMS' };
const F = { vino: 'fldUZflAbSpmIdK20', cava: 'fldekIJ54IKI1gd2R', bodega: 'fldsFEvABrBwU5fBn', anada: 'fldKC7gp51yfg7wtF', cepa: 'fldL0kHShpmW0EHc1', region: 'fldB48PO4izRD88LR',
  provincia: 'fld4xdlvVVkMasePd', tipo: 'fldwvWtMUaBgKcsQP', formato: 'fld1BEs0Q3KVb3Na6', cantidad: 'fldm87g7J9lHhI8pM', enGuarda: 'fldMTLDQLjYDZQRa2', posicion: 'fldTTRSLJDOLXafQe',
  vivino: 'fldWS6koVIWrXerQv', origen: 'fldA3mlzf0ZkPy3nM', fecha: 'fld9RAJzfNv0du6iW' };
const K = { botella: 'fldxtM9Sk5kjFthch', usuario: 'fldmQ1NU9iS7blDBF', cantidad: 'fldst9TObn0RlTmZQ', fecha: 'fld9C1dM0eAorQ2VG', notas: 'fld48L6YvyvVt67EW' };
const PARTES = ['fldDao45F0iaAXuv0', 'fldfhwbP6kg5LHuh0', 'fldFBu2Hi1iWfuMs3', 'fld76lAOU6EoZjW06'], TOTAL = 'fldCUb1dAadxM1VCP';
const U = { dueno: 'recUsrDueno000001', socio: 'recUsrSocio000001', admin: 'recUsrAdmin000001', pres: 'recUsrPresi0000001' };
const C = { personal: 'recCavaPersonal01', grupal: 'recCavaGrupal0001' }, G = 'recGrupoPrueba001';
const bot = (id, vino, anada, cant, enGuarda, posicion, extra = {}, cava = C.personal) => ({ id, createdTime: '2026-01-01T00:00:00.000Z', fields: { [F.vino]: vino, [F.cava]: [cava],
  [F.bodega]: 'Bodega', [F.anada]: anada, [F.cepa]: 'Malbec', [F.region]: 'Mendoza', [F.provincia]: 'Mendoza', [F.tipo]: 'Tinto', [F.formato]: '750', [F.cantidad]: cant, [F.enGuarda]: enGuarda,
  [F.origen]: 'Fuera del club', [F.fecha]: '2026-03-01', ...(posicion ? { [F.posicion]: posicion } : {}), ...extra } });
const DB = {
  [T.usuarios]: [
    { id: U.dueno, createdTime: '2026-01-01', fields: { fldCyrZEH75CRuq6x: 'Dueño Prueba', fldp0uizp9t8JvXCS: 'dueno@example.com' } },
    { id: U.socio, createdTime: '2026-01-01', fields: { fldCyrZEH75CRuq6x: 'Socio Prueba', fldp0uizp9t8JvXCS: 'socio@example.com' } },
    { id: U.pres, createdTime: '2026-01-01', fields: { fldCyrZEH75CRuq6x: 'Presi Prueba', fldp0uizp9t8JvXCS: 'presi@example.com' } },
    { id: U.admin, createdTime: '2026-01-01', fields: { fldCyrZEH75CRuq6x: 'Admin Prueba', fldp0uizp9t8JvXCS: 'admin@example.com', fldT2xWZIM0gJ9fMX: true } },
  ],
  [T.cavas]: [
    { id: C.personal, createdTime: '2026-01-01', fields: { fldg3OXbdsSUUX7BR: 'Cava #003', fld1U9iCxg0ZpHXCW: 'Individual', fld21IIvt8fvxpIe4: [U.dueno] } },
    { id: C.grupal, createdTime: '2026-01-01', fields: { fldg3OXbdsSUUX7BR: 'Cava #009', fld1U9iCxg0ZpHXCW: 'Grupal', fldB25kKxMcB1SiHH: [G], fldfcZ0QRQmCQkWYo: 50, fldHoennfWz2cEd5t: `${mesDe0(-1)}-01`, fldspJQEGYiEkmr8J: `${mesDe0(-1)}-01`, fldMPx4VJUx6kHPPr: 0 } },
  ],
  [T.grupos]: [{ id: G, createdTime: '2026-01-01', fields: { fldjqRJpQIlTf59lm: 'Club EDB #009', fldQwFVmww5t8pPox: 1 } }],
  [T.membresias]: [{ id: 'recMembPrueba0001', createdTime: '2026-01-01', fields: { fld0RfCA3DA1WMMsH: [U.socio], fldgzZDW42nHsMBpw: [G], fldm9E5sqb2n7ncqY: 'Miembro' } },
    { id: 'recMembPrueba0002', createdTime: '2026-01-01', fields: { fld0RfCA3DA1WMMsH: [U.pres], fldgzZDW42nHsMBpw: [G], fldm9E5sqb2n7ncqY: 'Presidente' } }],
  [T.botellas]: [
    bot('recBotDosPos00001', 'Dos Lugares Malbec', 2018, 2, 2, 'A3, B5'),
    bot('recBotUnaPos00001', 'Un Lugar Malbec', 2019, 1, 1, 'C1'),
    bot('recBotAbierta0001', 'Abierta Cabernet', 2016, 1, 0, ''),
    bot('recBotRara0000001', 'Rarísimo Syrah', 2020, 2, 2, 'F1', { [F.bodega]: 'Bodega Rara', [F.cepa]: undefined, [F.tipo]: undefined, [F.region]: undefined, [F.provincia]: undefined, [REV]: true, [PAGADO]: 5000 }),
    bot('recBotRara0000002', 'Rarísimo Syrah', 2020, 3, 3, '', { [F.bodega]: 'Bodega Rara', [F.cepa]: undefined, [F.tipo]: undefined, [F.region]: undefined, [F.provincia]: undefined, [REV]: true }, C.grupal),
    bot('recBotCatena00001', 'Catena Alta Malbec', 2019, 6, 6, '', { [F.vivino]: 4.4, [F.origen]: 'Compra club', [F.bodega]: 'Catena Zapata' }, C.grupal),
  ],
  [T.consumos]: [{ id: 'recConsumo0000001', createdTime: '2026-01-01T00:00:00.000Z', fields: { [K.botella]: ['recBotAbierta0001'], [K.usuario]: [U.dueno], [K.cantidad]: 1, [K.fecha]: HOY } }],
  [T.puntajes]: [],
};
let seq = 0, fallarVotar = false;
const escrituras = [];
const fetchReal = globalThis.fetch;
globalThis.fetch = async (url, init = {}) => {
  const u = new URL(String(url));
  if (u.hostname !== 'api.airtable.com') return fetchReal(url, init);
  const resp = (j, status = 200) => new Response(JSON.stringify(j), { status, headers: { 'Content-Type': 'application/json' } });
  if (u.pathname.includes('/meta/')) return resp({ tables: [{ id: T.puntajes, fields: [...PARTES, TOTAL].map(id => ({ id, description: id === TOTAL ? '96-100 extraordinario, 90-95 sobresaliente, 80-89 muy bueno, 70-79 promedio.' : '' })) }] });
  const tabla = u.pathname.split('/')[3], metodo = init.method ?? 'GET';
  DB[tabla] ??= [];
  if (metodo === 'GET') {
    const fm = u.searchParams.get('filterByFormula') ?? '';
    const ids = [...fm.matchAll(/RECORD_ID\(\)='(rec\w+)'/g)].map(m => m[1]);
    const sel = DB[tabla].filter(r => (ids.length ? ids.includes(r.id) : true));
    return resp({ records: JSON.parse(JSON.stringify(sel)) });
  }
  if (metodo === 'DELETE') {
    const ids = u.searchParams.getAll('records[]');
    DB[tabla] = DB[tabla].filter(r => !ids.includes(r.id));
    escrituras.push({ metodo, tabla, ids });
    return resp({ records: ids.map(id => ({ id, deleted: true })) });
  }
  const body = JSON.parse(init.body), out = [];
  for (const rec of body.records) {
    escrituras.push({ metodo, tabla, id: rec.id, fields: rec.fields });
    let r;
    if (metodo === 'PATCH') { r = DB[tabla].find(x => x.id === rec.id); Object.assign(r.fields, rec.fields); }
    else { r = { id: `recNuevoPrueba${String(++seq).padStart(3, '0')}`, createdTime: new Date().toISOString(), fields: { ...rec.fields } }; DB[tabla].push(r); }
    if (tabla === T.puntajes) r.fields[TOTAL] = 50 + PARTES.reduce((s, p) => s + (Number(r.fields[p]) || 0), 0);
    if (tabla === T.botellas && metodo === 'POST') r.fields[F.enGuarda] = r.fields[F.cantidad];
    out.push(r);
  }
  return resp({ records: out });
};
const S = await cargarTs('api/_lib/sesion.ts');
const ADM = (await cargarTs('api/admin-cavas.ts')).default;
const cookieDe = id => `${S.COOKIE_SESION}=${encodeURIComponent(S.firmar({ u: id, x: Date.now() + 3600_000 }, 'sesion'))}`;
async function llamar(quien, method, query, body) {
  let estado = 200, cuerpo = null;
  await ADM({ method, query, headers: { cookie: cookieDe(quien) }, body }, { setHeader() {}, status(e) { estado = e; return this; }, json(b) { cuerpo = b; return this; } });
  return { estado, cuerpo };
}
const filaRara = id => DB[T.botellas].find(b => b.id === id).fields;
const SIG = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'][(Number(HOY.slice(5, 7))) % 12];

// ── simulados: /api/cava (la de ejemplo) y /api/montos (la cuenta del mes en curso) ──
const CAVA = JSON.parse(readFileSync(join(ROOT, 'src/club/data/cava-001.json'), 'utf8'));
const HOY_M = HOY.slice(0, 7);
const mesC = (m, o) => ({ mes: m, botellas: 1, cuota: 541800, saldoAnterior: null, saldoInicial: null, arrastre: true, dolar: 1500, ...o });
const MESES = [mesC(mesDe0(-1), { saldoInicial: 0, asignado: 564356, disponible: 541800, queda: -22556, botellas: 15 }), mesC(HOY_M, { saldoAnterior: -22556, asignado: 365000, disponible: 519244, queda: 154244, botellas: 1 })];
const Z = { pagaste: 0, valorHoy: 0, ahorroClub: 0, sumaGuarda: 0 };
const { calcularValor } = await cargarTs('api/_lib/valor.ts');
const MONTOS = { dolar: { mes: HOY_M, valor: 1500 }, compraDe: {}, consumos: [], fueraDelClub: [], posiciones: {},
  compras: { meses: MESES, porMes: {}, filasMes: {}, ultimas: [], club: { botellas: 36, desde: MESES[0].mes, costo: 1, sugerido: 2 }, regalos: [],
    cuotas: { cuotaSocio: 50, desde: MESES[0].mes, alDia: 1, total: 1, socios: [{ id: U.socio, nombre: 'Socio Prueba', alDia: true, meses: 0, debe: 0, aFavor: 0 }], vos: U.socio, mes: HOY_M, cuotaPesos: 77400, guardaPesos: 21700, totalPesos: 99100, enUsd: false } },
  informe: { ...calcularValor([], [], HOY), plan: 'Gran Reserva', topePlan: 40, presupuestoMes: 350, tuParte: { valorCava: 1, compras: 1 } },
  cava: { id: C.grupal, nombre: 'Cava #009', tipo: 'Grupal', miembros: 2 }, total: Z, tuParte: Z, porEtiqueta: {} };
const cavaDe = (nombre, id, tipo, propia = true, dueno = '', titulo = '') => ({ id, nombre, tipo, miembros: 1, propia, dueno, titulo: titulo || nombre, avatar: false, puedeAvatar: false });
const SESIONES = {
  [U.socio]: { sesion: true, usuario: { nombre: 'Socio Prueba', email: 'socio@example.com', admin: false }, cavas: [cavaDe('Cava #009', C.grupal, 'Grupal', true, '', 'Club EDB #009')] },
  [U.admin]: { sesion: true, usuario: { nombre: 'Admin Prueba', email: 'admin@example.com', admin: true }, cavas: [cavaDe('Cava #003', C.personal, 'Individual', false, 'Dueño Prueba', 'Cava personal')] },
};

const srv = spawn(process.execPath, [join(ROOT, 'node_modules', 'vite', 'bin', 'vite.js'), 'preview', '--port', String(PUERTO), '--strictPort'], { cwd: ROOT, stdio: 'ignore' });
let browser;
try {
  for (let i = 0; i < 40; i++) { try { if ((await fetchReal(BASE)).ok) break; } catch {} await new Promise(r => setTimeout(r, 500)); }
  try { browser = await chromium.launch({ headless: true }); } catch (e) { if (existsSync('/opt/pw-browsers/chromium')) browser = await chromium.launch({ headless: true, executablePath: '/opt/pw-browsers/chromium' }); else throw e; }
  const abrir = async (quien, hash, espera, ancho = 390) => {
    const ctx = await browser.newContext({ viewport: { width: ancho, height: 900 } });
    await ctx.addInitScript(id => { try { localStorage.setItem('edb_cava', id); } catch {} }, SESIONES[quien].cavas[0].id);
    await ctx.route('**/api/**', async r => {
      const u = new URL(r.request().url());
      if (u.pathname === '/api/auth') return r.fulfill({ json: SESIONES[quien] });
      if (u.pathname === '/api/cava') return r.fulfill({ json: CAVA });
      if (u.pathname === '/api/montos') return r.fulfill({ json: MONTOS });
      if (u.pathname === '/api/admin-cavas') {
        const query = Object.fromEntries(u.searchParams), body = r.request().postData() ? JSON.parse(r.request().postData()) : undefined;
        const x = await llamar(quien, r.request().method(), query, body);
        return r.fulfill({ status: x.estado, json: x.cuerpo });
      }
      return r.fulfill({ status: 404, json: { error: 'no hay' } });
    });
    const p = await ctx.newPage();
    await p.goto(`${BASE}/club/cava${hash}`, { waitUntil: 'domcontentloaded' });
    await p.waitForSelector('.appbar', { timeout: 40000 }).catch(() => {});
    await p.waitForTimeout(1500);
    if (hash && !p.url().endsWith(hash)) await p.evaluate(h => { location.hash = h; }, hash);
    await p.waitForSelector(espera, { timeout: 40000 });
    await p.waitForTimeout(600);
    return { ctx, p };
  };

  // ── 1 · la lista ──
  const { ctx: c1, p: p1 } = await abrir(U.admin, '#admin/vinos', '[data-adm="vinos-cel"] [data-vino]');
  const lista1 = await p1.evaluate(() => ({
    pastilla: document.querySelector('[data-adm="tab-vinos-n"]')?.textContent ?? '',
    filtro: document.querySelector('[data-adm="filtro-completar"]')?.textContent ?? '',
    raros: [...document.querySelectorAll('[data-adm="vinos-cel"] [data-vino]')].filter(e => /Rarísimo/.test(e.textContent)).map(e => ({ t: e.textContent, n: e.querySelector('[data-adm="vino-total"]')?.textContent })),
    primero: document.querySelector('[data-adm="vinos-cel"] [data-vino]')?.textContent ?? '' }));
  resultados.push(check('1. la pestaña "Vinos" lleva la pastilla "1"; "Por completar · 1"; las dos filas de «Rarísimo Syrah 2020» (personal y grupal) son un solo renglón con "Faltan datos", total 5, y va primero',
    lista1.pastilla === '1' && lista1.filtro === 'Por completar · 1' && lista1.raros.length === 1 && lista1.raros[0].n === '5' && /Faltan datos/.test(lista1.raros[0].t) && /Rarísimo/.test(lista1.primero), JSON.stringify(lista1)));

  // ── 2 · la hoja con las cavas ──
  await p1.locator('[data-adm="vinos-cel"] [data-vino]').first().locator('[data-adm="vino-total"]').click();
  await p1.waitForSelector('[data-adm="vino-cavas"]', { timeout: 10000 });
  const hoja = await p1.evaluate(() => ({ filas: [...document.querySelectorAll('[data-adm="vino-cavas"] .adm-pago')].map(e => e.textContent), titulo: document.querySelector('.ses-t')?.textContent }));
  resultados.push(check('2. tocar el 5 abre la hoja «Rarísimo Syrah · 2020» con las dos cavas (2 y 3) y "Total en guarda" 5',
    /Rarísimo Syrah · 2020/.test(hoja.titulo) && hoja.filas.length === 3 && /#003.*2$/.test(hoja.filas[0]) && /#009.*3$/.test(hoja.filas[1]) && /Total en guarda5$/.test(hoja.filas[2]), JSON.stringify(hoja)));

  // ── 3 · la ficha ──
  await p1.locator('[data-adm="ver-ficha"]').click();
  await p1.waitForSelector('[data-adm="vino-form"]', { timeout: 10000 });
  const antes = await p1.evaluate(() => ({ faltan: document.querySelector('[data-adm="faltan"]')?.textContent ?? '', h1: document.querySelector('[data-adm="vino-ficha"] h1')?.textContent ?? '' }));
  await p1.locator('[data-vino-campo="cepa"]').selectOption('Malbec');
  await p1.locator('[data-vino-campo="tipo"]').selectOption('Tinto');
  await p1.locator('[data-vino-campo="region"]').selectOption('__otra');
  await p1.locator('input[data-vino-campo="region"]').fill('Zona Nueva');
  await p1.locator('[data-vino-campo="provincia"]').selectOption('Mendoza');
  await p1.locator('[data-adm="vino-form"] button[type="submit"]').click();
  await p1.waitForFunction(() => !document.querySelector('[data-adm="faltan"]') && !document.querySelector('[data-adm="tab-vinos-n"]'), null, { timeout: 15000 }).catch(() => {});
  const a = filaRara('recBotRara0000001'), z = filaRara('recBotRara0000002');
  const tras = await p1.evaluate(() => ({ faltan: !!document.querySelector('[data-adm="faltan"]'), pastilla: document.querySelector('[data-adm="tab-vinos-n"]')?.textContent ?? null }));
  await c1.close();
  resultados.push(check('3. en la ficha (con "Faltan datos: Claude los completa en el día"), cepa Malbec + tipo Tinto + región nueva «Zona Nueva»: las dos filas quedan con los datos y sin Datos por revisar; la etiqueta y la pastilla de la pestaña se van sin recargar',
    /Faltan datos/.test(antes.faltan) && [a, z].every(f => f[F.cepa] === 'Malbec' && f[F.tipo] === 'Tinto' && f[F.region] === 'Zona Nueva' && f[F.provincia] === 'Mendoza' && f[REV] === false) && !tras.faltan && tras.pastilla === null,
    JSON.stringify({ antes, a, z, tras })));

  // ── 4 · permisos y lista cerrada ──
  const cat = await llamar(U.admin, 'GET', { action: 'catalogo' });
  const clave = cat.cuerpo.vinos.find(v => /Rar/.test(v.vino))?.clave;
  const r1 = await llamar(U.socio, 'GET', { action: 'catalogo' }), r2 = await llamar(U.socio, 'POST', { action: 'updateVino' }, { clave, campos: { vivino: 4 } });
  const r3 = await llamar(U.admin, 'POST', { action: 'updateVino' }, { clave, campos: { vivino: '4,2', [PAGADO]: 1, pagadoArs: 1, cavaEnGuarda: 99 } });
  resultados.push(check('4. catalogo y updateVino dan 403 sin Admin; updateVino guarda el Vivino 4,2 en las dos filas e ignora el Pagado ARS (queda en 5000)',
    r1.estado === 403 && r2.estado === 403 && r3.estado === 200 && filaRara('recBotRara0000001').fldWS6koVIWrXerQv === 4.2 && filaRara('recBotRara0000002').fldWS6koVIWrXerQv === 4.2 && filaRara('recBotRara0000001')[PAGADO] === 5000 && !('pagadoArs' in filaRara('recBotRara0000001')),
    JSON.stringify({ r1: r1.estado, r2: r2.estado, r3: r3.estado, f: filaRara('recBotRara0000001') })));

  // ── 5 · "Pasa a {mes}" ──
  const medir = async (quien, hash, sel, ancho) => {
    const { ctx, p } = await abrir(quien, hash, sel, ancho);
    const r = await p.evaluate(sel => {
      const R = e => e.getBoundingClientRect();
      const una = e => { const cs = getComputedStyle(e); const lh = cs.lineHeight === 'normal' ? parseFloat(cs.fontSize) * 1.3 : parseFloat(cs.lineHeight); return R(e).height <= lh * 1.5 + 2; };
      const card = document.querySelector(sel).closest('.cm'), piezas = [...card.querySelectorAll('.cc-t span, .cc-t b')], caja = R(card);
      const celdas = [...card.querySelectorAll('.cc-t')].map(R);
      return { rotulo: card.querySelector('[data-cc="queda"] span').textContent, partidos: piezas.filter(e => !una(e)).map(e => e.textContent), fuera: piezas.filter(e => R(e).right > caja.right + 1).map(e => e.textContent),
        pisadas: celdas.some((a, i) => celdas.some((b, j) => i < j && a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1)), scroll: document.documentElement.scrollWidth > innerWidth };
    }, sel);
    await ctx.close();
    return r;
  };
  const m = {};
  for (const w of [320, 390, 1280]) { m[`app${w}`] = await medir(U.socio, '#compras', '[data-cm="mes"] [data-cc="queda"]', w); m[`panel${w}`] = await medir(U.admin, `#admin/${C.grupal}`, '[data-adm="compras-mes"] [data-cc="queda"]', w); }
  const esperado = `Pasa a ${SIG}`;
  resultados.push(check(`5. la cuenta del mes en curso dice "${esperado}" en la app y en el panel; a 320, 390 y 1280 px nada se parte, se sale ni se pisa`,
    Object.values(m).every(v => v.rotulo === esperado && !v.partidos.length && !v.fuera.length && !v.pisadas && !v.scroll), JSON.stringify(m)));
} finally { await browser?.close().catch(() => {}); srv.kill(); }
const ok = resultados.filter(Boolean).length;
console.log(`\n${ok}/5`);
process.exit(ok === 5 ? 0 : 1);
