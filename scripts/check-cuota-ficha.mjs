#!/usr/bin/env node
// Humo de "Bugs 8": la ficha del grupo muestra la cuota real de cada socio en el mes en curso (config.cuotaSocio de /api/cava), con el mismo
// número que Cuotas de Compras. Local, SIN Airtable real: api/cava y api/montos corren de verdad sobre una base en memoria; reloj fijo al 14/12/2026.
// Sólo números de cava (nunca nombres de socios).
//   NODE_OPTIONS=--max-old-space-size=8192 npx vite build && node scripts/check-cuota-ficha.mjs
//   1. Las seis filas del mock (grupal de 7 socios, Cuota mensual USD 350).
//   2. /api/cava del #001 sin sesión, con los datos del 14/12: cuotaSocio = { mes: '2026-12', monto: 81500, enUsd: false }.
//   3. Para un socio del #001, config.cuotaSocio.monto de /api/cava = cuotas.cuotaPesos de /api/montos.
//   4. Una cava individual (con sesión) no trae cuotaSocio.
//   5. Chromium, Inicio del #001 sin sesión: [data-ficha="cuota"] dice "$81.500 /mes c/u".
import { chromium } from 'playwright';
import { spawn } from 'child_process';
import { writeFileSync, existsSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath, pathToFileURL } from 'url';
import { tmpdir } from 'os';

const ar = s => Date.parse(s + '-03:00');
const AHORA = ar('2026-12-14T10:00:00');
const DateReal = Date;
class DateFijo extends DateReal { constructor(...a) { if (a.length) super(...a); else super(AHORA); } static now() { return AHORA; } }
globalThis.Date = DateFijo;

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const PUERTO = 4283, BASE = `http://localhost:${PUERTO}`;
Object.assign(process.env, { AIRTABLE_TOKEN: 'pat-de-prueba', AIRTABLE_WRITE_TOKEN: 'pat-de-prueba', SESSION_SECRET: 'clave-de-prueba-local-'.padEnd(40, 'x') });
const check = (n, ok, d = '') => { console.log(`  ${ok ? 'OK   ' : 'FALLA'}  ${n}${ok || !d ? '' : '  →  ' + d}`); return ok; };
const resultados = [];
let nCarga = 0;
async function cargarTs(ruta) {
  const { build } = await import('esbuild');
  const r = await build({ entryPoints: [join(ROOT, ruta)], bundle: true, platform: 'node', format: 'esm', write: false });
  const tmp = join(tmpdir(), `cf-${DateReal.now()}-${++nCarga}.mjs`);
  writeFileSync(tmp, r.outputFiles[0].text, 'utf8');
  return import(pathToFileURL(tmp).href);
}

// ── la base en memoria ──
const T = { cavas: 'tblMlk7zZG5WreEL5', usuarios: 'tblrs54qDQH1JAHRW', membresias: 'tblETY9OBswoLrsxM', grupos: 'tblfSnuEMHR1Arqbj',
  tc: 'tbl22foumsLmMopOs', guarda: 'tblMLbnBu01srMvaX', cambios: 'tblF8qL6Ba9cwYlTU' };
const CV = { nombre: 'fldg3OXbdsSUUX7BR', tipo: 'fld1U9iCxg0ZpHXCW', grupo: 'fldB25kKxMcB1SiHH', usuario: 'fld21IIvt8fvxpIe4', cuota: 'fldfcZ0QRQmCQkWYo',
  saldoDesde: 'fldspJQEGYiEkmr8J', cuotasDesde: 'fldHoennfWz2cEd5t', saldoInicial: 'fldMPx4VJUx6kHPPr' };
const GP = { mes: 'fldpQXcs0f3qEM05k', cava: 'fldPFVgRQ82uVEbhP', guarda: 'fldrAnishW5P7Px0G', cuota: 'fldQozvm5jesvnPvC' };
const CC = { estado: 'fldj8BDzETWmVuFvH', cava: 'fldMVeT5jKpQQupSE', usd: 'fldjJry3JPrhKMDiF', desde: 'fldwGX2ZfRH6ED2br' };
const C001 = 'rec7kgfT9LXzYPy6a';   // la cava pública de /api/cava
const C002 = 'recCavaPrueba0002', G1 = 'recGrupoPrueba001';
const SOCIO = 'recUsrPrueba00002', DUENO = 'recUsrPrueba00003';
const usuario = (id, n) => ({ id, createdTime: '2026-01-01', fields: { fldCyrZEH75CRuq6x: `Socio ${n}`, fldp0uizp9t8JvXCS: `s${n}@example.com` } });
const DB = {};
function base({ cuotaUsd = 350, guardaCuota = null, dolares = { '2026-12': 1630 }, cambios = [] } = {}) {
  for (const k of Object.keys(DB)) delete DB[k];
  Object.assign(DB, {
    [T.usuarios]: [usuario(SOCIO, '002'), usuario(DUENO, '003')],
    [T.cavas]: [
      { id: C001, createdTime: '2026-01-01', fields: { [CV.nombre]: 'Cava #001', [CV.tipo]: 'Grupal', [CV.grupo]: [G1], [CV.cuota]: cuotaUsd ?? undefined, [CV.saldoDesde]: '2026-10-01', [CV.cuotasDesde]: '2026-10-01', [CV.saldoInicial]: 0 } },
      { id: C002, createdTime: '2026-01-01', fields: { [CV.nombre]: 'Cava #002', [CV.tipo]: 'Individual', [CV.usuario]: [DUENO], [CV.cuota]: 50, [CV.cuotasDesde]: '2026-10-01', [CV.saldoDesde]: '2026-10-01', [CV.saldoInicial]: 0 } }],
    [T.grupos]: [{ id: G1, createdTime: '2026-01-01', fields: { fldjqRJpQIlTf59lm: 'Club EDB #001', fldAZwiCdDJ9GJ6jF: 'Grupo #001', fldQwFVmww5t8pPox: 7 } }],
    [T.membresias]: [{ id: 'recMembPrueba0001', createdTime: '2026-01-01', fields: { fld0RfCA3DA1WMMsH: [SOCIO], fldgzZDW42nHsMBpw: [G1], fldm9E5sqb2n7ncqY: 'Miembro', flda7ZqecAcLHLyQz: '2026-10-01' } }],
    [T.tc]: Object.entries(dolares).map(([m, v], i) => ({ id: `recCambio0000${i}0`, createdTime: `2026-01-0${i + 1}`, fields: { fldQqnVlVgkMedg35: m, fldUQpfvTQ5CzYSDC: v } })),
    [T.guarda]: guardaCuota == null ? [] : [{ id: 'recGuarda000000001', createdTime: '2026-01-01', fields: { [GP.mes]: '2026-12', [GP.cava]: [C001], [GP.guarda]: 0, [GP.cuota]: guardaCuota } }],
    [T.cambios]: cambios.map((c, i) => ({ id: `recCambioC0000000${i}`, createdTime: '2026-01-01', fields: { [CC.cava]: [C001], [CC.usd]: c.usd, [CC.desde]: c.desde, [CC.estado]: 'Visto' } })),
  });
}
const fetchReal = globalThis.fetch;
globalThis.fetch = async (url, init = {}) => {
  const u = new URL(String(url));
  if (u.hostname === 'localhost') return fetchReal(url, init);
  const resp = (j, status = 200) => new Response(JSON.stringify(j), { status, headers: { 'Content-Type': 'application/json' } });
  if (u.hostname !== 'api.airtable.com') return resp({ error: 'sin red en la prueba' }, 503);
  const tabla = u.pathname.split('/')[3];
  const fm = u.searchParams.get('filterByFormula') ?? '';
  const ids = [...fm.matchAll(/RECORD_ID\(\)='(rec\w+)'/g)].map(m => m[1]);
  return resp({ records: JSON.parse(JSON.stringify((DB[tabla] ?? []).filter(r => !ids.length || ids.includes(r.id)))) });
};
const S = await cargarTs('api/_lib/sesion.ts');
const cookieDe = id => id ? `${S.COOKIE_SESION}=${encodeURIComponent(S.firmar({ u: id, x: Date.now() + 3600_000 }, 'sesion'))}` : '';
const H = { '/api/cava': (await cargarTs('api/cava.ts')).default, '/api/montos': (await cargarTs('api/montos.ts')).default };
async function llamar(ruta, quien, query = {}) {
  let estado = 200, cuerpo = null;
  await H[ruta]({ method: 'GET', query, headers: { cookie: cookieDe(quien) } }, { setHeader() {}, status(e) { estado = e; return this; }, json(b) { cuerpo = b; return this; }, end() { return this; } });
  return { estado, cuerpo };
}

// ── 1 · las seis filas del mock (lectura real sobre la base en memoria; módulo nuevo cada vez por el caché del dólar) ──
const filas = [
  ['fila 2026-12 $77.400, dólar $1.570 → $77.400', { guardaCuota: 77400, dolares: { '2026-12': 1570 } }, { monto: 77400, enUsd: false }],
  ['sin fila, dólar $1.650 → $82.500', { dolares: { '2026-12': 1650 } }, { monto: 82500, enUsd: false }],
  ['cambio a USD 420 desde 2027-01, sin fila, dólar $1.630 → $81.500', { cambios: [{ usd: 420, desde: '2027-01' }] }, { monto: 81500, enUsd: false }],
  ['cambio a USD 420 desde 2026-12, sin fila, dólar $1.630 → $97.800', { cambios: [{ usd: 420, desde: '2026-12' }] }, { monto: 97800, enUsd: false }],
  ['sin fila y sin ningún dólar → USD 50', { dolares: {} }, { monto: 50, enUsd: true }],
  ['Cuota mensual vacía y sin cambios → sin monto', { cuotaUsd: null }, null],
];
const r1 = [];
for (const [nombre, op, esperado] of filas) {
  base(op);
  const { leerCuotaSocio } = await cargarTs('api/_lib/cuota-socio.ts');
  const x = await leerCuotaSocio(C001);
  r1.push(check(`1. ${nombre}`, esperado ? x?.monto === esperado.monto && x.enUsd === esperado.enUsd && x.mes === '2026-12' : x === null, JSON.stringify(x)));
}
resultados.push(r1.every(Boolean));

// ── 2 · /api/cava del #001, sin sesión, con los datos del 14/12 ──
base({ guardaCuota: 81500 });
const H2 = { '/api/cava': (await cargarTs('api/cava.ts')).default, '/api/montos': (await cargarTs('api/montos.ts')).default };
Object.assign(H, H2);
const a = await llamar('/api/cava', null);
resultados.push(check('2. /api/cava #001 sin sesión: cuotaSocio = $81.500 de 2026-12',
  JSON.stringify(a.cuerpo?.config?.cuotaSocio) === JSON.stringify({ mes: '2026-12', monto: 81500, enUsd: false }) && JSON.stringify(a.cuerpo?.perfiles?.grupal?.cuotaSocio) === JSON.stringify(a.cuerpo?.config?.cuotaSocio),
  `${a.estado} ${JSON.stringify(a.cuerpo?.config ?? a.cuerpo)}`));

// ── 3 · la ficha y Cuotas dicen lo mismo ──
const b = await llamar('/api/cava', SOCIO, { cava: C001 });
const m = await llamar('/api/montos', SOCIO, { cava: C001 });
resultados.push(check('3. config.cuotaSocio.monto de /api/cava = cuotas.cuotaPesos de /api/montos',
  b.cuerpo?.config?.cuotaSocio?.monto === 81500 && b.cuerpo.config.cuotaSocio.monto === m.cuerpo?.compras?.cuotas?.cuotaPesos,
  `cava ${b.cuerpo?.config?.cuotaSocio?.monto} · montos ${m.cuerpo?.compras?.cuotas?.cuotaPesos} (${m.estado})`));

// ── 4 · una individual no trae cuotaSocio ──
const c = await llamar('/api/cava', DUENO, { cava: C002 });
resultados.push(check('4. cava individual con sesión: sin cuotaSocio',
  c.estado === 200 && !!c.cuerpo?.config && !('cuotaSocio' in c.cuerpo.config) && !('cuotaSocio' in (c.cuerpo.perfiles?.grupal ?? {})), `${c.estado} ${JSON.stringify(c.cuerpo?.config)}`));

// ── 5 · Chromium: el Inicio del #001 sin sesión ──
const srv = spawn(process.execPath, [join(ROOT, 'node_modules', 'vite', 'bin', 'vite.js'), 'preview', '--port', String(PUERTO), '--strictPort'], { cwd: ROOT, stdio: 'ignore' });
let browser;
try {
  for (let i = 0; i < 40; i++) { try { if ((await fetchReal(BASE)).ok) break; } catch {} await new Promise(r => setTimeout(r, 500)); }
  try { browser = await chromium.launch({ headless: true }); } catch (e) { if (existsSync('/opt/pw-browsers/chromium')) browser = await chromium.launch({ headless: true, executablePath: '/opt/pw-browsers/chromium' }); else throw e; }
  const ctx = await browser.newContext({ viewport: { width: 390, height: 900 }, timezoneId: 'America/Argentina/Buenos_Aires', reducedMotion: 'reduce' });
  await ctx.clock.setFixedTime(new DateReal(AHORA));
  await ctx.route('**/api/**', async r => {
    const u = new URL(r.request().url());
    if (u.pathname === '/api/auth') return r.fulfill({ json: { sesion: false } });
    if (H[u.pathname]) { const x = await llamar(u.pathname, null, Object.fromEntries(u.searchParams)); return r.fulfill({ status: x.estado, json: x.cuerpo }); }
    return r.fulfill({ status: 404, json: { error: 'no hay' } });
  });
  const p = await ctx.newPage();
  await p.goto(`${BASE}/club/cava`, { waitUntil: 'domcontentloaded' });
  await p.waitForSelector('[data-ficha="cuota"]', { timeout: 40000 }).catch(() => {});
  const t = await p.evaluate(() => document.querySelector('[data-ficha="cuota"]')?.textContent?.replace(/\s+/g, ' ').trim() ?? null);
  resultados.push(check('5. Inicio del #001 sin sesión: la ficha dice "$81.500 /mes c/u"', t === '$81.500 /mes c/u', String(t)));
  await ctx.close();
} finally { await browser?.close(); srv.kill(); }

const ok = resultados.every(Boolean);
console.log(ok ? '\nTodo OK' : '\nHAY FALLAS');
process.exit(ok ? 0 : 1);
