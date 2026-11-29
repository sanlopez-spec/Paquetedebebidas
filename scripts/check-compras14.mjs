#!/usr/bin/env node
// Humo de "Compras 14: la cuenta del panel en la app, Cuotas más compacto y otro epígrafe para el cartel". Local en Chromium, datos simulados
// de la Cava #001 (sin Airtable ni producción): septiembre (Saldo desde) pasa −$22.556; octubre: presupuesto $541.800, trae −$22.556, comprado
// $730.000; noviembre: presupuesto $541.800, trae −$210.756, para comprar $331.044, comprado $365.000.
//   NODE_OPTIONS=--max-old-space-size=8192 npx vite build && node scripts/check-compras14.mjs
//   1. noviembre en la app: las celdas de la cuenta (a la centena), sin el número grande ni la línea del dólar; octubre pasa lo mismo que noviembre trae
//   2. Cuotas: "Deben $…" en la cabecera y "Cada uno, por mes: cuota $77.400 (USD 50) + guarda $21.700 = $99.100", sin las cajas ni el total
//   3. el cartel dice "ETIQUETAS DE COLECCIÓN" con dos vinos y "ETIQUETA DE COLECCIÓN" con uno
//   4. a 320, 390 y 1280 px nada se parte ni se superpone en la tarjeta del mes ni en Cuotas (el rótulo del selector no se toca en esta ronda:
//      ya bajaba a dos renglones en el celular)
import { chromium } from 'playwright';
import { spawn } from 'child_process';
import { readFileSync, writeFileSync, existsSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath, pathToFileURL } from 'url';
import { tmpdir } from 'os';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const PUERTO = 4263, BASE = `http://localhost:${PUERTO}`, ID = 'rec7kgfT9LXzYPy6a';
const check = (n, ok, d = '') => { console.log(`  ${ok ? 'OK   ' : 'FALLA'}  ${n}${ok || !d ? '' : '  →  ' + d}`); return ok; };
const resultados = [];
async function cargarTs(ruta) {
  const { build } = await import('esbuild');
  const r = await build({ entryPoints: [join(ROOT, ruta)], bundle: true, platform: 'node', format: 'esm', write: false });
  const tmp = join(tmpdir(), `c14-${Date.now()}.mjs`);
  writeFileSync(tmp, r.outputFiles[0].text, 'utf8');
  return import(pathToFileURL(tmp).href);
}
const { calcularValor } = await cargarTs('api/_lib/valor.ts');

const HOY = new Date().toISOString().slice(0, 10), MES = HOY.slice(0, 7);
const mesDe = (ym, d) => { const [y, m] = ym.split('-').map(Number); const i = y * 12 + (m - 1) + d; return `${Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}`; };
const OCT = mesDe(MES, -1), SEP = mesDe(MES, -2);
const mes = (m, o) => ({ mes: m, botellas: 1, cuota: 541800, saldoAnterior: null, saldoInicial: null, arrastre: true, dolar: 1500, ...o });
const MESES = [
  mes(SEP, { saldoInicial: 0, asignado: 564356, disponible: 541800, queda: -22556, botellas: 15 }),
  mes(OCT, { saldoAnterior: -22556, asignado: 730000, disponible: 519244, queda: -210756, botellas: 20 }),
  mes(MES, { saldoAnterior: -210756, asignado: 365000, disponible: 331044, queda: -34044, botellas: 1 }),
];
const SOCIOS = Array.from({ length: 7 }, (_, i) => ({ id: `recSocio00000000${i}`, nombre: `Socio ${i + 1}`, alDia: i < 4, meses: i < 4 ? 0 : 2, debe: i < 4 ? 0 : 163747, aFavor: 0 }));
const CUOTAS = { cuotaSocio: 50, desde: SEP, alDia: 4, total: 7, socios: SOCIOS, vos: SOCIOS[0].id, mes: MES, cuotaPesos: 77400, guardaPesos: 21700, totalPesos: 99100, enUsd: false };
const Z = { pagaste: 0, valorHoy: 0, ahorroClub: 0, sumaGuarda: 0 };
const MONTOS = { dolar: { mes: MES, valor: 1500 }, compraDe: {}, consumos: [], fueraDelClub: [], posiciones: {},
  compras: { meses: MESES, porMes: {}, filasMes: {}, ultimas: [], club: { botellas: 36, desde: SEP, costo: 1, sugerido: 2 }, regalos: [], cuotas: CUOTAS },
  informe: { ...calcularValor([], [], HOY), plan: 'Gran Reserva', topePlan: 40, presupuestoMes: 350, tuParte: { valorCava: 1, compras: 1 } },
  cava: { id: ID, nombre: 'Cava #001', tipo: 'Grupal', miembros: 7 }, total: Z, tuParte: Z, porEtiqueta: {} };
const CAVA = JSON.parse(readFileSync(join(ROOT, 'src/club/data/cava-001.json'), 'utf8'));
const compras = dos => [
  { mes: MES, botellas: 1, etiquetas: [{ vino: 'Volturno Cab. Sauv.', anada: 2023, bodega: 'Viña Cobos', botellas: 1, vivino: 4.7 }] },
  { mes: OCT, botellas: 2, etiquetas: [{ vino: 'Cobos Malbec', anada: 2023, bodega: 'Viña Cobos', botellas: 2, vivino: dos ? 4.7 : 4.2 }] },
];
const SESION = { sesion: true, usuario: { nombre: 'Toto', email: 'toto@example.com', admin: false }, cavas: [{ id: ID, nombre: 'Cava #001', tipo: 'Grupal', miembros: 7, propia: true, dueno: '', titulo: 'B', avatar: false, puedeAvatar: false }] };

const srv = spawn(process.execPath, [join(ROOT, 'node_modules', 'vite', 'bin', 'vite.js'), 'preview', '--port', String(PUERTO), '--strictPort'], { cwd: ROOT, stdio: 'ignore' });
let browser;
try {
  for (let i = 0; i < 40; i++) { try { if ((await fetch(BASE)).ok) break; } catch {} await new Promise(r => setTimeout(r, 500)); }
  try { browser = await chromium.launch({ headless: true }); } catch (e) { if (existsSync('/opt/pw-browsers/chromium')) browser = await chromium.launch({ headless: true, executablePath: '/opt/pw-browsers/chromium' }); else throw e; }
  const abrir = async (ancho, dos = true) => {
    const ctx = await browser.newContext({ viewport: { width: ancho, height: 900 } });
    await ctx.addInitScript(id => { try { localStorage.setItem('edb_cava', id); } catch {} }, ID);
    await ctx.route('**/api/**', r => {
      const u = new URL(r.request().url());
      if (u.pathname === '/api/auth') return r.fulfill({ json: SESION });
      if (u.pathname === '/api/cava') return r.fulfill({ json: { ...CAVA, compras: compras(dos), ultimaCompra: { mes: MES, botellas: 1 } } });
      if (u.pathname === '/api/montos') return r.fulfill({ json: MONTOS });
      return r.fulfill({ status: 404, json: { error: 'no hay' } });
    });
    const p = await ctx.newPage();
    await p.goto(BASE + '/club/cava#compras', { waitUntil: 'domcontentloaded' });
    await p.waitForSelector('[data-cm="mes"] [data-cc="queda"]', { timeout: 40000 });
    await p.waitForTimeout(500);
    return { ctx, p };
  };
  const celdas = p => p.evaluate(() => Object.fromEntries([...document.querySelectorAll('[data-cm="mes"] [data-cc]')].map(e => [e.dataset.cc, e.textContent])));
  const layout = p => p.evaluate(() => {
    const R = e => e.getBoundingClientRect();
    const una = e => { const cs = getComputedStyle(e); const lh = cs.lineHeight === 'normal' ? parseFloat(cs.fontSize) * 1.3 : parseFloat(cs.lineHeight); return R(e).height <= lh * 1.5 + 2; };
    const piezas = [...document.querySelectorAll('[data-cm="mes"] .cc-t span, [data-cm="mes"] .cc-t b, [data-cm="cuotas"] h3 span, [data-cm="cuotas"] .cm-cuo-est, [data-cm="cuotas"] .cm-socio b')];
    const cajas = [...document.querySelectorAll('[data-cm="mes"], [data-cm="cuotas"]')];
    const celdas = [...document.querySelectorAll('[data-cm="mes"] .cc-t')].map(R);
    const pisadas = celdas.some((a, i) => celdas.some((b, j) => i < j && a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1));
    return { partidos: piezas.filter(e => !una(e)).map(e => e.textContent), fuera: cajas.flatMap(c => [...c.querySelectorAll('*')].filter(e => R(e).right > R(c).right + 1).map(e => e.textContent.slice(0, 30))),
      pisadas, scroll: document.documentElement.scrollWidth > innerWidth, cols: new Set(celdas.map(r => Math.round(r.top))).size };
  });

  // ── 1, 2 y 3 (390 px) ──
  const { ctx, p } = await abrir(390);
  const nov = await celdas(p);
  const sinViejo = await p.evaluate(() => !document.querySelector('[data-cm="mes"] .cm-num') && !document.querySelector('[data-cm="dolar-mes"]') && !/al dólar oficial de ese mes/.test(document.body.innerText));
  await p.locator('[data-cm="mes"] [data-cm="prev"]').click();
  await p.waitForFunction(() => /OCTUBRE/.test(document.querySelector('[data-cm="mes"] [data-cm="rot"]').textContent));
  const oct = await celdas(p);
  const cuotas = await p.evaluate(() => { const c = document.querySelector('[data-cm="cuotas"]'); return { h3: c.querySelector('h3').textContent, sub: c.querySelector('[data-cm="cuotas-sub"]').textContent, cajas: !!c.querySelector('.acc-cajas, [data-cm="cuota-total"]'), total: /Total por mes/.test(c.textContent), socios: c.querySelectorAll('.cm-socio').length }; });
  const cartel2 = await p.evaluate(() => document.querySelector('[data-aviso="escaso"] .vi-gr-marca')?.textContent ?? '');
  await ctx.close();
  resultados.push(check('1. noviembre: Presupuesto $541.800 · Saldo de octubre −$210.800 · Para comprar $331.000 · Comprado · 110 % $365.000 · Queda −$34.000; sin el número grande ni la línea del dólar; octubre: Pasa a noviembre −$210.800',
    nov.presupuesto === 'Presupuesto$541.800' && nov.saldo === 'Saldo de octubre−$210.800' && nov['para-comprar'] === 'Para comprar$331.000' && nov.comprado === 'Comprado · 110 %$365.000'
      && nov.queda === 'Queda−$34.000' && sinViejo && oct.queda === 'Pasa a noviembre−$210.800' && oct.saldo === 'Saldo de septiembre−$22.600', JSON.stringify({ nov, oct, sinViejo })));
  resultados.push(check('2. Cuotas: "4 de 7 al día" y "Deben $491.241" en la cabecera; "Cada uno, por mes: cuota $77.400 (USD 50) + guarda $21.700 = $99.100"; sin cajas ni "Total por mes"; los 7 socios',
    /^Cuotas ?4 de 7 al díaDeben \$491\.241$/.test(cuotas.h3) && cuotas.sub === 'Cada uno, por mes: cuota $77.400 (USD 50) + guarda $21.700 = $99.100' && !cuotas.cajas && !cuotas.total && cuotas.socios === 7, JSON.stringify(cuotas)));
  const { ctx: c1, p: p1 } = await abrir(390, false);
  const cartel1 = await p1.evaluate(() => document.querySelector('[data-aviso="escaso"] .vi-gr-marca')?.textContent ?? '');
  await c1.close();
  resultados.push(check('3. el cartel dice "ETIQUETAS DE COLECCIÓN" con dos vinos y "ETIQUETA DE COLECCIÓN" con uno', cartel2 === 'ETIQUETAS DE COLECCIÓN' && cartel1 === 'ETIQUETA DE COLECCIÓN', JSON.stringify({ cartel2, cartel1 })));

  // ── 4 · 320, 390 y 1280 ──
  const vistas = {};
  for (const w of [320, 390, 1280]) { const { ctx: c, p: pw } = await abrir(w); vistas[w] = await layout(pw); await c.close(); }
  resultados.push(check('4. a 320, 390 y 1280 px nada se parte, se sale ni se pisa en la tarjeta del mes ni en Cuotas (a 1280 las cinco celdas en una fila)',
    Object.values(vistas).every(v => !v.partidos.length && !v.fuera.length && !v.pisadas && !v.scroll) && vistas[1280].cols === 1 && vistas[390].cols === 5, JSON.stringify(vistas)));
} finally { await browser?.close().catch(() => {}); srv.kill(); }
const ok = resultados.filter(Boolean).length;
console.log(`\n${ok}/4`);
process.exit(ok === 4 ? 0 : 1);
