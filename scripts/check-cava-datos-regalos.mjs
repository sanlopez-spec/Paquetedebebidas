#!/usr/bin/env node
// Humo de "Cava personal 2: cargar con datos mínimos, regalos y aportes en la grupal y jerarquía en la cuenta del mes". Local en Chromium, SIN Airtable
// real: las APIs de juntadas, admin-cavas y panel corren de verdad sobre una base en memoria; /api/auth, /api/cava y /api/montos están simulados.
//   NODE_OPTIONS=--max-old-space-size=8192 npx vite build && node scripts/check-cava-datos-regalos.mjs
//   1. "Vino nuevo" en la cava personal pide sólo vino, bodega, añada, cantidad y posición; guarda con Datos por revisar tildado; la ficha dice
//      "Estamos completando los datos de este vino." sin campos vacíos
//   2. el Presidente de una grupal carga un "Regalo": fila con Origen "Regalo" en la grupal, que aparece en "Regalos y aportes"
//   3. un socio común de la grupal no ve "+ Cargar" y la acción le da 403
//   4. el panel Admin muestra "1 botella con datos por revisar"
//   5. cuenta del mes: "Para comprar" y "Queda" más grandes que las otras tres; a 320, 390 y 1280 px nada se parte
import { chromium } from 'playwright';
import { spawn } from 'child_process';
import { readFileSync, writeFileSync, existsSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath, pathToFileURL } from 'url';
import { tmpdir } from 'os';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const PUERTO = 4272, BASE = `http://localhost:${PUERTO}`;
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
    { id: C.grupal, createdTime: '2026-01-01', fields: { fldg3OXbdsSUUX7BR: 'Cava #009', fld1U9iCxg0ZpHXCW: 'Grupal', fldB25kKxMcB1SiHH: [G] } },
  ],
  [T.grupos]: [{ id: G, createdTime: '2026-01-01', fields: { fldjqRJpQIlTf59lm: 'Club EDB #009', fldQwFVmww5t8pPox: 1 } }],
  [T.membresias]: [{ id: 'recMembPrueba0001', createdTime: '2026-01-01', fields: { fld0RfCA3DA1WMMsH: [U.socio], fldgzZDW42nHsMBpw: [G], fldm9E5sqb2n7ncqY: 'Miembro' } },
    { id: 'recMembPrueba0002', createdTime: '2026-01-01', fields: { fld0RfCA3DA1WMMsH: [U.pres], fldgzZDW42nHsMBpw: [G], fldm9E5sqb2n7ncqY: 'Presidente' } }],
  [T.botellas]: [
    bot('recBotDosPos00001', 'Dos Lugares Malbec', 2018, 2, 2, 'A3, B5'),
    bot('recBotUnaPos00001', 'Un Lugar Malbec', 2019, 1, 1, 'C1'),
    bot('recBotAbierta0001', 'Abierta Cabernet', 2016, 1, 0, ''),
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
const JUN = (await cargarTs('api/juntadas.ts')).default;
const ADM = (await cargarTs('api/admin-cavas.ts')).default;
const cookieDe = id => `${S.COOKIE_SESION}=${encodeURIComponent(S.firmar({ u: id, x: Date.now() + 3600_000 }, 'sesion'))}`;
async function llamar(quien, method, query, body, h = JUN) {
  let estado = 200, cuerpo = null;
  await h({ method, query, headers: { cookie: cookieDe(quien) }, body }, { setHeader() {}, status(e) { estado = e; return this; }, json(b) { cuerpo = b; return this; } });
  return { estado, cuerpo };
}

// ── /api/cava y /api/montos simulados: las botellas cargadas en la base en memoria aparecen en la lista y en "Regalos y aportes" ──
const CAVA = JSON.parse(readFileSync(join(ROOT, 'src/club/data/cava-001.json'), 'utf8'));
const filaDe = b => ({ ...CAVA.data.grupal[0], an: b.fields[F.anada] ?? null, vino: b.fields[F.vino], bod: b.fields[F.bodega], cepa: b.fields[F.cepa] ?? '', tipo: (b.fields[F.tipo] ?? '').toLowerCase(),
  reg: b.fields[F.region] ?? '', pais: b.fields[F.region] ? 'Argentina' : '', vivino: b.fields[F.vivino] ?? null, qty: b.fields[F.cantidad], cons: 0, consd: [], rev: !!b.fields[REV] });
const HOY_M = HOY.slice(0, 7);
const mesDe = (ym, d) => { const [y, m] = ym.split('-').map(Number); const i = y * 12 + (m - 1) + d; return `${Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}`; };
const mesC = (m, o) => ({ mes: m, botellas: 1, cuota: 541800, saldoAnterior: null, saldoInicial: null, arrastre: true, dolar: 1500, ...o });
const MESES = [mesC(mesDe(HOY_M, -1), { saldoInicial: 0, asignado: 564356, disponible: 541800, queda: -22556, botellas: 15 }),
  mesC(HOY_M, { saldoAnterior: -22556, asignado: 365000, disponible: 519244, queda: 154244, botellas: 1 })];
const Z = { pagaste: 0, valorHoy: 0, ahorroClub: 0, sumaGuarda: 0 };
const { calcularValor } = await cargarTs('api/_lib/valor.ts');
const montosDe = idCava => {
  const regalos = DB[T.botellas].filter(b => (b.fields[F.cava] ?? []).includes(idCava) && b.fields[F.origen] !== 'Compra club' && b.id.startsWith('recNuevo'))
    .map(b => ({ vino: b.fields[F.vino], anada: String(b.fields[F.anada] ?? ''), bodega: b.fields[F.bodega] ?? '', cepa: b.fields[F.cepa] ?? '', botellas: b.fields[F.cantidad], origen: b.fields[F.origen] }));
  return { dolar: { mes: HOY_M, valor: 1500 }, compraDe: {}, consumos: [], fueraDelClub: [], posiciones: {},
    compras: { meses: MESES, porMes: {}, filasMes: {}, ultimas: [], club: { botellas: 36, desde: MESES[0].mes, costo: 1, sugerido: 2 }, regalos,
      cuotas: { cuotaSocio: 50, desde: MESES[0].mes, alDia: 1, total: 1, socios: [{ id: U.socio, nombre: 'Socio Prueba', alDia: true, meses: 0, debe: 0, aFavor: 0 }], vos: U.socio, mes: HOY_M, cuotaPesos: 77400, guardaPesos: 21700, totalPesos: 99100, enUsd: false } },
    informe: { ...calcularValor([], [], HOY), plan: 'Gran Reserva', topePlan: 40, presupuestoMes: 350, tuParte: { valorCava: 1, compras: 1 } },
    cava: { id: idCava, nombre: 'Cava #009', tipo: 'Grupal', miembros: 2 }, total: Z, tuParte: Z, porEtiqueta: {} };
};
const cavaDe = (nombre, id, tipo, propia = true, dueno = '', titulo = '') => ({ id, nombre, tipo, miembros: 1, propia, dueno, titulo: titulo || nombre, avatar: false, puedeAvatar: false });
const SESIONES = {
  [U.dueno]: { sesion: true, usuario: { nombre: 'Dueño Prueba', email: 'dueno@example.com', admin: false }, cavas: [cavaDe('Cava #003', C.personal, 'Individual', true, 'Dueño Prueba', 'Cava personal')] },
  [U.socio]: { sesion: true, usuario: { nombre: 'Socio Prueba', email: 'socio@example.com', admin: false }, cavas: [cavaDe('Cava #009', C.grupal, 'Grupal', true, '', 'Club EDB #009')] },
  [U.pres]: { sesion: true, usuario: { nombre: 'Presi Prueba', email: 'presi@example.com', admin: false }, cavas: [cavaDe('Cava #009', C.grupal, 'Grupal', true, '', 'Club EDB #009')] },
  [U.admin]: { sesion: true, usuario: { nombre: 'Admin Prueba', email: 'admin@example.com', admin: true }, cavas: [cavaDe('Cava #003', C.personal, 'Individual', false, 'Dueño Prueba', 'Cava personal')] },
};

const srv = spawn(process.execPath, [join(ROOT, 'node_modules', 'vite', 'bin', 'vite.js'), 'preview', '--port', String(PUERTO), '--strictPort'], { cwd: ROOT, stdio: 'ignore' });
let browser;
try {
  for (let i = 0; i < 40; i++) { try { if ((await fetchReal(BASE)).ok) break; } catch {} await new Promise(r => setTimeout(r, 500)); }
  try { browser = await chromium.launch({ headless: true }); } catch (e) { if (existsSync('/opt/pw-browsers/chromium')) browser = await chromium.launch({ headless: true, executablePath: '/opt/pw-browsers/chromium' }); else throw e; }
  const abrir = async (quien, hash, espera, ancho = 390) => {
    const idCava = SESIONES[quien].cavas[0].id;
    const ctx = await browser.newContext({ viewport: { width: ancho, height: 900 } });
    await ctx.addInitScript(id => { try { localStorage.setItem('edb_cava', id); } catch {} }, idCava);
    await ctx.route('**/api/**', async r => {
      const u = new URL(r.request().url());
      if (u.pathname === '/api/auth') return r.fulfill({ json: SESIONES[quien] });
      if (u.pathname === '/api/cava') {
        const propias = DB[T.botellas].filter(b => (b.fields[F.cava] ?? []).includes(idCava) && b.id.startsWith('recNuevo'));
        return r.fulfill({ json: { ...CAVA, data: { ...CAVA.data, grupal: [...CAVA.data.grupal, ...propias.map(filaDe)] } } });
      }
      if (u.pathname === '/api/montos') return r.fulfill({ json: montosDe(idCava) });
      if (u.pathname === '/api/juntadas' || u.pathname === '/api/admin-cavas') {
        const query = Object.fromEntries(u.searchParams), body = r.request().postData() ? JSON.parse(r.request().postData()) : undefined;
        const x = await llamar(quien, r.request().method(), query, body, u.pathname === '/api/admin-cavas' ? ADM : JUN);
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

  // ── 1 · vino nuevo con datos mínimos en la cava personal ──
  const { ctx: c1, p: p1 } = await abrir(U.dueno, '#cava', '[data-jt="cargar-botella"]');
  await p1.locator('[data-jt="cargar-botella"]').click();
  await p1.locator('[data-jt="cargar-buscar"]').fill('Zzyzx Reserva');
  await p1.waitForSelector('[data-jt="vino-nuevo"]', { timeout: 10000 });
  await p1.locator('[data-jt="vino-nuevo"]').click();
  await p1.locator('[data-cargar="bodega"]').fill('Bodega Zzyzx');
  const campos = await p1.evaluate(() => [...document.querySelectorAll('[data-jt="cargar"] [data-cargar]')].map(e => e.dataset.cargar).sort());
  await p1.locator('[data-cargar="anada"]').fill('2021');
  await p1.locator('[data-cargar="cantidad"]').fill('1');
  await p1.locator('[data-cargar="posicion"]').fill('E4');
  await p1.locator('[data-jt="cargar-guardar"]').click();
  await p1.waitForFunction(() => !document.querySelector('[data-jt="cargar"]'), null, { timeout: 15000 }).catch(() => {});
  const nueva = DB[T.botellas].find(b => b.fields[F.vino] === 'Zzyzx Reserva');
  // la ficha: se vuelve a pedir la cava (que ya trae la fila nueva) y se abre desde Mi cava
  await p1.waitForTimeout(800);
  await p1.evaluate(() => { location.hash = '#catalogo'; });
  await p1.waitForSelector('input[type="search"][aria-label="Buscar"]', { timeout: 15000 });
  await p1.locator('input[type="search"][aria-label="Buscar"]').first().fill('Zzyzx');
  await p1.locator('input[type="search"][aria-label="Buscar"]').first().press('Enter');
  await p1.waitForSelector('.bt-fila[data-key^="zzyzx"]', { timeout: 15000 });
  await p1.locator('.bt-fila[data-key^="zzyzx"]').first().click();
  await p1.waitForSelector('[data-ficha-rev]', { timeout: 10000 }).catch(() => {});
  const ficha = await p1.evaluate(() => { const f = document.querySelector('.bt-ficha'); return f ? { rev: f.querySelector('[data-ficha-rev]')?.textContent ?? '', sub: f.querySelector('.bt-ficha-s')?.textContent ?? '', vacios: /—|undefined|null|NaN/.test(f.textContent) } : null; });
  await c1.close();
  resultados.push(check('1. "Vino nuevo" pide sólo vino, bodega, añada, cantidad y posición; guarda con Datos por revisar, Origen "Fuera del club" y fecha de hoy; la ficha dice "Estamos completando los datos de este vino." sin campos vacíos',
    JSON.stringify(campos) === JSON.stringify(['anada', 'bodega', 'cantidad', 'posicion', 'vino']) && nueva?.fields[REV] === true && nueva.fields[F.origen] === 'Fuera del club' && nueva.fields[F.fecha] === HOY
      && !(F.cepa in nueva.fields) && !(F.tipo in nueva.fields) && !(F.region in nueva.fields)
      && ficha?.rev === 'Estamos completando los datos de este vino.' && ficha.sub === 'Bodega Zzyzx' && !ficha.vacios, JSON.stringify({ campos, campos_fila: nueva?.fields, ficha })));

  // ── 2 · el Presidente carga un regalo en la grupal ──
  const { ctx: c2, p: p2 } = await abrir(U.pres, '#compras', '[data-cm="regalos-cargar"]');
  const vacioAntes = await p2.evaluate(() => !!document.querySelector('[data-cm="regalos"]') && !document.querySelector('[data-cm="regalos-grilla"]'));
  await p2.locator('[data-cm="regalos-cargar"]').click();
  await p2.waitForSelector('[data-jt="origen"]', { timeout: 10000 });
  const opcionesOrigen = await p2.evaluate(() => [...document.querySelectorAll('[data-jt="origen"] .jt-check span')].map(e => e.textContent));
  await p2.locator('[data-jt="origen"] input[value="regalo"]').check();
  await p2.locator('[data-jt="cargar-buscar"]').fill('catena alta');
  await p2.waitForSelector('[data-jt="cargar"] [data-vino-ref]', { timeout: 10000 });
  await p2.locator('[data-jt="cargar"] [data-vino-ref]').first().click();
  await p2.locator('[data-cargar="anada"]').fill('2019');
  await p2.locator('[data-jt="cargar-guardar"]').click();
  await p2.waitForFunction(() => !document.querySelector('[data-jt="cargar"]'), null, { timeout: 15000 }).catch(() => {});
  await p2.waitForSelector('[data-cm="regalos-grilla"] .cm-reg-card', { timeout: 15000 }).catch(() => {});
  const regalo = DB[T.botellas].find(b => b.id.startsWith('recNuevo') && b.fields[F.cava]?.[0] === C.grupal);
  const tarjeta = await p2.evaluate(() => document.querySelector('[data-cm="regalos-grilla"] .cm-reg-card')?.textContent ?? '');
  await c2.close();
  resultados.push(check('2. el Presidente ve "+ Cargar" en el bloque (vacío, sólo con el botón), la hoja pregunta "Es un" (Regalo · Aporte de un socio · Aporte de un invitado) y el regalo queda con Origen "Regalo" en la grupal, sin precios, y aparece en "Regalos y aportes"',
    vacioAntes && JSON.stringify(opcionesOrigen) === JSON.stringify(['Regalo', 'Aporte de un socio', 'Aporte de un invitado']) && regalo?.fields[F.origen] === 'Regalo' && regalo.fields[F.fecha] === HOY
      && !('fld7kmHUsYsQrMPxv' in regalo.fields) && !regalo.fields[REV] && /Regalo/.test(tarjeta) && /Catena Alta Malbec/.test(tarjeta), JSON.stringify({ vacioAntes, opcionesOrigen, regalo: regalo?.fields, tarjeta })));

  // ── 3 · un socio común no ve "+ Cargar" y la acción le da 403 ──
  const { ctx: c3, p: p3 } = await abrir(U.socio, '#compras', '[data-cm="regalos"]');
  const verSocio = await p3.evaluate(() => !!document.querySelector('[data-cm="regalos-cargar"]'));
  await c3.close();
  const datos = { cava: C.grupal, origen: 'regalo', fuente: 'recBotCatena00001', anada: 2019, cantidad: 1 };
  const r3 = await llamar(U.socio, 'POST', { accion: 'cargar' }, datos), r3b = await llamar(U.socio, 'POST', { accion: 'vinos' }, { cava: C.grupal, q: 'cat' });
  const r3c = await llamar(U.pres, 'POST', { accion: 'cargar' }, { ...datos, origen: 'otro' });
  resultados.push(check('3. un socio común de la grupal no ve "+ Cargar" y cargar / vinos le dan 403; el Presidente con un origen que no existe, 400',
    !verSocio && r3.estado === 403 && r3b.estado === 403 && r3c.estado === 400, JSON.stringify({ verSocio, r3: r3.estado, r3b: r3b.estado, r3c: r3c.estado })));

  // ── 4 · el panel Admin ──
  const { ctx: c4, p: p4 } = await abrir(U.admin, '#admin', '[data-adm="por-revisar"]');
  const texto4 = await p4.locator('[data-adm="por-revisar"]').textContent();
  await c4.close();
  resultados.push(check('4. el panel Admin muestra "1 botella con datos por revisar" (la del vino nuevo; el regalo de un vino que ya existía no cuenta)', texto4 === '1 botella con datos por revisar', JSON.stringify({ texto4 })));

  // ── 5 · la cuenta del mes ──
  const medidas = async ancho => {
    const { ctx, p } = await abrir(U.socio, '#compras', '[data-cm="mes"] [data-cc="queda"]', ancho);
    const r = await p.evaluate(() => {
      const R = e => e.getBoundingClientRect();
      const px = sel => parseFloat(getComputedStyle(document.querySelector(`[data-cm="mes"] [data-cc="${sel}"] b`)).fontSize);
      const una = e => { const cs = getComputedStyle(e); const lh = cs.lineHeight === 'normal' ? parseFloat(cs.fontSize) * 1.3 : parseFloat(cs.lineHeight); return R(e).height <= lh * 1.5 + 2; };
      const piezas = [...document.querySelectorAll('[data-cm="mes"] .cc-t span, [data-cm="mes"] .cc-t b')];
      const caja = R(document.querySelector('[data-cm="mes"]'));
      const celdas = [...document.querySelectorAll('[data-cm="mes"] .cc-t')].map(R);
      return { tam: Object.fromEntries(['presupuesto', 'saldo', 'para-comprar', 'comprado', 'queda'].map(k => [k, px(k)])), partidos: piezas.filter(e => !una(e)).map(e => e.textContent),
        fuera: piezas.filter(e => R(e).right > caja.right + 1).map(e => e.textContent), pisadas: celdas.some((a, i) => celdas.some((b, j) => i < j && a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1)),
        scroll: document.documentElement.scrollWidth > innerWidth };
    });
    await ctx.close();
    return r;
  };
  const m = {}; for (const w of [320, 390, 1280]) m[w] = await medidas(w);
  const jerarquia = Object.values(m).every(v => v.tam['para-comprar'] === 17 && v.tam.queda === 17 && v.tam.presupuesto === 13 && v.tam.saldo === 13 && v.tam.comprado === 13);
  resultados.push(check('5. "Para comprar" y "Queda" (17 px) más grandes que Presupuesto, Saldo y Comprado (13 px); a 320, 390 y 1280 px nada se parte, se sale ni se pisa',
    jerarquia && Object.values(m).every(v => !v.partidos.length && !v.fuera.length && !v.pisadas && !v.scroll), JSON.stringify(m)));
} finally { await browser?.close().catch(() => {}); srv.kill(); }
const ok = resultados.filter(Boolean).length;
console.log(`\n${ok}/5`);
process.exit(ok === 5 ? 0 : 1);
