#!/usr/bin/env node
// Humo de "Cava del club 1: la pantalla del socio, Asignar y Comprar". Local en Chromium, SIN Airtable real y con el reloj simulado (en el
// navegador y en las funciones): api/cava y api/montos (con ?accion=cava-club) corren de verdad sobre una base en memoria; /api/auth simulado.
//   NODE_OPTIONS=--max-old-space-size=8192 npx vite build && node scripts/check-cava-club1.mjs
//   1. Calendario y plan: 1/12 19:30 "Abre a las 20 h"; 1/12 20:30 un Gran Reserva asigna el escaso y un Reserva lo ve bloqueado; 3/12 20:01 el
//      Reserva lo puede asignar; 11/12 Asignar con candado y Comprar abierto.
//   2. Precios: Gran Reserva = Precio club; Reserva = + 10 % del sugerido a la centena; sin plan = sugerido; "Pagá $X menos con Gran Reserva ›".
//   3. Asignar: crea la botella; la cuenta del mes suma y el disponible baja; + y − cambian Cantidad y en 0 se borra; sin cuota no deja; el 11 no deja quitar.
//   4. Comprar: Se cobra en = enero, la cuenta del mes no cambia, "Para enero" suma; con 1 disponible el segundo pedido recibe "Se agotó recién."
//   5. Quién la ve: grupal, sin productos visibles y "Compras en pausa" sin entrada; solo catálogo sin switch y con la invitación; aviso del Inicio del 1 al 10.
//   Además, a 320, 390 y 1280 px nada se parte, se corta ni se superpone en las pantallas tocadas.
import { chromium } from 'playwright';
import { spawn } from 'child_process';
import { writeFileSync, existsSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath, pathToFileURL } from 'url';
import { tmpdir } from 'os';

// ── el reloj (hora de Argentina = UTC − 3) ──
const ar = s => Date.parse(s + '-03:00');
let AHORA = ar('2026-12-01T19:30:00');
const DateReal = Date;
class DateFijo extends DateReal { constructor(...a) { if (a.length) super(...a); else super(AHORA); } static now() { return AHORA; } }
globalThis.Date = DateFijo;

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const PUERTO = 4277, BASE = `http://localhost:${PUERTO}`;
Object.assign(process.env, { AIRTABLE_TOKEN: 'pat-de-prueba', AIRTABLE_WRITE_TOKEN: 'pat-de-prueba', SESSION_SECRET: 'clave-de-prueba-local-'.padEnd(40, 'x') });
const check = (n, ok, d = '') => { console.log(`  ${ok ? 'OK   ' : 'FALLA'}  ${n}${ok || !d ? '' : '  →  ' + d}`); return ok; };
const resultados = [];
async function cargarTs(ruta) {
  const { build } = await import('esbuild');
  const r = await build({ entryPoints: [join(ROOT, ruta)], bundle: true, platform: 'node', format: 'esm', write: false });
  const tmp = join(tmpdir(), `ccl1-${DateReal.now()}-${Math.random().toString(36).slice(2)}.mjs`);
  writeFileSync(tmp, r.outputFiles[0].text, 'utf8');
  return import(pathToFileURL(tmp).href);
}

// ── la base en memoria ──
const T = { botellas: 'tblZIXNa2Ck3DNCwS', cavas: 'tblMlk7zZG5WreEL5', usuarios: 'tblrs54qDQH1JAHRW', membresias: 'tblETY9OBswoLrsxM', grupos: 'tblfSnuEMHR1Arqbj',
  cambio: 'tbl22foumsLmMopOs', club: 'tblBlaxiGlB0rVH8k' };
const F = { vino: 'fldUZflAbSpmIdK20', cava: 'fldekIJ54IKI1gd2R', bodega: 'fldsFEvABrBwU5fBn', anada: 'fldKC7gp51yfg7wtF', cepa: 'fldL0kHShpmW0EHc1', tipo: 'fldwvWtMUaBgKcsQP',
  formato: 'fld1BEs0Q3KVb3Na6', cantidad: 'fldm87g7J9lHhI8pM', enGuarda: 'fldMTLDQLjYDZQRa2', origen: 'fldA3mlzf0ZkPy3nM', fecha: 'fld9RAJzfNv0du6iW',
  pagadoArs: 'fld7kmHUsYsQrMPxv', sugeridoArs: 'fldhhYrxkUpjTKEb9', mesTc: 'fld8zKmDSDftsrf2K', producto: 'fld8yu12D2xZjCg0o', asignadoPor: 'fldupdrOD1byINnN3',
  seCobraEn: 'fldFxH5fAsN7CIjoy', remito: 'fld6R7uR6Yu3tSj3K' };
const CV = { nombre: 'fldg3OXbdsSUUX7BR', tipo: 'fld1U9iCxg0ZpHXCW', grupo: 'fldB25kKxMcB1SiHH', usuario: 'fld21IIvt8fvxpIe4', cuota: 'fldfcZ0QRQmCQkWYo', saldoDesde: 'fldspJQEGYiEkmr8J',
  cuotasDesde: 'fldHoennfWz2cEd5t', saldoInicial: 'fldMPx4VJUx6kHPPr', pausa: 'fldQTHejxuFzS8GDy' };
const P = { producto: 'fldb9cNW0QxIJ3cWt', foto: 'fldctik92xGQ1kgeG', sugerido: 'fld11kTaEhXpRJT2Z', club: 'fldwIzxhr6MFzrytz', stock: 'fldVhO7xQtnRwRdvY', escaso: 'fldFupGriFoOhMhfG',
  desde: 'fldjA9BtpGTInd18x', activo: 'fldcZhiTkAMdORvXB', revisar: 'fldF6wKVKifgEEY40', vino: 'fldEIX31fYfczRxfc', anada: 'fldRFF645K9IP9TN6', bodega: 'fldkVGM42fdrVCMFb',
  cepa: 'fldBdpoZW5BSG4zNy', tipo: 'fldSl2QNOGj9aVOuZ', formato: 'fldkVqXQzBKSKLzg3', vivino: 'fldHYq4UnoCf0kHUG', sinc: 'fldp7t6yoTEUVUiRF' };
const U = { gr: 'recUsrGranR000001', res: 'recUsrReser000002', cat: 'recUsrCatal000003', pres: 'recUsrPresi000004', pau: 'recUsrPausa000005' };
const C = { gr: 'recCavaGranR00001', res: 'recCavaReser00002', cat: 'recCavaCatal00003', grupal: 'recCavaGrupa00004', pau: 'recCavaPausa00005' }, G = 'recGrupoPrueba004';
const PR = { esc: 'recProdEscaso0001', p1: 'recProdMalbec0002', p2: 'recProdChard00003', p3: 'recProdCaro000004', p4: 'recProdOculto0005', p5: 'recProdUnico00006', p6: 'recProdDoble00007' };
const FOTO = 'https://acdn.mitiendanube.com/stores/prueba/products/botella.png';
const usuario = (id, nombre, email) => ({ id, createdTime: '2026-01-01', fields: { fldCyrZEH75CRuq6x: nombre, fldp0uizp9t8JvXCS: email } });
const individual = (id, nombre, dueno, extra = {}) => ({ id, createdTime: '2026-01-01', fields: { [CV.nombre]: nombre, [CV.tipo]: 'Individual', [CV.usuario]: [dueno], ...extra } });
const conCuota = usd => ({ [CV.cuota]: usd, [CV.saldoDesde]: '2026-11-01', [CV.cuotasDesde]: '2026-11-01', [CV.saldoInicial]: 0 });
const prod = (id, vino, o) => ({ id, createdTime: '2026-11-01', fields: { [P.producto]: vino, [P.vino]: vino, [P.foto]: FOTO, [P.activo]: true, [P.formato]: '750',
  [P.cepa]: 'Malbec', [P.tipo]: 'Tinto', [P.bodega]: 'Bodega Prueba', [P.anada]: 2022, [P.desde]: '2026-10-01', [P.sinc]: '2026-11-30T12:00:00.000Z', [P.vivino]: 4.1, ...o } });
const DB = {
  [T.usuarios]: [usuario(U.gr, 'Gran Reservista', 'gr@example.com'), usuario(U.res, 'Reservista', 'res@example.com'), usuario(U.cat, 'Solo Catálogo', 'cat@example.com'),
    usuario(U.pres, 'Presi Grupal', 'pres@example.com'), usuario(U.pau, 'En Pausa', 'pau@example.com')],
  [T.cavas]: [individual(C.gr, 'Cava #002', U.gr, conCuota(100)), individual(C.res, 'Cava #003', U.res, conCuota(50)), individual(C.cat, 'Cava #004', U.cat),
    { id: C.grupal, createdTime: '2026-01-01', fields: { [CV.nombre]: 'Cava #005', [CV.tipo]: 'Grupal', [CV.grupo]: [G], ...conCuota(100) } },
    individual(C.pau, 'Cava #006', U.pau, { ...conCuota(50), [CV.pausa]: true })],
  [T.grupos]: [{ id: G, createdTime: '2026-01-01', fields: { fldjqRJpQIlTf59lm: 'Club EDB #005', fldQwFVmww5t8pPox: 1 } }],
  [T.membresias]: [{ id: 'recMembPrueba0004', createdTime: '2026-01-01', fields: { fld0RfCA3DA1WMMsH: [U.pres], fldgzZDW42nHsMBpw: [G], fldm9E5sqb2n7ncqY: 'Presidente' } }],
  [T.botellas]: [],
  [T.cambio]: ['2026-11', '2026-12', '2027-01'].map((m, i) => ({ id: `recCambio00000${i}0`, createdTime: `2026-0${i + 1}-01`, fields: { fldQqnVlVgkMedg35: m, fldUQpfvTQ5CzYSDC: 1570 } })),
  [T.club]: [
    prod(PR.esc, 'Gran Añejo Escaso', { [P.escaso]: true, [P.stock]: 2, [P.sugerido]: 200000, [P.club]: 120000, [P.anada]: 2014, [P.vivino]: 4.4, [P.bodega]: 'Bodega Vieja' }),
    prod(PR.p1, 'Malbec Nuevo', { [P.stock]: 11, [P.sugerido]: 48000, [P.club]: 28800, [P.desde]: '2026-12-01' }),
    prod(PR.p2, 'Chardonnay del Valle', { [P.stock]: 2, [P.sugerido]: 30000, [P.club]: 19000, [P.tipo]: 'Blanco', [P.cepa]: 'Chardonnay' }),
    prod(PR.p3, 'Caro Caro Gran Vino de Guarda', { [P.stock]: 5, [P.sugerido]: 300000, [P.club]: 180000 }),
    prod(PR.p4, 'Oculto', { [P.stock]: 5, [P.sugerido]: 30000, [P.club]: 20000, [P.activo]: false }),
    prod(PR.p5, 'Único Botella', { [P.stock]: 1, [P.sugerido]: 20000, [P.club]: 12000 }),
    prod(PR.p6, 'Doble Pedido', { [P.stock]: 1, [P.sugerido]: 20000, [P.club]: 12000 }),
  ],
};
let seq = 0;
const fetchReal = globalThis.fetch;
const pausa = () => new Promise(r => setTimeout(r, 5));   // como la red: deja que dos pedidos se crucen
globalThis.fetch = async (url, init = {}) => {
  const u = new URL(String(url));
  if (u.hostname === 'localhost') return fetchReal(url, init);
  const resp = (j, status = 200) => new Response(JSON.stringify(j), { status, headers: { 'Content-Type': 'application/json' } });
  if (u.hostname !== 'api.airtable.com') return resp({ error: 'sin red en la prueba' }, 503);
  await pausa();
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
    // como las fórmulas de Airtable: Pagado USD y Sugerido USD salen de los pesos y el dólar del mes (1570)
    if (tabla === T.botellas && r.fields[F.pagadoArs]) { r.fields.fldv4njMaHOaG2yOY = r.fields[F.pagadoArs] / 1570; r.fields.fldDzDpsRhlBVetGQ = (r.fields[F.sugeridoArs] ?? 0) / 1570; }
    out.push(r);
  }
  return resp({ records: out });
};
const S = await cargarTs('api/_lib/sesion.ts');
const H = { '/api/cava': (await cargarTs('api/cava.ts')).default, '/api/montos': (await cargarTs('api/montos.ts')).default };
const cookieDe = id => `${S.COOKIE_SESION}=${encodeURIComponent(S.firmar({ u: id, x: Date.now() + 3600_000 }, 'sesion'))}`;
async function llamar(ruta, quien, method, query, body) {
  let estado = 200, cuerpo = null;
  await H[ruta]({ method, query, headers: { cookie: cookieDe(quien) }, body }, { setHeader() {}, status(e) { estado = e; return this; }, json(b) { cuerpo = b; return this; }, end() { return this; } });
  return { estado, cuerpo };
}
const leer = quien => llamar('/api/montos', quien, 'GET', { accion: 'cava-club', cava: CAVA[quien] }).then(r => r.cuerpo);
const hacer = (quien, producto, tipo, delta) => llamar('/api/montos', quien, 'POST', { accion: 'cava-club' }, { cava: CAVA[quien], producto, tipo, delta });
const cuentaMes = async quien => (await llamar('/api/montos', quien, 'GET', { cava: CAVA[quien] })).cuerpo?.compras?.meses?.find(m => m.mes === '2026-12') ?? null;
const prodDe = (l, id) => l?.productos?.find(p => p.id === id) ?? null;
const filasDe = (cava, producto) => DB[T.botellas].filter(b => b.fields[F.cava]?.[0] === cava && b.fields[F.producto]?.[0] === producto);
const CAVA = { [U.gr]: C.gr, [U.res]: C.res, [U.cat]: C.cat, [U.pres]: C.grupal, [U.pau]: C.pau };
const cavaDe = (nombre, id, tipo, dueno, titulo) => ({ id, nombre, tipo, miembros: 1, propia: true, dueno, titulo, avatar: false, puedeAvatar: false });
const ses = (nombre, email, cava) => ({ sesion: true, usuario: { nombre, email, admin: false }, cavas: [cava] });
const SESIONES = {
  [U.gr]: ses('Gran Reservista', 'gr@example.com', cavaDe('Cava #002', C.gr, 'Individual', 'Gran Reservista', 'Cava personal')),
  [U.res]: ses('Reservista', 'res@example.com', cavaDe('Cava #003', C.res, 'Individual', 'Reservista', 'Cava personal')),
  [U.cat]: ses('Solo Catálogo', 'cat@example.com', cavaDe('Cava #004', C.cat, 'Individual', 'Solo Catálogo', 'Cava personal')),
  [U.pres]: ses('Presi Grupal', 'pres@example.com', cavaDe('Cava #005', C.grupal, 'Grupal', '', 'Club EDB #005')),
  [U.pau]: ses('En Pausa', 'pau@example.com', cavaDe('Cava #006', C.pau, 'Individual', 'En Pausa', 'Cava personal')),
};
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');

const srv = spawn(process.execPath, [join(ROOT, 'node_modules', 'vite', 'bin', 'vite.js'), 'preview', '--port', String(PUERTO), '--strictPort'], { cwd: ROOT, stdio: 'ignore' });
let browser;
try {
  for (let i = 0; i < 40; i++) { try { if ((await fetchReal(BASE)).ok) break; } catch {} await new Promise(r => setTimeout(r, 500)); }
  try { browser = await chromium.launch({ headless: true }); } catch (e) { if (existsSync('/opt/pw-browsers/chromium')) browser = await chromium.launch({ headless: true, executablePath: '/opt/pw-browsers/chromium' }); else throw e; }
  const abrir = async (quien, hash, espera, ancho = 390) => {
    const ctx = await browser.newContext({ viewport: { width: ancho, height: 900 }, timezoneId: 'America/Argentina/Buenos_Aires' });
    await ctx.clock.setFixedTime(new DateReal(AHORA));
    await ctx.addInitScript(id => { try { localStorage.setItem('edb_cava', id); } catch {} }, SESIONES[quien].cavas[0].id);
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
    await p.waitForSelector('.appbar', { timeout: 40000 }).catch(() => {});
    await p.waitForTimeout(1500);
    if (hash && !p.url().endsWith(hash)) await p.evaluate(h => { location.hash = h; }, hash);
    await p.waitForSelector(espera, { timeout: 40000 });
    await p.waitForTimeout(800);
    return { ctx, p };
  };
  const texto = (p, sel) => p.evaluate(s => document.querySelector(s)?.textContent ?? null, sel);
  const hay = (p, sel) => p.evaluate(s => !!document.querySelector(s), sel);
  const enCompras = '[data-cm="mes"], [data-cm="invitacion"], [data-ccl="entrada"], .tpanel';

  // ── 1 · calendario y plan ──
  const c1 = {};
  AHORA = ar('2026-12-01T19:30:00');
  { const { ctx, p } = await abrir(U.res, '#compras/club', '[data-ccl="pantalla"]');
    c1.antes = await p.evaluate(() => ({ abre: document.querySelectorAll('[data-ccl="abre"]').length, mas: document.querySelectorAll('[data-ccl="asignar"], [data-ccl="comprar"]').length,
      entrada: null }));
    c1.antes.postAntes = (await hacer(U.res, PR.p1, 'asignar', 1)).estado;
    await ctx.close(); }
  AHORA = ar('2026-12-01T20:30:00');
  c1.grEscaso = await hacer(U.gr, PR.esc, 'asignar', 1);
  c1.resEscaso = await hacer(U.res, PR.esc, 'asignar', 1);
  { const { ctx, p } = await abrir(U.res, '#compras/club', '[data-ccl-escaso]');
    c1.bloq = { estado: await p.evaluate(() => document.querySelector('[data-ccl-escaso]')?.getAttribute('data-ccl-escaso')), txt: await texto(p, '[data-ccl="bloqueado"] p'),
      link: await texto(p, '[data-ccl="pasate"]'), rot: await texto(p, '.ccl-esc .vi-rot'), gr48: await texto(p, '.ccl-gr48') };
    await ctx.close(); }
  AHORA = ar('2026-12-03T20:01:00');
  c1.res3 = await hacer(U.res, PR.esc, 'asignar', 1);
  c1.dispEsc = prodDe(await leer(U.res), PR.esc)?.disponible;
  await hacer(U.res, PR.esc, 'asignar', -1);   // se devuelve, para que no cuente en lo que sigue
  // (el 11/12 se mira al final, en orden de fechas de la prueba)

  // ── 2 · precios ──
  AHORA = ar('2026-12-02T09:00:00');
  const [lGr, lRes, lCat] = [await leer(U.gr), await leer(U.res), await leer(U.cat)];
  const precios = { gr: prodDe(lGr, PR.p1)?.precio, res: prodDe(lRes, PR.p1)?.precio, cat: prodDe(lCat, PR.p1)?.precio, pctGr: prodDe(lGr, PR.p1)?.pct, pctRes: prodDe(lRes, PR.p1)?.pct,
    planes: [lGr.plan, lRes.plan, lCat.plan], oculto: !!prodDe(lRes, PR.p4) };
  { const { ctx, p } = await abrir(U.res, '#compras/club', `[data-ccl-prod="${PR.p1}"]`);
    precios.card = await p.evaluate(id => { const c = document.querySelector(`[data-ccl-prod="${id}"]`); return { precio: c.querySelector('[data-ccl="precio"]')?.textContent,
      menos: c.querySelector('[data-ccl="menos-gr"]')?.textContent, pct: c.querySelector('.ccl-pct')?.textContent, nuevo: !!c.querySelector('.ccl-nuevo') }; }, PR.p1);
    await ctx.close(); }
  { const { ctx, p } = await abrir(U.cat, '#compras/club', `[data-ccl-prod="${PR.p1}"]`);
    precios.cardCat = await p.evaluate(id => { const c = document.querySelector(`[data-ccl-prod="${id}"]`); return { precio: c.querySelector('[data-ccl="precio"]')?.textContent,
      sinPlan: c.querySelector('.ccl-sinplan')?.textContent, menos: c.querySelector('[data-ccl="menos-gr"]')?.textContent }; }, PR.p1);
    await ctx.close(); }
  { const { ctx, p } = await abrir(U.gr, '#compras/club', `[data-ccl-prod="${PR.p1}"]`);
    precios.cardGr = await p.evaluate(id => ({ precio: document.querySelector(`[data-ccl-prod="${id}"] [data-ccl="precio"]`)?.textContent, menos: !!document.querySelector(`[data-ccl-prod="${id}"] [data-ccl="menos-gr"]`) }), PR.p1);
    await ctx.close(); }

  // la tarjeta del mes, del 1 al 10 y todavía sin compras
  { const { ctx, p } = await abrir(U.res, '#compras', '[data-cm="eligiendo"]');
    precios.mesTxt = await texto(p, '[data-cm="eligiendo"]');
    await ctx.close(); }

  // ── 3 · asignar ──
  const c3 = {};
  c3.cuentaAntes = (await cuentaMes(U.res))?.asignado;
  c3.dispAntes = prodDe(await leer(U.res), PR.p1)?.disponible;
  { const { ctx, p } = await abrir(U.res, '#compras/club', `[data-ccl-prod="${PR.p1}"] [data-ccl="asignar"]`);
    await p.locator(`[data-ccl-prod="${PR.p1}"] [data-ccl="asignar"]`).click();
    await p.waitForSelector(`[data-ccl-prod="${PR.p1}"] [data-ccl="contador"]`, { timeout: 15000 }).catch(() => {});
    c3.contador = (await texto(p, `[data-ccl-prod="${PR.p1}"] [data-ccl="contador"]`))?.replace(/\s+/g, ' ');
    c3.queda = await texto(p, '[data-ccl="queda"]');
    c3.llevas = await texto(p, '[data-ccl="llevas-t"]');
    await ctx.close(); }
  const f = filasDe(C.res, PR.p1)[0]?.fields ?? {};
  c3.fila = { origen: f[F.origen], fecha: f[F.fecha], pagado: f[F.pagadoArs], sug: f[F.sugeridoArs], tc: f[F.mesTc]?.[0], prod: f[F.producto]?.[0], por: f[F.asignadoPor], cobra: f[F.seCobraEn] ?? null,
    vino: f[F.vino], cant: f[F.cantidad], bodega: f[F.bodega], tipo: f[F.tipo] };
  c3.cuentaDespues = (await cuentaMes(U.res))?.asignado;
  c3.dispDespues = prodDe(await leer(U.res), PR.p1)?.disponible;
  await hacer(U.res, PR.p1, 'asignar', 1); c3.cant2 = filasDe(C.res, PR.p1)[0]?.fields[F.cantidad];
  await hacer(U.res, PR.p1, 'asignar', -1); c3.cant1 = filasDe(C.res, PR.p1)[0]?.fields[F.cantidad];
  await hacer(U.res, PR.p1, 'asignar', -1); c3.filas0 = filasDe(C.res, PR.p1).length;
  c3.caro = await hacer(U.res, PR.p3, 'asignar', 1);
  c3.caroFilas = filasDe(C.res, PR.p3).length;
  await hacer(U.res, PR.p1, 'asignar', 1);   // queda una asignada para el 11

  // ── 4 · comprar ──
  const c4 = {};
  c4.cuentaAntes = (await cuentaMes(U.res))?.asignado;
  c4.compra = await hacer(U.res, PR.p2, 'comprar', 1);
  const f2 = filasDe(C.res, PR.p2)[0]?.fields ?? {};
  c4.fila = { cobra: f2[F.seCobraEn], origen: f2[F.origen], pagado: f2[F.pagadoArs], por: f2[F.asignadoPor] };
  c4.cuentaDespues = (await cuentaMes(U.res))?.asignado;
  { const { ctx, p } = await abrir(U.res, '#compras/club', '[data-ccl="sw-comprar"]');
    await p.locator('[data-ccl="sw-comprar"]').click();
    await p.waitForSelector('[data-ccl="estado-comprar"]');
    c4.caja = (await texto(p, '[data-ccl="estado-comprar"]'))?.replace(/\s+/g, ' ');
    c4.llevas = await texto(p, '[data-ccl="llevas-t"]');
    await ctx.close(); }
  // Mes por mes: la compra aparte aparece con "aparte" y no suma
  { const { ctx, p } = await abrir(U.res, '#compras', '[data-cm="mes-por-mes"] .acc-item');
    await p.locator('[data-cm="mes-por-mes"] .acc-item[data-mes="2026-12"] .acc-btn').click().catch(() => {});
    await p.waitForTimeout(500);
    c4.mpm = { aparte: await hay(p, '[data-mp="2026-12"] [data-mp="aparte"]'), total: (await texto(p, '[data-mp="2026-12"] [data-fila="costo"] b')) };
    await ctx.close(); }
  // con 1 disponible, dos pedidos seguidos: el segundo recibe "Se agotó recién."
  c4.uno = await hacer(U.gr, PR.p5, 'comprar', 1);
  c4.dos = await hacer(U.res, PR.p5, 'comprar', 1);
  c4.dispUnico = prodDe(await leer(U.res), PR.p5)?.disponible;
  // y dos cruzados al mismo tiempo: nunca queda negativo
  const cruz = await Promise.all([hacer(U.gr, PR.p6, 'comprar', 1), hacer(U.res, PR.p6, 'comprar', 1)]);
  c4.cruz = cruz.map(r => r.estado);
  c4.dispDoble = prodDe(await leer(U.res), PR.p6)?.disponible;

  // ── 5 · quién la ve (2/12) ──
  const c5 = {};
  for (const [k, quien] of [['grupal', U.pres], ['pausa', U.pau]]) {
    const { ctx, p } = await abrir(quien, '#compras', enCompras);
    c5[k] = await hay(p, '[data-ccl="entrada"]');
    await ctx.close();
  }
  { const { ctx, p } = await abrir(U.cat, '#compras', '[data-ccl="entrada"]');
    c5.cat = { entrada: await texto(p, '[data-ccl="entrada"] h3'), invit: await hay(p, '[data-cm="invitacion"]') };
    await p.locator('[data-ccl="entrar"]').click();
    await p.waitForSelector('[data-ccl="pantalla"]');
    c5.cat.sw = await hay(p, '[data-ccl="switch"]'); c5.cat.inv = await texto(p, '[data-ccl="invitacion"]');
    await ctx.close(); }
  { const { ctx, p } = await abrir(U.res, '', '.appbar');
    await p.waitForSelector('[data-aviso="cava-club"]', { timeout: 15000 }).catch(() => {});
    c5.inicioRes = (await texto(p, '[data-aviso="cava-club"]'))?.replace(/\s+/g, ' ') ?? null;
    await ctx.close(); }
  { const { ctx, p } = await abrir(U.cat, '', '.appbar');
    await p.waitForTimeout(1500);
    c5.inicioCat = await hay(p, '[data-aviso="cava-club"]');
    await ctx.close(); }
  { const { ctx, p } = await abrir(U.res, '#compras', '[data-ccl="entrada"]');
    c5.res = { entrada: await texto(p, '[data-ccl="entrada"] h3'), mes: await texto(p, '[data-cm="eligiendo"]') };
    await ctx.close(); }

  // ── los anchos (2/12, con una asignada y una comprada) ──
  const vistas = {};
  const medir = p => p.evaluate(() => {
    const R = e => e.getBoundingClientRect();
    // un solo renglón: todos los pedazos de texto caben en el alto del más alto (un número grande y una palabra chica al lado son un renglón)
    const lineas = e => { const w = document.createTreeWalker(e, NodeFilter.SHOW_TEXT), rs = [];
      for (let t = w.nextNode(); t; t = w.nextNode()) { const rg = document.createRange(); rg.selectNodeContents(t); for (const r of rg.getClientRects()) if (r.width > 0) rs.push(r); }
      if (rs.length < 2) return 1;
      const alto = Math.max(...rs.map(r => r.height)), arriba = Math.min(...rs.map(r => r.top)), abajo = Math.max(...rs.map(r => r.bottom));
      return abajo - arriba <= alto * 1.4 ? 1 : 2; };
    const una = '.ccl-switch b, .ccl-switch small, .ccl-btn, .ccl-btn-osc, .ccl-chip, .ccl-precio, .ccl-rot span, .ccl-rot em, .ccl-ent-btn, .ccl-hay, .ccl-nuevo, .ccl-viv, .ccl-cont span, .ccl-esc-precio b, .ccl-gr48, .ccl-volver, .ccl-ver, .vi-gr-btn';
    const partidos = [...document.querySelectorAll(una)].filter(e => e.textContent.trim() && lineas(e) > 1).map(e => e.textContent.trim());
    const cortadas = [...document.querySelectorAll(una)].filter(e => e.scrollWidth > e.clientWidth + 1).map(e => e.textContent.trim());
    const cajas = [...document.querySelectorAll('.ccl-card, .ccl-esc, .ccl-estado, .ccl-entrada, .ccl-llevas, .ccl-inv, .ccl-switch, [data-aviso="cava-club"]')];
    const fuera = cajas.flatMap(c => [...c.querySelectorAll('*')].filter(e => R(e).width > 0 && (R(e).right > R(c).right + 1 || R(e).left < R(c).left - 1)).map(e => (e.textContent || e.className).trim().slice(0, 30)));
    const pis = (sel) => { const els = [...document.querySelectorAll(sel)].map(R); return els.some((a, i) => els.some((b, j) => i < j && a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1)); };
    const enCard = [...document.querySelectorAll('.ccl-foto')].some(f => { const xs = [...f.querySelectorAll('.ccl-nuevo, .ccl-viv, .ccl-hay')].map(R); return xs.some((a, i) => xs.some((b, j) => i < j && a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1)); });
    return { partidos, cortadas, fuera, pisadas: pis('.ccl-card') || pis('.ccl-esc') || pis('.ccl-switch button') || enCard, scroll: document.documentElement.scrollWidth > innerWidth };
  });
  for (const w of [320, 390, 1280]) for (const [quien, hash, espera, k] of [
    [U.res, '#compras/club', '[data-ccl="grilla"]', 'asignar'], [U.cat, '#compras/club', '[data-ccl="grilla"]', 'catalogo'],
    [U.res, '#compras', '[data-ccl="entrada"]', 'compras'], [U.res, '', '[data-aviso="cava-club"]', 'inicio']]) {
    const { ctx, p } = await abrir(quien, hash, espera, w);
    vistas[`${k}${w}`] = await medir(p);
    if (process.env.CCL_FOTOS && w !== 320) await p.screenshot({ path: join(process.env.CCL_FOTOS, `${k}${w}.png`), fullPage: true });
    if (k === 'asignar') { await p.locator('[data-ccl="sw-comprar"]').click(); await p.waitForTimeout(300); vistas[`comprar${w}`] = await medir(p); }
    await ctx.close();
  }

  // ── el 11/12 ──
  AHORA = ar('2026-12-11T12:00:00');
  { const { ctx, p } = await abrir(U.res, '#compras/club', '[data-ccl="switch"]');
    c1.dia11 = await p.evaluate(() => { const a = document.querySelector('[data-ccl="sw-asignar"]'), c = document.querySelector('[data-ccl="sw-comprar"]');
      return { aDis: a?.disabled, aTxt: a?.textContent, lock: !!a?.querySelector('.lk'), cOn: c?.classList.contains('on'), comprar: document.querySelectorAll('[data-ccl="comprar"]').length,
        cerrado: !!document.querySelector('[data-ccl="estado-cerrado"]'), fijas: document.querySelector('[data-ccl="fijas"]')?.textContent ?? null }; });
    await ctx.close(); }
  c3.quitar11 = await hacer(U.res, PR.p1, 'asignar', -1);
  c3.sumar11 = await hacer(U.res, PR.p1, 'asignar', 1);
  c4.comprar11 = (await hacer(U.res, PR.p3, 'comprar', 1)).estado;
  { const { ctx, p } = await abrir(U.res, '', '.appbar');
    await p.waitForTimeout(2500);
    c5.inicio11 = await hay(p, '[data-aviso="cava-club"]');
    await ctx.close(); }
  // sin productos visibles, nada cambia
  for (const r of DB[T.club]) r.fields[P.activo] = false;
  c5.inactiva = await leer(U.res);
  { const { ctx, p } = await abrir(U.res, '#compras', enCompras);
    c5.sinProductos = await hay(p, '[data-ccl="entrada"]');
    await ctx.close(); }

  resultados.push(check('1. Calendario y plan: el 1/12 19:30 los botones dicen "Abre a las 20 h" (y el servidor no deja); 20:30 el Gran Reserva asigna el escaso y el Reserva lo ve bloqueado ("Disponible para el plan Reserva desde el jueves 3 a las 20 h."); el 3/12 20:01 el Reserva lo asigna; el 11/12 Asignar con candado ("vuelve el 1/1") y Comprar abierto',
    c1.antes.abre > 0 && c1.antes.mas === 0 && c1.antes.postAntes === 409 && c1.grEscaso.estado === 200 && c1.resEscaso.estado === 403
      && c1.bloq.estado === 'bloqueado' && c1.bloq.txt === 'Disponible para el plan Reserva desde el jueves 3 a las 20 h.' && c1.bloq.link === 'Pasate a Gran Reserva para asignarlo hoy ›'
      && c1.bloq.rot === 'AÑEJO DEL MES' && c1.bloq.gr48 === 'GRAN RESERVA · 48 H' && c1.res3.estado === 200 && c1.dispEsc === 0
      && c1.dia11?.aDis === true && /vuelve el 1\/1/.test(c1.dia11.aTxt ?? '') && c1.dia11.lock && c1.dia11.cOn && c1.dia11.comprar > 0 && c1.dia11.cerrado && c1.dia11.fijas === '✓ 1 asignada',
    JSON.stringify({ ...c1, grEscaso: c1.grEscaso.estado, resEscaso: c1.resEscaso, res3: c1.res3 })));
  resultados.push(check('2. Precios: Gran Reserva $28.800 (= Precio club, −40 %); Reserva $33.600 (28.800 + 4.800, −30 %) con "Pagá $4.800 menos con Gran Reserva ›"; sin plan $48.000 con "Sin plan" y "Pagá $19.200 menos…"; lo inactivo no se ve',
    precios.gr === 28800 && precios.res === 33600 && precios.cat === 48000 && precios.pctGr === 40 && precios.pctRes === 30 && JSON.stringify(precios.planes) === '["Gran Reserva","Reserva",null]' && !precios.oculto
      && precios.card.precio === '$33.600' && precios.card.menos === 'Pagá $4.800 menos con Gran Reserva ›' && precios.card.pct === '−30 %' && precios.card.nuevo
      && precios.cardCat.precio === '$48.000' && precios.cardCat.sinPlan === 'Sin plan' && precios.cardCat.menos === 'Pagá $19.200 menos con Gran Reserva ›'
      && precios.cardGr.precio === '$28.800' && !precios.cardGr.menos, JSON.stringify(precios)));
  resultados.push(check('3. Asignar: "+ Asignar" crea la botella (Compra club, 2026-12-01, Pagado ARS 33.600, Sugerido ARS 48.000, Mes TC, Producto club, Asignado por Socio, sin Se cobra en); la cuenta del mes suma $33.600 y el disponible baja 1; + y − cambian Cantidad y en 0 la fila se borra; si no alcanza la cuota no deja; el 11 no deja quitar ni sumar',
    c3.fila.origen === 'Compra club' && c3.fila.fecha === '2026-12-01' && c3.fila.pagado === 33600 && c3.fila.sug === 48000 && c3.fila.tc === 'recCambio0000010' && c3.fila.prod === PR.p1
      && c3.fila.por === 'Socio' && c3.fila.cobra === null && c3.fila.vino === 'Malbec Nuevo' && c3.fila.cant === 1 && c3.fila.bodega === 'Bodega Prueba' && c3.fila.tipo === 'Tinto'
      && c3.cuentaDespues - c3.cuentaAntes === 33600 && c3.dispAntes - c3.dispDespues === 1 && /^−\s*1 asignada\s*\+$/.test(c3.contador ?? '') && c3.queda === '$123.400' && c3.llevas === 'Asignaste 1 vino · $33.600'
      && c3.cant2 === 2 && c3.cant1 === 1 && c3.filas0 === 0 && c3.caro.estado === 409 && c3.caro.cuerpo?.error === 'No te alcanza la cuota.' && c3.caroFilas === 0
      && c3.quitar11.estado === 409 && c3.sumar11.estado === 409, JSON.stringify(c3)));
  resultados.push(check('4. Comprar: la botella lleva Se cobra en = 2027-01; la cuenta del mes no cambia; "PARA ENERO" suma $22.000 y Mes por mes la marca "aparte" sin sumarla; con 1 disponible el segundo pedido recibe "Se agotó recién." y cruzados nunca queda negativo; el 11 se sigue comprando',
    c4.compra.estado === 200 && c4.fila.cobra === '2027-01' && c4.fila.origen === 'Compra club' && c4.fila.pagado === 22000 && c4.fila.por === 'Socio' && c4.cuentaDespues === c4.cuentaAntes
      && /PARA ENERO/.test(c4.caja ?? '') && /\$22\.000/.test(c4.caja ?? '') && /1 vino, aparte de tu cuota/.test(c4.caja ?? '') && c4.llevas === 'Para enero: 1 vino · $22.000'
      && c4.mpm.aparte && c4.mpm.total === '$33.600' && c4.uno.estado === 200 && c4.dos.estado === 409 && c4.dos.cuerpo?.error === 'Se agotó recién.' && c4.dispUnico === 0
      && c4.cruz.filter(e => e === 200).length <= 1 && c4.dispDoble >= 0 && c4.comprar11 === 200, JSON.stringify(c4)));
  resultados.push(check('5. Quién la ve: grupal y "Compras en pausa" sin entrada; solo catálogo con la entrada en lugar de la invitación, sin switch y con "Con plan, hasta 40 % menos."; con cuota "Elegí tus vinos de diciembre." y la tarjeta del mes dice "Asigná tus vinos hasta el 10…"; aviso del Inicio el 2/12 (con cuota) y no el 11 ni en solo catálogo; sin productos visibles, inactiva',
    !c5.grupal && !c5.pausa && c5.cat.entrada === 'Comprá vinos para tu cava.' && !c5.cat.invit && !c5.cat.sw && /Con plan, hasta 40 % menos\./.test(c5.cat.inv ?? '')
      && c5.res.entrada === 'Elegí tus vinos de diciembre.' && precios.mesTxt === 'Asigná tus vinos hasta el 10. Lo que no asignes, lo elige el club.' && /^HASTA EL 10 ?Elegí tus vinos de diciembre\. ?Si no, los elegimos por vos\. ?Elegir/.test(c5.inicioRes ?? '')
      && !c5.inicioCat && !c5.inicio11 && c5.inactiva?.activa === false && !c5.sinProductos,
    JSON.stringify(c5)));
  const malas = Object.entries(vistas).filter(([, v]) => v.partidos.length || v.cortadas.length || v.fuera.length || v.pisadas || v.scroll);
  console.log(`  ${malas.length ? 'FALLA' : 'OK   '}  anchos: a 320, 390 y 1280 px nada se parte, se corta ni se superpone (Asignar, Comprar, solo catálogo, la entrada y el aviso del Inicio)${malas.length ? '  →  ' + JSON.stringify(malas) : ''}`);
  if (malas.length) resultados.push(false);
} finally { await browser?.close().catch(() => {}); srv.kill(); }
const ok = resultados.filter(Boolean).length, total = resultados.length;
console.log(`\n${ok}/${total}`);
process.exit(ok === 5 && total === 5 ? 0 : 1);
