#!/usr/bin/env node
// Humo de "Compras 15: mail automático de colección vertical". Local en Chromium, SIN Airtable ni Resend reales: Airtable es una base en
// memoria y Resend se intercepta (ningún mail sale). Mes en curso: diciembre 2026 (reloj fijo).
//   NODE_OPTIONS=--max-old-space-size=8192 npx vite build && node scripts/check-vertical.mjs
//   1. El Enemigo Malbec 2022, 2023 y 2024 (noviembre, Compra club) → un solo mail con asunto, "3 añadas · 3 botellas", las tres "nueva",
//      ningún "$" y a 320 px no se sale
//   2. qué no sale: 2 añadas; una vertical de hace tres meses; volver a comprar una añada ya avisada. Una 4.ª añada → "suma una añada"
//   3. panel: renglón pendiente, prueba (sólo al Admin, no marca), "Mandar ahora" con confirmación (marca las 3) y otra corrida manda 0
//   4. la corrida del cron procesa escasos y verticales; sin el user-agent del cron ni sesión de Admin, 401
import { chromium } from 'playwright';
import { spawn } from 'child_process';
import { writeFileSync, existsSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath, pathToFileURL } from 'url';
import { tmpdir } from 'os';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const PUERTO = 4283, BASE = `http://localhost:${PUERTO}`;
Object.assign(process.env, { AIRTABLE_TOKEN: 'pat-de-prueba', AIRTABLE_WRITE_TOKEN: 'pat-de-prueba', RESEND_API_KEY: 're_de_prueba', SESSION_SECRET: 'clave-de-prueba-'.padEnd(40, 'x'), APP_URL: 'https://edb.com.ar' });
delete process.env.CRON_SECRET;
const DateReal = Date, AHORA = DateReal.parse('2026-12-02T12:00:00Z');
class DateFijo extends DateReal { constructor(...a) { if (a.length) super(...a); else super(AHORA); } static now() { return AHORA; } }
globalThis.Date = DateFijo;

const check = (n, ok, d = '') => { console.log(`  ${ok ? 'OK   ' : 'FALLA'}  ${n}${ok || !d ? '' : '  →  ' + d}`); return ok; };
const resultados = [];
async function cargarTs(ruta) {
  const { build } = await import('esbuild');
  const r = await build({ entryPoints: [join(ROOT, ruta)], bundle: true, platform: 'node', format: 'esm', write: false });
  const tmp = join(tmpdir(), `ver-${DateReal.now()}-${Math.random().toString(36).slice(2)}.mjs`);
  writeFileSync(tmp, r.outputFiles[0].text, 'utf8');
  return import(pathToFileURL(tmp).href);
}

// ── la base en memoria ──
const CAVA = 'recCavaVert000002', SOCIO = 'recSocioVert00001';
const T = { botellas: 'tblZIXNa2Ck3DNCwS', cavas: 'tblMlk7zZG5WreEL5', cambio: 'tbl22foumsLmMopOs', usuarios: 'tblrs54qDQH1JAHRW' };
const F = { vino: 'fldUZflAbSpmIdK20', cava: 'fldekIJ54IKI1gd2R', bodega: 'fldsFEvABrBwU5fBn', anada: 'fldKC7gp51yfg7wtF', cepa: 'fldL0kHShpmW0EHc1', region: 'fldB48PO4izRD88LR', formato: 'fld1BEs0Q3KVb3Na6',
  cantidad: 'fldm87g7J9lHhI8pM', enGuarda: 'fldMTLDQLjYDZQRa2', fecha: 'fld9RAJzfNv0du6iW', pagadoArs: 'fld7kmHUsYsQrMPxv', sugeridoArs: 'fldhhYrxkUpjTKEb9', consumidas: 'fldD5WKffD2MD03z8', mesTc: 'fld8zKmDSDftsrf2K',
  origen: 'fldA3mlzf0ZkPy3nM', vivino: 'fldWS6koVIWrXerQv', escaso: 'fldjh8EXc4sIYKyd6', mail: 'flddoBzgnEPqAICul' };
const MESES_TC = ['2026-05', '2026-09', '2026-11', '2026-12'];
const tcId = mes => `recTCvert${mes.replace('-', '')}00`;
const bot = (id, mes, anada, extra = {}, vino = 'El Enemigo Malbec') => ({ id, createdTime: '2026-01-01', fields: { [F.vino]: vino, [F.cava]: [CAVA], [F.bodega]: 'Aleanna', [F.anada]: anada,
  [F.cepa]: 'Malbec', [F.region]: 'Gualtallary', [F.formato]: '750', [F.cantidad]: 1, [F.enGuarda]: 1, [F.fecha]: `${mes}-01`, [F.origen]: 'Compra club',
  [F.pagadoArs]: 30000, [F.sugeridoArs]: 50000, [F.mesTc]: [tcId(mes)], [F.consumidas]: 0, ...extra } });
const enemigo = (mes = '2026-11') => [bot('recBotEne20220001', mes, 2022), bot('recBotEne20230001', mes, 2023), bot('recBotEne20240001', mes, 2024)];
const base = botellas => ({
  [T.botellas]: botellas,
  [T.cavas]: [{ id: CAVA, createdTime: '2026-01-01', fields: { fldg3OXbdsSUUX7BR: 'Cava #002', fld1U9iCxg0ZpHXCW: 'Individual', fld21IIvt8fvxpIe4: [SOCIO], fldfcZ0QRQmCQkWYo: 100, fldspJQEGYiEkmr8J: '2026-09-01' } }],
  [T.cambio]: MESES_TC.map((mes, i) => ({ id: tcId(mes), createdTime: `2026-01-0${i + 1}`, fields: { fldQqnVlVgkMedg35: mes, fldUQpfvTQ5CzYSDC: 1500 } })),
  [T.usuarios]: [{ id: SOCIO, createdTime: '2026-01-01', fields: { fldCyrZEH75CRuq6x: 'Socio Apellido', fldp0uizp9t8JvXCS: 'socio@example.com' } }],
});
let DB = base(enemigo());
const escrituras = [], mails = [];
const fetchReal = globalThis.fetch;
globalThis.fetch = async (url, init = {}) => {
  const u = new URL(String(url));
  const resp = (j, status = 200) => new Response(JSON.stringify(j), { status, headers: { 'Content-Type': 'application/json' } });
  if (u.hostname === 'api.resend.com') { const lista = JSON.parse(init.body); mails.push(...(Array.isArray(lista) ? lista : [lista])); return resp({ data: [] }); }
  if (u.hostname !== 'api.airtable.com') return fetchReal(url, init);
  const [, , , tabla] = u.pathname.split('/');
  const metodo = init.method ?? 'GET';
  if (metodo === 'GET') {
    const fm = u.searchParams.get('filterByFormula') ?? '';
    const ids = [...fm.matchAll(/RECORD_ID\(\)='(rec\w+)'/g)].map(m => m[1]), m2 = fm.match(/^\{Mes\}='([\d-]+)'$/);
    const sel = (DB[tabla] ?? []).filter(r => (ids.length ? ids.includes(r.id) : m2 ? r.fields.fldQqnVlVgkMedg35 === m2[1] : true));
    return resp({ records: JSON.parse(JSON.stringify(sel)) });
  }
  const out = [];
  for (const rec of JSON.parse(init.body).records) {
    escrituras.push({ metodo, tabla, id: rec.id, fields: rec.fields });
    const r = DB[tabla].find(x => x.id === rec.id); Object.assign(r.fields, rec.fields); out.push(r);
  }
  return resp({ records: out });
};
const CA = await cargarTs('api/_lib/compras-admin.ts');
const ES = await cargarTs('api/_lib/escasos.ts');
const VE = await cargarTs('api/_lib/verticales.ts');
const AD = (await cargarTs('api/admin-cavas.ts')).default;
const ADMIN = { email: 'admin@example.com', nombre: 'Admin' };
const txt = h => h.replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
const nuevas = html => (html.match(/>nueva</g) ?? []).length;
const marcadas = () => DB[T.botellas].filter(b => b.fields[F.mail]).map(b => b.id).sort();
const correr = async botellas => { DB = base(botellas); const antes = mails.length; await VE.mandarVerticales({}); return mails.slice(antes); };

const SESION = { sesion: true, usuario: { nombre: 'Admin', email: ADMIN.email, admin: true }, cavas: [{ id: CAVA, nombre: 'Cava #002', tipo: 'Individual', miembros: 1, propia: true, dueno: '', titulo: 'B', avatar: false, puedeAvatar: false }] };
const FICHA = { dolar: { mes: '2026-12', valor: 1500 }, hoy: '2026-12-02', mesHoy: '2026-12', usuarios: [], pagos: [],
  cava: { id: CAVA, numero: '#002', nombre: 'Cava #002', tipo: 'individual', fundacion: '2026-01-01', plan: 'Gran Reserva', cuotaUsd: 100, socios: [], enGuarda: 3, deuda: { n: 0, ars: 0, meses: 0 }, mesActual: null,
    cuotaSocioUsd: 100, saldoInicial: 0, saldoDesde: '2026-09', cuotasDesde: '2026-09', notas: '', grupoId: null, mesesArs: [], guarda: [] } };

const srv = spawn(process.execPath, [join(ROOT, 'node_modules', 'vite', 'bin', 'vite.js'), 'preview', '--port', String(PUERTO), '--strictPort'], { cwd: ROOT, stdio: 'ignore' });
let browser;
try {
  for (let i = 0; i < 40; i++) { try { if ((await fetchReal(BASE)).ok) break; } catch {} await new Promise(r => setTimeout(r, 500)); }
  try { browser = await chromium.launch({ headless: true }); } catch (e) { if (existsSync('/opt/pw-browsers/chromium')) browser = await chromium.launch({ headless: true, executablePath: '/opt/pw-browsers/chromium' }); else throw e; }

  // ── 1 · el mail del caso real ──
  const m1 = await correr(enemigo());
  const ctxM = await browser.newContext({ viewport: { width: 320, height: 900 } });
  const pm = await ctxM.newPage();
  await pm.setContent(m1[0]?.html ?? '<p>sin mail</p>');
  const ancho = await pm.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: innerWidth }));
  if (process.env.VER_FOTOS) await pm.screenshot({ path: join(process.env.VER_FOTOS, 'mail-320.png'), fullPage: true });
  await ctxM.close();
  const t1 = txt(m1[0]?.html ?? '');
  resultados.push(check('1. un solo mail "Tu cava acaba de sumar una colección vertical", "3 añadas · 3 botellas", las tres "nueva", texto previo, ningún "$", a 320 px no se sale',
    m1.length === 1 && m1[0].to[0] === 'socio@example.com' && m1[0].subject === 'Tu cava acaba de sumar una colección vertical' && /3 añadas · 3 botellas/.test(t1) && nuevas(m1[0].html) === 3
      && /El Enemigo Malbec en 3 añadas: 2022, 2023 y 2024/.test(t1) && /CAVA #002/.test(t1) && /Aleanna · Gualtallary/.test(t1) && /Ya está guardada en tu cava\./.test(t1) && /Verla en la app/.test(t1)
      && /https:\/\/edb\.com\.ar\/club\/cava\?cava=002#colecciones/.test(m1[0].html + m1[0].text) && /2022 \(nueva\) · 2023 \(nueva\) · 2024 \(nueva\)/.test(m1[0].text) && !/\$/.test(m1[0].html + m1[0].text) && ancho.sw <= ancho.iw,
    JSON.stringify({ n: m1.length, asunto: m1[0]?.subject, ancho, t1 })));

  // ── 2 · qué no sale, y la añada que se suma ──
  const dos = await correr(enemigo().slice(0, 2));
  const viejas = await correr(enemigo('2026-09'));
  const cuarta = await correr([...enemigo('2026-05'), bot('recBotEne20210001', '2026-11', 2021)]);
  const marcaCuarta = marcadas();
  // ya avisada, y al mes se vuelve a comprar una de las mismas añadas
  await correr(enemigo());
  const recompra = bot('recBotEne20240002', '2026-12', 2024);
  DB[T.botellas].push(recompra);
  const antesRe = mails.length; await VE.mandarVerticales({});
  const deNuevo = mails.slice(antesRe);
  // y después entra una añada nueva a la ya avisada
  DB[T.botellas].push(bot('recBotEne20210002', '2026-12', 2021));
  const antesSuma = mails.length; await VE.mandarVerticales({});
  const suma = mails.slice(antesSuma);
  resultados.push(check('2. 2 añadas o 3 de hace tres meses → nada; 3 viejas + una 4.ª → "suma una añada", sólo la 4.ª "nueva" y se marca sólo ella; volver a comprar una añada avisada → nada; una añada más después → "suma una añada"',
    dos.length === 0 && viejas.length === 0 && cuarta.length === 1 && cuarta[0].subject === 'Tu colección vertical de El Enemigo Malbec suma una añada' && nuevas(cuarta[0].html) === 1
      && /2021 \(nueva\) · 2022 · 2023 · 2024/.test(cuarta[0].text) && /4 añadas · 4 botellas/.test(cuarta[0].text) && JSON.stringify(marcaCuarta) === JSON.stringify(['recBotEne20210001'])
      && deNuevo.length === 0 && suma.length === 1 && suma[0].subject === 'Tu colección vertical de El Enemigo Malbec suma una añada',
    JSON.stringify({ dos: dos.length, viejas: viejas.length, cuarta: cuarta.map(m => m.subject), marcaCuarta, deNuevo: deNuevo.map(m => m.subject), suma: suma.map(m => m.subject) })));

  // ── 3 · el panel: prueba, "Mandar ahora" y otra corrida ── (el 2024 además es escaso: van los dos renglones)
  DB = base(enemigo()); DB[T.botellas][2].fields[F.vivino] = 4.7;
  const abrir = async ancho => {
    const ctx = await browser.newContext({ viewport: { width: ancho, height: 900 }, reducedMotion: 'reduce' });
    await ctx.addInitScript(id => { try { localStorage.setItem('edb_cava', id); } catch {} }, CAVA);
    await ctx.route('**/api/**', async r => {
      const u = new URL(r.request().url()), a = u.searchParams.get('action');
      const cuerpo = r.request().postData() ? JSON.parse(r.request().postData()) : null;
      try {
        if (u.pathname === '/api/auth') return r.fulfill({ json: SESION });
        if (u.pathname === '/api/admin-cavas') {
          if (a === 'detail') return r.fulfill({ json: FICHA });
          if (a === 'list') return r.fulfill({ json: { dolar: FICHA.dolar, mesHoy: '2026-12', cavas: [], usuarios: [], totales: { cavas: 0, grupales: 0, individuales: 0, catalogo: 0, socios: 0, cuotaUsd: 0, deudaArs: 0, deudores: 0 } } });
          if (a === 'comprasMes') return r.fulfill({ json: await CA.comprasMes(u.searchParams.get('cava'), u.searchParams.get('mes') || undefined) });
          if (a === 'escasos') return r.fulfill({ json: await (cuerpo.tipo === 'vertical' ? VE.mandarVerticales : ES.mandarEscasos)({ cava: cuerpo.cava, prueba: !!cuerpo.prueba, admin: ADMIN }) });
        }
      } catch (e) { return r.fulfill({ status: e?.estado ?? 500, json: { error: String(e?.message ?? e) } }); }
      return r.fulfill({ status: 404, json: { error: 'no hay' } });
    });
    const p = await ctx.newPage();
    await p.goto(`${BASE}/club/cava#admin/${CAVA}`, { waitUntil: 'domcontentloaded' });
    const tarjeta = '[data-adm="compras-mes"]';
    await p.waitForSelector(`${tarjeta} [data-cm="prev"]`, { timeout: 40000 });
    await p.locator(`${tarjeta} [data-cm="prev"]`).click();
    await p.waitForSelector(`${tarjeta}[data-mes="2026-11"]`);
    await p.locator(`${tarjeta} [data-cm="rot"]`).click();
    await p.waitForSelector('[data-adm="compras-mes-sec"][data-mes="2026-11"] [data-vertical]', { timeout: 20000 });
    return { ctx, p };
  };
  const sec = '[data-adm="compras-mes-sec"]';
  const medir = p => p.evaluate(s => ({ fuera: [...document.querySelectorAll(`${s} .ac-esc, ${s} .ac-esc *`)].filter(e => e.getBoundingClientRect().right > innerWidth + 1).length, scroll: document.documentElement.scrollWidth > innerWidth }), sec);
  const { ctx: c1, p: p1 } = await abrir(1200);
  const renglon = `${sec} [data-linea="recBotEne20220001"] [data-vertical]`;
  const antes = await p1.evaluate(s => ({ verticales: [...document.querySelectorAll(`${s} [data-vertical="pendiente"]`)].map(e => e.textContent), escasos: document.querySelectorAll(`${s} [data-escaso]`).length }), sec);
  let n = mails.length; const nEsc = escrituras.length;
  await p1.locator(`${renglon.replace('[data-vertical]', '')} [data-vertical-prueba]`).click();
  await p1.waitForSelector(`${sec} [data-vertical-msg]`, { timeout: 20000 });
  const prueba = mails.slice(n), escriturasPrueba = escrituras.length - nEsc;
  await p1.locator(`${sec} [data-linea="recBotEne20220001"] [data-vertical-mandar]`).click();
  const conf = await p1.locator(renglon).textContent();
  n = mails.length;
  await p1.locator(`${sec} [data-linea="recBotEne20220001"] [data-vertical-si]`).click();
  await p1.waitForFunction(s => document.querySelectorAll(`${s} [data-vertical="mandado"]`).length === 3, sec, { timeout: 20000 });
  const hecho = await p1.locator(renglon).textContent();
  const enviados = mails.slice(n), marcas = marcadas(), fechas = DB[T.botellas].map(b => b.fields[F.mail]);
  const anchos = [await medir(p1)];
  if (process.env.VER_FOTOS) await p1.locator(sec).screenshot({ path: join(process.env.VER_FOTOS, 'panel-1200.png') });
  await c1.close();
  n = mails.length; await VE.mandarVerticales({});
  const otra = mails.length - n;
  for (const w of [390, 320]) {
    const { ctx, p } = await abrir(w);
    anchos.push(await medir(p));
    if (process.env.VER_FOTOS) await p.locator(sec).screenshot({ path: join(process.env.VER_FOTOS, `panel-${w}.png`) });
    await ctx.close();
  }
  resultados.push(check('3. panel: "pendiente (sale solo a las 11)" en los 3 vinos (y el escaso aparte); la prueba manda 1 mail al Admin con "PRUEBA · " y no marca; "Mandar ahora" confirma en la fila, manda 1 mail y marca las 3 con 2026-12-02; queda "mandado el 2/12"; otra corrida manda 0; a 1200, 390 y 320 px no se sale',
    antes.verticales.length === 3 && antes.verticales.every(t => /^Mail de colección vertical: pendiente \(sale solo a las 11\) · Mandarme una prueba · Mandar ahora$/.test(t)) && antes.escasos === 1
      && prueba.length === 1 && prueba[0].to[0] === ADMIN.email && prueba[0].subject === 'PRUEBA · Tu cava acaba de sumar una colección vertical' && escriturasPrueba === 0
      && /¿Mandar al socio de Cava #002\? Sí · No/.test(conf) && enviados.length === 1 && enviados[0].to[0] === 'socio@example.com'
      && marcas.length === 3 && fechas.every(f => f === '2026-12-02') && /mandado el 2\/12 · Mandarme una prueba/.test(hecho) && !/Mandar ahora/.test(hecho) && otra === 0
      && anchos.every(a => !a.fuera && !a.scroll),
    JSON.stringify({ antes, prueba: prueba.map(m => [m.to, m.subject]), escriturasPrueba, conf, hecho, enviados: enviados.length, marcas, fechas, otra, anchos })));

  // ── 4 · el cron ──
  DB = base([...enemigo(), bot('recBotCobos000001', '2026-11', 2023, { [F.vivino]: 4.7 }, 'Cobos Malbec')]);
  const llamar = async (method, headers = {}, body = {}) => { let estado = 0, cuerpo = null; await AD({ method, query: { action: 'escasos' }, headers, body }, { setHeader() {}, status(e) { estado = e; return this; }, json(b) { cuerpo = b; return this; } }); return { estado, cuerpo }; };
  n = mails.length;
  const sin = await llamar('GET'), post = await llamar('POST', {}, { cava: CAVA, tipo: 'vertical' });
  const sinMails = mails.length - n;
  const cron = await llamar('GET', { 'user-agent': 'vercel-cron/1.0' });
  const delCron = mails.slice(n).map(m => m.subject);
  resultados.push(check('4. sin el cron ni sesión de Admin, 401 y no sale nada (GET y POST con tipo=vertical); con el user-agent del cron, 200: primero el escaso y después la vertical',
    sin.estado === 401 && post.estado === 401 && sinMails === 0 && cron.estado === 200 && cron.cuerpo.cavas.length === 1 && cron.cuerpo.verticales.length === 1
      && JSON.stringify(delCron) === JSON.stringify(['Tu cava acaba de recibir un vino súper escaso', 'Tu cava acaba de sumar una colección vertical']),
    JSON.stringify({ sin, post, sinMails, cron: cron.estado, delCron })));
} finally { await browser?.close().catch(() => {}); srv.kill(); }
const ok = resultados.filter(Boolean).length;
console.log(`\n${ok}/4`);
process.exit(ok === 4 ? 0 : 1);
