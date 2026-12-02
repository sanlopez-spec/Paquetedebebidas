#!/usr/bin/env node
// Humo de "Cava del club 3 — Tu plan". Local en Chromium, SIN Airtable real y con el reloj simulado (en el navegador y en las funciones):
// api/cava, api/montos (?accion=plan y ?accion=cava-club) y api/admin-cavas corren de verdad sobre una base en memoria; /api/auth simulado.
//   NODE_OPTIONS=--max-old-space-size=8192 npx vite build && node scripts/check-tu-plan.mjs
//   1. Meses pasados: una individual de USD 50 con compras desde agosto sube a USD 100 desde enero; agosto a diciembre (presupuesto, saldos,
//      deuda y pagos del panel) dan igual que antes; enero usa USD 100 × el dólar de enero.
//   2. Plan al confirmar: un Reserva (USD 50) sube a USD 100 el 2/12 desde la cava del club; ve enseguida el precio Gran Reserva y el escaso
//      desbloqueado; la cuota de diciembre y lo que le queda para asignar no cambian.
//   3. Grupal + personal: socio de una grupal (USD 350 / 7) con su personal solo catálogo; Tu plan abre en USD 50 con "Gran Reserva"; al
//      confirmar, la personal queda con Saldo desde y Cuotas desde en enero y sigue solo catálogo en diciembre.
//   4. Validaciones: no deja bajar, igualar, pedir un segundo cambio ni cambiar una cava ajena o grupal.
//   5. Panel y entradas: "Cambios de plan" aparece y se va con "Visto"; "Cancelar cambio" vuelve el plan atrás; "Pagá $X menos con Gran
//      Reserva ›" y el menú del nombre abren #plan, y "‹ Volver" vuelve a la cava del club.
//   Además, a 320, 390 y 1280 px nada se parte, se corta ni se superpone en las pantallas tocadas.
import { chromium } from 'playwright';
import { spawn } from 'child_process';
import { writeFileSync, existsSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath, pathToFileURL } from 'url';
import { tmpdir } from 'os';

const ar = s => Date.parse(s + '-03:00');
let AHORA = ar('2026-12-02T10:00:00');
const DateReal = Date;
class DateFijo extends DateReal { constructor(...a) { if (a.length) super(...a); else super(AHORA); } static now() { return AHORA; } }
globalThis.Date = DateFijo;

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const PUERTO = 4279, BASE = `http://localhost:${PUERTO}`;
Object.assign(process.env, { AIRTABLE_TOKEN: 'pat-de-prueba', AIRTABLE_WRITE_TOKEN: 'pat-de-prueba', SESSION_SECRET: 'clave-de-prueba-local-'.padEnd(40, 'x') });
const check = (n, ok, d = '') => { console.log(`  ${ok ? 'OK   ' : 'FALLA'}  ${n}${ok || !d ? '' : '  →  ' + d}`); return ok; };
const resultados = [];
async function cargarTs(ruta) {
  const { build } = await import('esbuild');
  const r = await build({ entryPoints: [join(ROOT, ruta)], bundle: true, platform: 'node', format: 'esm', write: false });
  const tmp = join(tmpdir(), `tp-${DateReal.now()}-${Math.random().toString(36).slice(2)}.mjs`);
  writeFileSync(tmp, r.outputFiles[0].text, 'utf8');
  return import(pathToFileURL(tmp).href);
}

// ── la base en memoria ──
const T = { botellas: 'tblZIXNa2Ck3DNCwS', cavas: 'tblMlk7zZG5WreEL5', usuarios: 'tblrs54qDQH1JAHRW', membresias: 'tblETY9OBswoLrsxM', grupos: 'tblfSnuEMHR1Arqbj',
  cambio: 'tbl22foumsLmMopOs', club: 'tblBlaxiGlB0rVH8k', pagos: 'tblcZzM0bfticDCMK', cambios: 'tblF8qL6Ba9cwYlTU' };
const F = { vino: 'fldUZflAbSpmIdK20', cava: 'fldekIJ54IKI1gd2R', cantidad: 'fldm87g7J9lHhI8pM', enGuarda: 'fldMTLDQLjYDZQRa2', origen: 'fldA3mlzf0ZkPy3nM',
  fecha: 'fld9RAJzfNv0du6iW', pagadoArs: 'fld7kmHUsYsQrMPxv', sugeridoArs: 'fldhhYrxkUpjTKEb9' };
const CV = { nombre: 'fldg3OXbdsSUUX7BR', tipo: 'fld1U9iCxg0ZpHXCW', grupo: 'fldB25kKxMcB1SiHH', usuario: 'fld21IIvt8fvxpIe4', cuota: 'fldfcZ0QRQmCQkWYo', saldoDesde: 'fldspJQEGYiEkmr8J',
  cuotasDesde: 'fldHoennfWz2cEd5t', saldoInicial: 'fldMPx4VJUx6kHPPr' };
const P = { producto: 'fldb9cNW0QxIJ3cWt', foto: 'fldctik92xGQ1kgeG', sugerido: 'fld11kTaEhXpRJT2Z', club: 'fldwIzxhr6MFzrytz', stock: 'fldVhO7xQtnRwRdvY', escaso: 'fldFupGriFoOhMhfG',
  desde: 'fldjA9BtpGTInd18x', activo: 'fldcZhiTkAMdORvXB', vino: 'fldEIX31fYfczRxfc', anada: 'fldRFF645K9IP9TN6', bodega: 'fldkVGM42fdrVCMFb', tipo: 'fldSl2QNOGj9aVOuZ', formato: 'fldkVqXQzBKSKLzg3' };
const CC = { estado: 'fldj8BDzETWmVuFvH', cava: 'fldMVeT5jKpQQupSE', usd: 'fldjJry3JPrhKMDiF', desde: 'fldwGX2ZfRH6ED2br' };
const U = { r1: 'recUsrReser000001', r2: 'recUsrReser000002', r3: 'recUsrReser000003', soc: 'recUsrSocio000004', otro: 'recUsrOtroo000005', admin: 'recUsrAdmin000006' };
const C = { r1: 'recCavaReser00001', r2: 'recCavaReser00002', r3: 'recCavaReser00003', socP: 'recCavaSocio00004', grupal: 'recCavaGrupa00005', otro: 'recCavaOtroo00006', adm: 'recCavaAdmin00008' };
const G = 'recGrupoPrueba005', PR = { esc: 'recProdEscaso0001', p1: 'recProdMalbec0002' };
const DOL = { '2026-08': 1300, '2026-09': 1350, '2026-10': 1400, '2026-11': 1450, '2026-12': 1570, '2027-01': 1600 };
const usuario = (id, nombre, email, extra = {}) => ({ id, createdTime: '2026-01-01', fields: { fldCyrZEH75CRuq6x: nombre, fldp0uizp9t8JvXCS: email, ...extra } });
const individual = (id, nombre, dueno, extra = {}) => ({ id, createdTime: '2026-01-01', fields: { [CV.nombre]: nombre, [CV.tipo]: 'Individual', [CV.usuario]: [dueno], ...extra } });
const cuotaDesde = (usd, mes) => ({ [CV.cuota]: usd, [CV.saldoDesde]: `${mes}-01`, [CV.cuotasDesde]: `${mes}-01`, [CV.saldoInicial]: 0 });
let nb = 0;
const compra = (cava, mes, cant, ars) => ({ id: `recBot${String(++nb).padStart(11, '0')}`, createdTime: '2026-01-01', fields: { [F.vino]: `Vino ${mes}`, [F.cava]: [cava], [F.cantidad]: cant,
  [F.enGuarda]: cant, [F.origen]: 'Compra club', [F.fecha]: `${mes}-01`, [F.pagadoArs]: ars, [F.sugeridoArs]: Math.round(ars * 1.5), fldv4njMaHOaG2yOY: ars / DOL[mes], fldDzDpsRhlBVetGQ: ars * 1.5 / DOL[mes] } });
const prod = (id, vino, o) => ({ id, createdTime: '2026-11-01', fields: { [P.producto]: vino, [P.vino]: vino, [P.activo]: true, [P.formato]: '750', [P.tipo]: 'Tinto', [P.bodega]: 'Bodega Prueba',
  [P.anada]: 2022, [P.desde]: '2026-10-01', [P.foto]: 'https://acdn.mitiendanube.com/stores/prueba/botella.png', ...o } });
const dummies = Array.from({ length: 6 }, (_, i) => `recUsrDummy00000${i}`);
const DB = {
  [T.usuarios]: [usuario(U.r1, 'Ana Historia', 'r1@example.com'), usuario(U.r2, 'Beto Reserva', 'r2@example.com'), usuario(U.r3, 'Caro Validaciones', 'r3@example.com'),
    usuario(U.soc, 'Dani Grupal', 'soc@example.com'), usuario(U.otro, 'Eli Otra', 'otro@example.com'), usuario(U.admin, 'Admin Prueba', 'admin@example.com', { fldT2xWZIM0gJ9fMX: true }),
    ...dummies.map((id, i) => usuario(id, `Socio ${i + 1}`, `s${i}@example.com`))],
  [T.cavas]: [individual(C.r1, 'Cava #002', U.r1, cuotaDesde(50, '2026-08')), individual(C.r2, 'Cava #003', U.r2, cuotaDesde(50, '2026-11')),
    individual(C.r3, 'Cava #004', U.r3, cuotaDesde(75, '2026-11')), individual(C.socP, 'Cava #005', U.soc),
    { id: C.grupal, createdTime: '2026-01-01', fields: { [CV.nombre]: 'Cava #006', [CV.tipo]: 'Grupal', [CV.grupo]: [G], ...cuotaDesde(350, '2026-11') } },
    individual(C.otro, 'Cava #007', U.otro, cuotaDesde(50, '2026-11')), individual(C.adm, 'Cava #008', U.admin)],
  [T.grupos]: [{ id: G, createdTime: '2026-01-01', fields: { fldjqRJpQIlTf59lm: 'Club EDB #006', fldAZwiCdDJ9GJ6jF: 'Los Siete', fldQwFVmww5t8pPox: 7 } }],
  [T.membresias]: [U.soc, ...dummies].map((u, i) => ({ id: `recMembPrueba00${i}0`, createdTime: '2026-01-01', fields: { fld0RfCA3DA1WMMsH: [u], fldgzZDW42nHsMBpw: [G], fldm9E5sqb2n7ncqY: i ? 'Miembro' : 'Presidente', flda7ZqecAcLHLyQz: '2026-11-01' } })),
  [T.botellas]: [compra(C.r1, '2026-08', 2, 30000), compra(C.r1, '2026-09', 3, 25000), compra(C.r1, '2026-10', 1, 90000), compra(C.r1, '2026-11', 2, 31000)],
  [T.pagos]: ['2026-08', '2026-09', '2026-10'].map((m, i) => ({ id: `recPagoPrueba0${i}0`, createdTime: '2026-01-01', fields: { fld9B3IZ66qOjuouE: [U.r1], fldciEiLnBClJtUkE: [C.r1], fld4JYsBwnHIm8Kzg: m, fldO4bbEMqK0IsIef: 50 * DOL[m] } })),
  [T.cambio]: Object.entries(DOL).map(([m, v], i) => ({ id: `recCambio0000${String(i).padStart(2, '0')}0`, createdTime: `2026-01-0${i + 1}`, fields: { fldQqnVlVgkMedg35: m, fldUQpfvTQ5CzYSDC: v } })),
  [T.club]: [prod(PR.esc, 'Gran Añejo Escaso', { [P.escaso]: true, [P.stock]: 2, [P.sugerido]: 200000, [P.club]: 120000, [P.anada]: 2014 }),
    prod(PR.p1, 'Malbec Nuevo', { [P.stock]: 11, [P.sugerido]: 48000, [P.club]: 28800 })],
  [T.cambios]: [],
};
let seq = 0;
const fetchReal = globalThis.fetch;
globalThis.fetch = async (url, init = {}) => {
  const u = new URL(String(url));
  if (u.hostname === 'localhost') return fetchReal(url, init);
  const resp = (j, status = 200) => new Response(JSON.stringify(j), { status, headers: { 'Content-Type': 'application/json' } });
  if (u.hostname !== 'api.airtable.com') return resp({ error: 'sin red en la prueba' }, 503);
  const partes = u.pathname.split('/'), tabla = partes[3], metodo = init.method ?? 'GET';
  DB[tabla] ??= [];
  if (metodo === 'GET') {
    const fm = u.searchParams.get('filterByFormula') ?? '';
    const ids = [...fm.matchAll(/RECORD_ID\(\)='(rec\w+)'/g)].map(m => m[1]);
    const mes = fm.match(/^\{Mes\}='(\d{4}-\d{2})'$/)?.[1];
    const out = DB[tabla].filter(r => (ids.length ? ids.includes(r.id) : mes ? r.fields.fldQqnVlVgkMedg35 === mes : true));
    return resp({ records: JSON.parse(JSON.stringify(out)) });
  }
  if (metodo === 'DELETE') { const i = DB[tabla].findIndex(r => r.id === partes[4]); if (i >= 0) DB[tabla].splice(i, 1); return resp({ id: partes[4], deleted: true }); }
  const out = [];
  for (const rec of JSON.parse(init.body).records) {
    let r;
    if (metodo === 'PATCH') { r = DB[tabla].find(x => x.id === rec.id); Object.assign(r.fields, rec.fields); }
    else { r = { id: `recNuevoPrueba${String(++seq).padStart(3, '0')}`, createdTime: new DateReal(AHORA).toISOString(), fields: { ...rec.fields } }; DB[tabla].push(r); }
    out.push(r);
  }
  return resp({ records: out });
};
const S = await cargarTs('api/_lib/sesion.ts');
const H = { '/api/cava': (await cargarTs('api/cava.ts')).default, '/api/montos': (await cargarTs('api/montos.ts')).default, '/api/admin-cavas': (await cargarTs('api/admin-cavas.ts')).default };
const cookieDe = id => `${S.COOKIE_SESION}=${encodeURIComponent(S.firmar({ u: id, x: Date.now() + 3600_000 }, 'sesion'))}`;
async function llamar(ruta, quien, method, query, body) {
  let estado = 200, cuerpo = null;
  await H[ruta]({ method, query, headers: { cookie: cookieDe(quien) }, body }, { setHeader() {}, status(e) { estado = e; return this; }, json(b) { cuerpo = b; return this; }, end() { return this; } });
  return { estado, cuerpo };
}
const montos = (quien, cava) => llamar('/api/montos', quien, 'GET', { cava }).then(r => r.cuerpo);
const plan = (quien, q = {}) => llamar('/api/montos', quien, 'GET', { accion: 'plan', ...q }).then(r => r.cuerpo);
const subir = (quien, usd, cava) => llamar('/api/montos', quien, 'POST', { accion: 'plan' }, { usd, ...(cava ? { cava } : {}) });
const club = (quien, cava) => llamar('/api/montos', quien, 'GET', { accion: 'cava-club', cava }).then(r => r.cuerpo);
const admin = (action, q = {}) => llamar('/api/admin-cavas', U.admin, 'GET', { action, ...q }).then(r => r.cuerpo);
const cavaA = (nombre, id, tipo, titulo, propia = true) => ({ id, nombre, tipo, miembros: tipo === 'Grupal' ? 7 : 1, propia, dueno: '', titulo, avatar: false, puedeAvatar: false });
const ses = (nombre, email, cavas, adm = false) => ({ sesion: true, usuario: { nombre, email, admin: adm }, cavas });
const SESIONES = {
  [U.r1]: ses('Ana Historia', 'r1@example.com', [cavaA('Cava #002', C.r1, 'Individual', 'Cava personal')]),
  [U.r2]: ses('Beto Reserva', 'r2@example.com', [cavaA('Cava #003', C.r2, 'Individual', 'Cava personal')]),
  [U.soc]: ses('Dani Grupal', 'soc@example.com', [cavaA('Cava #006', C.grupal, 'Grupal', 'Los Siete'), cavaA('Cava #005', C.socP, 'Individual', 'Cava personal')]),
  [U.otro]: ses('Eli Otra', 'otro@example.com', [cavaA('Cava #007', C.otro, 'Individual', 'Cava personal')]),
  [U.admin]: ses('Admin Prueba', 'admin@example.com', [cavaA('Cava #004', C.r3, 'Individual', 'Cava personal', false), cavaA('Cava #008', C.adm, 'Individual', 'Cava personal')], true),
};
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
const sinCambio = m => m && JSON.stringify({ mes: m.mes, cuota: m.cuota, asignado: m.asignado, saldoAnterior: m.saldoAnterior, disponible: m.disponible, queda: m.queda });

const srv = spawn(process.execPath, [join(ROOT, 'node_modules', 'vite', 'bin', 'vite.js'), 'preview', '--port', String(PUERTO), '--strictPort'], { cwd: ROOT, stdio: 'ignore' });
let browser;
try {
  for (let i = 0; i < 40; i++) { try { if ((await fetchReal(BASE)).ok) break; } catch {} await new Promise(r => setTimeout(r, 500)); }
  try { browser = await chromium.launch({ headless: true }); } catch (e) { if (existsSync('/opt/pw-browsers/chromium')) browser = await chromium.launch({ headless: true, executablePath: '/opt/pw-browsers/chromium' }); else throw e; }
  const abrir = async (quien, hash, espera, ancho = 390, cavaSel) => {
    const ctx = await browser.newContext({ viewport: { width: ancho, height: 900 }, timezoneId: 'America/Argentina/Buenos_Aires' });
    await ctx.clock.setFixedTime(new DateReal(AHORA));
    await ctx.addInitScript(id => { try { localStorage.setItem('edb_cava', id); } catch {} }, cavaSel ?? SESIONES[quien].cavas[0].id);
    await ctx.route('https://acdn.mitiendanube.com/**', r => r.fulfill({ status: 200, contentType: 'image/png', body: PNG }));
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
    await p.waitForSelector('.appbar, [data-adm]', { timeout: 40000 }).catch(() => {});
    await p.waitForTimeout(1500);
    if (hash && !p.url().endsWith(hash)) await p.evaluate(h => { location.hash = h; }, hash);
    await p.waitForSelector(espera, { timeout: 40000 });
    await p.waitForTimeout(800);
    return { ctx, p };
  };
  const texto = (p, sel) => p.evaluate(s => document.querySelector(s)?.textContent?.replace(/\s+/g, ' ').trim() ?? null, sel);
  const hay = (p, sel) => p.evaluate(s => !!document.querySelector(s), sel);

  // ── 1 · meses pasados ──
  const c1 = {};
  const antes = await montos(U.r1, C.r1), fichaAntes = await admin('detail', { cava: C.r1 });
  c1.r = await subir(U.r1, 100);
  const despues = await montos(U.r1, C.r1), fichaDespues = await admin('detail', { cava: C.r1 });
  c1.meses = antes.compras.meses.map(sinCambio).join() === despues.compras.meses.map(sinCambio).join() && antes.compras.meses.length === 5;
  c1.cuotas = JSON.stringify(antes.compras.cuotas?.socios) === JSON.stringify(despues.compras.cuotas?.socios);
  c1.debe = antes.compras.cuotas?.socios?.[0]?.debe;
  c1.panel = JSON.stringify(fichaAntes.cava.mesesArs) === JSON.stringify(fichaDespues.cava.mesesArs) && fichaAntes.cava.cuotaUsd === 50 && fichaDespues.cava.cuotaUsd === 50;
  c1.pend = fichaDespues.cava.cambioPendiente;
  c1.presupDic = antes.informe.presupuestoMes;
  // (enero se mira al final, con el reloj en enero)

  // ── 2 · plan al confirmar, desde la cava del club ──
  const c2 = {};
  const clubAntes = await club(U.r2, C.r2);
  c2.antes = { precio: clubAntes.productos.find(x => x.id === PR.p1)?.precio, bloq: clubAntes.productos.find(x => x.id === PR.esc)?.bloqueado, queda: clubAntes.queda, plan: clubAntes.plan };
  { const { ctx, p } = await abrir(U.r2, '#compras/club', `[data-ccl-prod="${PR.p1}"] [data-ccl="menos-gr"]`);
    await p.locator(`[data-ccl-prod="${PR.p1}"] [data-ccl="menos-gr"]`).click();
    await p.waitForSelector('[data-tp="subir"]');
    c2.hash = await p.evaluate(() => location.hash);
    c2.elegida = await p.evaluate(() => document.querySelector('.tp-op.on')?.getAttribute('data-tp-op'));
    c2.boton = await texto(p, '[data-tp="subir"]');
    c2.tarjetaPlan = await hay(p, '[data-tp="plan-gr"]');
    c2.nota = await texto(p, '[data-tp="nota"]');
    await p.locator('[data-tp="subir"]').click();
    await p.waitForSelector('[data-tp="confirmar"]');
    c2.conf = await texto(p, '[data-tp="confirmar"]');
    await p.locator('[data-tp="confirmar-si"]').click();
    await p.waitForSelector('[data-tp="listo"]', { timeout: 15000 }).catch(() => {});
    c2.listo = await texto(p, '[data-tp="listo"] p');
    c2.hoy = await texto(p, '[data-tp="hoy-t"]');
    c2.pendiente = await texto(p, '[data-tp="pendiente"]');
    c2.escribinosBajoHoy = await p.evaluate(() => { const h = document.querySelector('[data-tp="hoy"]'), e = document.querySelector('[data-tp="escribinos"]'); return !!h && !!e && !document.querySelector('[data-tp="opciones"]'); });
    await p.locator('[data-tp="volver-club"]').click();
    await p.waitForSelector(`[data-ccl-prod="${PR.p1}"] [data-ccl="precio"]`);
    await p.waitForFunction(id => document.querySelector(`[data-ccl-prod="${id}"] [data-ccl="precio"]`)?.textContent === '$28.800', PR.p1, { timeout: 15000 }).catch(() => {});
    c2.precioUI = await texto(p, `[data-ccl-prod="${PR.p1}"] [data-ccl="precio"]`);
    c2.escasoUI = await p.evaluate(() => document.querySelector('[data-ccl-escaso]')?.getAttribute('data-ccl-escaso'));
    c2.quedaUI = await texto(p, '[data-ccl="queda"]');
    await ctx.close(); }
  const clubDespues = await club(U.r2, C.r2);
  c2.despues = { precio: clubDespues.productos.find(x => x.id === PR.p1)?.precio, bloq: clubDespues.productos.find(x => x.id === PR.esc)?.bloqueado, queda: clubDespues.queda, plan: clubDespues.plan,
    disp: clubDespues.cuentaMes?.disponible, dispAntes: clubAntes.cuentaMes?.disponible };

  // ── 3 · grupal + personal ──
  const c3 = {};
  c3.lect = await plan(U.soc);
  { const { ctx, p } = await abrir(U.soc, '#plan', '[data-tp="opciones"]', 390, C.socP);
    c3.ui = { hoy: await texto(p, '[data-tp="hoy-t"]'), desglose: await texto(p, '[data-tp="desglose"]'), etq: await texto(p, '[data-tp="etiqueta"]'),
      elegida: await p.evaluate(() => document.querySelector('.tp-op.on')?.getAttribute('data-tp-op')), gr: await texto(p, '[data-tp="plan-gr"]'), boton: await texto(p, '[data-tp="subir"]'),
      ahora: await p.evaluate(() => document.querySelectorAll('.tp-op.ahora').length), ops: await p.evaluate(() => [...document.querySelectorAll('[data-tp-op]')].map(b => b.getAttribute('data-tp-op')).join()) };
    // "Otro" con un monto que no vale: el error en el mismo renglón
    await p.locator('[data-tp-op="otro"]').click();
    await p.locator('[data-tp="otro"] input').fill('30');
    c3.ui.otroError = await texto(p, '[data-tp="otro-error"]');
    c3.ui.otroDis = await p.locator('[data-tp="subir"]').isDisabled();
    await p.locator('[data-tp-op="50"]').click();
    await p.locator('[data-tp="subir"]').click();
    await p.locator('[data-tp="confirmar-si"]').click();
    await p.waitForSelector('[data-tp="listo"]', { timeout: 15000 }).catch(() => {});
    c3.ui.listo = await texto(p, '[data-tp="listo"] p');
    await ctx.close(); }
  const fp = DB[T.cavas].find(c => c.id === C.socP).fields;
  c3.cava = { saldoDesde: fp[CV.saldoDesde], cuotasDesde: fp[CV.cuotasDesde], saldoInicial: fp[CV.saldoInicial], cuota: fp[CV.cuota] ?? null };
  const mSoc = await montos(U.soc, C.socP);
  c3.dic = { presupuesto: mSoc.informe.presupuestoMes, meses: mSoc.compras.meses.length, plan: mSoc.informe.plan };
  c3.cambio = DB[T.cambios].find(r => r.fields[CC.cava]?.[0] === C.socP)?.fields ?? {};

  // ── 4 · validaciones ──
  const c4 = {
    baja: (await subir(U.r3, 50)).estado, igual: (await subir(U.r3, 75)).estado, decimal: (await subir(U.r3, 100.5)).estado, poco: (await subir(U.r3, 49)).estado,
    mucho: (await subir(U.r3, 2001)).estado, ajena: (await subir(U.r3, 100, C.otro)).estado, grupal: (await subir(U.soc, 200, C.grupal)).estado,
    ok: (await subir(U.r3, 100)).estado, segundo: await subir(U.r3, 150),
  };
  c4.filasR3 = DB[T.cambios].filter(r => r.fields[CC.cava]?.[0] === C.r3).length;
  c4.cuotaIntacta = DB[T.cavas].find(c => c.id === C.r3).fields[CV.cuota];

  // ── 5 · panel y entradas ──
  const c5 = {};
  c5.lista = (await admin('list')).cambios?.map(x => `${x.numero}|${x.persona}|${x.anterior}|${x.usd}|${x.desde}|${x.pasaAGranReserva}`);
  { const { ctx, p } = await abrir(U.admin, '#admin', '[data-adm="cambios"]', 1280);
    c5.filas = await p.evaluate(() => document.querySelectorAll('[data-adm-cambio]').length);
    c5.renglon = await texto(p, `[data-adm-cambio] .adm-cambio-txt`);
    await p.locator('[data-adm="visto"]').first().click();
    await p.waitForFunction(n => document.querySelectorAll('[data-adm-cambio]').length === n - 1, c5.filas, { timeout: 15000 }).catch(() => {});
    c5.filasDespues = await p.evaluate(() => document.querySelectorAll('[data-adm-cambio]').length);
    await ctx.close(); }
  c5.planR3Antes = (await montos(U.r3, C.r3)).informe.plan;
  { const { ctx, p } = await abrir(U.admin, `#admin/${C.r3}`, '[data-adm="cancelar-cambio"]', 1280);
    c5.pendTxt = await texto(p, '[data-adm="cambio-pendiente"]');
    await p.locator('[data-adm="cancelar-cambio"]').click();
    c5.hojaTxt = await texto(p, '[data-adm="hoja-cancelar-cambio"] p');
    await p.locator('[data-adm="hoja-cancelar-cambio"] button[type="submit"]').click();
    await p.waitForFunction(() => !document.querySelector('[data-adm="cambio-pendiente"]'), null, { timeout: 15000 }).catch(() => {});
    c5.pendDespues = await hay(p, '[data-adm="cambio-pendiente"]');
    await ctx.close(); }
  c5.planR3Despues = (await montos(U.r3, C.r3)).informe.plan;
  c5.estadoR3 = DB[T.cambios].find(r => r.fields[CC.cava]?.[0] === C.r3)?.fields[CC.estado];
  { const { ctx, p } = await abrir(U.otro, '#compras/club', `[data-ccl-prod="${PR.p1}"] [data-ccl="menos-gr"]`);
    await p.locator(`[data-ccl-prod="${PR.p1}"] [data-ccl="menos-gr"]`).click();
    await p.waitForSelector('[data-tp="volver"]');
    c5.barra = await p.evaluate(() => document.querySelector('.appbar-item.on')?.getAttribute('data-pantalla'));
    await p.locator('[data-tp="volver"]').click();
    await p.waitForSelector('[data-ccl="pantalla"]', { timeout: 15000 }).catch(() => {});
    c5.volver = await p.evaluate(() => location.hash);
    await p.locator('[data-ses="nombre"]').click();
    c5.menu = await p.evaluate(() => [...document.querySelectorAll('[data-ses="menu"] button')].map(b => b.textContent).join('|'));
    await p.locator('[data-ses="tu-plan"]').click();
    await p.waitForSelector('[data-tp="pantalla"]', { timeout: 15000 }).catch(() => {});
    c5.menuHash = await p.evaluate(() => location.hash);
    await ctx.close(); }
  { const { ctx, p } = await abrir(U.admin, '', '.appbar, [data-adm]', 390);
    await p.locator('[data-ses="nombre"]').click();
    c5.menuAdmin = await p.evaluate(() => [...document.querySelectorAll('[data-ses="menu"] button')].map(b => b.textContent).join('|'));
    await ctx.close(); }

  // ── los anchos ──
  const medir = (p, conScroll = true) => p.evaluate(conScroll => {
    const R = e => e.getBoundingClientRect();
    const lineas = e => { const w = document.createTreeWalker(e, NodeFilter.SHOW_TEXT), rs = [];
      for (let t = w.nextNode(); t; t = w.nextNode()) { const rg = document.createRange(); rg.selectNodeContents(t); for (const r of rg.getClientRects()) if (r.width > 0) rs.push(r); }
      if (rs.length < 2) return 1;
      const alto = Math.max(...rs.map(r => r.height)), arriba = Math.min(...rs.map(r => r.top)), abajo = Math.max(...rs.map(r => r.bottom));
      return abajo - arriba <= alto * 1.4 ? 1 : 2; };
    const una = '.tp-op b, .tp-op small, .tp-btn, .tp-btn-claro, .tp-rot, .tp-t, .tp-volver, .tp-otro span, .adm-cambio-visto, .ses-menu button, .vi-gr-btn';
    const partidos = [...document.querySelectorAll(una)].filter(e => e.textContent.trim() && lineas(e) > 1).map(e => e.textContent.trim());
    const cortadas = [...document.querySelectorAll(una)].filter(e => e.scrollWidth > e.clientWidth + 1).map(e => e.textContent.trim());
    const cajas = [...document.querySelectorAll('.tp-hoy, .tp-ops, .tp-plan, .tp-otro, .tp-conf, .adm-cambios, .det-panel')];
    const fuera = cajas.flatMap(c => [...c.querySelectorAll('*')].filter(e => R(e).width > 0 && (R(e).right > R(c).right + 1 || R(e).left < R(c).left - 1)).map(e => (e.textContent || e.className).trim().slice(0, 30)));
    const ops = [...document.querySelectorAll('.tp-op')].map(R);
    const pisadas = ops.some((a, i) => ops.some((b, j) => i < j && a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1));
    return { partidos, cortadas, fuera, pisadas, scroll: conScroll && document.documentElement.scrollWidth > innerWidth };
  }, conScroll);
  const vistas = {};
  for (const w of [320, 390, 1280]) {
    { const { ctx, p } = await abrir(U.otro, '#plan', '[data-tp="opciones"]', w);   // con opciones, "Otro" abierto y la confirmación
      await p.locator('[data-tp-op="otro"]').click(); await p.locator('[data-tp="otro"] input').fill('30');
      vistas[`opciones${w}`] = await medir(p);
      await p.locator('[data-tp-op="100"]').click(); await p.locator('[data-tp="subir"]').click(); await p.waitForSelector('[data-tp="confirmar"]');
      vistas[`confirmar${w}`] = await medir(p);
      if (process.env.TP_FOTOS && w !== 320) await p.screenshot({ path: join(process.env.TP_FOTOS, `plan${w}.png`), fullPage: true });
      await ctx.close(); }
    { const { ctx, p } = await abrir(U.r2, '#plan', '[data-tp="pendiente"]', w);
      vistas[`pendiente${w}`] = await medir(p);
      await ctx.close(); }
    { const { ctx, p } = await abrir(U.admin, '#admin', '[data-adm="cambios"]', w);
      vistas[`panel${w}`] = await medir(p, false);   // (la tabla del panel ya existía: acá se mide sólo el aviso nuevo)
      if (process.env.TP_FOTOS && w === 1280) await p.screenshot({ path: join(process.env.TP_FOTOS, `panel${w}.png`) });
      await ctx.close(); }
  }

  // ── enero: la cuota nueva rige ──
  AHORA = ar('2027-01-05T10:00:00');
  const enero = await montos(U.r1, C.r1);
  const ene = enero.compras.meses.find(m => m.mes === '2027-01'), dic = enero.compras.meses.find(m => m.mes === '2026-12');
  c1.enero = { cuota: ene?.cuota, presup: enero.informe.presupuestoMes, dicIgual: sinCambio(dic) === sinCambio(antes.compras.meses.find(m => m.mes === '2026-12')),
    anteriores: antes.compras.meses.slice(0, 4).map(sinCambio).join() === enero.compras.meses.slice(0, 4).map(sinCambio).join() };
  const fichaEnero = await admin('detail', { cava: C.r1 });
  c1.panelEnero = { cuota: fichaEnero.cava.cuotaUsd, ene: fichaEnero.cava.mesesArs.find(m => m.mes === '2027-01')?.cuotaArs,
    previos: JSON.stringify(fichaEnero.cava.mesesArs.filter(m => m.mes < '2027-01')) === JSON.stringify(fichaAntes.cava.mesesArs), pend: fichaEnero.cava.cambioPendiente };

  resultados.push(check('1. Meses pasados: la individual de USD 50 (compras desde agosto) pide USD 100 desde enero; agosto a diciembre (presupuesto, saldos, deuda y los meses del panel) dan igual, "Cuota mensual" sigue en USD 50 con "Desde enero: USD 100"; en enero el presupuesto es USD 100 × $1.600 = $160.000',
    c1.r.estado === 200 && c1.meses && c1.cuotas && c1.debe > 0 && c1.panel && c1.pend?.usd === 100 && c1.pend?.desde === '2027-01' && c1.presupDic === 50
      && c1.enero.cuota === 160000 && c1.enero.presup === 100 && c1.enero.dicIgual && c1.enero.anteriores && c1.panelEnero.cuota === 100 && c1.panelEnero.ene === 160000 && c1.panelEnero.previos && !c1.panelEnero.pend,
    JSON.stringify({ ...c1, r: c1.r.estado })));
  resultados.push(check('2. Plan al confirmar: desde "Pagá $4.800 menos…" abre #plan con USD 100 elegido; al confirmar "Listo. Desde hoy sos Gran Reserva." y, de vuelta en la cava del club, $28.800 y el escaso desbloqueado; diciembre y lo que queda para asignar no cambian',
    c2.antes.precio === 33600 && c2.antes.bloq === true && c2.antes.plan === 'Reserva' && c2.hash === '#plan' && c2.elegida === '100' && c2.boton === 'Subir a USD 100 desde enero' && c2.tarjetaPlan
      && /^Gran Reserva rige desde que confirmás\. Diciembre sigue igual\./.test(c2.nota ?? '') && /suma USD 100 por mes \(\$157\.000 al dólar de diciembre/.test(c2.conf ?? '') && /Gran Reserva rige desde hoy\./.test(c2.conf ?? '')
      && c2.listo === 'Listo. Desde hoy sos Gran Reserva.' && c2.hoy === 'Gran Reserva · USD 50 por mes' && /DESDE ENERO ?USD 100 por mes · Gran Reserva/.test(c2.pendiente ?? '') && c2.escribinosBajoHoy
      && c2.precioUI === '$28.800' && c2.escasoUI === 'libre' && c2.despues.precio === 28800 && c2.despues.bloq === false && c2.despues.plan === 'Gran Reserva'
      && c2.despues.queda === c2.antes.queda && c2.despues.disp === c2.despues.dispAntes && c2.quedaUI === '$151.000', JSON.stringify(c2)));
  resultados.push(check('3. Grupal + personal: HOY "Reserva · USD 50 por mes" con "USD 50 en Los Siete · USD 0 en tu cava personal"; abre en USD 50 con GRAN RESERVA ("Empezar con USD 50 desde enero"); "Otro" de 30 da el error en el renglón; al confirmar, la personal queda con Saldo desde y Cuotas desde 2027-01-01 (saldo 0, sin tocar Cuota mensual) y en diciembre sigue solo catálogo',
    c3.lect.cuotaActual === 0 && c3.lect.sumaHoy === 50 && c3.lect.plan === 'Reserva' && c3.ui.hoy === 'Reserva · USD 50 por mes' && c3.ui.desglose === 'USD 50 en Los Siete · USD 0 en tu cava personal'
      && c3.ui.etq === 'Lo que ponés en tu cava personal, desde enero' && c3.ui.elegida === '50' && /GRAN RESERVA/.test(c3.ui.gr ?? '') && c3.ui.boton === 'Empezar con USD 50 desde enero'
      && c3.ui.ahora === 0 && c3.ui.ops === '50,75,100,150,200,otro' && /Mínimo USD 50/.test(c3.ui.otroError ?? '') && c3.ui.otroDis && c3.ui.listo === 'Listo. Desde hoy sos Gran Reserva.'
      && c3.cava.saldoDesde === '2027-01-01' && c3.cava.cuotasDesde === '2027-01-01' && c3.cava.saldoInicial === 0 && c3.cava.cuota === null
      && c3.dic.presupuesto === null && c3.dic.meses === 0 && c3.cambio[CC.usd] === 50 && c3.cambio[CC.desde] === '2027-01' && c3.cambio[CC.estado] === 'Nuevo' && c3.cambio.fldjim2wgeICate7x === 0
      && c3.cambio.fldxxcfDI9LMhRQUM === '#005 · USD 50 desde 2027-01', JSON.stringify(c3)));
  resultados.push(check('4. Validaciones: bajar (50 < 75) e igualar dan 409; 100,5, 49 y 2.001 dan 400; una cava ajena y una grupal, 403; subir a 100 anda; un segundo pedido da "Ya tenés un cambio para enero."; Cuota mensual intacta',
    c4.baja === 409 && c4.igual === 409 && c4.decimal === 400 && c4.poco === 400 && c4.mucho === 400 && c4.ajena === 403 && c4.grupal === 403 && c4.ok === 200
      && c4.segundo.estado === 409 && c4.segundo.cuerpo?.error === 'Ya tenés un cambio para enero.' && c4.filasR3 === 1 && c4.cuotaIntacta === 75, JSON.stringify(c4)));
  resultados.push(check('5. Panel y entradas: "CAMBIOS DE PLAN" con "#004 · Caro Validaciones · de USD 75 a USD 100 desde enero 2027" y "pasa a Gran Reserva"; "Visto" lo saca; "Cancelar cambio" lo cancela y el plan vuelve a Reserva; "Pagá $X menos…" abre #plan con Compras marcada y "‹ Volver" vuelve a #compras/club; el menú dice "Tu plan" arriba de "Salir" (y de "Panel Admin")',
    c5.lista?.length === 4 && c5.lista.includes('#004|Caro Validaciones|75|100|2027-01|true') && c5.filas === 4 && /pedido el 2\/12 10:00/.test(c5.renglon ?? '') && c5.filasDespues === 3
      && c5.planR3Antes === 'Gran Reserva' && /^Desde enero: USD 100 ?Cancelar cambio$/.test(c5.pendTxt ?? '') && c5.hojaTxt === 'La cuota de esta cava sigue en USD 75 y el plan vuelve a calcularse sin este cambio.'
      && !c5.pendDespues && c5.planR3Despues === 'Reserva' && c5.estadoR3 === 'Cancelado' && c5.barra === 'compras' && c5.volver === '#compras/club'
      && c5.menu === 'Tu plan|Salir' && c5.menuHash === '#plan' && c5.menuAdmin === 'Tu plan|Panel Admin|Salir', JSON.stringify(c5)));
  const malas = Object.entries(vistas).filter(([, v]) => v.partidos.length || v.cortadas.length || v.fuera.length || v.pisadas || v.scroll);
  console.log(`  ${malas.length ? 'FALLA' : 'OK   '}  anchos: a 320, 390 y 1280 px nada se parte, se corta ni se superpone (Tu plan con opciones, "Otro" y la confirmación; con cambio pendiente; el aviso del panel)${malas.length ? '  →  ' + JSON.stringify(malas) : ''}`);
  if (malas.length) resultados.push(false);
} finally { await browser?.close().catch(() => {}); srv.kill(); }
const ok = resultados.filter(Boolean).length, total = resultados.length;
console.log(`\n${ok}/${total}`);
process.exit(ok === 5 && total === 5 ? 0 : 1);
