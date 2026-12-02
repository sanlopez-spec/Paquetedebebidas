#!/usr/bin/env node
// Humo de "Compras 16: los mails abren siempre la cava del mail". Local en Chromium, SIN Airtable ni Resend reales (ningún mail sale):
// Airtable es una base en memoria, Resend se intercepta y la app habla con respuestas simuladas.
//   NODE_OPTIONS=--max-old-space-size=8192 npx vite build && node scripts/check-mails-link.mjs
//   1. los dos mails (escaso y vertical) llevan ?cava=005 y su # en el botón y en el texto plano
//   2. con sesión y la #001 elegida, ?cava=005#colecciones abre las Colecciones de la #005, la deja elegida y saca el parámetro; con una cava
//      ajena abre como siempre; el Admin entra a una cava que no es suya
//   3. sin sesión se abre la entrada y, al entrar, quedan las Colecciones de la #005
import { chromium } from 'playwright';
import { spawn } from 'child_process';
import { readFileSync, writeFileSync, existsSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath, pathToFileURL } from 'url';
import { tmpdir } from 'os';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const PUERTO = 4284, BASE = `http://localhost:${PUERTO}`;
Object.assign(process.env, { AIRTABLE_TOKEN: 'pat-de-prueba', AIRTABLE_WRITE_TOKEN: 'pat-de-prueba', RESEND_API_KEY: 're_de_prueba', SESSION_SECRET: 'clave-de-prueba-'.padEnd(40, 'x'), APP_URL: 'https://edb.com.ar' });
const check = (n, ok, d = '') => { console.log(`  ${ok ? 'OK   ' : 'FALLA'}  ${n}${ok || !d ? '' : '  →  ' + d}`); return ok; };
const resultados = [];
async function cargarTs(ruta) {
  const { build } = await import('esbuild');
  const r = await build({ entryPoints: [join(ROOT, ruta)], bundle: true, platform: 'node', format: 'esm', write: false });
  const tmp = join(tmpdir(), `link-${Date.now()}-${Math.random().toString(36).slice(2)}.mjs`);
  writeFileSync(tmp, r.outputFiles[0].text, 'utf8');
  return import(pathToFileURL(tmp).href);
}

// ── 1 · los mails, por el mismo camino del envío ──
const MES = new Date().toISOString().slice(0, 7);
const CAVA5 = 'recCavaLink000005', SOCIO = 'recSocioLink00001';
const F = { vino: 'fldUZflAbSpmIdK20', cava: 'fldekIJ54IKI1gd2R', anada: 'fldKC7gp51yfg7wtF', cantidad: 'fldm87g7J9lHhI8pM', enGuarda: 'fldMTLDQLjYDZQRa2', fecha: 'fld9RAJzfNv0du6iW', origen: 'fldA3mlzf0ZkPy3nM', vivino: 'fldWS6koVIWrXerQv' };
const bot = (id, anada, vivino) => ({ id, fields: { [F.vino]: 'Vino de Prueba', [F.cava]: [CAVA5], [F.anada]: anada, [F.cantidad]: 1, [F.enGuarda]: 1, [F.fecha]: `${MES}-01`, [F.origen]: 'Compra club', ...(vivino ? { [F.vivino]: vivino } : {}) } });
const DB = {
  tblZIXNa2Ck3DNCwS: [bot('recBotLink0000001', 2021), bot('recBotLink0000002', 2022), bot('recBotLink0000003', 2023, 4.7)],
  tblMlk7zZG5WreEL5: [{ id: CAVA5, fields: { fldg3OXbdsSUUX7BR: 'Cava #005', fld21IIvt8fvxpIe4: [SOCIO] } }],
  tblrs54qDQH1JAHRW: [{ id: SOCIO, fields: { fldCyrZEH75CRuq6x: 'Socio Apellido', fldp0uizp9t8JvXCS: 'socio@example.com' } }],
};
const mails = [], fetchReal = globalThis.fetch;
globalThis.fetch = async (url, init = {}) => {
  const u = new URL(String(url));
  const resp = j => new Response(JSON.stringify(j), { status: 200, headers: { 'Content-Type': 'application/json' } });
  if (u.hostname === 'api.resend.com') { mails.push(...JSON.parse(init.body)); return resp({ data: [] }); }
  if (u.hostname !== 'api.airtable.com') return fetchReal(url, init);
  if ((init.method ?? 'GET') !== 'GET') return resp({ records: [] });
  return resp({ records: JSON.parse(JSON.stringify(DB[u.pathname.split('/')[3]] ?? [])) });
};
const ES = await cargarTs('api/_lib/escasos.ts');
const VE = await cargarTs('api/_lib/verticales.ts');
await ES.mandarEscasos({}); await VE.mandarVerticales({});
const conLink = (m, seccion) => !!m && m.html.includes(`href="https://edb.com.ar/club/cava?cava=005#${seccion}"`) && m.text.includes(`https://edb.com.ar/club/cava?cava=005#${seccion}`) && !/club\/cava#/.test(m.html + m.text);
resultados.push(check('1. escaso y vertical: el botón y el texto plano van a /club/cava?cava=005 con #compras y #colecciones',
  mails.length === 2 && conLink(mails[0], 'compras') && conLink(mails[1], 'colecciones'), JSON.stringify(mails.map(m => m.text.split('\n').pop()))));
globalThis.fetch = fetchReal;

// ── la app ──
const ID = { '001': 'recCavaLink000001', '002': 'recCavaLink000002', '005': CAVA5 };
const cava = (num, extra = {}) => ({ id: ID[num], nombre: `Cava #${num}`, tipo: num === '001' ? 'Grupal' : 'Individual', miembros: num === '001' ? 7 : 1, propia: true, dueno: num === '001' ? '' : 'Socio', titulo: num === '001' ? 'Grupo de prueba' : 'Cava personal', avatar: false, puedeAvatar: false, ...extra });
const PUB = JSON.parse(readFileSync(join(ROOT, 'src/club/data/cava-001.json'), 'utf8'));
const datosDe = num => ({ ...PUB, compras: [], colecciones: { horizontales: [], verticales: [{ vino: `Vertical de la ${num}`, bodega: 'Bodega', cepa: 'Malbec', color: '#6B1E2E', diff: 2, anios: [2021, 2022, 2023].map(an => ({ an, n: 1, vino: `Vertical de la ${num}` })) }] } });

const srv = spawn(process.execPath, [join(ROOT, 'node_modules', 'vite', 'bin', 'vite.js'), 'preview', '--port', String(PUERTO), '--strictPort'], { cwd: ROOT, stdio: 'ignore' });
let browser;
try {
  for (let i = 0; i < 40; i++) { try { if ((await fetch(BASE)).ok) break; } catch {} await new Promise(r => setTimeout(r, 500)); }
  try { browser = await chromium.launch({ headless: true }); } catch (e) { if (existsSync('/opt/pw-browsers/chromium')) browser = await chromium.launch({ headless: true, executablePath: '/opt/pw-browsers/chromium' }); else throw e; }
  const abrir = async (camino, { sesion = true, admin = false } = {}) => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
    await ctx.addInitScript(id => { try { if (!localStorage.getItem('edb_cava')) localStorage.setItem('edb_cava', id); } catch {} }, ID['001']);
    let dentro = sesion;
    const quien = () => ({ usuario: { nombre: 'Socio', email: 'socio@example.com', admin }, cavas: [cava('001'), cava('005')] });
    const errores = [];
    await ctx.route('**/api/**', async r => {
      const u = new URL(r.request().url()), accion = u.searchParams.get('accion');
      if (u.pathname === '/api/auth') {
        if (accion === 'sesion') return r.fulfill({ json: dentro ? { sesion: true, ...quien() } : { sesion: false } });
        if (accion === 'pedir') return r.fulfill({ json: { ok: true } });
        if (accion === 'entrar') { dentro = true; return r.fulfill({ json: { ok: true, ...quien() } }); }
      }
      if (u.pathname === '/api/cava') { const id = u.searchParams.get('cava'); return r.fulfill({ json: datosDe(Object.keys(ID).find(n => ID[n] === id) ?? '001') }); }
      if (u.pathname === '/api/admin-cavas' && !u.searchParams.get('action')) return r.fulfill({ json: { cavas: [cava('002', { propia: false, dueno: 'Otro' })] } });
      return r.fulfill({ status: 404, json: { error: 'no hay' } });
    });
    const p = await ctx.newPage();
    p.on('pageerror', e => errores.push(String(e)));
    await p.goto(BASE + camino, { waitUntil: 'domcontentloaded' });
    return { ctx, p, errores };
  };
  const nombre = '[data-bloque="verticales"] .col-nom b';
  const ver = async (p, num) => {
    await p.waitForFunction(([s, t]) => document.querySelector(s)?.textContent === t, [nombre, `Vertical de la ${num}`], { timeout: 20000 }).catch(() => {});
    await p.waitForTimeout(600);
    return p.evaluate(s => ({ vertical: document.querySelector(s)?.textContent ?? null, url: location.pathname + location.search + location.hash,
      elegida: localStorage.getItem('edb_cava'), selector: document.querySelector('[data-sel="cabecera"]')?.textContent ?? null, hoja: !!document.querySelector('.ses-sheet [data-paso]') }), nombre);
  };
  const listo = v => v.url === '/club/cava#colecciones' && !v.hoja;

  // ── 2 · con sesión ──
  const a = await abrir('/club/cava?cava=005#colecciones');
  const propia = await ver(a.p, '005');
  await a.p.reload({ waitUntil: 'domcontentloaded' });
  const alRefrescar = await ver(a.p, '005');
  await a.ctx.close();
  const b = await abrir('/club/cava?cava=002#colecciones');
  const ajena = await ver(b.p, '001');
  const sinError = !b.errores.length;
  await b.ctx.close();
  const c = await abrir('/club/cava?cava=002#colecciones', { admin: true });
  const delAdmin = await ver(c.p, '002');
  await c.ctx.close();
  resultados.push(check('2. #001 elegida + ?cava=005#colecciones → Colecciones de la #005, selector y elegida en la #005, sin ?cava= (y al refrescar igual); cava ajena → la de siempre, sin error; el Admin entra a una que no es suya',
    listo(propia) && propia.vertical === 'Vertical de la 005' && propia.elegida === ID['005'] && /^Cava personal/.test(propia.selector ?? '') && listo(alRefrescar) && alRefrescar.vertical === 'Vertical de la 005'
      && listo(ajena) && ajena.vertical === 'Vertical de la 001' && ajena.elegida === ID['001'] && sinError
      && listo(delAdmin) && delAdmin.vertical === 'Vertical de la 002' && delAdmin.elegida === ID['001'],
    JSON.stringify({ propia, alRefrescar, ajena, sinError, delAdmin })));

  // ── 3 · sin sesión ──
  const s = await abrir('/club/cava?cava=005#colecciones', { sesion: false });
  await s.p.waitForSelector('.ses-sheet [data-paso="mail"]', { timeout: 20000 }).catch(() => {});
  const antes = await s.p.evaluate(() => ({ hoja: !!document.querySelector('.ses-sheet [data-paso="mail"]'), url: location.search + location.hash }));
  await s.p.fill('#ses-mail', 'socio@example.com');
  await s.p.click('.ses-sheet .ses-principal');
  await s.p.fill('#ses-cod', '123456');
  await s.p.click('.ses-sheet .ses-principal');
  const despues = await ver(s.p, '005');
  await s.ctx.close();
  resultados.push(check('3. sin sesión: se abre la entrada (el link queda en la URL) y al entrar quedan las Colecciones de la #005, elegida y sin ?cava=',
    antes.hoja && antes.url === '?cava=005#colecciones' && listo(despues) && despues.vertical === 'Vertical de la 005' && despues.elegida === ID['005'] && /^Cava personal/.test(despues.selector ?? ''),
    JSON.stringify({ antes, despues })));
} finally { await browser?.close().catch(() => {}); srv.kill(); }
const ok = resultados.filter(Boolean).length;
console.log(`\n${ok}/3`);
process.exit(ok === 3 ? 0 : 1);
