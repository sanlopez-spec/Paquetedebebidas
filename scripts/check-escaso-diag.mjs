#!/usr/bin/env node
// Humo de "Compras 12: la prueba del mail de vino escaso (diagnóstico en el panel)". Local en Chromium, SIN Airtable ni Resend reales:
// Airtable es una base en memoria y Resend se intercepta (ningún mail sale).
//   NODE_OPTIONS=--max-old-space-size=8192 npx vite build && node scripts/check-escaso-diag.mjs
//   1. si Resend responde error, el panel muestra el error (código y mensaje) y no "aceptada"
//   2. si no hay vinos de 4,7 para mandar, el panel dice "No hay vinos de 4,7 para mandar en esta cava."
//   3. prueba aceptada con id → a los 10 segundos se ve "entregado" y la línea del dominio
import { chromium } from 'playwright';
import { spawn } from 'child_process';
import { writeFileSync, existsSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath, pathToFileURL } from 'url';
import { tmpdir } from 'os';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const PUERTO = 4257, BASE = `http://localhost:${PUERTO}`;
Object.assign(process.env, { AIRTABLE_TOKEN: 'pat-de-prueba', AIRTABLE_WRITE_TOKEN: 'pat-de-prueba', RESEND_API_KEY: 're_de_prueba', APP_URL: 'https://edb.com.ar' });
delete process.env.MAIL_FROM;
const check = (n, ok, d = '') => { console.log(`  ${ok ? 'OK   ' : 'FALLA'}  ${n}${ok || !d ? '' : '  →  ' + d}`); return ok; };
const resultados = [];
async function cargarTs(ruta) {
  const { build } = await import('esbuild');
  const r = await build({ entryPoints: [join(ROOT, ruta)], bundle: true, platform: 'node', format: 'esm', write: false });
  const tmp = join(tmpdir(), `escd-${Date.now()}-${Math.random().toString(36).slice(2)}.mjs`);
  writeFileSync(tmp, r.outputFiles[0].text, 'utf8');
  return import(pathToFileURL(tmp).href);
}

// ── la base en memoria ──
const HOY = new Date().toISOString().slice(0, 10), MES = HOY.slice(0, 7);
const CAVA = 'recCavaEscaso0001', GRUPO = 'recGrupoEscaso001';
const T = { botellas: 'tblZIXNa2Ck3DNCwS', cavas: 'tblMlk7zZG5WreEL5', cambio: 'tbl22foumsLmMopOs', guarda: 'tblMLbnBu01srMvaX', membresias: 'tblETY9OBswoLrsxM', usuarios: 'tblrs54qDQH1JAHRW' };
const F = { vino: 'fldUZflAbSpmIdK20', cava: 'fldekIJ54IKI1gd2R', bodega: 'fldsFEvABrBwU5fBn', anada: 'fldKC7gp51yfg7wtF', cepa: 'fldL0kHShpmW0EHc1', region: 'fldB48PO4izRD88LR', formato: 'fld1BEs0Q3KVb3Na6',
  cantidad: 'fldm87g7J9lHhI8pM', fecha: 'fld9RAJzfNv0du6iW', pagadoArs: 'fld7kmHUsYsQrMPxv', sugeridoArs: 'fldhhYrxkUpjTKEb9', consumidas: 'fldD5WKffD2MD03z8', mesTc: 'fld8zKmDSDftsrf2K',
  origen: 'fldA3mlzf0ZkPy3nM', vivino: 'fldWS6koVIWrXerQv', mail: 'fldjh8EXc4sIYKyd6' };
const TC = 'recTCeste0000000a';
const bot = (id, vino, cant) => ({ id, createdTime: '2026-01-01', fields: { [F.vino]: vino, [F.cava]: [CAVA], [F.bodega]: 'Viña Cobos', [F.anada]: 2023, [F.cepa]: 'Malbec', [F.region]: 'Luján de Cuyo',
  [F.formato]: '750', [F.cantidad]: cant, [F.fecha]: `${MES}-05`, [F.origen]: 'Compra club', [F.pagadoArs]: 90000, [F.sugeridoArs]: 180000, [F.mesTc]: [TC], [F.consumidas]: 0, [F.vivino]: 4.7 } });
const usuario = i => ({ id: `recSocioEscaso0${String(i).padStart(2, '0')}`, createdTime: '2026-01-01', fields: { fldCyrZEH75CRuq6x: `Socio${i} Apellido`, fldp0uizp9t8JvXCS: `socio${i}@example.com` } });
const base = (cant = 2) => ({
  [T.botellas]: [bot('recBotCobos000001', 'Cobos Malbec', cant), bot('recBotVolturno001', 'Volturno Cab. Sauv.', cant ? 1 : 0)],
  [T.cavas]: [{ id: CAVA, createdTime: '2026-01-01', fields: { fldg3OXbdsSUUX7BR: 'Cava #001', fld1U9iCxg0ZpHXCW: 'Grupal', fldB25kKxMcB1SiHH: [GRUPO], fldfcZ0QRQmCQkWYo: 350, fldspJQEGYiEkmr8J: `${MES}-01`, fldHoennfWz2cEd5t: `${MES}-01` } }],
  [T.cambio]: [{ id: TC, createdTime: '2026-01-01', fields: { fldQqnVlVgkMedg35: MES, fldUQpfvTQ5CzYSDC: 1500 } }],
  [T.guarda]: [],
  [T.membresias]: Array.from({ length: 3 }, (_, i) => ({ id: `recMembEscaso00${i}x`, createdTime: '2026-01-01', fields: { fld0RfCA3DA1WMMsH: [usuario(i + 1).id], fldgzZDW42nHsMBpw: [GRUPO] } })),
  [T.usuarios]: Array.from({ length: 3 }, (_, i) => usuario(i + 1)),
});
let DB = base();
let modoResend = 'ok';
const fetchReal = globalThis.fetch;
globalThis.fetch = async (url, init = {}) => {
  const u = new URL(String(url));
  const resp = (j, status = 200) => new Response(JSON.stringify(j), { status, headers: { 'Content-Type': 'application/json' } });
  if (u.hostname === 'api.resend.com') {
    if (u.pathname === '/emails/batch') return modoResend === 'error'
      ? resp({ statusCode: 403, name: 'validation_error', message: 'The edb.com.ar domain is not verified. Please, add and verify your domain.' }, 403)
      : resp({ data: [{ id: '4ef9a417-02e9-4d39-ad75-9611e0fcc33c' }] });
    if (u.pathname.startsWith('/emails/')) return resp({ object: 'email', id: u.pathname.split('/')[2], last_event: 'delivered' });
    if (u.pathname === '/domains') return resp({ data: [{ id: 'dom-1', name: 'edb.com.ar', status: 'verified' }] });
    if (u.pathname === '/domains/dom-1') return resp({ id: 'dom-1', name: 'edb.com.ar', status: 'verified', records: [{ record: 'SPF', name: 'send', status: 'verified' }, { record: 'DKIM', name: 'resend._domainkey', status: 'verified' }] });
    return resp({ message: 'no hay' }, 404);
  }
  if (u.hostname !== 'api.airtable.com') return fetchReal(url, init);
  const tabla = u.pathname.split('/')[3], metodo = init.method ?? 'GET';
  if (metodo === 'GET') {
    const fm = u.searchParams.get('filterByFormula') ?? '';
    const ids = [...fm.matchAll(/RECORD_ID\(\)='(rec\w+)'/g)].map(m => m[1]), m2 = fm.match(/^\{Mes\}='([\d-]+)'$/);
    const sel = (DB[tabla] ?? []).filter(r => (ids.length ? ids.includes(r.id) : m2 ? r.fields.fldQqnVlVgkMedg35 === m2[1] : true));
    return resp({ records: JSON.parse(JSON.stringify(sel)) });
  }
  const body = JSON.parse(init.body), out = [];
  for (const rec of body.records) { const r = DB[tabla].find(x => x.id === rec.id); if (r) { Object.assign(r.fields, rec.fields); out.push(r); } }
  return resp({ records: out });
};
const CA = await cargarTs('api/_lib/compras-admin.ts');
const ES = await cargarTs('api/_lib/escasos.ts');
const ER = await cargarTs('api/_lib/resendEstado.ts');
const ADMIN = { email: 'admin@example.com', nombre: 'Santiago' };
const FICHA = { dolar: { mes: MES, valor: 1500 }, hoy: HOY, mesHoy: MES, usuarios: [], pagos: [],
  cava: { id: CAVA, numero: '#001', nombre: 'Barraquitas', tipo: 'grupal', fundacion: '2021-04-01', plan: 'Gran Reserva', cuotaUsd: 350, socios: [], enGuarda: 3, deuda: { n: 0, ars: 0, meses: 0 }, mesActual: null,
    cuotaSocioUsd: 50, saldoInicial: 0, saldoDesde: MES, cuotasDesde: MES, notas: '', grupoId: GRUPO, mesesArs: [], guarda: [] } };
const SESION = { sesion: true, usuario: { nombre: 'Santiago', email: ADMIN.email, admin: true }, cavas: [{ id: CAVA, nombre: 'Cava #001', tipo: 'Grupal', miembros: 3, propia: true, dueno: '', titulo: 'B', avatar: false, puedeAvatar: false }] };

const srv = spawn(process.execPath, [join(ROOT, 'node_modules', 'vite', 'bin', 'vite.js'), 'preview', '--port', String(PUERTO), '--strictPort'], { cwd: ROOT, stdio: 'ignore' });
let browser;
try {
  for (let i = 0; i < 40; i++) { try { if ((await fetchReal(BASE)).ok) break; } catch {} await new Promise(r => setTimeout(r, 500)); }
  try { browser = await chromium.launch({ headless: true }); } catch (e) { if (existsSync('/opt/pw-browsers/chromium')) browser = await chromium.launch({ headless: true, executablePath: '/opt/pw-browsers/chromium' }); else throw e; }
  // abre la tabla del mes en el panel y toca "Mandarme una prueba"; devuelve la página
  const probar = async () => {
    const ctx = await browser.newContext({ viewport: { width: 1200, height: 900 } });
    await ctx.addInitScript(id => { try { localStorage.setItem('edb_cava', id); } catch {} }, CAVA);
    await ctx.route('**/api/**', async r => {
      const u = new URL(r.request().url()), a = u.searchParams.get('action');
      const cuerpo = r.request().postData() ? JSON.parse(r.request().postData()) : null;
      try {
        if (u.pathname === '/api/auth') return r.fulfill({ json: SESION });
        if (u.pathname === '/api/admin-cavas') {
          if (a === 'detail') return r.fulfill({ json: FICHA });
          if (a === 'list') return r.fulfill({ json: { dolar: FICHA.dolar, mesHoy: MES, cavas: [], usuarios: [], totales: { cavas: 0, grupales: 0, individuales: 0, catalogo: 0, socios: 0, cuotaUsd: 0, deudaArs: 0, deudores: 0 } } });
          if (a === 'comprasMes') return r.fulfill({ json: await CA.comprasMes(u.searchParams.get('cava'), u.searchParams.get('mes') || undefined) });
          if (a === 'escasos') return r.fulfill({ json: await ES.mandarEscasos({ cava: cuerpo.cava, prueba: !!cuerpo.prueba, admin: ADMIN }) });
          if (a === 'escasosEstado') { const id = u.searchParams.get('id'); return r.fulfill({ json: { mail: id ? await ER.estadoMail(id) : null, dominio: await ER.estadoDominio() } }); }
        }
      } catch (e) { return r.fulfill({ status: 500, json: { error: String(e?.message ?? e) } }); }
      return r.fulfill({ status: 404, json: { error: 'no hay' } });
    });
    const p = await ctx.newPage();
    await p.goto(`${BASE}/club/cava#admin/${CAVA}`, { waitUntil: 'domcontentloaded' });
    await p.waitForSelector('[data-adm="compras-mes"] [data-cc="comprado"]', { timeout: 40000 });
    await p.locator('[data-adm="compras-mes"]').click();
    await p.waitForSelector('[data-escaso-prueba]', { timeout: 20000 });
    await p.locator('[data-escaso-prueba]').first().click();
    await p.waitForSelector('[data-escaso-msg]', { timeout: 20000 });
    return { ctx, p, msg: await p.evaluate(() => document.querySelector('[data-escaso-msg]').textContent.trim()) };
  };

  // ── 1 · Resend responde error ──
  modoResend = 'error';
  const e1 = await probar();
  await e1.ctx.close();
  resultados.push(check('1. si Resend responde error, el panel muestra "Resend 403: The edb.com.ar domain is not verified…" y no "aceptada"',
    /^Resend 403: The edb\.com\.ar domain is not verified/.test(e1.msg) && !/aceptada|mandada/i.test(e1.msg), e1.msg));

  // ── 2 · no hay vinos de 4,7 para mandar (las líneas quedaron sin botellas) ──
  modoResend = 'ok';
  DB = base(0);
  const e2 = await probar();
  await e2.ctx.close();
  resultados.push(check('2. sin vinos de 4,7 para mandar, el panel dice "No hay vinos de 4,7 para mandar en esta cava."', e2.msg === 'No hay vinos de 4,7 para mandar en esta cava.', e2.msg));

  // ── 3 · aceptada con id → a los 10 s, "entregado" y el dominio ──
  DB = base();
  const e3 = await probar();
  const antes = await e3.p.evaluate(() => document.querySelector('[data-escaso-estado]')?.textContent ?? '');
  await e3.p.waitForFunction(() => /entregado/.test(document.querySelector('[data-escaso-estado]')?.textContent ?? ''), null, { timeout: 15000 }).catch(() => {});
  const despues = await e3.p.evaluate(() => ({ estado: document.querySelector('[data-escaso-estado]')?.textContent ?? '', dominio: document.querySelector('[data-escaso-dominio]')?.textContent ?? '' }));
  await e3.ctx.close();
  resultados.push(check('3. prueba aceptada para admin@example.com → a los 10 s "Estado del mail: entregado" y "Dominio edb.com.ar: verificado"',
    e3.msg === 'Prueba aceptada por el servidor de mails para admin@example.com.' && /consultando/.test(antes) && /Estado del mail: entregado/.test(despues.estado) && despues.dominio === 'Dominio edb.com.ar: verificado',
    JSON.stringify({ msg: e3.msg, antes, despues })));
} finally { await browser?.close().catch(() => {}); srv.kill(); }
const ok = resultados.filter(Boolean).length;
console.log(`\n${ok}/3`);
process.exit(ok === 3 ? 0 : 1);
