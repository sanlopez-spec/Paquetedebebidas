#!/usr/bin/env node
// Humo de "Compras 11: rediseño del cartel de vino súper escaso". Local en Chromium con datos simulados (sin Airtable ni producción):
// 2 Cobos Malbec 2023 (4,7) en octubre y 1 Volturno Cab. Sauv. 2023 (4,7) en noviembre; el mes en curso es el de hoy (noviembre 2026).
//   NODE_OPTIONS=--max-old-space-size=8192 npx vite build && node scripts/check-escaso-cartel.mjs
//   1. el título, "Top 0,1 %…" debajo del título y dos renglones (vino y añada; bodega · botellas); no hay botón "Ver el vino"
//   2. tocar el renglón del Volturno abre su ficha
//   3. a 1280 px dos columnas (los renglones a la derecha del título); a 320 y 390 px una columna y nada se parte ni se sale
//   4. la × lo cierra y no vuelve al recargar; la invitación a Gran Reserva en Valor se ve igual que antes
import { chromium } from 'playwright';
import { spawn } from 'child_process';
import { readFileSync, writeFileSync, existsSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath, pathToFileURL } from 'url';
import { tmpdir } from 'os';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const PUERTO = 4251, BASE = `http://localhost:${PUERTO}`, ID = 'rec7kgfT9LXzYPy6a';
const check = (n, ok, d = '') => { console.log(`  ${ok ? 'OK   ' : 'FALLA'}  ${n}${ok || !d ? '' : '  →  ' + d}`); return ok; };
const resultados = [];
async function cargarTs(ruta) {
  const { build } = await import('esbuild');
  const r = await build({ entryPoints: [join(ROOT, ruta)], bundle: true, platform: 'node', format: 'esm', write: false });
  const tmp = join(tmpdir(), `escc-${Date.now()}.mjs`);
  writeFileSync(tmp, r.outputFiles[0].text, 'utf8');
  return import(pathToFileURL(tmp).href);
}
const { calcularValor } = await cargarTs('api/_lib/valor.ts');
const HOY = new Date().toISOString().slice(0, 10), MES = HOY.slice(0, 7);
const ANT = (([y, m]) => (m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`))(MES.split('-').map(Number));
const CAVA = JSON.parse(readFileSync(join(ROOT, 'src/club/data/cava-001.json'), 'utf8'));
const fila = (vino, an) => ({ ...CAVA.data.grupal[0], an, vino, bod: 'Viña Cobos', reg: 'Luján de Cuyo', cepa: 'Malbec', vivino: 4.7, qty: 1, cons: 0, consd: [] });
const API_CAVA = { ...CAVA, data: { ...CAVA.data, grupal: [...CAVA.data.grupal, fila('Volturno Cab. Sauv.', 2023), fila('Cobos Malbec', 2023)] },
  compras: [
    { mes: MES, botellas: 1, etiquetas: [{ vino: 'Volturno Cab. Sauv.', anada: 2023, bodega: 'Viña Cobos', botellas: 1, vivino: 4.7 }] },
    { mes: ANT, botellas: 2, etiquetas: [{ vino: 'Cobos Malbec', anada: 2023, bodega: 'Viña Cobos', botellas: 2, vivino: 4.7 }] },
  ], ultimaCompra: { mes: MES, botellas: 1 } };
const Z = { pagaste: 0, valorHoy: 0, ahorroClub: 0, sumaGuarda: 0 };
const MONTOS = { dolar: { mes: MES, valor: 1500 }, compraDe: {}, consumos: [], fueraDelClub: [], posiciones: {},
  informe: { ...calcularValor([{ id: 'b1', origen: 'Compra club', cantidad: 2, enGuarda: 2, fecha: '2026-05-10', pagado: 50, sugerido: 100, valorEst: 100, gananciaEstiba: 0, icono: false, formato: '750' }], [], HOY), plan: 'Reserva', topePlan: 25, presupuestoMes: 50, tuParte: { valorCava: 1, compras: 1 } },
  cava: { id: ID, nombre: 'Cava #001', tipo: 'Grupal', miembros: 7 }, total: Z, tuParte: Z, porEtiqueta: {} };
const SESION = { sesion: true, usuario: { nombre: 'Toto', email: 'toto@example.com', admin: false }, cavas: [{ id: ID, nombre: 'Cava #001', tipo: 'Grupal', miembros: 7, propia: true, dueno: '', titulo: 'B', avatar: false, puedeAvatar: false }] };

const srv = spawn(process.execPath, [join(ROOT, 'node_modules', 'vite', 'bin', 'vite.js'), 'preview', '--port', String(PUERTO), '--strictPort'], { cwd: ROOT, stdio: 'ignore' });
let browser;
try {
  for (let i = 0; i < 40; i++) { try { if ((await fetch(BASE)).ok) break; } catch {} await new Promise(r => setTimeout(r, 500)); }
  try { browser = await chromium.launch({ headless: true }); } catch (e) { if (existsSync('/opt/pw-browsers/chromium')) browser = await chromium.launch({ headless: true, executablePath: '/opt/pw-browsers/chromium' }); else throw e; }
  const contexto = async ancho => {
    const ctx = await browser.newContext({ viewport: { width: ancho, height: 900 } });
    await ctx.addInitScript(id => { try { localStorage.setItem('edb_cava', id); } catch {} }, ID);
    await ctx.route('**/api/**', r => {
      const u = new URL(r.request().url());
      if (u.pathname === '/api/auth') return r.fulfill({ json: SESION });
      if (u.pathname === '/api/cava') return r.fulfill({ json: API_CAVA });
      if (u.pathname === '/api/montos') return r.fulfill({ json: MONTOS });
      return r.fulfill({ status: 404, json: { error: 'no hay' } });
    });
    return ctx;
  };
  const ir = async (ctx, hash, espera) => { const p = await ctx.newPage(); await p.goto(BASE + '/club/cava' + hash, { waitUntil: 'domcontentloaded' }); await p.waitForSelector(espera, { timeout: 40000 }); await p.waitForTimeout(500); return p; };
  const leer = p => p.evaluate(() => {
    const t = document.querySelector('[data-aviso="escaso"]'), R = e => e.getBoundingClientRect();
    const titulo = t.querySelector('[data-aviso="escaso-t"]'), top = t.querySelector('[data-aviso="escaso-top"]'), lista = t.querySelector('[data-aviso="escaso-vinos"]');
    const lineaUna = e => { const cs = getComputedStyle(e); const lh = cs.lineHeight === 'normal' ? parseFloat(cs.fontSize) * 1.3 : parseFloat(cs.lineHeight); return R(e).height <= lh * 1.5 + 2; };
    const unRenglon = [...t.querySelectorAll('.vi-gr-marca, [data-aviso="escaso-top"], .av-esc-n b, .av-esc-n small, .av-esc-d small, .av-esc-f')];
    return {
      titulo: titulo.textContent, top: top.textContent, topDebajo: R(top).top >= R(titulo).bottom - 1,
      vinos: [...t.querySelectorAll('[data-escaso-vino]')].map(v => ({ n: v.querySelector('.av-esc-d b').textContent, d: v.querySelector('.av-esc-d small').textContent, viv: v.querySelector('.av-esc-n b').textContent, boton: v.tagName === 'BUTTON' })),
      botonViejo: [...t.querySelectorAll('button')].some(b => /Ver el vino/.test(b.textContent)) || !!t.querySelector('.vi-gr-btn'),
      dosColumnas: R(lista).left >= R(titulo).right - 1 && R(lista).top < R(titulo).bottom, unaColumna: R(lista).top >= R(top).bottom - 1,
      partidos: unRenglon.filter(e => !lineaUna(e)).map(e => e.textContent), puntos: /…/.test(t.textContent),
      fuera: [...t.querySelectorAll('*')].filter(e => R(e).right > R(t).right + 1 || R(e).left < R(t).left - 1).length, scroll: document.documentElement.scrollWidth > innerWidth,
    };
  });

  // ── 1, 2 y 3 ──
  const v = {};
  for (const w of [1280, 390, 320]) { const ctx = await contexto(w); const p = await ir(ctx, '#compras', '[data-aviso="escaso"]'); v[w] = await leer(p); if (w === 390) {
    await p.locator('[data-escaso-vino="Volturno Cab. Sauv. 2023"]').click();
    await p.waitForSelector('.bt-ficha', { timeout: 15000 });
    v.ficha = await p.evaluate(() => document.querySelector('.bt-ficha').textContent);
  } await ctx.close(); }
  const a = v[390];
  resultados.push(check('1. título "Tu cava acaba de recibir 3 vinos súper escasos.", "Top 0,1 %…" debajo, y dos renglones: "Cobos Malbec 2023 · Viña Cobos · 2 botellas" y "Volturno Cab. Sauv. 2023 · Viña Cobos · 1 botella"; sin botón "Ver el vino"',
    a.titulo === 'Tu cava acaba de recibir 3 vinos súper escasos.' && a.top === 'Top 0,1 % de los vinos del mundo en Vivino.' && a.topDebajo
      && JSON.stringify(a.vinos.map(x => [x.n, x.d, x.viv])) === JSON.stringify([['Cobos Malbec 2023', 'Viña Cobos · 2 botellas', '4,7'], ['Volturno Cab. Sauv. 2023', 'Viña Cobos · 1 botella', '4,7']]) && !a.botonViejo,
    JSON.stringify(a)));
  resultados.push(check('2. tocar el renglón del Volturno abre su ficha', /Volturno/.test(v.ficha ?? ''), String(v.ficha ?? '').slice(0, 120)));
  resultados.push(check('3. a 1280 px dos columnas (los vinos a la derecha del título); a 320 y 390 px una columna; nada se parte, se sale ni lleva "…"',
    v[1280].dosColumnas && v[390].unaColumna && v[320].unaColumna && [1280, 390, 320].every(w => !v[w].partidos.length && !v[w].fuera && !v[w].scroll && !v[w].puntos),
    JSON.stringify({ 1280: v[1280], 320: v[320] })));

  // ── 4 · la × y la invitación a Gran Reserva ──
  const ctx = await contexto(1280);
  const p = await ir(ctx, '#compras', '[data-aviso="escaso"]');
  await p.locator('[data-aviso="escaso"] [data-aviso-x]').click();
  await p.waitForTimeout(300);
  const cerrado = await p.evaluate(() => !document.querySelector('[data-aviso="escaso"]'));
  await p.reload({ waitUntil: 'domcontentloaded' });
  await p.waitForSelector('[data-cm="mes-por-mes"], [data-aviso]', { timeout: 40000 }).catch(() => {});
  await p.waitForTimeout(1200);
  const sigue = await p.evaluate(() => !document.querySelector('[data-aviso="escaso"]'));
  const pv = await ir(ctx, '#valor', '[data-vi="gran-reserva"]');
  const gr = await pv.evaluate(() => {
    const t = document.querySelector('[data-vi="gran-reserva"]'), cs = getComputedStyle(t), btn = t.querySelector('.vi-gr-btn'), num = t.querySelector('.tv-num');
    return { display: cs.display, cols: cs.gridTemplateColumns.split(' ').length, fondo: cs.backgroundColor, boton: btn?.textContent, alto: Math.round(btn.getBoundingClientRect().height), num: num.textContent, tam: getComputedStyle(num).fontSize, letra: t.querySelector('.vi-gr-letra')?.textContent };
  });
  await ctx.close();
  resultados.push(check('4. la × cierra el cartel y no vuelve al recargar; la invitación a Gran Reserva en Valor sigue igual (dos mitades, "40 %", botón de 44 px y su letra chica)',
    cerrado && sigue && gr.display === 'grid' && gr.cols === 2 && gr.fondo === 'rgb(36, 19, 24)' && /Quiero pasar a Gran Reserva/.test(gr.boton) && gr.alto === 44 && gr.num === '40 %' && gr.tam === '36px' && /Desde USD 100/.test(gr.letra),
    JSON.stringify({ cerrado, sigue, gr })));
} finally { await browser?.close().catch(() => {}); srv.kill(); }
const ok = resultados.filter(Boolean).length;
console.log(`\n${ok}/4`);
process.exit(ok === 4 ? 0 : 1);
