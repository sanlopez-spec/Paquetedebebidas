#!/usr/bin/env node
// Humo de "Compras 10: vino súper escaso (cartel, mail automático y Vivino en el panel)". Local en Chromium, SIN Airtable ni Resend reales:
// Airtable es una base en memoria y Resend se intercepta (ningún mail sale). Mes en curso: el de hoy (noviembre 2026).
//   NODE_OPTIONS=--max-old-space-size=8192 npx vite build && node scripts/check-escaso.mjs
//   1. panel: "+ Agregar vino" con un vino que ya existe en esa añada con 4,6 → la fila lo trae y guarda 4,6; un vino nuevo con "4,7" → guarda 4,7
//   2. Compras: 2 Cobos Malbec 2023 (octubre) + 1 Volturno Cab. Sauv. 2023 (noviembre), los dos 4,7 → la tarjeta oscura del vino súper escaso;
//      con 4,6 como máximo → el "¡Felicitaciones!" de siempre; a 320 y 390 px nada se parte ni se sale
//   3. el mail: un solo mail con los dos vinos, asunto y textos, sin "$", y a 320 px no se sale del ancho; con un vino de una botella, en singular
//   4. envío: "Mandar ahora" pide confirmar en la fila y manda 7 mails (uno por socio, con los dos vinos) y marca las botellas; otra corrida
//      manda 0; un 4,7 de hace tres meses no se manda; la prueba manda 1 mail al Admin con "PRUEBA · " y no marca nada
//   5. vercel.json tiene el cron diario de las 14:00 UTC a la acción escasos, y la acción sin el cron ni sesión de Admin da 401
import { chromium } from 'playwright';
import { spawn } from 'child_process';
import { readFileSync, writeFileSync, existsSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath, pathToFileURL } from 'url';
import { tmpdir } from 'os';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const PUERTO = 4247, BASE = `http://localhost:${PUERTO}`;
Object.assign(process.env, { AIRTABLE_TOKEN: 'pat-de-prueba', AIRTABLE_WRITE_TOKEN: 'pat-de-prueba', RESEND_API_KEY: 're_de_prueba', SESSION_SECRET: 'clave-de-prueba-'.padEnd(40, 'x'), APP_URL: 'https://edb.com.ar' });
delete process.env.CRON_SECRET;
const check = (n, ok, d = '') => { console.log(`  ${ok ? 'OK   ' : 'FALLA'}  ${n}${ok || !d ? '' : '  →  ' + d}`); return ok; };
const resultados = [];
async function cargarTs(ruta) {
  const { build } = await import('esbuild');
  const r = await build({ entryPoints: [join(ROOT, ruta)], bundle: true, platform: 'node', format: 'esm', write: false });
  const tmp = join(tmpdir(), `esc-${Date.now()}-${Math.random().toString(36).slice(2)}.mjs`);
  writeFileSync(tmp, r.outputFiles[0].text, 'utf8');
  return import(pathToFileURL(tmp).href);
}

// ── la base en memoria ──
const HOY = new Date().toISOString().slice(0, 10), MES = HOY.slice(0, 7);
const ant = ym => { const [y, m] = ym.split('-').map(Number); return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`; };
const ANT = ant(MES), VIEJO = ant(ant(ant(MES)));
const CAVA = 'recCavaEscaso0001', GRUPO = 'recGrupoEscaso001';
const T = { botellas: 'tblZIXNa2Ck3DNCwS', cavas: 'tblMlk7zZG5WreEL5', cambio: 'tbl22foumsLmMopOs', guarda: 'tblMLbnBu01srMvaX', membresias: 'tblETY9OBswoLrsxM', usuarios: 'tblrs54qDQH1JAHRW' };
const F = { vino: 'fldUZflAbSpmIdK20', cava: 'fldekIJ54IKI1gd2R', bodega: 'fldsFEvABrBwU5fBn', anada: 'fldKC7gp51yfg7wtF', cepa: 'fldL0kHShpmW0EHc1', region: 'fldB48PO4izRD88LR', formato: 'fld1BEs0Q3KVb3Na6',
  cantidad: 'fldm87g7J9lHhI8pM', fecha: 'fld9RAJzfNv0du6iW', pagadoArs: 'fld7kmHUsYsQrMPxv', sugeridoArs: 'fldhhYrxkUpjTKEb9', consumidas: 'fldD5WKffD2MD03z8', mesTc: 'fld8zKmDSDftsrf2K',
  origen: 'fldA3mlzf0ZkPy3nM', vivino: 'fldWS6koVIWrXerQv', mail: 'fldjh8EXc4sIYKyd6', provincia: 'fld4xdlvVVkMasePd', tipo: 'fldwvWtMUaBgKcsQP' };
const TC = { [VIEJO]: 'recTCviejo000000a', [ANT]: 'recTCanterior000a', [MES]: 'recTCeste0000000a' };
let seq = 0;
const bot = (id, mes, vino, anada, cant, vivino, extra = {}, cava = CAVA) => ({ id, createdTime: '2026-01-01', fields: { [F.vino]: vino, [F.cava]: [cava], [F.bodega]: 'Viña Cobos', [F.anada]: anada,
  [F.cepa]: 'Malbec', [F.region]: 'Luján de Cuyo', [F.provincia]: 'Mendoza', [F.tipo]: 'Tinto', [F.formato]: '750', [F.cantidad]: cant, [F.fecha]: `${mes}-05`, [F.origen]: 'Compra club',
  [F.pagadoArs]: 90000, [F.sugeridoArs]: 180000, [F.mesTc]: [TC[mes]], [F.consumidas]: 0, ...(vivino ? { [F.vivino]: vivino } : {}), ...extra } });
const usuario = i => ({ id: `recSocioEscaso0${String(i).padStart(2, '0')}`, createdTime: '2026-01-01', fields: { fldCyrZEH75CRuq6x: `Socio${i} Apellido`, fldp0uizp9t8JvXCS: `socio${i}@example.com` } });
function base() {
  return {
    [T.botellas]: [
      bot('recBotCobos000001', ANT, 'Cobos Malbec', 2023, 2, 4.7),
      bot('recBotVolturno001', MES, 'Volturno Cab. Sauv.', 2023, 1, 4.7),
      bot('recBotViejo000001', VIEJO, 'Cobos Malbec', 2019, 1, 4.8),
      bot('recBotKaiken00001', '2026-05', 'Kaiken Ultra Malbec', 2011, 1, 4.6, { [F.bodega]: 'Kaiken' }, 'recCavaOtra000001'),
      bot('recBotKaiken00002', '2026-05', 'Kaiken Ultra Malbec', 2015, 1, 4.4, { [F.bodega]: 'Kaiken' }, 'recCavaOtra000001'),
    ],
    [T.cavas]: [{ id: CAVA, createdTime: '2026-01-01', fields: { fldg3OXbdsSUUX7BR: 'Cava #001', fld1U9iCxg0ZpHXCW: 'Grupal', fldB25kKxMcB1SiHH: [GRUPO], fldfcZ0QRQmCQkWYo: 350, fldspJQEGYiEkmr8J: `${ANT}-01`, fldHoennfWz2cEd5t: `${ANT}-01` } }],
    [T.cambio]: Object.entries(TC).map(([mes, id], i) => ({ id, createdTime: `2026-01-0${i + 1}`, fields: { fldQqnVlVgkMedg35: mes, fldUQpfvTQ5CzYSDC: 1500 } })),
    [T.guarda]: [],
    [T.membresias]: Array.from({ length: 7 }, (_, i) => ({ id: `recMembEscaso00${i}x`, createdTime: '2026-01-01', fields: { fld0RfCA3DA1WMMsH: [usuario(i + 1).id], fldgzZDW42nHsMBpw: [GRUPO] } })),
    [T.usuarios]: Array.from({ length: 7 }, (_, i) => usuario(i + 1)),
  };
}
let DB = base();
const escrituras = [], mails = [];
const fetchReal = globalThis.fetch;
globalThis.fetch = async (url, init = {}) => {
  const u = new URL(String(url));
  const resp = (j, status = 200) => new Response(JSON.stringify(j), { status, headers: { 'Content-Type': 'application/json' } });
  if (u.hostname === 'api.resend.com') { const lista = JSON.parse(init.body); mails.push(...(Array.isArray(lista) ? lista : [lista])); return resp({ data: [] }); }
  if (u.hostname !== 'api.airtable.com') return fetchReal(url, init);
  const [, , , tabla, id] = u.pathname.split('/');
  const metodo = init.method ?? 'GET';
  if (metodo === 'GET') {
    const fm = u.searchParams.get('filterByFormula') ?? '';
    const ids = [...fm.matchAll(/RECORD_ID\(\)='(rec\w+)'/g)].map(m => m[1]), m2 = fm.match(/^\{Mes\}='([\d-]+)'$/);
    const sel = (DB[tabla] ?? []).filter(r => (ids.length ? ids.includes(r.id) : m2 ? r.fields.fldQqnVlVgkMedg35 === m2[1] : true));
    return resp({ records: JSON.parse(JSON.stringify(sel)) });
  }
  if (metodo === 'DELETE') { DB[tabla] = DB[tabla].filter(r => r.id !== id); return resp({ id, deleted: true }); }
  const body = JSON.parse(init.body), out = [];
  for (const rec of body.records) {
    escrituras.push({ metodo, tabla, id: rec.id, fields: rec.fields });
    if (metodo === 'PATCH') { const r = DB[tabla].find(x => x.id === rec.id); Object.assign(r.fields, rec.fields); out.push(r); }
    else { const r = { id: `recNuevoEscaso${String(++seq).padStart(3, '0')}`, createdTime: new Date().toISOString(), fields: { ...rec.fields } }; DB[tabla].push(r); out.push(r); }
  }
  return resp({ records: out });
};
const CA = await cargarTs('api/_lib/compras-admin.ts');
const ES = await cargarTs('api/_lib/escasos.ts');
const ME = await cargarTs('api/_lib/mailEscaso.ts');
const AD = (await cargarTs('api/admin-cavas.ts')).default;
const { calcularValor } = await cargarTs('api/_lib/valor.ts');
const ADMIN = { email: 'admin@example.com', nombre: 'Santiago' };

const SESION = admin => ({ sesion: true, usuario: { nombre: 'Santiago', email: admin ? ADMIN.email : 'toto@example.com', admin }, cavas: [{ id: CAVA, nombre: 'Cava #001', tipo: 'Grupal', miembros: 7, propia: true, dueno: '', titulo: 'B', avatar: false, puedeAvatar: false }] });
const FICHA = { dolar: { mes: MES, valor: 1500 }, hoy: HOY, mesHoy: MES, usuarios: [], pagos: [],
  cava: { id: CAVA, numero: '#001', nombre: 'Barraquitas', tipo: 'grupal', fundacion: '2021-04-01', plan: 'Gran Reserva', cuotaUsd: 350, socios: [], enGuarda: 3, deuda: { n: 0, ars: 0, meses: 0 }, mesActual: null,
    cuotaSocioUsd: 50, saldoInicial: 0, saldoDesde: ANT, cuotasDesde: ANT, notas: '', grupoId: GRUPO, mesesArs: [], guarda: [] } };
const CAVA_PUB = JSON.parse(readFileSync(join(ROOT, 'src/club/data/cava-001.json'), 'utf8'));
const Z = { pagaste: 0, valorHoy: 0, ahorroClub: 0, sumaGuarda: 0 };
const MONTOS = { dolar: { mes: MES, valor: 1500 }, compraDe: {}, consumos: [], fueraDelClub: [], posiciones: {}, compras: undefined,
  informe: { ...calcularValor([], [], HOY), plan: 'Gran Reserva', topePlan: 40, presupuestoMes: null, tuParte: { valorCava: 1, compras: 1 } },
  cava: { id: CAVA, nombre: 'Cava #001', tipo: 'Grupal', miembros: 7 }, total: Z, tuParte: Z, porEtiqueta: {} };
const comprasPub = viv => [
  { mes: MES, botellas: 1, etiquetas: [{ vino: 'Volturno Cab. Sauv.', anada: 2023, bodega: 'Viña Cobos', botellas: 1, vivino: viv }] },
  { mes: ANT, botellas: 2, etiquetas: [{ vino: 'Cobos Malbec', anada: 2023, bodega: 'Viña Cobos', botellas: 2, vivino: viv }] },
];

const srv = spawn(process.execPath, [join(ROOT, 'node_modules', 'vite', 'bin', 'vite.js'), 'preview', '--port', String(PUERTO), '--strictPort'], { cwd: ROOT, stdio: 'ignore' });
let browser;
try {
  for (let i = 0; i < 40; i++) { try { if ((await fetchReal(BASE)).ok) break; } catch {} await new Promise(r => setTimeout(r, 500)); }
  try { browser = await chromium.launch({ headless: true }); } catch (e) { if (existsSync('/opt/pw-browsers/chromium')) browser = await chromium.launch({ headless: true, executablePath: '/opt/pw-browsers/chromium' }); else throw e; }
  const abrir = async (hash, espera, { admin = false, ancho = 1200, viv = 4.7 } = {}) => {
    const ctx = await browser.newContext({ viewport: { width: ancho, height: 900 } });
    await ctx.addInitScript(id => { try { localStorage.setItem('edb_cava', id); } catch {} }, CAVA);
    await ctx.route('**/api/**', async r => {
      const u = new URL(r.request().url()), a = u.searchParams.get('action');
      const cuerpo = r.request().postData() ? JSON.parse(r.request().postData()) : null;
      try {
        if (u.pathname === '/api/auth') return r.fulfill({ json: SESION(admin) });
        if (u.pathname === '/api/cava') return r.fulfill({ json: { ...CAVA_PUB, compras: comprasPub(viv), ultimaCompra: { mes: MES, botellas: 1 } } });
        if (u.pathname === '/api/montos') return r.fulfill({ json: MONTOS });
        if (u.pathname === '/api/admin-cavas') {
          if (a === 'detail') return r.fulfill({ json: FICHA });
          if (a === 'list') return r.fulfill({ json: { dolar: FICHA.dolar, mesHoy: MES, cavas: [], usuarios: [], totales: { cavas: 0, grupales: 0, individuales: 0, catalogo: 0, socios: 0, cuotaUsd: 0, deudaArs: 0, deudores: 0 } } });
          if (a === 'comprasMes') return r.fulfill({ json: await CA.comprasMes(u.searchParams.get('cava'), u.searchParams.get('mes') || undefined) });
          if (a === 'vinos') return r.fulfill({ json: await CA.vinos(u.searchParams.get('q')) });
          if (a === 'addLinea') return r.fulfill({ json: await CA.addLinea(cuerpo) });
          if (a === 'escasos') return r.fulfill({ json: await ES.mandarEscasos({ cava: cuerpo.cava, prueba: !!cuerpo.prueba, admin: ADMIN }) });
        }
      } catch (e) { return r.fulfill({ status: e?.estado ?? 500, json: { error: String(e?.message ?? e) } }); }
      return r.fulfill({ status: 404, json: { error: 'no hay' } });
    });
    const p = await ctx.newPage();
    await p.goto(BASE + '/club/cava' + hash, { waitUntil: 'domcontentloaded' });
    await p.waitForSelector(espera, { timeout: 40000 });
    await p.waitForTimeout(500);
    return { ctx, p };
  };

  // ── 4 (primero, con todo pendiente) · "Mandar ahora" desde el panel ──
  const sec = '[data-adm="compras-mes-sec"]';
  const { ctx: c1, p: p1 } = await abrir(`#admin/${CAVA}`, '[data-adm="compras-mes"] [data-cc="comprado"]', { admin: true });
  await p1.locator('[data-adm="compras-mes"]').click();
  await p1.waitForSelector(`${sec} [data-escaso="pendiente"]`);
  const pend = await p1.evaluate(s => document.querySelector(s + ' [data-escaso]').textContent, sec);
  await p1.locator(`${sec} [data-escaso-mandar]`).click();
  const conf = await p1.evaluate(s => document.querySelector(s + ' [data-escaso]').textContent, sec);
  const antesDeSi = mails.length;
  await p1.locator(`${sec} [data-escaso-si]`).click();
  await p1.waitForSelector(`${sec} [data-escaso="mandado"]`, { timeout: 20000 });
  const hecho = await p1.evaluate(s => document.querySelector(s + ' [data-escaso]').textContent, sec);
  const mandados = mails.slice(antesDeSi);
  const marcadas = DB[T.botellas].filter(b => b.fields[F.mail]).map(b => b.id).sort();
  // otra corrida (nada pendiente) y la prueba, antes de agregar vinos nuevos
  const otra = await ES.mandarEscasos({});
  const antesPrueba = escrituras.length, mailsAntes = mails.length;
  const prueba = await ES.mandarEscasos({ cava: CAVA, prueba: true, admin: ADMIN });
  const mailsPrueba = mails.slice(mailsAntes);
  const escriturasPrueba = escrituras.length;

  // ── 1 · "+ Agregar vino" con un vino que ya existe (Kaiken Ultra Malbec 2011, 4,6) ──
  await p1.locator(`${sec} [data-accion="agregar"]`).click();
  await p1.locator(`${sec} [aria-label="Buscar vino"]`).fill('kaiken ultra');
  await p1.waitForSelector(`${sec} [data-vino-ref]`);
  await p1.locator(`${sec} [data-vino-ref]`).first().click();
  await p1.locator(`${sec} [data-nueva="anada"]`).fill('2011');
  const vivFila = await p1.locator(`${sec} [data-nueva="vivino"]`).inputValue();
  await p1.locator(`${sec} [data-nueva="costo"]`).fill('35000');
  await p1.locator(`${sec} [data-nueva="sugerido"]`).fill('70000');
  await p1.locator(`${sec} [data-adm="fila-nueva"] button[type="submit"]`).click();
  await p1.waitForFunction(() => !document.querySelector('[data-adm="fila-nueva"]'), null, { timeout: 20000 });
  await c1.close();
  const altaExistente = escrituras.filter(e => e.metodo === 'POST' && e.tabla === T.botellas).pop();
  await CA.addLinea({ cava: CAVA, mes: MES, nuevo: { vino: 'Vino Nuevo de Prueba', bodega: 'Bodega X', cepa: 'Malbec', region: 'Luján de Cuyo', provincia: 'Mendoza', tipo: 'Tinto', formato: '750' }, anada: 2022, cantidad: 1, costo: 1000, sugerido: 2000, vivino: '4,7' });
  const altaNueva = escrituras.filter(e => e.metodo === 'POST' && e.tabla === T.botellas).pop();
  resultados.push(check('1. panel: el vino que ya existe (2011, 4,6) trae "4,6" en la fila y guarda 4,6; un vino nuevo con "4,7" guarda 4,7',
    vivFila === '4,6' && altaExistente?.fields[F.vivino] === 4.6 && altaExistente.fields[F.vino] === 'Kaiken Ultra Malbec' && altaNueva?.fields[F.vivino] === 4.7 && altaNueva.fields[F.vino] === 'Vino Nuevo de Prueba',
    JSON.stringify({ vivFila, existente: altaExistente?.fields[F.vivino], nueva: altaNueva?.fields[F.vivino] })));

  // ── 2 · Compras: el cartel ──
  const vistas = [];
  for (const w of [390, 320]) {
    const { ctx, p } = await abrir('#compras', '[data-aviso="escaso"]', { ancho: w });
    vistas.push({ w, ...(await p.evaluate(() => {
      const t = document.querySelector('[data-aviso="escaso"]'), r = t.getBoundingClientRect();
      const piezas = [...t.querySelectorAll('.vi-gr-marca, [data-aviso="escaso-num"], .vi-gr-t, .vi-gr-btn, .vi-gr-letra')];
      const linea = e => { const cs = getComputedStyle(e); const lh = cs.lineHeight === 'normal' ? parseFloat(cs.fontSize) * 1.3 : parseFloat(cs.lineHeight); return e.getBoundingClientRect().height <= lh * 1.5 + 2; };
      return { rot: t.querySelector('.vi-gr-marca').textContent, num: t.querySelector('[data-aviso="escaso-num"]').textContent, t: t.querySelector('[data-aviso="escaso-t"]').textContent,
        vinos: t.querySelector('[data-aviso="escaso-vinos"]').textContent, letra: t.querySelector('.vi-gr-letra').textContent, fondo: getComputedStyle(t).backgroundColor,
        partidos: piezas.filter(e => e.matches('.vi-gr-marca, [data-aviso="escaso-num"], .vi-gr-letra') && !linea(e)).map(e => e.textContent),
        fuera: [...t.querySelectorAll('*')].filter(e => e.getBoundingClientRect().right > r.right + 1).length, scroll: document.documentElement.scrollWidth > innerWidth };
    })) });
    await ctx.close();
  }
  const { ctx: c46, p: p46 } = await abrir('#compras', '[data-aviso]', { ancho: 390, viv: 4.6 });
  const fel = await p46.evaluate(() => ({ escaso: !!document.querySelector('[data-aviso="escaso"]'), t: document.querySelector('[data-aviso="compras"]')?.textContent ?? '' }));
  await c46.close();
  resultados.push(check('2. Compras: "VINO SÚPER ESCASO", "4,7", "Tu cava acaba de recibir 3 vinos súper escasos." y "Cobos Malbec 2023 (2 botellas) y Volturno Cab. Sauv. 2023" en la tarjeta oscura; con 4,6, el "¡Felicitaciones!"; a 320 y 390 px nada se parte ni se sale',
    vistas.every(v => /VINO SÚPER ESCASO/.test(v.rot) && v.num === '4,7' && v.t === 'Tu cava acaba de recibir 3 vinos súper escasos.' && v.vinos === 'Cobos Malbec 2023 (2 botellas) y Volturno Cab. Sauv. 2023'
      && /Top 0,1 %/.test(v.letra) && v.fondo !== 'rgba(0, 0, 0, 0)' && !v.partidos.length && !v.fuera && !v.scroll) && !fel.escaso && /¡Felicitaciones! .*4,6 en Vivino/.test(fel.t), JSON.stringify({ vistas, fel })));

  // ── 3 · el mail ──
  const unMail = mandados[0];
  const m1 = ME.armarMailEscaso('Cava #001', [{ vino: 'Volturno Cab. Sauv.', anada: 2023, bodega: 'Viña Cobos', region: 'Luján de Cuyo', vivino: 4.7, botellas: 1 }], { app: 'https://edb.com.ar' });
  const ctxM = await browser.newContext({ viewport: { width: 320, height: 900 } });
  const pm = await ctxM.newPage();
  await pm.setContent(unMail?.html ?? '<p>sin mail</p>');
  const anchoMail = await pm.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: innerWidth }));
  await ctxM.close();
  const txt = h => h.replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ');
  resultados.push(check('3. mail: asunto "Tu cava acaba de recibir 3 vinos súper escasos", "Top 0,1 %", "2 botellas" y "1 botella", ningún "$", a 320 px no se sale; con un vino de una botella: "un vino súper escaso" y "Ya está guardado en tu cava."',
    !!unMail && unMail.subject === 'Tu cava acaba de recibir 3 vinos súper escasos' && /Top 0,1 % de los vinos del mundo en Vivino\./.test(txt(unMail.html)) && /2 botellas/.test(unMail.html) && /1 botella</.test(unMail.html)
      && !/\$/.test(unMail.html + unMail.text) && /Cobos Malbec 2023[\s\S]*Volturno Cab\. Sauv\. 2023/.test(txt(unMail.html)) && anchoMail.sw <= anchoMail.iw
      && m1.asunto === 'Tu cava acaba de recibir un vino súper escaso' && /Ya está guardado en tu cava\./.test(m1.html) && /Verlo en la app/.test(m1.html) && /#compras/.test(m1.html),
    JSON.stringify({ asunto: unMail?.subject, anchoMail, m1: m1.asunto })));

  // ── 4 · el envío ──
  resultados.push(check('4. envío: "Mandar ahora" pide "¿Mandar a los 7 socios de Cava #001? Sí · No" y manda 7 mails (uno por socio, con los dos vinos) y marca las dos botellas; otra corrida manda 0; el 4,8 de hace tres meses no sale; la prueba manda 1 mail al Admin con "PRUEBA · " y no marca nada',
    /pendiente \(sale solo a las 11\)/.test(pend) && /Mandarme una prueba/.test(pend) && /¿Mandar a los 7 socios de Cava #001\? Sí · No/.test(conf) && /mandado el \d\d\/\d\d/.test(hecho)
      && mandados.length === 7 && new Set(mandados.map(m => m.to[0])).size === 7 && mandados.every(m => /Cobos Malbec 2023/.test(m.html) && /Volturno Cab\. Sauv\. 2023/.test(m.html))
      && JSON.stringify(marcadas) === JSON.stringify(['recBotCobos000001', 'recBotVolturno001']) && !DB[T.botellas].find(b => b.id === 'recBotViejo000001').fields[F.mail]
      && otra.cavas.length === 0 && mailsPrueba.length === 1 && mailsPrueba[0].to[0] === ADMIN.email && /^PRUEBA · Tu cava acaba de recibir 3 vinos súper escasos$/.test(mailsPrueba[0].subject)
      && escriturasPrueba === antesPrueba && prueba.cavas[0]?.marcadas === 0,
    JSON.stringify({ pend, conf, hecho, mandados: mandados.length, marcadas, otra, prueba: mailsPrueba.map(m => [m.to, m.subject]) })));

  // ── 5 · el cron ──
  const vj = JSON.parse(readFileSync(join(ROOT, 'vercel.json'), 'utf8'));
  const llamar = async (method, headers = {}) => { let estado = 0, cuerpo = null; await AD({ method, query: { action: 'escasos' }, headers, body: {} }, { setHeader() {}, status(e) { estado = e; return this; }, json(b) { cuerpo = b; return this; } }); return { estado, cuerpo }; };
  const sin = await llamar('GET'), post = await llamar('POST'), cron = await llamar('GET', { 'user-agent': 'vercel-cron/1.0' });
  resultados.push(check('5. vercel.json: cron "0 14 * * *" a /api/admin-cavas?action=escasos; sin el cron ni sesión de Admin, 401 (GET y POST); con el user-agent del cron, 200',
    vj.crons?.length === 1 && vj.crons[0].path === '/api/admin-cavas?action=escasos' && vj.crons[0].schedule === '0 14 * * *' && sin.estado === 401 && post.estado === 401 && cron.estado === 200,
    JSON.stringify({ crons: vj.crons, sin, post, cron: cron.estado })));
} finally { await browser?.close().catch(() => {}); srv.kill(); }
const ok = resultados.filter(Boolean).length;
console.log(`\n${ok}/5`);
process.exit(ok === 5 ? 0 : 1);
