#!/usr/bin/env node
// Humo de "Tu plan 2 — un plan por cava". Local en Chromium, SIN Airtable real y con el reloj simulado (en el navegador y en las funciones):
// api/cava, api/montos (?accion=plan y ?accion=cava-club) y api/admin-cavas corren de verdad sobre una base en memoria; /api/auth simulado.
// Los datos son los de hoy (sólo números de cava): #001 grupal USD 350 / 7 (en pausa), #002 #004 #005 individuales USD 50 de miembros de #001,
// #006 USD 100, #007 USD 50, #003 #008 #009 #011 sin cuota de miembros de #001, #010 sin cuota. Para las pruebas se suman #012 (USD 150) y
// #013 (sin cuota, en pausa) de una misma persona, y #014 (grupal USD 70 / 2).
//   NODE_OPTIONS=--max-old-space-size=8192 npx vite build && node scripts/check-tu-plan.mjs
//   1. La regla: planDeCava da la tabla esperada; un cambio pendiente de #003 a USD 50 la vuelve Gran Reserva y "Cancelar cambio", sin plan.
//   2. Socio de #001 con su personal sin cuota (#008): "Tus planes", #001 con "Tu parte" y "Cambiar ›", el editor en USD 50 con "Sumando tu
//      parte de…", "con el cambio" sobre Gran Reserva, la confirmación y, al confirmar, la píldora, el renglón verde y el precio de la cava del club.
//   3. Una sola cava Reserva (#007): el editor en USD 100, "hoy" y "con el cambio", USD 80, el "−" en USD 60 y "Comprar menos".
//   4. Gran Reserva (#002 y #012): sin tabla, "Comprar más vino ›", "Comprar menos", la cava en pausa sin editor, y lo que rechaza el servidor.
//   5. Textos y entradas: sin "poner" ni "presupuesto", el menú igual que el título, la invitación de Valor, los "Quiero empezar" y /club/condiciones.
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
const PUERTO = 4281, BASE = `http://localhost:${PUERTO}`;
Object.assign(process.env, { AIRTABLE_TOKEN: 'pat-de-prueba', AIRTABLE_WRITE_TOKEN: 'pat-de-prueba', SESSION_SECRET: 'clave-de-prueba-local-'.padEnd(40, 'x') });
const check = (n, ok, d = '') => { console.log(`  ${ok ? 'OK   ' : 'FALLA'}  ${n}${ok || !d ? '' : '  →  ' + d}`); return ok; };
const resultados = [];
async function cargarTs(ruta) {
  const { build } = await import('esbuild');
  const r = await build({ entryPoints: [join(ROOT, ruta)], bundle: true, platform: 'node', format: 'esm', write: false });
  const tmp = join(tmpdir(), `tp2-${DateReal.now()}-${Math.random().toString(36).slice(2)}.mjs`);
  writeFileSync(tmp, r.outputFiles[0].text, 'utf8');
  return import(pathToFileURL(tmp).href);
}

// ── la base en memoria ──
const T = { botellas: 'tblZIXNa2Ck3DNCwS', cavas: 'tblMlk7zZG5WreEL5', usuarios: 'tblrs54qDQH1JAHRW', membresias: 'tblETY9OBswoLrsxM', grupos: 'tblfSnuEMHR1Arqbj',
  cambio: 'tbl22foumsLmMopOs', club: 'tblBlaxiGlB0rVH8k', pagos: 'tblcZzM0bfticDCMK', cambios: 'tblF8qL6Ba9cwYlTU' };
const F = { vino: 'fldUZflAbSpmIdK20', cava: 'fldekIJ54IKI1gd2R', cantidad: 'fldm87g7J9lHhI8pM', enGuarda: 'fldMTLDQLjYDZQRa2', origen: 'fldA3mlzf0ZkPy3nM',
  fecha: 'fld9RAJzfNv0du6iW', pagadoArs: 'fld7kmHUsYsQrMPxv', sugeridoArs: 'fldhhYrxkUpjTKEb9' };
const CV = { nombre: 'fldg3OXbdsSUUX7BR', tipo: 'fld1U9iCxg0ZpHXCW', grupo: 'fldB25kKxMcB1SiHH', usuario: 'fld21IIvt8fvxpIe4', cuota: 'fldfcZ0QRQmCQkWYo', saldoDesde: 'fldspJQEGYiEkmr8J',
  cuotasDesde: 'fldHoennfWz2cEd5t', saldoInicial: 'fldMPx4VJUx6kHPPr', pausa: 'fldQTHejxuFzS8GDy' };
const P = { producto: 'fldb9cNW0QxIJ3cWt', foto: 'fldctik92xGQ1kgeG', sugerido: 'fld11kTaEhXpRJT2Z', club: 'fldwIzxhr6MFzrytz', stock: 'fldVhO7xQtnRwRdvY', escaso: 'fldFupGriFoOhMhfG',
  desde: 'fldjA9BtpGTInd18x', activo: 'fldcZhiTkAMdORvXB', vino: 'fldEIX31fYfczRxfc', anada: 'fldRFF645K9IP9TN6', bodega: 'fldkVGM42fdrVCMFb', tipo: 'fldSl2QNOGj9aVOuZ', formato: 'fldkVqXQzBKSKLzg3' };
const CC = { estado: 'fldj8BDzETWmVuFvH', cava: 'fldMVeT5jKpQQupSE', usd: 'fldjJry3JPrhKMDiF', desde: 'fldwGX2ZfRH6ED2br' };
const NUM = ['001', '002', '003', '004', '005', '006', '007', '008', '009', '010', '011', '012', '013', '014'];
const C = Object.fromEntries(NUM.map(n => [n, `recCavaPrueba0${n}`]));
const U = Object.fromEntries(['002', '003', '004', '005', '006', '007', '008', '009', '010', '011', '012', 'grp', 'dum', 'adm'].map(n => [n, `recUsrPrueba00${n}`.slice(0, 17)]));
const G1 = 'recGrupoPrueba001', G2 = 'recGrupoPrueba014', PR = { p1: 'recProdMalbec0002' };
const DOL = { '2026-10': 1500, '2026-11': 1550, '2026-12': 1630, '2027-01': 1650 };
const usuario = (id, nombre, email, extra = {}) => ({ id, createdTime: '2026-01-01', fields: { fldCyrZEH75CRuq6x: nombre, fldp0uizp9t8JvXCS: email, ...extra } });
const cuotaDesde = (usd, mes = '2026-10') => ({ [CV.cuota]: usd, [CV.saldoDesde]: `${mes}-01`, [CV.cuotasDesde]: `${mes}-01`, [CV.saldoInicial]: 0 });
const individual = (n, dueno, extra = {}) => ({ id: C[n], createdTime: '2026-01-01', fields: { [CV.nombre]: `Cava #${n}`, [CV.tipo]: 'Individual', [CV.usuario]: [dueno], ...extra } });
const grupal = (n, g, extra) => ({ id: C[n], createdTime: '2026-01-01', fields: { [CV.nombre]: `Cava #${n}`, [CV.tipo]: 'Grupal', [CV.grupo]: [g], ...extra } });
let nb = 0, nm = 0;
const compra = (cava, mes, cant, ars) => ({ id: `recBot${String(++nb).padStart(11, '0')}`, createdTime: '2026-01-01', fields: { [F.vino]: `Vino ${nb}`, [F.cava]: [cava], [F.cantidad]: cant,
  [F.enGuarda]: cant, [F.origen]: 'Compra club', [F.fecha]: `${mes}-01`, [F.pagadoArs]: ars, [F.sugeridoArs]: Math.round(ars * 1.5), fldv4njMaHOaG2yOY: ars / DOL[mes], fldDzDpsRhlBVetGQ: ars * 1.5 / DOL[mes] } });
const memb = (u, g) => ({ id: `recMembPrueba${String(++nm).padStart(4, '0')}`, createdTime: '2026-01-01', fields: { fld0RfCA3DA1WMMsH: [u], fldgzZDW42nHsMBpw: [g], fldm9E5sqb2n7ncqY: 'Miembro', flda7ZqecAcLHLyQz: '2026-10-01' } });
const DE_001 = ['002', '004', '005', '003', '008', '009', '011'];
const DB = {
  [T.usuarios]: [...Object.entries(U).map(([n, id]) => usuario(id, `Socio ${n}`, `s${n}@example.com`, n === 'adm' ? { fldT2xWZIM0gJ9fMX: true } : {}))],
  [T.cavas]: [grupal('001', G1, { ...cuotaDesde(350), [CV.pausa]: true }),
    ...['002', '004', '005'].map(n => individual(n, U[n], cuotaDesde(50))), individual('006', U['006'], cuotaDesde(100)), individual('007', U['007'], cuotaDesde(50)),
    ...['003', '008', '009', '011', '010'].map(n => individual(n, U[n])),
    individual('012', U['012'], cuotaDesde(150)), individual('013', U['012'], { [CV.pausa]: true }), grupal('014', G2, cuotaDesde(70))],
  [T.grupos]: [{ id: G1, createdTime: '2026-01-01', fields: { fldjqRJpQIlTf59lm: 'Club EDB #001', fldAZwiCdDJ9GJ6jF: 'Grupo #001', fldQwFVmww5t8pPox: 7 } },
    { id: G2, createdTime: '2026-01-01', fields: { fldjqRJpQIlTf59lm: 'Club EDB #014', fldAZwiCdDJ9GJ6jF: 'Grupo #014', fldQwFVmww5t8pPox: 2 } }],
  [T.membresias]: [...DE_001.map(n => memb(U[n], G1)), memb(U.grp, G2), memb(U.dum, G2)],
  [T.botellas]: [compra(C['007'], '2026-10', 2, 30000), compra(C['007'], '2026-11', 2, 31000), compra(C['014'], '2026-10', 3, 30000), compra(C['014'], '2026-11', 2, 40000)],
  [T.pagos]: [],
  [T.cambio]: Object.entries(DOL).map(([m, v], i) => ({ id: `recCambio0000${String(i).padStart(2, '0')}0`, createdTime: `2026-01-0${i + 1}`, fields: { fldQqnVlVgkMedg35: m, fldUQpfvTQ5CzYSDC: v } })),
  [T.club]: [{ id: PR.p1, createdTime: '2026-11-01', fields: { [P.producto]: 'Malbec Nuevo', [P.vino]: 'Malbec Nuevo', [P.activo]: true, [P.formato]: '750', [P.tipo]: 'Tinto',
    [P.bodega]: 'Bodega Prueba', [P.anada]: 2022, [P.desde]: '2026-10-01', [P.foto]: 'https://acdn.mitiendanube.com/stores/prueba/botella.png', [P.stock]: 11, [P.sugerido]: 48000, [P.club]: 28800 } }],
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
const planes = async () => { const { cavas, gruposDe } = await PL.leerCuotas(); return Object.fromEntries(NUM.map(n => [n, PL.planDeCava(cavas.find(c => c.id === C[n]), cavas, gruposDe).plan])); };
const cavaA = (n, tipo, titulo) => ({ id: C[n], nombre: `Cava #${n}`, tipo, miembros: tipo === 'Grupal' ? 7 : 1, propia: true, dueno: '', titulo, avatar: false, puedeAvatar: false });
const ses = (n, cavas) => ({ sesion: true, usuario: { nombre: `Socio ${n}`, email: `s${n}@example.com`, admin: false }, cavas });
const SESIONES = {
  [U['008']]: ses('008', [cavaA('001', 'Grupal', 'Grupo #001'), cavaA('008', 'Individual', 'Cava personal')]),
  [U['007']]: ses('007', [cavaA('007', 'Individual', 'Cava personal')]),
  [U['002']]: ses('002', [cavaA('001', 'Grupal', 'Grupo #001'), cavaA('002', 'Individual', 'Cava personal')]),
  [U['012']]: ses('012', [cavaA('012', 'Individual', 'Cava #012'), cavaA('013', 'Individual', 'Cava #013')]),
  [U['010']]: ses('010', [cavaA('010', 'Individual', 'Cava personal')]),
  [U.grp]: ses('grp', [{ ...cavaA('014', 'Grupal', 'Grupo #014'), miembros: 2 }]),
};
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');

const srv = spawn(process.execPath, [join(ROOT, 'node_modules', 'vite', 'bin', 'vite.js'), 'preview', '--port', String(PUERTO), '--strictPort'], { cwd: ROOT, stdio: 'ignore' });
let browser;
try {
  for (let i = 0; i < 40; i++) { try { if ((await fetchReal(BASE)).ok) break; } catch {} await new Promise(r => setTimeout(r, 500)); }
  try { browser = await chromium.launch({ headless: true }); } catch (e) { if (existsSync('/opt/pw-browsers/chromium')) browser = await chromium.launch({ headless: true, executablePath: '/opt/pw-browsers/chromium' }); else throw e; }
  const abrir = async (quien, hash, espera, ancho = 390, cavaSel) => {
    const ctx = await browser.newContext({ viewport: { width: ancho, height: 900 }, timezoneId: 'America/Argentina/Buenos_Aires', reducedMotion: 'reduce' });   // con el reloj quieto, las hojas sin la animación de entrada
    await ctx.clock.setFixedTime(new DateReal(AHORA));
    await ctx.addInitScript(id => { try { localStorage.setItem('edb_cava', id); } catch {} }, cavaSel ?? SESIONES[quien]?.cavas[0].id ?? '');
    await ctx.route('https://acdn.mitiendanube.com/**', r => r.fulfill({ status: 200, contentType: 'image/png', body: PNG }));
    await ctx.route('**/api/**', async r => {
      const u = new URL(r.request().url());
      if (u.pathname === '/api/auth') return r.fulfill({ json: SESIONES[quien] ?? { sesion: false } });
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
    await p.waitForTimeout(600);
    return { ctx, p };
  };
  const texto = (p, sel) => p.evaluate(s => document.querySelector(s)?.innerText?.replace(/\s+/g, ' ').trim() ?? null, sel);
  const hay = (p, sel) => p.evaluate(s => !!document.querySelector(s), sel);
  const card = n => `[data-tp-cava="#${n}"]`;
  // todo el texto que se ve en #plan (la pantalla y las hojas), para buscar "poner" y "presupuesto"
  const textosPlan = [];
  const juntar = async p => textosPlan.push(await p.evaluate(() => [...document.querySelectorAll('[data-tp="pantalla"], .tp-hoja')].map(e => e.innerText).join('\n')));
  const menu = async p => { await p.locator('[data-ses="nombre"]').first().click(); const t = await texto(p, '[data-ses="tu-plan"]'); await p.keyboard.press('Escape'); return t; };

  // ── 1 · la regla ──
  const c1 = { tabla: await planes() };
  c1.pedido = (await subir('003', '003', 50)).estado;
  c1.con = (await planes())['003'];
  const fila003 = DB[T.cambios].find(r => r.fields[CC.cava]?.[0] === C['003']);
  c1.cancelar = (await llamar('/api/admin-cavas', U.adm, 'POST', { action: 'cambioCuotaCancelar' }, { id: fila003?.id })).estado;
  c1.sin = (await planes())['003'];
  const ESPERADO = { '001': 'Gran Reserva', '002': 'Gran Reserva', '004': 'Gran Reserva', '005': 'Gran Reserva', '006': 'Gran Reserva', '007': 'Reserva',
    '003': null, '008': null, '009': null, '011': null, '010': null };
  c1.ok = Object.entries(ESPERADO).every(([n, pl]) => c1.tabla[n] === pl);

  // ── 2 · socio de #001 con su personal sin cuota (#008), desde la cava del club ──
  const c2 = {};
  { const { ctx, p } = await abrir(U['008'], '#compras/club', `[data-ccl-prod="${PR.p1}"] [data-ccl="menos-gr"]`, 390, C['008']);
    c2.precioAntes = await texto(p, `[data-ccl-prod="${PR.p1}"] [data-ccl="precio"]`);
    await p.locator(`[data-ccl-prod="${PR.p1}"] [data-ccl="menos-gr"]`).click();
    await p.waitForSelector('[data-tp="editor"]');
    c2.titulo = await texto(p, '[data-tp="titulo"]');
    c2.g = { editor: await hay(p, `${card('001')} [data-tp="editor"]`), pie: await texto(p, `${card('001')} [data-tp="pie"]`), pil: await texto(p, `${card('001')} [data-tp="pildora"]`),
      monto: await texto(p, `${card('001')} [data-tp="monto"]`), fmt: await texto(p, `${card('001')} .tp-fmt`) };
    c2.valor = await p.locator(`${card('008')} [data-tp="valor"]`).inputValue();
    c2.linea = await texto(p, `${card('008')} [data-tp="linea"]`);
    c2.marcas = { cambio: await hay(p, '[data-tp-col="Gran Reserva"] [data-tp="marca-cambio"]'), hoy: await hay(p, '[data-tp="marca-hoy"]') };
    c2.pilAntes = await texto(p, `${card('008')} [data-tp="pildora"]`);
    await juntar(p);
    await p.locator(`${card('008')} [data-tp="subir"]`).click();
    await p.waitForSelector('[data-tp="confirmar"]');
    c2.conf = await texto(p, '[data-tp="confirmar"]');
    c2.link = await p.evaluate(() => { const a = document.querySelector('[data-tp="condiciones"]'); return a ? `${a.getAttribute('href')}|${a.getAttribute('target')}` : null; });
    await juntar(p);
    await p.locator('[data-tp="confirmar-si"]').click();
    await p.waitForSelector(`${card('008')} [data-tp="pendiente"]`, { timeout: 15000 }).catch(() => {});
    c2.pilDespues = await texto(p, `${card('008')} [data-tp="pildora"]`);
    c2.verde = await texto(p, `${card('008')} [data-tp="pendiente"]`);
    c2.montoDespues = await texto(p, `${card('008')} [data-tp="monto"]`);
    c2.hoja = await hay(p, '.tp-hoja');
    c2.menu = await menu(p);
    await p.locator('[data-tp="volver-club"]').click();
    await p.waitForSelector(`[data-ccl-prod="${PR.p1}"] [data-ccl="precio"]`);
    await p.waitForFunction(id => document.querySelector(`[data-ccl-prod="${id}"] [data-ccl="precio"]`)?.textContent === '$28.800', PR.p1, { timeout: 15000 }).catch(() => {});
    c2.precioDespues = await texto(p, `[data-ccl-prod="${PR.p1}"] [data-ccl="precio"]`);
    await ctx.close(); }

  // ── 3 · una sola cava Reserva (#007) ──
  const c3 = {};
  { const { ctx, p } = await abrir(U['007'], '#plan', '[data-tp="editor"]');
    c3.titulo = await texto(p, '[data-tp="titulo"]');
    c3.valor = await p.locator('[data-tp="valor"]').inputValue();
    c3.linea = await texto(p, '[data-tp="linea"]');
    c3.marcas100 = { hoy: await hay(p, '[data-tp-col="Reserva"] [data-tp="marca-hoy"]'), cambio: await hay(p, '[data-tp-col="Gran Reserva"] [data-tp="marca-cambio"]') };
    c3.bajo = `${await texto(p, '[data-tp="pesos"]')}|${await texto(p, '[data-tp="piso"]')}`;
    await juntar(p);
    await p.locator('[data-tp="valor"]').fill('80');
    c3.linea80 = await texto(p, '[data-tp="linea"]');
    c3.boton80 = await texto(p, '[data-tp="subir"]');
    c3.cambio80 = await hay(p, '[data-tp="marca-cambio"]');
    await p.locator('[data-tp="menos"]').click(); await p.locator('[data-tp="menos"]').click();
    c3.valor60 = await p.locator('[data-tp="valor"]').inputValue();
    c3.menosApagado = await p.locator('[data-tp="menos"]').isDisabled();
    await p.locator('[data-tp="valor"]').fill('55');
    c3.mal = await texto(p, '[data-tp="minimo"]');
    c3.malBoton = await p.locator('[data-tp="subir"]').isDisabled();
    await p.locator('[data-tp="comprar-menos"]').click();
    await p.waitForSelector('[data-tp="comprar-menos-hoja"]');
    c3.menos = await texto(p, '[data-tp="comprar-menos-hoja"]');
    c3.menosWa = await p.evaluate(() => document.querySelector('[data-tp="menos-wa"]')?.getAttribute('href'));
    await juntar(p);
    c3.menu = await (async () => { await p.keyboard.press('Escape'); return menu(p); })();
    await ctx.close(); }

  // ── 5 · textos y entradas (antes de los rechazos del 4, que cambian #007) ──
  const c5 = {};
  { const { ctx, p } = await abrir(U['007'], '#valor', '[data-vi="gr-wa"]');
    c5.valorTag = await p.evaluate(() => document.querySelector('[data-vi="gr-wa"]')?.tagName);
    c5.valorPlan = await texto(p, '[data-vi="plan"]');
    await p.locator('[data-vi="gr-wa"]').click();
    await p.waitForSelector('[data-tp="pantalla"]', { timeout: 15000 }).catch(() => {});
    c5.valorHash = await p.evaluate(() => location.hash);
    await ctx.close(); }
  { const { ctx, p } = await abrir(U.grp, '#valor', '[data-vi="gr-wa"]');
    c5.grupalWa = await p.evaluate(() => { const a = document.querySelector('[data-vi="gr-wa"]'); return `${a?.tagName}|${a?.getAttribute('href')}`; });
    await ctx.close(); }
  { const { ctx, p } = await abrir(U['010'], '#valor', '[data-cm="empezar"]');
    c5.valorEmpezar = await p.evaluate(() => document.querySelector('[data-cm="empezar"]')?.tagName);
    await p.locator('[data-cm="empezar"]').click();
    await p.waitForSelector('[data-tp="pantalla"]', { timeout: 15000 }).catch(() => {});
    c5.valorEmpezarHash = await p.evaluate(() => location.hash);
    c5.editor010 = await texto(p, `${card('010')} [data-tp="linea"]`);
    await ctx.close(); }
  { const { ctx, p } = await abrir(U['012'], '#compras', '[data-cm="invitacion"] [data-cm="empezar"]', 390, C['013']);
    await p.locator('[data-cm="invitacion"] [data-cm="empezar"]').click();
    await p.waitForSelector('[data-tp="pantalla"]', { timeout: 15000 }).catch(() => {});
    c5.comprasEmpezarHash = await p.evaluate(() => location.hash);
    await ctx.close(); }
  { const ctx = await browser.newContext({ viewport: { width: 390, height: 900 } });
    await ctx.route('**/api/**', r => r.fulfill({ json: { dolar: { mes: '2026-12', valor: 1630 } } }));
    const p = await ctx.newPage();
    await p.goto(`${BASE}/club/condiciones`, { waitUntil: 'domcontentloaded' });
    await p.waitForSelector('[data-cond="plan-regla"]', { timeout: 30000 }).catch(() => {});
    c5.cond = await texto(p, '[data-cond="plan-regla"]');
    c5.condPie = await texto(p, '.cond-act');
    await ctx.close(); }

  // ── 4 · Gran Reserva (#002 y #012), en pausa (#013) y los rechazos ──
  const c4 = {};
  { const { ctx, p } = await abrir(U['002'], '#plan', '[data-tp="cavas"]', 390, C['002']);
    c4.tabla002 = await hay(p, '[data-tp="tabla"]');
    c4.editorAntes = await hay(p, '[data-tp="editor"]');
    await p.locator(`${card('002')} [data-tp="comprar-mas"]`).click();
    c4.valor002 = await p.locator(`${card('002')} [data-tp="valor"]`).inputValue();
    c4.linea002 = await texto(p, `${card('002')} [data-tp="linea"]`);
    c4.tabla002Abierto = await hay(p, '[data-tp="tabla"]');
    await p.locator(`${card('002')} [data-tp="comprar-menos"]`).click();
    await p.waitForSelector('[data-tp="comprar-menos-hoja"]');
    c4.menos002 = await texto(p, '[data-tp="comprar-menos-hoja"]');
    await juntar(p);
    await ctx.close(); }
  { const { ctx, p } = await abrir(U['012'], '#plan', '[data-tp="cavas"]', 390, C['012']);
    c4.titulo012 = await texto(p, '[data-tp="titulo"]');
    await p.locator(`${card('012')} [data-tp="comprar-menos"]`).click();
    await p.waitForSelector('[data-tp="comprar-menos-hoja"]');
    c4.lista012 = await p.evaluate(() => [...document.querySelectorAll('[data-tp="menos-lista"] li')].map(li => li.textContent.replace(/\s+/g, ' ').trim()));
    c4.menos012 = await texto(p, '[data-tp="comprar-menos-hoja"]');
    await juntar(p);
    await p.keyboard.press('Escape');
    c4.pausa = { editor: await hay(p, `${card('013')} [data-tp="editor"]`), empezar: await hay(p, `${card('013')} [data-tp="empezar"]`), pie: await texto(p, `${card('013')} [data-tp="pie"]`) };
    await ctx.close(); }
  c4.r = {
    bajar: (await subir('006', '006', 60)).estado, igualar: (await subir('006', '006', 100)).estado,
    primero: (await subir('006', '006', 110)).estado, segundo: (await subir('006', '006', 120)).estado,
    ajena: (await subir('002', '006', 200)).estado, grupal: (await subir('002', '001', 200)).estado, pausa: (await subir('012', '013', 60)).estado,
  };

  // ── los anchos ──
  const medir = p => p.evaluate(() => {
    const R = e => e.getBoundingClientRect();
    const lineas = e => { const w = document.createTreeWalker(e, NodeFilter.SHOW_TEXT), rs = [];
      for (let t = w.nextNode(); t; t = w.nextNode()) { const rg = document.createRange(); rg.selectNodeContents(t); for (const r of rg.getClientRects()) if (r.width > 0) rs.push(r); }
      if (rs.length < 2) return 1;
      const alto = Math.max(...rs.map(r => r.height)), arriba = Math.min(...rs.map(r => r.top)), abajo = Math.max(...rs.map(r => r.bottom));
      return abajo - arriba <= alto * 1.4 ? 1 : 2; };
    const una = '.tp-pil, .tp-btn, .tp-btn-claro, .tp-t, .tp-volver, .tp-link, .tp-preg, .tp-bajo span, .tp-col-n, .tp-marca, .tp-tabla td, .tp-campo, .ses-menu button, .vi-gr-btn, .det-t';
    const partidos = [...document.querySelectorAll(una)].filter(e => e.textContent.trim() && lineas(e) > 1).map(e => e.textContent.trim());
    const cortadas = [...document.querySelectorAll(una)].filter(e => e.scrollWidth > e.clientWidth + 1).map(e => e.textContent.trim());
    const cajas = [...document.querySelectorAll('.tp-cava, .tp-tabla, .tp-hoja, .tp-paso, .tp-pie')];
    const fuera = cajas.flatMap(c => [...c.querySelectorAll('*')].filter(e => R(e).width > 0 && (R(e).right > R(c).right + 1 || R(e).left < R(c).left - 1)).map(e => (e.textContent || e.className).trim().slice(0, 30)));
    const pisadas = [...document.querySelectorAll('.tp-cab')].some(c => { const a = c.querySelector('.tp-cab-izq'), b = c.querySelector('.tp-pil'); return a && b && R(a).right > R(b).left + 1; })
      || [...document.querySelectorAll('.tp-pie')].some(c => { const k = [...c.children].filter(e => R(e).width > 0); return k.length === 2 && R(k[0]).right > R(k[1]).left + 1; });
    return { partidos, cortadas, fuera, pisadas, scroll: document.documentElement.scrollWidth > innerWidth };
  });
  const vistas = {};
  SESIONES[U['009']] = ses('009', [cavaA('001', 'Grupal', 'Grupo #001'), cavaA('009', 'Individual', 'Cava personal')]);
  for (const w of [320, 390, 1280]) {
    { const { ctx, p } = await abrir(U['009'], '#plan', '[data-tp="tabla"]', w, C['009']);   // grupal + personal, con el editor y la tabla
      vistas[`editor${w}`] = await medir(p);
      if (process.env.TP_FOTOS) await p.screenshot({ path: join(process.env.TP_FOTOS, `plan${w}.png`), fullPage: true });
      await p.locator(`${card('009')} [data-tp="subir"]`).click(); await p.waitForSelector('[data-tp="confirmar"]');
      vistas[`confirmar${w}`] = await medir(p);
      if (process.env.TP_FOTOS) await p.screenshot({ path: join(process.env.TP_FOTOS, `confirmar${w}.png`) });
      await ctx.close(); }
    { const { ctx, p } = await abrir(U['012'], '#plan', '[data-tp="cavas"]', w, C['012']);   // Gran Reserva y en pausa, con "Comprar menos"
      vistas[`gran${w}`] = await medir(p);
      await p.locator(`${card('012')} [data-tp="comprar-menos"]`).click(); await p.waitForSelector('[data-tp="comprar-menos-hoja"]');
      vistas[`menos${w}`] = await medir(p);
      if (process.env.TP_FOTOS) await p.screenshot({ path: join(process.env.TP_FOTOS, `menos${w}.png`) });
      await ctx.close(); }
    { const { ctx, p } = await abrir(U['008'], '#plan', '[data-tp="pendiente"]', w, C['008']);   // con el cambio pendiente (renglón verde)
      vistas[`pendiente${w}`] = await medir(p);
      if (process.env.TP_FOTOS) await p.screenshot({ path: join(process.env.TP_FOTOS, `pendiente${w}.png`), fullPage: true });
      await ctx.close(); }
  }

  const prohibidas = textosPlan.join('\n').match(/\bpon(er|[eé]s|e|en|emos)\b|presupuesto/gi);
  resultados.push(check('1. La regla: planDeCava da la tabla esperada (#001, #002, #004, #005, #006 Gran Reserva; #007 Reserva; #003, #008, #009, #011, #010 sin plan); #003 con un cambio pendiente a USD 50 es Gran Reserva en el momento y "Cancelar cambio" la vuelve a sin plan',
    c1.ok && c1.pedido === 200 && c1.con === 'Gran Reserva' && c1.cancelar === 200 && c1.sin === null, JSON.stringify(c1)));
  resultados.push(check('2. Socio de #001 con su personal sin cuota (#008): "Tus planes"; #001 sin editor con "Tu parte: USD 50 por mes" y "Cambiar ›"; el editor de #008 abre en USD 50 con "Sumando tu parte de Grupo #001…"; "con el cambio" sobre Gran Reserva; la confirmación con "Se paga del 1 al 10" y el link a las condiciones; al confirmar, Gran Reserva, el renglón verde y $48.000 → $28.800 en la cava del club sin recargar',
    c2.titulo === 'Tus planes' && !c2.g.editor && c2.g.pie === 'Tu parte: USD 50 por mes Cambiar ›' && c2.g.pil?.toLowerCase() === 'gran reserva' && c2.g.monto === 'El grupo compra USD 350 de vino por mes.'
      && c2.g.fmt === 'Cava grupal · 7 socios' && c2.valor === '50' && c2.linea === 'Sumando tu parte de Grupo #001, esta cava pasa a Gran Reserva.' && c2.marcas.cambio && !c2.marcas.hoy
      && c2.pilAntes?.toLowerCase() === 'solo catálogo' && /^Desde el 1 de enero comprás USD 50 de vino por mes: \$81\.500 al dólar de diciembre \(cada mes, al dólar de ese mes\)\. Esta cava es Gran Reserva desde hoy\. Se paga del 1 al 10 de cada mes\./.test(c2.conf ?? '')
      && c2.link === '/club/condiciones|_blank' && c2.pilDespues?.toLowerCase() === 'gran reserva' && c2.verde === '✓ Gran Reserva desde el 2/12. La compra arranca en enero.'
      && c2.montoDespues === 'Desde enero comprás USD 50 de vino por mes ($81.500 al dólar de hoy).' && !c2.hoja && c2.precioAntes === '$48.000' && c2.precioDespues === '$28.800', JSON.stringify(c2)));
  resultados.push(check('3. Una sola cava Reserva (#007): "Tu plan"; abre en USD 100 con "Con USD 100, esta cava pasa a Gran Reserva."; "hoy" sobre Reserva y "con el cambio" sobre Gran Reserva; con USD 80, "Sigue en Reserva. Desde USD 100, Gran Reserva.", "Subir a USD 80 desde enero" y sin "con el cambio"; el "−" se apaga en USD 60; "Comprar menos" dice que ya está en el mínimo',
    c3.titulo === 'Tu plan' && c3.valor === '100' && c3.linea === 'Con USD 100, esta cava pasa a Gran Reserva.' && c3.marcas100.hoy && c3.marcas100.cambio && c3.bajo === '$163.000 al dólar de diciembre|Hoy, USD 50'
      && c3.linea80 === 'Sigue en Reserva. Desde USD 100, Gran Reserva.' && c3.boton80 === 'Subir a USD 80 desde enero' && !c3.cambio80 && c3.valor60 === '60' && c3.menosApagado
      && c3.mal === 'Desde USD 60.' && c3.malBoton && /Con USD 50 por mes, esta cava ya está en el mínimo\. Sin compra mensual, pasa a solo catálogo: precio sugerido, sin descuento\. Escribinos por WhatsApp$/.test(c3.menos ?? '')
      && /quiero%20comprar%20menos%20vino/.test(c3.menosWa ?? ''), JSON.stringify(c3)));
  resultados.push(check('4. Gran Reserva: #002 sin tabla ni editor; "Comprar más vino ›" abre el editor con "Sigue en Gran Reserva."; "Comprar menos" dice "ya está en el mínimo" en #002 y trae la lista en la de USD 150 (#012); #013 (en pausa) sin editor; el servidor rechaza bajar, igualar, un segundo cambio, una cava ajena, una grupal y una en pausa',
    !c4.tabla002 && !c4.editorAntes && c4.valor002 === '60' && c4.linea002 === 'Sigue en Gran Reserva.' && !c4.tabla002Abierto
      && /Con USD 50 por mes, esta cava ya está en el mínimo\. Sin compra mensual, pasa a solo catálogo: precio sugerido, sin descuento ni prioridad en los escasos\./.test(c4.menos002 ?? '')
      && c4.titulo012 === 'Tus planes' && c4.lista012.length === 3 && /^Esta cava es Gran Reserva con USD 150 de vino por mes\. Con menos de USD 100, pasa a Reserva:/.test(c4.menos012 ?? '')
      && c4.lista012[0] === '−Hasta 30 % de descuento, en vez de 40 %.' && !c4.pausa.editor && !c4.pausa.empezar && c4.pausa.pie === 'Compras en pausa. Escribinos ›'
      && c4.r.bajar === 409 && c4.r.igualar === 409 && c4.r.primero === 200 && c4.r.segundo === 409 && c4.r.ajena === 403 && c4.r.grupal === 403 && c4.r.pausa === 409, JSON.stringify(c4)));
  resultados.push(check('5. Textos y entradas: en #plan no aparecen "poner" ni "presupuesto"; el menú dice "Tus planes" / "Tu plan" como el título; la invitación de Valor va a #plan en #007 y al WhatsApp en una grupal Reserva; los "Quiero empezar" de una personal (Valor y Compras) abren #plan; /club/condiciones muestra el párrafo nuevo',
    !prohibidas && textosPlan.length >= 6 && c2.menu === 'Tus planes' && c3.menu === 'Tu plan' && c5.valorTag === 'BUTTON' && /^Tu plan: hasta 30 %/.test(c5.valorPlan ?? '') && c5.valorHash === '#plan'
      && /^A\|https:\/\/wa\.me\/\d+\?text=Hola%20Santiago%2C%20quiero%20pasar%20mi%20cava%20a%20Gran%20Reserva\.$/.test(c5.grupalWa ?? '')
      && c5.valorEmpezar === 'BUTTON' && c5.valorEmpezarHash === '#plan' && c5.editor010 === 'Con USD 100, esta cava pasa a Gran Reserva.' && c5.comprasEmpezarHash === '#plan'
      && c5.cond === 'El monto lo elegís vos y el plan sale solo: desde USD 100 por mes es Gran Reserva. En una cava grupal cuenta lo que suman todos; en tu cava individual cuenta también tu parte de las cavas grupales en las que estés. Una cava sin compra mensual no tiene plan.'
      && c5.condPie === 'Última actualización: diciembre 2026', JSON.stringify({ ...c5, prohibidas })));
  const malas = Object.entries(vistas).filter(([, v]) => v.partidos.length || v.cortadas.length || v.fuera.length || v.pisadas || v.scroll);
  console.log(`  ${malas.length ? 'FALLA' : 'OK   '}  anchos: a 320, 390 y 1280 px nada se parte, se corta ni se superpone (editor con la tabla, la confirmación, Gran Reserva y en pausa, "Comprar menos", el cambio pendiente)${malas.length ? '  →  ' + JSON.stringify(malas) : ''}`);
  if (malas.length) resultados.push(false);
} finally { await browser?.close().catch(() => {}); srv.kill(); }
const ok = resultados.filter(Boolean).length, total = resultados.length;
console.log(`\n${ok}/${total}`);
process.exit(ok === 5 && total === 5 ? 0 : 1);
