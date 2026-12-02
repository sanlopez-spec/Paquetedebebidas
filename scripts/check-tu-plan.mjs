#!/usr/bin/env node
// Humo de "Tu plan" con "Bugs 6" (precio de la cava sin compra mensual, Panel al primer clic y cava personal). Local en Chromium, SIN
// Airtable real y con el reloj simulado (en el navegador y en las funciones): api/cava, api/montos (?accion=plan y ?accion=cava-club) y
// api/admin-cavas corren de verdad sobre una base en memoria; /api/auth simulado. Los datos son los de hoy (sólo números de cava):
// #001 grupal USD 350 / 7, #002 #004 #005 individuales USD 50 de miembros de #001, #006 USD 100, #007 USD 50, #003 #008 #009 #011 sin cuota
// de miembros de #001, #010 sin cuota. El Admin tiene #015 (sin cuota).
//   NODE_OPTIONS=--max-old-space-size=8192 npx vite build && node scripts/check-tu-plan.mjs
//   1. La regla: planDeCava da plan, precio y prioridad de la tabla; #003 con un cambio pendiente a USD 50 es Gran Reserva con prioridad, y
//      "Cancelar cambio" la vuelve a sin plan con precio Gran Reserva.
//   2. #003 y #010 en la cava del club y en Tu plan (precio Gran Reserva por #001 sin prioridad; empezar desbloquea el escaso); #002 "Comprar menos".
//   3. El panel: la cuota de #007 a USD 100 desde enero crea un Cambio de cuota "Visto", reemplaza el pendiente y no toca los meses pasados.
//   4. Entrar con #: "Panel Admin" al primer clic en una sesión nueva, /club/cava#plan abre Tu plan, #admin sin ser Admin va al Inicio.
//   5. El Inicio de #003 con los datos demorados (nunca "Estamos eligiendo…" ni Compras), "Lo último que abriste" a todo el ancho y la tabla.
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
const PUERTO = 4282, BASE = `http://localhost:${PUERTO}`;
Object.assign(process.env, { AIRTABLE_TOKEN: 'pat-de-prueba', AIRTABLE_WRITE_TOKEN: 'pat-de-prueba', SESSION_SECRET: 'clave-de-prueba-local-'.padEnd(40, 'x') });
const check = (n, ok, d = '') => { console.log(`  ${ok ? 'OK   ' : 'FALLA'}  ${n}${ok || !d ? '' : '  →  ' + d}`); return ok; };
const resultados = [];
async function cargarTs(ruta) {
  const { build } = await import('esbuild');
  const r = await build({ entryPoints: [join(ROOT, ruta)], bundle: true, platform: 'node', format: 'esm', write: false });
  const tmp = join(tmpdir(), `tp3-${DateReal.now()}-${Math.random().toString(36).slice(2)}.mjs`);
  writeFileSync(tmp, r.outputFiles[0].text, 'utf8');
  return import(pathToFileURL(tmp).href);
}

// ── la base en memoria ──
const T = { botellas: 'tblZIXNa2Ck3DNCwS', cavas: 'tblMlk7zZG5WreEL5', usuarios: 'tblrs54qDQH1JAHRW', membresias: 'tblETY9OBswoLrsxM', grupos: 'tblfSnuEMHR1Arqbj',
  cambio: 'tbl22foumsLmMopOs', club: 'tblBlaxiGlB0rVH8k', pagos: 'tblcZzM0bfticDCMK', cambios: 'tblF8qL6Ba9cwYlTU', consumos: 'tblvfDCiHNUXo1ZFQ' };
const F = { vino: 'fldUZflAbSpmIdK20', cava: 'fldekIJ54IKI1gd2R', cantidad: 'fldm87g7J9lHhI8pM', enGuarda: 'fldMTLDQLjYDZQRa2', origen: 'fldA3mlzf0ZkPy3nM',
  fecha: 'fld9RAJzfNv0du6iW', pagadoArs: 'fld7kmHUsYsQrMPxv', sugeridoArs: 'fldhhYrxkUpjTKEb9', consumidas: 'fldD5WKffD2MD03z8', vivino: 'fldWS6koVIWrXerQv', anada: 'fldKC7gp51yfg7wtF' };
const CV = { nombre: 'fldg3OXbdsSUUX7BR', tipo: 'fld1U9iCxg0ZpHXCW', grupo: 'fldB25kKxMcB1SiHH', usuario: 'fld21IIvt8fvxpIe4', cuota: 'fldfcZ0QRQmCQkWYo', saldoDesde: 'fldspJQEGYiEkmr8J',
  cuotasDesde: 'fldHoennfWz2cEd5t', saldoInicial: 'fldMPx4VJUx6kHPPr' };
const P = { producto: 'fldb9cNW0QxIJ3cWt', foto: 'fldctik92xGQ1kgeG', sugerido: 'fld11kTaEhXpRJT2Z', club: 'fldwIzxhr6MFzrytz', stock: 'fldVhO7xQtnRwRdvY', escaso: 'fldFupGriFoOhMhfG',
  desde: 'fldjA9BtpGTInd18x', activo: 'fldcZhiTkAMdORvXB', vino: 'fldEIX31fYfczRxfc', anada: 'fldRFF645K9IP9TN6', bodega: 'fldkVGM42fdrVCMFb', tipo: 'fldSl2QNOGj9aVOuZ', formato: 'fldkVqXQzBKSKLzg3' };
const CC = { estado: 'fldj8BDzETWmVuFvH', cava: 'fldMVeT5jKpQQupSE', usd: 'fldjJry3JPrhKMDiF', desde: 'fldwGX2ZfRH6ED2br', anterior: 'fldjim2wgeICate7x', pedidoPor: 'flda3bpWNxGgNWX8U' };
const NUM = ['001', '002', '003', '004', '005', '006', '007', '008', '009', '010', '011', '015'];
const C = Object.fromEntries(NUM.map(n => [n, `recCavaPrueba0${n}`]));
const U = Object.fromEntries(['002', '003', '004', '005', '006', '007', '008', '009', '010', '011', 'adm'].map(n => [n, `recUsrPrueba00${n}`]));
const G1 = 'recGrupoPrueba001', PR = { p1: 'recProdMalbec0002', esc: 'recProdEscaso0001' };
const DOL = { '2026-10': 1500, '2026-11': 1550, '2026-12': 1630, '2027-01': 1650 };
const usuario = (id, nombre, email, extra = {}) => ({ id, createdTime: '2026-01-01', fields: { fldCyrZEH75CRuq6x: nombre, fldp0uizp9t8JvXCS: email, ...extra } });
const cuotaDesde = (usd, mes = '2026-10') => ({ [CV.cuota]: usd, [CV.saldoDesde]: `${mes}-01`, [CV.cuotasDesde]: `${mes}-01`, [CV.saldoInicial]: 0 });
const individual = (n, dueno, extra = {}) => ({ id: C[n], createdTime: '2026-01-01', fields: { [CV.nombre]: `Cava #${n}`, [CV.tipo]: 'Individual', [CV.usuario]: [dueno], ...extra } });
let nb = 0, nm = 0;
const compra = (cava, mes, cant, ars) => ({ id: `recBot${String(++nb).padStart(11, '0')}`, createdTime: '2026-01-01', fields: { [F.vino]: `Vino ${nb}`, [F.cava]: [cava], [F.cantidad]: cant,
  [F.enGuarda]: cant, [F.origen]: 'Compra club', [F.fecha]: `${mes}-01`, [F.pagadoArs]: ars, [F.sugeridoArs]: Math.round(ars * 1.5), fldv4njMaHOaG2yOY: ars / DOL[mes], fldDzDpsRhlBVetGQ: ars * 1.5 / DOL[mes] } });
const memb = (u, g) => ({ id: `recMembPrueba${String(++nm).padStart(4, '0')}`, createdTime: '2026-01-01', fields: { fld0RfCA3DA1WMMsH: [u], fldgzZDW42nHsMBpw: [g], fldm9E5sqb2n7ncqY: 'Miembro', flda7ZqecAcLHLyQz: '2026-10-01' } });
// #003: una botella de casa ya abierta (para "Lo último que abriste")
const abierta = { id: 'recBotAbierta0003', createdTime: '2026-01-01', fields: { [F.vino]: 'Malbec de Casa', [F.cava]: [C['003']], [F.cantidad]: 1, [F.enGuarda]: 0, [F.consumidas]: 1,
  [F.origen]: 'Aporte socio', [F.fecha]: '2026-11-02', [F.vivino]: 4.1, [F.anada]: 2019 } };
const DE_001 = ['002', '004', '005', '003', '008', '009', '011'];
const DB = {
  [T.usuarios]: Object.entries(U).map(([n, id]) => usuario(id, `Socio ${n}`, `s${n}@example.com`, n === 'adm' ? { fldT2xWZIM0gJ9fMX: true } : {})),
  [T.cavas]: [{ id: C['001'], createdTime: '2026-01-01', fields: { [CV.nombre]: 'Cava #001', [CV.tipo]: 'Grupal', [CV.grupo]: [G1], ...cuotaDesde(350) } },
    ...['002', '004', '005'].map(n => individual(n, U[n], cuotaDesde(50))), individual('006', U['006'], cuotaDesde(100)), individual('007', U['007'], cuotaDesde(50)),
    ...['003', '008', '009', '011', '010'].map(n => individual(n, U[n])), individual('015', U.adm)],
  [T.grupos]: [{ id: G1, createdTime: '2026-01-01', fields: { fldjqRJpQIlTf59lm: 'Club EDB #001', fldAZwiCdDJ9GJ6jF: 'Grupo #001', fldQwFVmww5t8pPox: 7 } }],
  [T.membresias]: DE_001.map(n => memb(U[n], G1)),
  [T.botellas]: [compra(C['007'], '2026-10', 2, 30000), compra(C['007'], '2026-11', 2, 31000), abierta],
  [T.consumos]: [{ id: 'recConsumo0000003', createdTime: '2026-11-20T00:00:00.000Z', fields: { fldxtM9Sk5kjFthch: [abierta.id], fldmQ1NU9iS7blDBF: [U['003']], fldst9TObn0RlTmZQ: 1,
    fld9C1dM0eAorQ2VG: '2026-11-20', fldU4IKr05dBVw2es: ['Malbec de Casa'], fldwLeledoDNJX5e0: 2019 } }],
  [T.pagos]: [],
  [T.cambio]: Object.entries(DOL).map(([m, v], i) => ({ id: `recCambio0000${String(i).padStart(2, '0')}0`, createdTime: `2026-01-0${i + 1}`, fields: { fldQqnVlVgkMedg35: m, fldUQpfvTQ5CzYSDC: v } })),
  [T.club]: [
    { id: PR.esc, createdTime: '2026-11-01', fields: { [P.producto]: 'Gran Añejo Escaso', [P.vino]: 'Gran Añejo Escaso', [P.activo]: true, [P.formato]: '750', [P.tipo]: 'Tinto', [P.bodega]: 'Bodega Prueba',
      [P.anada]: 2014, [P.desde]: '2026-12-01', [P.foto]: 'https://acdn.mitiendanube.com/stores/prueba/botella.png', [P.stock]: 4, [P.escaso]: true, [P.sugerido]: 200000, [P.club]: 120000 } },
    { id: PR.p1, createdTime: '2026-11-01', fields: { [P.producto]: 'Malbec Nuevo', [P.vino]: 'Malbec Nuevo', [P.activo]: true, [P.formato]: '750', [P.tipo]: 'Tinto', [P.bodega]: 'Bodega Prueba',
      [P.anada]: 2022, [P.desde]: '2026-10-01', [P.foto]: 'https://acdn.mitiendanube.com/stores/prueba/botella.png', [P.stock]: 11, [P.sugerido]: 48000, [P.club]: 28800 } }],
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
const PL = await cargarTs('api/_lib/plan.ts');
const H = { '/api/cava': (await cargarTs('api/cava.ts')).default, '/api/montos': (await cargarTs('api/montos.ts')).default, '/api/admin-cavas': (await cargarTs('api/admin-cavas.ts')).default };
const cookieDe = id => `${S.COOKIE_SESION}=${encodeURIComponent(S.firmar({ u: id, x: Date.now() + 3600_000 }, 'sesion'))}`;
async function llamar(ruta, quien, method, query, body) {
  let estado = 200, cuerpo = null;
  await H[ruta]({ method, query, headers: { cookie: cookieDe(quien) }, body }, { setHeader() {}, status(e) { estado = e; return this; }, json(b) { cuerpo = b; return this; }, end() { return this; } });
  return { estado, cuerpo };
}
const subir = (quien, cava, usd) => llamar('/api/montos', U[quien], 'POST', { accion: 'plan' }, { cavaId: C[cava], usd });
const montos = (quien, cava) => llamar('/api/montos', U[quien], 'GET', { cava: C[cava] }).then(r => r.cuerpo);
const reglas = async () => { const { cavas, gruposDe } = await PL.leerCuotas(); return Object.fromEntries(NUM.map(n => { const x = PL.planDeCava(cavas.find(c => c.id === C[n]), cavas, gruposDe); return [n, [x.plan, x.precio, x.prioridad]]; })); };
const cavaA = (n, tipo, titulo, propia = true) => ({ id: C[n], nombre: `Cava #${n}`, tipo, miembros: tipo === 'Grupal' ? 7 : 1, propia, dueno: '', titulo, avatar: false, puedeAvatar: false });
const ses = (n, cavas, admin = false) => ({ sesion: true, usuario: { nombre: `Socio ${n}`, email: `s${n}@example.com`, admin }, cavas });
const conGrupo = n => ses(n, [cavaA('001', 'Grupal', 'Grupo #001'), cavaA(n, 'Individual', 'Cava personal')]);
const SESIONES = {
  [U['002']]: conGrupo('002'), [U['003']]: conGrupo('003'), [U['009']]: conGrupo('009'),
  [U['007']]: ses('007', [cavaA('007', 'Individual', 'Cava personal')]), [U['010']]: ses('010', [cavaA('010', 'Individual', 'Cava personal')]),
  [U.adm]: ses('adm', [cavaA('015', 'Individual', 'Cava personal')], true),
};
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
const ESPERA = ms => new Promise(r => setTimeout(r, ms));

const srv = spawn(process.execPath, [join(ROOT, 'node_modules', 'vite', 'bin', 'vite.js'), 'preview', '--port', String(PUERTO), '--strictPort'], { cwd: ROOT, stdio: 'ignore' });
let browser;
try {
  for (let i = 0; i < 40; i++) { try { if ((await fetchReal(BASE)).ok) break; } catch {} await ESPERA(500); }
  try { browser = await chromium.launch({ headless: true }); } catch (e) { if (existsSync('/opt/pw-browsers/chromium')) browser = await chromium.launch({ headless: true, executablePath: '/opt/pw-browsers/chromium' }); else throw e; }
  // un navegador nuevo: cavaSel = la cava guardada (null = nada guardado: sesión nueva); demora = ms de espera en /api/cava y /api/montos
  const contexto = async (quien, { ancho = 390, cavaSel, demora = 0 } = {}) => {
    const ctx = await browser.newContext({ viewport: { width: ancho, height: 900 }, timezoneId: 'America/Argentina/Buenos_Aires', reducedMotion: 'reduce' });
    await ctx.clock.setFixedTime(new DateReal(AHORA));
    if (cavaSel !== null) await ctx.addInitScript(id => { try { localStorage.setItem('edb_cava', id); } catch {} }, cavaSel ?? SESIONES[quien]?.cavas.at(-1)?.id ?? '');
    await ctx.route('https://acdn.mitiendanube.com/**', r => r.fulfill({ status: 200, contentType: 'image/png', body: PNG }));
    await ctx.route('**/api/**', async r => {
      const u = new URL(r.request().url());
      if (u.pathname === '/api/auth') return r.fulfill({ json: SESIONES[quien] ?? { sesion: false } });
      if (H[u.pathname]) {
        if (demora && (u.pathname === '/api/cava' || u.pathname === '/api/montos')) await ESPERA(demora);
        const query = Object.fromEntries(u.searchParams), body = r.request().postData() ? JSON.parse(r.request().postData()) : undefined;
        const x = await llamar(u.pathname, quien, r.request().method(), query, body);
        return r.fulfill({ status: x.estado, json: x.cuerpo });
      }
      return r.fulfill({ status: 404, json: { error: 'no hay' } });
    });
    return ctx;
  };
  const abrir = async (quien, hash, espera, op = {}) => {
    const ctx = await contexto(quien, op);
    const p = await ctx.newPage();
    await p.goto(`${BASE}/club/cava${hash}`, { waitUntil: 'domcontentloaded' });
    await p.waitForSelector(espera, { timeout: 40000 });
    await p.waitForTimeout(600);
    return { ctx, p };
  };
  const texto = (p, sel) => p.evaluate(s => document.querySelector(s)?.innerText?.replace(/\s+/g, ' ').trim() ?? null, sel);
  const hay = (p, sel) => p.evaluate(s => !!document.querySelector(s), sel);
  const card = n => `[data-tp-cava="#${n}"]`;
  const prod = (id, sel) => `[data-ccl-prod="${id}"] ${sel}`;

  // ── 1 · la regla ──
  const c1 = { tabla: await reglas() };
  c1.pedido = (await subir('003', '003', 50)).estado;
  c1.con = (await reglas())['003'];
  const fila003 = DB[T.cambios].find(r => r.fields[CC.cava]?.[0] === C['003']);
  c1.cancelar = (await llamar('/api/admin-cavas', U.adm, 'POST', { action: 'cambioCuotaCancelar' }, { id: fila003?.id })).estado;
  c1.sin = (await reglas())['003'];
  const GR = 'Gran Reserva';
  const ESPERADO = { '001': [GR, GR, true], '002': [GR, GR, true], '004': [GR, GR, true], '005': [GR, GR, true], '006': [GR, GR, true], '007': ['Reserva', 'Reserva', false],
    '003': [null, GR, false], '008': [null, GR, false], '009': [null, GR, false], '011': [null, GR, false], '010': [null, null, false] };
  c1.ok = Object.entries(ESPERADO).every(([n, e]) => JSON.stringify(c1.tabla[n]) === JSON.stringify(e));

  // ── 2 · #003 y #010 en la cava del club y en Tu plan; #002 "Comprar menos" ──
  const c2 = {};
  { const { ctx, p } = await abrir(U['003'], '#compras/club', prod(PR.p1, '[data-ccl="precio"]'), { cavaSel: C['003'] });
    c2.precio = await texto(p, prod(PR.p1, '[data-ccl="precio"]'));
    c2.menosGr = await hay(p, prod(PR.p1, '[data-ccl="menos-gr"]'));
    c2.bloq = await texto(p, prod(PR.esc, '[data-ccl="bloqueado"]'));
    c2.inv = await texto(p, '[data-ccl="invitacion"] p');
    await p.locator(prod(PR.esc, '[data-ccl="pasate"]')).click();
    await p.waitForSelector(`${card('003')} [data-tp="editor"]`, { timeout: 15000 }).catch(() => {});
    c2.monto = await texto(p, `${card('003')} [data-tp="monto"]`);
    c2.incluye = await texto(p, `${card('003')} [data-tp="incluye"]`);
    c2.linea = await texto(p, `${card('003')} [data-tp="linea"]`);
    await p.locator(`${card('003')} [data-tp="subir"]`).click();
    await p.locator('[data-tp="confirmar-si"]').click();
    await p.waitForSelector('[data-tp="volver-club"]', { timeout: 15000 }).catch(() => {});
    await p.locator('[data-tp="volver-club"]').click();
    await p.waitForSelector(`[data-ccl-prod="${PR.esc}"]`, { timeout: 15000 }).catch(() => {});
    await p.waitForFunction(id => document.querySelector(`[data-ccl-prod="${id}"]`)?.getAttribute('data-ccl-escaso') === 'libre', PR.esc, { timeout: 15000 }).catch(() => {});
    c2.escasoDespues = await p.evaluate(id => document.querySelector(`[data-ccl-prod="${id}"]`)?.getAttribute('data-ccl-escaso'), PR.esc);
    c2.hashDespues = await p.evaluate(() => location.hash);
    await ctx.close(); }
  { const { ctx, p } = await abrir(U['010'], '#compras/club', prod(PR.p1, '[data-ccl="precio"]'));
    c2.precio010 = await texto(p, prod(PR.p1, '[data-ccl="precio"]'));
    c2.menosGr010 = await texto(p, prod(PR.p1, '[data-ccl="menos-gr"]'));
    c2.inv010 = await texto(p, '[data-ccl="invitacion"] p');
    await ctx.close(); }
  { const { ctx, p } = await abrir(U['002'], '#plan', `${card('002')} [data-tp="comprar-menos"]`, { cavaSel: C['002'] });
    await p.locator(`${card('002')} [data-tp="comprar-menos"]`).click();
    await p.waitForSelector('[data-tp="comprar-menos-hoja"]');
    c2.menos002 = await texto(p, '[data-tp="comprar-menos-hoja"]');
    await ctx.close(); }

  // ── 3 · el panel: la cuota de #007 a USD 100 desde enero ──
  const c3 = {};
  const antes007 = await montos('007', '007');
  c3.pendiente = (await subir('007', '007', 80)).estado;   // un cambio pendiente anterior (USD 80 desde enero)
  const filaPend = DB[T.cambios].find(r => r.fields[CC.cava]?.[0] === C['007']);
  { const { ctx, p } = await abrir(U.adm, `#admin/${C['007']}`, 'h3 .cm-link', { ancho: 1280 });
    await p.locator('h3:has-text("Configuración") .cm-link').click();
    await p.waitForSelector('[data-adm="cuota"]');
    c3.desdeAntes = await hay(p, '[data-adm="cuota-desde"]');
    await p.locator('[data-adm="cuota"]').fill('100');
    c3.desde = await texto(p, '[data-adm="cuota-desde"] [data-cm="desde"]');
    c3.prevActivo = !(await p.locator('[data-cm="desde-prev"]').isDisabled());
    await p.locator('[data-cm="desde-prev"]').click();
    c3.desdeDic = await texto(p, '[data-cm="desde"]');
    c3.prevApagado = await p.locator('[data-cm="desde-prev"]').isDisabled();
    await p.locator('[data-cm="desde-next"]').click();
    c3.reemplaza = await texto(p, '[data-adm="reemplaza"]');
    c3.vista = await texto(p, '[data-adm="plan"]');
    await p.locator('.ses-sheet button[type="submit"]').click();
    await p.waitForSelector('[data-adm="cambio-pendiente"]', { timeout: 15000 }).catch(() => {});
    c3.pendTxt = await texto(p, '[data-adm="cambio-pendiente"]');
    await ctx.close(); }
  const nuevaFila = DB[T.cambios].filter(r => r.fields[CC.cava]?.[0] === C['007']).at(-1)?.fields ?? {};
  c3.nueva = { usd: nuevaFila[CC.usd], desde: nuevaFila[CC.desde], anterior: nuevaFila[CC.anterior], estado: nuevaFila[CC.estado], por: nuevaFila[CC.pedidoPor]?.[0] === U.adm };
  c3.vieja = filaPend?.fields[CC.estado];
  c3.cuotaFila = DB[T.cavas].find(c => c.id === C['007']).fields[CV.cuota];
  const despues007 = await montos('007', '007');
  const mesesDe = m => JSON.stringify(m.compras.meses.filter(x => x.mes < '2027-01').map(x => [x.mes, x.cuota, x.asignado, x.disponible, x.queda]));
  c3.mesesIguales = mesesDe(antes007) === mesesDe(despues007) && antes007.compras.meses.length >= 3;

  // ── 4 · entrar con # ──
  const c4 = {};
  { const ctx = await contexto(U.adm, { ancho: 1280, cavaSel: null });   // sesión nueva: nada guardado en el navegador
    const p = await ctx.newPage();
    await p.goto(`${BASE}/club`, { waitUntil: 'domcontentloaded' });
    await p.waitForSelector('[data-ses="nombre"]', { timeout: 40000 });
    await p.locator('[data-ses="nombre"]:visible').first().click();
    await p.locator('[data-ses="panel-admin"]:visible').first().click();
    await p.waitForSelector('[data-pantalla="admin"] [data-adm]', { timeout: 20000 }).catch(() => {});
    await p.waitForTimeout(2500);
    c4.panel = { url: p.url().replace(BASE, ''), admin: await hay(p, '[data-pantalla="admin"] [data-adm]') };
    await ctx.close(); }
  { const ctx = await contexto(U['007'], { cavaSel: null });
    const p = await ctx.newPage();
    await p.goto(`${BASE}/club/cava#plan`, { waitUntil: 'domcontentloaded' });
    await p.waitForSelector('[data-tp="cavas"]', { timeout: 20000 }).catch(() => {});
    await p.waitForTimeout(2500);
    c4.plan = { hash: await p.evaluate(() => location.hash), pantalla: await hay(p, '[data-tp="cavas"]') };
    await ctx.close(); }
  { const ctx = await contexto(U['010']);
    const p = await ctx.newPage();
    await p.goto(`${BASE}/club/cava#admin`, { waitUntil: 'domcontentloaded' });
    await p.waitForSelector('[data-pantalla="inicio"]', { timeout: 20000 }).catch(() => {});
    await p.waitForTimeout(1500);
    c4.noAdmin = { hash: await p.evaluate(() => location.hash), inicio: await hay(p, '[data-pantalla="inicio"]'), panel: await hay(p, '[data-adm]') };
    await ctx.close(); }

  // ── 5 · el Inicio de #003 con los datos demorados, "Lo último que abriste" y la tabla ──
  const c5 = {};
  { const ctx = await contexto(U['003'], { ancho: 1280, cavaSel: C['003'], demora: 1000 });
    await ctx.addInitScript(() => {
      window.__visto = [];
      const mirar = () => {
        if (document.querySelector('[data-compras-estado], [data-banda="4"], [data-bloque="compras"]')) window.__visto.push('compras');
        if ((document.body?.textContent ?? '').includes('Estamos eligiendo')) window.__visto.push('eligiendo');
      };
      new MutationObserver(mirar).observe(document, { subtree: true, childList: true, characterData: true });
    });
    const p = await ctx.newPage();
    await p.goto(`${BASE}/club/cava`, { waitUntil: 'domcontentloaded' });
    await p.waitForSelector('.junta', { timeout: 40000 }).catch(() => {});
    await p.waitForTimeout(2500);
    c5.visto = [...new Set(await p.evaluate(() => window.__visto))];
    c5.junta = await p.evaluate(() => {
      const j = document.querySelector('.junta'), l = document.querySelector('.junta-vinos'), v = document.querySelector('.jv-viv'), c = document.querySelector('.junta-cuerpo');
      if (!j || !l || !v || !c) return null;
      const R = e => e.getBoundingClientRect(), cs = getComputedStyle(c);
      return { tarjeta: Math.round(R(j).width), lista: Math.round(R(l).width), vivDerecha: Math.round(R(c).right - parseFloat(cs.paddingRight) - R(v).right), titulo: document.querySelector('.junta-t')?.textContent };
    });
    if (process.env.TP_FOTOS) await p.screenshot({ path: join(process.env.TP_FOTOS, 'inicio003.png'), fullPage: true });
    await ctx.close(); }
  { const { ctx, p } = await abrir(U['010'], '#plan', '[data-tp="tabla"]');
    c5.tabla = await p.evaluate(() => {
      const R = e => e.getBoundingClientRect();
      const cols = ['Reserva', 'Gran Reserva'].map(n => document.querySelector(`[data-tp-col="${n}"]`));
      const nom = cols.map(c => c.querySelector('.tp-col-n')), marca = document.querySelector('[data-tp="marca-cambio"]');
      return { misma: Math.abs(R(nom[0]).top - R(nom[1]).top) < 1, debajo: !!marca && R(marca).top >= R(marca.parentElement.querySelector('.tp-col-n')).bottom - 1,
        enGr: !!marca && marca.closest('[data-tp-col]')?.getAttribute('data-tp-col') === 'Gran Reserva' };
    });
    await ctx.close(); }

  // ── los anchos ──
  const medir = p => p.evaluate(() => {
    const R = e => e.getBoundingClientRect();
    const lineas = e => { const w = document.createTreeWalker(e, NodeFilter.SHOW_TEXT), rs = [];
      for (let t = w.nextNode(); t; t = w.nextNode()) { const rg = document.createRange(); rg.selectNodeContents(t); for (const r of rg.getClientRects()) if (r.width > 0) rs.push(r); }
      if (rs.length < 2) return 1;
      const alto = Math.max(...rs.map(r => r.height)), arriba = Math.min(...rs.map(r => r.top)), abajo = Math.max(...rs.map(r => r.bottom));
      return abajo - arriba <= alto * 1.4 ? 1 : 2; };
    const una = '.tp-pil, .tp-btn, .tp-btn-claro, .tp-t, .tp-link, .tp-preg, .tp-bajo span, .tp-col-n, .tp-marca, .tp-tabla td, .tp-campo, .vi-gr-btn, .sf-rot, .adm-plan';   // (el precio del escaso y el título de la tarjeta del Inicio ya bajaban de renglón a 320 px: no son de esta ronda)
    const partidos = [...document.querySelectorAll(una)].filter(e => e.textContent.trim() && lineas(e) > 1).map(e => e.textContent.trim());
    const cortadas = [...document.querySelectorAll(una)].filter(e => e.scrollWidth > e.clientWidth + 1).map(e => e.textContent.trim());
    const cajas = [...document.querySelectorAll('.tp-cava, .tp-tabla, .tp-hoja, .tp-paso, .tp-pie, .ccl-inv, .junta, .ses-sheet')];
    const fuera = cajas.flatMap(c => [...c.querySelectorAll('*')].filter(e => R(e).width > 0 && (R(e).right > R(c).right + 1 || R(e).left < R(c).left - 1)).map(e => (e.textContent || e.className).trim().slice(0, 30)));
    const campo = document.querySelector('.tp-campo');
    const separados = campo ? (() => { const k = [...campo.children].map(R); return k.length === 3 && (Math.abs(k[1].left - k[0].right - 6) > 1.5 || Math.abs(k[2].left - k[1].right - 6) > 1.5); })() : false;
    const pisadas = [...document.querySelectorAll('.tp-cab')].some(c => { const a = c.querySelector('.tp-cab-izq'), b = c.querySelector('.tp-pil'); return a && b && R(a).right > R(b).left + 1; });
    return { partidos, cortadas, fuera, pisadas, separados, scroll: document.documentElement.scrollWidth > innerWidth };
  });
  const vistas = {};
  for (const w of [320, 390, 1280]) {
    { const { ctx, p } = await abrir(U['009'], '#plan', '[data-tp="tabla"]', { ancho: w, cavaSel: C['009'] });   // el editor con la tabla
      vistas[`plan${w}`] = await medir(p);
      if (process.env.TP_FOTOS) await p.screenshot({ path: join(process.env.TP_FOTOS, `plan${w}.png`), fullPage: true });
      await ctx.close(); }
    { const { ctx, p } = await abrir(U['002'], '#plan', `${card('002')} [data-tp="comprar-menos"]`, { ancho: w, cavaSel: C['002'] });   // "Comprar menos"
      await p.locator(`${card('002')} [data-tp="comprar-menos"]`).click(); await p.waitForSelector('[data-tp="comprar-menos-hoja"]');
      vistas[`menos${w}`] = await medir(p);
      await ctx.close(); }
    { const { ctx, p } = await abrir(U['009'], '#compras/club', '[data-ccl="invitacion"]', { ancho: w, cavaSel: C['009'] });   // la invitación con precio Gran Reserva
      vistas[`club${w}`] = await medir(p);
      if (process.env.TP_FOTOS) await p.screenshot({ path: join(process.env.TP_FOTOS, `club${w}.png`) });
      await ctx.close(); }
    { const { ctx, p } = await abrir(U['003'], '', '.junta', { ancho: w, cavaSel: C['003'] });   // el Inicio de #003
      vistas[`inicio${w}`] = await medir(p);
      await ctx.close(); }
    { const { ctx, p } = await abrir(U.adm, `#admin/${C['006']}`, 'h3 .cm-link', { ancho: w });   // Configuración con la cuota cambiada
      await p.locator('h3:has-text("Configuración") .cm-link').click(); await p.waitForSelector('[data-adm="cuota"]');
      await p.locator('[data-adm="cuota"]').fill('150');
      vistas[`config${w}`] = await medir(p);
      if (process.env.TP_FOTOS) await p.screenshot({ path: join(process.env.TP_FOTOS, `config${w}.png`) });
      await ctx.close(); }
  }

  resultados.push(check('1. La regla: planDeCava da plan, precio y prioridad de la tabla (#003, #008, #009, #011 sin plan con precio Gran Reserva sin prioridad; #010 sugerido); #003 con un cambio pendiente a USD 50 es Gran Reserva con prioridad y "Cancelar cambio" la vuelve a sin plan con precio Gran Reserva',
    c1.ok && c1.pedido === 200 && JSON.stringify(c1.con) === JSON.stringify([GR, GR, true]) && c1.cancelar === 200 && JSON.stringify(c1.sin) === JSON.stringify([null, GR, false]), JSON.stringify(c1)));
  resultados.push(check('2. #003 ve $28.800 sin "Pagá $X menos", el escaso bloqueado con "Empezá con Gran Reserva…" y "Con compra mensual, prioridad en los escasos."; Tu plan dice "Comprás a precio Gran Reserva por Grupo #001, sin prioridad en los escasos." y "…pasa a Gran Reserva, con prioridad en los escasos."; al confirmar el escaso se desbloquea sin recargar; #010 ve $48.000, "Pagá $19.200 menos…" y "Con plan, hasta 40 % menos."; #002 "Comprar menos" dice "ya está en el mínimo" y "Sigue con precio Gran Reserva por Grupo #001"',
    c2.precio === '$28.800' && !c2.menosGr && /^Disponible desde el \S+ 3 a las 20 h\. Empezá con Gran Reserva para comprarlo hoy ›$/.test(c2.bloq ?? '') && c2.inv === 'Con compra mensual, prioridad en los escasos. Y el club compra por vos.'
      && c2.monto === 'Sin presupuesto mensual asignado.' && c2.incluye === 'Comprás a precio Gran Reserva por Grupo #001, sin prioridad en los escasos.'
      && c2.linea === 'Sumando tu parte de Grupo #001, esta cava pasa a Gran Reserva, con prioridad en los escasos.' && c2.escasoDespues === 'libre' && c2.hashDespues === '#compras/club'
      && c2.precio010 === '$48.000' && c2.menosGr010 === 'Pagá $19.200 menos con Gran Reserva ›' && c2.inv010 === 'Con plan, hasta 40 % menos. Y el club compra por vos.'
      && /Con USD 50 por mes, esta cava ya está en el mínimo\. Sin compra mensual, el club deja de comprar vino para esta cava\. Sigue con precio Gran Reserva por Grupo #001, sin prioridad en los escasos\./.test(c2.menos002 ?? ''), JSON.stringify(c2)));
  resultados.push(check('3. El panel: editar la cuota de #007 a USD 100 muestra "Desde enero 2027" (deja diciembre, no noviembre), "Reemplaza el cambio pedido para enero: USD 80." y "Plan Gran Reserva"; al guardar, un Cambio de cuota "Visto" (USD 100 desde 2027-01, anterior 50, pedido por el Admin), el pendiente anterior "Cancelado", Cuota mensual USD en 50 y los meses pasados iguales',
    c3.pendiente === 200 && !c3.desdeAntes && c3.desde?.toLowerCase() === 'enero 2027' && c3.prevActivo && c3.desdeDic?.toLowerCase() === 'diciembre 2026' && c3.prevApagado && c3.reemplaza === 'Reemplaza el cambio pedido para enero: USD 80.'
      && c3.vista === 'Plan Gran Reserva' && c3.nueva.usd === 100 && c3.nueva.desde === '2027-01' && c3.nueva.anterior === 50 && c3.nueva.estado === 'Visto' && c3.nueva.por
      && c3.vieja === 'Cancelado' && c3.cuotaFila === 50 && c3.mesesIguales && /USD 100/.test(c3.pendTxt ?? ''), JSON.stringify(c3)));
  resultados.push(check('4. Entrar con #: en una sesión nueva, un clic en "Panel Admin" desde la landing abre el panel; /club/cava#plan abre Tu plan y se queda; #admin sin ser Admin va al Inicio',
    c4.panel.url === '/club/cava#admin' && c4.panel.admin && c4.plan.hash === '#plan' && c4.plan.pantalla && c4.noAdmin.hash === '' && c4.noAdmin.inicio && !c4.noAdmin.panel, JSON.stringify(c4)));
  resultados.push(check('5. El Inicio de #003 con /api/cava y /api/montos demorados 1 s: nunca aparecen "Estamos eligiendo…" ni la sección Compras; a 1280 px "Lo último que abriste" ocupa todo el ancho con el Vivino a la derecha; en Tu plan la marca va debajo del nombre y "Reserva" y "Gran Reserva" quedan a la misma altura',
    c5.visto.length === 0 && !!c5.junta && /^Lo último que abriste/.test(c5.junta.titulo ?? '') && c5.junta.lista >= c5.junta.tarjeta - 34 && Math.abs(c5.junta.vivDerecha) <= 1
      && c5.tabla.misma && c5.tabla.debajo && c5.tabla.enGr, JSON.stringify(c5)));
  const malas = Object.entries(vistas).filter(([, v]) => v.partidos.length || v.cortadas.length || v.fuera.length || v.pisadas || v.separados || v.scroll);
  console.log(`  ${malas.length ? 'FALLA' : 'OK   '}  anchos: a 320, 390 y 1280 px nada se parte, se corta ni se superpone (Tu plan con la tabla, "Comprar menos", la cava del club, el Inicio de #003 y Configuración del panel)${malas.length ? '  →  ' + JSON.stringify(malas) : ''}`);
  if (malas.length) resultados.push(false);
} finally { await browser?.close().catch(() => {}); srv.kill(); }
const ok = resultados.filter(Boolean).length, total = resultados.length;
console.log(`\n${ok}/${total}`);
process.exit(ok === 5 && total === 5 ? 0 : 1);
