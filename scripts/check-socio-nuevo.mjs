#!/usr/bin/env node
// Humo de "Socio nuevo 1: primer mes, cavas vacías y solo catálogo". Local en Chromium, SIN Airtable real: api/cava, api/montos y
// api/juntadas corren de verdad sobre una base en memoria; sólo /api/auth está simulado.
//   NODE_OPTIONS=--max-old-space-size=8192 npx vite build && node scripts/check-socio-nuevo.mjs
//   1. individual con cuota, vacía y sin compras: Inicio con "Estamos eligiendo tus vinos de diciembre." y "+ Cargar botella" (sin "+ Cargar
//      consumo o botella" ni "Todavía no hay botellas"); Mi cava con "+ Cargar botella" y "Acá se arma tu cava"; Consumos sin "+ Abrir botella"
//   2. la misma con 44 botellas de aporte: "Ya hay 44 botellas en tu cava", sin la caja de Compras ni "¿Cuánto vale tu cava hoy?"; Valor con
//      "Tu cava empieza a sumar…" y el renglón de las 44 botellas de afuera, sin "$0"
//   3. con 4 botellas compradas en el mes en curso: "Llegaron tus primeros vinos." y la × lo cierra; Compras sin "Regalos y aportes"
//   4. solo catálogo vacía: "Cargá los vinos que tenés en casa."; Compras y Valor con "Quiero empezar"; el Inicio sin "Estamos eligiendo" ni la línea del dólar
//   5. grupal con compras de otros meses: el mes en curso sin compras dice "Estamos eligiendo…" sin "Pasa a"; con una compra, la cuenta completa;
//      a 320, 390 y 1280 px nada se parte, se corta ni se superpone
import { chromium } from 'playwright';
import { spawn } from 'child_process';
import { writeFileSync, existsSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath, pathToFileURL } from 'url';
import { tmpdir } from 'os';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const PUERTO = 4274, BASE = `http://localhost:${PUERTO}`;
Object.assign(process.env, { AIRTABLE_TOKEN: 'pat-de-prueba', AIRTABLE_WRITE_TOKEN: 'pat-de-prueba', SESSION_SECRET: 'clave-de-prueba-local-'.padEnd(40, 'x') });
const check = (n, ok, d = '') => { console.log(`  ${ok ? 'OK   ' : 'FALLA'}  ${n}${ok || !d ? '' : '  →  ' + d}`); return ok; };
const resultados = [];
async function cargarTs(ruta) {
  const { build } = await import('esbuild');
  const r = await build({ entryPoints: [join(ROOT, ruta)], bundle: true, platform: 'node', format: 'esm', write: false });
  const tmp = join(tmpdir(), `sn-${Date.now()}-${Math.random().toString(36).slice(2)}.mjs`);
  writeFileSync(tmp, r.outputFiles[0].text, 'utf8');
  return import(pathToFileURL(tmp).href);
}
const hoyAR = () => { const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Argentina/Buenos_Aires', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date()).map(x => [x.type, x.value])); return `${p.year}-${p.month}-${p.day}`; };
const HOY = hoyAR(), MES = HOY.slice(0, 7);
const mesDe = d => { const [y, m] = MES.split('-').map(Number); const i = y * 12 + (m - 1) + d; return `${Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}`; };
const NOMBRES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const nombreMes = ym => NOMBRES[Number(ym.slice(5, 7)) - 1];
const SIG = mesDe(1);

// ── la base en memoria ──
const T = { botellas: 'tblZIXNa2Ck3DNCwS', cavas: 'tblMlk7zZG5WreEL5', usuarios: 'tblrs54qDQH1JAHRW', membresias: 'tblETY9OBswoLrsxM', grupos: 'tblfSnuEMHR1Arqbj', cambio: 'tbl22foumsLmMopOs' };
const F = { vino: 'fldUZflAbSpmIdK20', cava: 'fldekIJ54IKI1gd2R', bodega: 'fldsFEvABrBwU5fBn', anada: 'fldKC7gp51yfg7wtF', cepa: 'fldL0kHShpmW0EHc1', region: 'fldB48PO4izRD88LR',
  provincia: 'fld4xdlvVVkMasePd', tipo: 'fldwvWtMUaBgKcsQP', formato: 'fld1BEs0Q3KVb3Na6', cantidad: 'fldm87g7J9lHhI8pM', enGuarda: 'fldMTLDQLjYDZQRa2',
  vivino: 'fldWS6koVIWrXerQv', origen: 'fldA3mlzf0ZkPy3nM', fecha: 'fld9RAJzfNv0du6iW', pagadoUsd: 'fldv4njMaHOaG2yOY', sugeridoUsd: 'fldDzDpsRhlBVetGQ', pagadoArs: 'fld7kmHUsYsQrMPxv', eq: 'fldesdFFsrv9PXKIM' };
const CV = { nombre: 'fldg3OXbdsSUUX7BR', tipo: 'fld1U9iCxg0ZpHXCW', grupo: 'fldB25kKxMcB1SiHH', usuario: 'fld21IIvt8fvxpIe4', cuota: 'fldfcZ0QRQmCQkWYo', saldoDesde: 'fldspJQEGYiEkmr8J', cuotasDesde: 'fldHoennfWz2cEd5t', saldoInicial: 'fldMPx4VJUx6kHPPr' };
const U = { nuevo: 'recUsrNuevo000005', cat: 'recUsrCatal000003', socio: 'recUsrSocio000009' };
const C = { nueva: 'recCavaNueva00005', catalogo: 'recCavaCatal00003', grupal: 'recCavaGrupal0009' }, G = 'recGrupoPrueba009';
let n = 0;
const bot = (cava, vino, cant, origen, fecha, extra = {}) => ({ id: `recBot${String(++n).padStart(11, '0')}`, createdTime: '2026-01-01T00:00:00.000Z', fields: {
  [F.vino]: vino, [F.cava]: [cava], [F.bodega]: 'Bodega Prueba', [F.anada]: 2020, [F.cepa]: 'Malbec', [F.region]: 'Valle de Uco', [F.provincia]: 'Mendoza', [F.tipo]: 'Tinto',
  [F.formato]: '750', [F.cantidad]: cant, [F.enGuarda]: cant, [F.eq]: cant, [F.origen]: origen, [F.fecha]: fecha, ...extra } });
const compra = (cava, vino, cant, mes) => bot(cava, vino, cant, 'Compra club', `${mes}-05`, { [F.pagadoUsd]: 20, [F.sugeridoUsd]: 30, [F.pagadoArs]: 30000 });
const DB = {
  [T.usuarios]: [
    { id: U.nuevo, createdTime: '2026-01-01', fields: { fldCyrZEH75CRuq6x: 'Socio Nuevo', fldp0uizp9t8JvXCS: 'nuevo@example.com' } },
    { id: U.cat, createdTime: '2026-01-01', fields: { fldCyrZEH75CRuq6x: 'Solo Catálogo', fldp0uizp9t8JvXCS: 'catalogo@example.com' } },
    { id: U.socio, createdTime: '2026-01-01', fields: { fldCyrZEH75CRuq6x: 'Socio Grupal', fldp0uizp9t8JvXCS: 'grupal@example.com' } },
  ],
  [T.cavas]: [
    { id: C.nueva, createdTime: '2026-01-01', fields: { [CV.nombre]: 'Cava #005', [CV.tipo]: 'Individual', [CV.usuario]: [U.nuevo], [CV.cuota]: 50, [CV.saldoDesde]: `${SIG}-01`, [CV.cuotasDesde]: `${SIG}-01`, [CV.saldoInicial]: 0 } },
    { id: C.catalogo, createdTime: '2026-01-01', fields: { [CV.nombre]: 'Cava #003', [CV.tipo]: 'Individual', [CV.usuario]: [U.cat] } },
    { id: C.grupal, createdTime: '2026-01-01', fields: { [CV.nombre]: 'Cava #009', [CV.tipo]: 'Grupal', [CV.grupo]: [G], [CV.cuota]: 100, [CV.saldoDesde]: `${mesDe(-2)}-01`, [CV.cuotasDesde]: `${mesDe(-2)}-01`, [CV.saldoInicial]: 0 } },
  ],
  [T.grupos]: [{ id: G, createdTime: '2026-01-01', fields: { fldjqRJpQIlTf59lm: 'Club EDB #009', fldQwFVmww5t8pPox: 9 } }],
  [T.membresias]: [{ id: 'recMembPrueba0009', createdTime: '2026-01-01', fields: { fld0RfCA3DA1WMMsH: [U.socio], fldgzZDW42nHsMBpw: [G], fldm9E5sqb2n7ncqY: 'Miembro' } }],
  [T.botellas]: [compra(C.grupal, 'Catena Alta Malbec', 6, mesDe(-2)), compra(C.grupal, 'Zuccardi Q Malbec', 6, mesDe(-1))],
  [T.cambio]: [mesDe(-2), mesDe(-1), MES].map((m, i) => ({ id: `recCambio00000${i}0`, createdTime: '2026-01-01', fields: { fldQqnVlVgkMedg35: m, fldUQpfvTQ5CzYSDC: 1570 } })),
};
const fetchReal = globalThis.fetch;
globalThis.fetch = async (url, init = {}) => {
  const u = new URL(String(url));
  if (u.hostname === 'localhost') return fetchReal(url, init);
  const resp = (j, status = 200) => new Response(JSON.stringify(j), { status, headers: { 'Content-Type': 'application/json' } });
  if (u.hostname !== 'api.airtable.com') return resp({ error: 'sin red en la prueba' }, 503);   // dolarapi y demás: no salen
  if (u.pathname.includes('/meta/')) return resp({ tables: [] });
  const tabla = u.pathname.split('/')[3], metodo = init.method ?? 'GET';
  DB[tabla] ??= [];
  if (metodo === 'GET') {
    const fm = u.searchParams.get('filterByFormula') ?? '';
    const ids = [...fm.matchAll(/RECORD_ID\(\)='(rec\w+)'/g)].map(m => m[1]);
    return resp({ records: JSON.parse(JSON.stringify(DB[tabla].filter(r => (ids.length ? ids.includes(r.id) : true)))) });
  }
  return resp({ error: 'la prueba no escribe' }, 500);
};
const S = await cargarTs('api/_lib/sesion.ts');
const H = { '/api/cava': (await cargarTs('api/cava.ts')).default, '/api/montos': (await cargarTs('api/montos.ts')).default, '/api/juntadas': (await cargarTs('api/juntadas.ts')).default };
const cookieDe = id => `${S.COOKIE_SESION}=${encodeURIComponent(S.firmar({ u: id, x: Date.now() + 3600_000 }, 'sesion'))}`;
async function llamar(ruta, quien, method, query, body) {
  let estado = 200, cuerpo = null;
  await H[ruta]({ method, query, headers: { cookie: cookieDe(quien) }, body }, { setHeader() {}, status(e) { estado = e; return this; }, json(b) { cuerpo = b; return this; }, end() { return this; } });
  return { estado, cuerpo };
}
const cavaDe = (nombre, id, tipo, dueno, titulo) => ({ id, nombre, tipo, miembros: 1, propia: true, dueno, titulo, avatar: false, puedeAvatar: false });
const SESIONES = {
  [U.nuevo]: { sesion: true, usuario: { nombre: 'Socio Nuevo', email: 'nuevo@example.com', admin: false }, cavas: [cavaDe('Cava #005', C.nueva, 'Individual', 'Socio Nuevo', 'Cava personal')] },
  [U.cat]: { sesion: true, usuario: { nombre: 'Solo Catálogo', email: 'catalogo@example.com', admin: false }, cavas: [cavaDe('Cava #003', C.catalogo, 'Individual', 'Solo Catálogo', 'Cava personal')] },
  [U.socio]: { sesion: true, usuario: { nombre: 'Socio Grupal', email: 'grupal@example.com', admin: false }, cavas: [cavaDe('Cava #009', C.grupal, 'Grupal', '', 'Club EDB #009')] },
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
  const ir = async (p, hash, espera) => { await p.evaluate(h => { location.hash = h; }, hash); await p.waitForSelector(espera, { timeout: 30000 }); await p.waitForTimeout(500); };
  const texto = (p, sel) => p.evaluate(s => document.querySelector(s)?.textContent ?? null, sel);
  const hay = (p, sel) => p.evaluate(s => !!document.querySelector(s), sel);
  const cuerpo = p => p.evaluate(() => document.body.innerText);

  // ── 1 · individual con cuota, vacía ──
  {
    const { ctx, p } = await abrir(U.nuevo, '', '[data-aviso="primera-compra"]');
    const ini = { aviso: await texto(p, '[data-aviso="primera-compra"]'), cargar: await texto(p, '[data-aviso="cargar"]'), body: await cuerpo(p) };
    await ir(p, '#cava', '[data-cava="muestra"]');
    const cava = { boton: await texto(p, '[data-jt="cargar-botella"]'), muestra: await texto(p, '[data-cava="muestra"] .cons-bloq-aviso') };
    await ir(p, '#consumos', '[data-cons="vacio-individual"]');
    const cons = { abrir: await hay(p, '[data-jt="abrir-botella"]'), vacio: await texto(p, '[data-cons="vacio-individual"]'), candado: await texto(p, '[data-cons="avance"]') };
    await ctx.close();
    resultados.push(check(`1. individual con cuota y vacía: Inicio con "Estamos eligiendo tus vinos de ${nombreMes(SIG)}." y "+ Cargar botella", sin "+ Cargar consumo o botella" ni "Todavía no hay botellas"; Mi cava con "+ Cargar botella" y "Acá se arma tu cava"; Consumos sin "+ Abrir botella"`,
      ini.aviso?.includes(`Estamos eligiendo tus vinos de ${nombreMes(SIG)}.`) && ini.cargar === '+ Cargar botella' && !/Cargar consumo o botella|Todavía no hay botellas/.test(ini.body)
        && cava.boton === '+ Cargar botella' && /Acá se arma tu cava/.test(cava.muestra ?? '') && /Tus vinos de diciembre entran solos/.test(cava.muestra ?? '')
        && !cons.abrir && /Cuando tengas vinos en tu cava/.test(cons.vacio ?? '') && cons.candado === '0 de 10',
      JSON.stringify({ aviso: ini.aviso, cargar: ini.cargar, cava, cons })));
  }

  // ── 2 · la misma con 44 botellas de aporte ──
  DB[T.botellas].push(...[11, 11, 11, 11].map((c, i) => bot(C.nueva, `Vino de casa ${i + 1}`, c, 'Aporte socio', `${MES}-02`)));
  {
    const { ctx, p } = await abrir(U.nuevo, '', '[data-aviso="ya-hay"]');
    const ini = { yaHay: await texto(p, '[data-aviso="ya-hay"]'), caja: await hay(p, '[data-compras-estado]'), relev: await hay(p, '[data-tv="relevamiento"]'), body: await cuerpo(p) };
    await ir(p, '#valor', '[data-vi="sin-compras"]');
    const valor = { tarjeta: await texto(p, '[data-vi="sin-compras"]'), pantalla: await texto(p, '[data-vi="pantalla"]'), grafico: await hay(p, '[data-tv="grafico"]') };
    await ctx.close();
    resultados.push(check('2. con 44 botellas de aporte: "Ya hay 44 botellas en tu cava", sin la caja de Compras ni "¿Cuánto vale tu cava hoy?"; Valor con "Tu cava empieza a sumar…", el plan y "Tus 44 botellas de afuera", sin "$0"',
      /Ya hay 44 botellas en tu cava/.test(ini.yaHay ?? '') && !ini.caja && !ini.relev && !/Estamos eligiendo tus vinos de este mes/.test(ini.body)
        && /Tu cava empieza a sumar con tu primera compra\./.test(valor.tarjeta ?? '') && /Tu plan Reserva: hasta 30 %/.test(valor.tarjeta ?? '') && /Tus 44 botellas de afuera no tienen precio cargado · Pedir relevamiento/.test(valor.tarjeta ?? '')
        && !/\$\s?0\b|USD 0\b/.test(valor.pantalla ?? '') && !valor.grafico,
      JSON.stringify({ ...ini, body: undefined, valor })));
  }

  // ── 3 · 4 botellas compradas en el mes en curso ──
  DB[T.botellas].push(compra(C.nueva, 'Primer Vino del Club', 4, MES));
  {
    const { ctx, p } = await abrir(U.nuevo, '', '[data-aviso="primeros-vinos"]');
    const aviso = await texto(p, '[data-aviso="primeros-vinos"]');
    await p.locator('[data-aviso="primeros-vinos"] [data-aviso-x]').click();
    await p.waitForTimeout(400);
    const cerrado = !(await hay(p, '[data-aviso="primeros-vinos"]'));
    await p.reload({ waitUntil: 'domcontentloaded' }); await p.waitForSelector('[data-banda="2"]', { timeout: 40000 }); await p.waitForTimeout(800);
    const sigueCerrado = !(await hay(p, '[data-aviso="primeros-vinos"]'));
    await ir(p, '#compras', '[data-cm="mes-por-mes"], [data-cm="ultimo"]');
    const regalos = await hay(p, '[data-cm="regalos"]');
    await ctx.close();
    resultados.push(check(`3. con 4 botellas compradas este mes: "Llegaron tus primeros vinos." ("4 botellas de ${nombreMes(MES)} ya están en tu cava.") y la × lo cierra para siempre; Compras sin "Regalos y aportes"`,
      /Llegaron tus primeros vinos\./.test(aviso ?? '') && aviso.includes(`4 botellas de ${nombreMes(MES)} ya están en tu cava.`) && cerrado && sigueCerrado && !regalos,
      JSON.stringify({ aviso, cerrado, sigueCerrado, regalos })));
  }

  // ── 4 · solo catálogo vacía ──
  {
    const { ctx, p } = await abrir(U.cat, '', '[data-aviso="cava-personal"]');
    const ini = { aviso: await texto(p, '[data-aviso="cava-personal"]'), body: await cuerpo(p), dolar: await hay(p, '[data-banda="dolar"]') };
    await ir(p, '#compras', '[data-cm="invitacion"]');
    const compras = { inv: await texto(p, '[data-cm="invitacion"]'), href: await p.getAttribute('[data-cm="empezar"]', 'href') };
    await ir(p, '#valor', '[data-vi="sin-compras"]');
    const valor = await texto(p, '[data-vi="sin-compras"]');
    await ctx.close();
    resultados.push(check('4. solo catálogo vacía: "Cargá los vinos que tenés en casa."; Compras ("desde $78.500") y Valor con "Quiero empezar" al WhatsApp; el Inicio sin "Estamos eligiendo" ni la línea del dólar',
      /Cargá los vinos que tenés en casa\./.test(ini.aviso ?? '') && !/Estamos eligiendo/.test(ini.body) && !ini.dolar
        && /EL CLUB COMPRA POR VOS/.test(compras.inv ?? '') && /desde\$78\.500/.test(compras.inv ?? '') && /Quiero empezar/.test(compras.inv ?? '') && /wa\.me\/.*quiero%20que%20el%20club%20compre/.test(compras.href ?? '')
        && /Tu cava suma valor con las compras del club\./.test(valor ?? '') && /Quiero empezar/.test(valor ?? ''),
      JSON.stringify({ aviso: ini.aviso, dolar: ini.dolar, compras, valor })));
  }

  // ── 5 · grupal: el mes en curso sin compras y con una; los anchos ──
  const medir = (p, sels) => p.evaluate(sels => {
    const R = e => e.getBoundingClientRect();
    // un solo renglón: todos los pedazos de texto del elemento empiezan a la misma altura
    const una = e => {
      const w = document.createTreeWalker(e, NodeFilter.SHOW_TEXT), tops = new Set();
      for (let t = w.nextNode(); t; t = w.nextNode()) { const rg = document.createRange(); rg.selectNodeContents(t); for (const r of rg.getClientRects()) if (r.width > 0) tops.add(Math.round(r.bottom)); }
      return tops.size <= 1;
    };
    const piezas = [...document.querySelectorAll(sels.unaLinea)];
    const cortadas = [...document.querySelectorAll(sels.sinCortar)].filter(e => e.scrollWidth > e.clientWidth + 1).map(e => e.textContent);
    const cajas = [...document.querySelectorAll(sels.cajas)];
    const fuera = cajas.flatMap(c => [...c.querySelectorAll('*')].filter(e => R(e).width > 0 && R(e).right > R(c).right + 1).map(e => (e.textContent || e.className).slice(0, 30)));
    const celdas = [...document.querySelectorAll('[data-cm="mes"] .cc-t, [data-cm="mes"] .cc-elige')].map(R);
    const pisadas = celdas.some((a, i) => celdas.some((b, j) => i < j && a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1));
    // "Estamos eligiendo…" a 320 px no entra en un renglón (256 px útiles): puede bajar a dos, siempre que el segundo arranque donde el texto
    // (no debajo de la copa) y no se salga de la tarjeta
    const el = document.querySelector('[data-cm="eligiendo"]');
    const prolijo = !el || una(el) || (() => { const t = el.querySelector('span'); const lin = document.createRange(); lin.selectNodeContents(t); const ini = new Map(); for (const r of lin.getClientRects()) if (r.width > 0) { const k = Math.round(r.bottom); ini.set(k, Math.min(ini.get(k) ?? 1e9, Math.round(r.left))); } return new Set(ini.values()).size === 1; })();
    return { partidos: piezas.filter(e => e !== el && !una(e)).map(e => e.textContent), eligiendoEnDos: !!el && !una(el), prolijo, cortadas, fuera, pisadas, scroll: document.documentElement.scrollWidth > innerWidth };
  }, sels);
  const SELS_COMPRAS = { unaLinea: '[data-cm="mes"] .cc-t span, [data-cm="mes"] .cc-t b, [data-cm="eligiendo"], .vi-gr-btn', sinCortar: '[data-cm="mes"] .cc-t b', cajas: '[data-cm="mes"], [data-cm="invitacion"]' };
  const SELS_INICIO = { unaLinea: '.som-cta, .av-link, .av-pie-ok, .pf-name small', sinCortar: '.pf-name small', cajas: '.av-card, .ficha-fila' };
  const vistas = {};
  let eligiendo = null;
  for (const w of [320, 390, 1280]) {
    const { ctx, p } = await abrir(U.socio, '#compras', '[data-cm="mes"]', w);
    if (w === 390) eligiendo = { txt: await texto(p, '[data-cm="eligiendo"]'), queda: await hay(p, '[data-cm="mes"] [data-cc="queda"]'), comprado: await hay(p, '[data-cm="mes"] [data-cc="comprado"]'), barra: await hay(p, '[data-cm="mes"] .cm-barra') };
    vistas[`grupal${w}`] = await medir(p, SELS_COMPRAS);
    await ctx.close();
    for (const [quien, hash, espera, sels, k] of [[U.nuevo, '', '[data-banda="1"] .ficha-fila', SELS_INICIO, 'nuevo'], [U.cat, '', '[data-aviso="cava-personal"]', SELS_INICIO, 'catalogo'], [U.cat, '#compras', '[data-cm="invitacion"]', SELS_COMPRAS, 'invitacion']]) {
      const { ctx: c2, p: p2 } = await abrir(quien, hash, espera, w);
      vistas[`${k}${w}`] = await medir(p2, sels);
      await c2.close();
    }
  }
  DB[T.botellas].push(compra(C.grupal, 'Compra de este mes', 3, MES));
  const { ctx: c5, p: p5 } = await abrir(U.socio, '#compras', '[data-cm="mes"] [data-cc="queda"]');
  const completa = { queda: await texto(p5, '[data-cm="mes"] [data-cc="queda"] span'), comprado: await hay(p5, '[data-cm="mes"] [data-cc="comprado"]'), eligiendo: await hay(p5, '[data-cm="eligiendo"]') };
  await c5.close();
  const malas = Object.entries(vistas).filter(([k, v]) => v.partidos.length || v.cortadas.length || v.fuera.length || v.pisadas || v.scroll || !v.prolijo || (v.eligiendoEnDos && k !== 'grupal320'));
  resultados.push(check(`5. grupal: el mes en curso sin compras dice "Estamos eligiendo tus vinos de ${nombreMes(MES)}." sin "Comprado", "Pasa a" ni la barra; con una compra, la cuenta completa ("Pasa a ${nombreMes(SIG)}"); a 320, 390 y 1280 px nada se parte, se corta ni se superpone (Compras, Inicio del socio nuevo y del solo catálogo, invitación; sólo a 320 px «Estamos eligiendo…» va en dos renglones alineados: no entra en 256 px)`,
    eligiendo?.txt === `Estamos eligiendo tus vinos de ${nombreMes(MES)}.` && !eligiendo.queda && !eligiendo.comprado && !eligiendo.barra
      && completa.queda === `Pasa a ${nombreMes(SIG)}` && completa.comprado && !completa.eligiendo && !malas.length,
    JSON.stringify({ eligiendo, completa, malas })));
} finally { await browser?.close().catch(() => {}); srv.kill(); }
const ok = resultados.filter(Boolean).length;
console.log(`\n${ok}/5`);
process.exit(ok === 5 ? 0 : 1);
