#!/usr/bin/env node
// Humo de "Compras 17 y 18: en el mail de vertical, 'nueva' sólo para lo que compró el club, y el asunto según las añadas que ya había".
// SIN Airtable ni Resend reales (ningún mail sale): Airtable es una base en memoria y Resend se intercepta. Mes: diciembre 2026 (reloj fijo).
//   node scripts/check-vertical-nueva.mjs
//   1. cava #005: 2019 "Aporte socio" (2 botellas) + 2022, 2023 y 2024 "Compra club", todas ingresadas en diciembre (1 añada previa)
//   2. cava #002: 2022, 2023 y 2024 "Compra club" ingresadas en noviembre (0 previas)
//   3. 2 añadas previas + 1 nueva: la vertical nace con esta compra
//   4. 3 añadas previas + 1 nueva: la vertical ya existía y suma una añada
import { writeFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath, pathToFileURL } from 'url';
import { tmpdir } from 'os';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
Object.assign(process.env, { AIRTABLE_TOKEN: 'pat-de-prueba', AIRTABLE_WRITE_TOKEN: 'pat-de-prueba', RESEND_API_KEY: 're_de_prueba', APP_URL: 'https://edb.com.ar' });
const DateReal = Date, AHORA = DateReal.parse('2026-12-03T14:00:00Z');
class DateFijo extends DateReal { constructor(...a) { if (a.length) super(...a); else super(AHORA); } static now() { return AHORA; } }
globalThis.Date = DateFijo;
const check = (n, ok, d = '') => { console.log(`  ${ok ? 'OK   ' : 'FALLA'}  ${n}${ok || !d ? '' : '  →  ' + d}`); return ok; };

const CAVA = 'recCavaNueva00001', SOCIO = 'recSocioNueva0001';
const F = { vino: 'fldUZflAbSpmIdK20', cava: 'fldekIJ54IKI1gd2R', anada: 'fldKC7gp51yfg7wtF', cantidad: 'fldm87g7J9lHhI8pM', enGuarda: 'fldMTLDQLjYDZQRa2', fecha: 'fld9RAJzfNv0du6iW', origen: 'fldA3mlzf0ZkPy3nM', mail: 'flddoBzgnEPqAICul' };
const bot = (anada, mes, origen = 'Compra club', n = 1) => ({ id: `recBot${anada}Nueva001`, fields: { [F.vino]: 'El Enemigo Malbec', [F.cava]: [CAVA], [F.anada]: anada, [F.cantidad]: n, [F.enGuarda]: n, [F.fecha]: `${mes}-01`, [F.origen]: origen } });
let DB, mails;
globalThis.fetch = async (url, init = {}) => {
  const u = new URL(String(url));
  const resp = j => new Response(JSON.stringify(j), { status: 200, headers: { 'Content-Type': 'application/json' } });
  if (u.hostname === 'api.resend.com') { mails.push(...JSON.parse(init.body)); return resp({ data: [] }); }
  if (u.hostname !== 'api.airtable.com') throw new Error('pedido a un sitio no simulado: ' + u.hostname);
  const tabla = u.pathname.split('/')[3];
  if ((init.method ?? 'GET') === 'GET') return resp({ records: JSON.parse(JSON.stringify(DB[tabla] ?? [])) });
  for (const rec of JSON.parse(init.body).records) Object.assign(DB[tabla].find(x => x.id === rec.id).fields, rec.fields);
  return resp({ records: [] });
};
const { build } = await import('esbuild');
const r = await build({ entryPoints: [join(ROOT, 'api/_lib/verticales.ts')], bundle: true, platform: 'node', format: 'esm', write: false });
const tmp = join(tmpdir(), `nueva-${DateReal.now()}.mjs`);
writeFileSync(tmp, r.outputFiles[0].text, 'utf8');
const VE = await import(pathToFileURL(tmp).href);

async function correr(cava, botellas) {
  DB = {
    tblZIXNa2Ck3DNCwS: botellas,
    tblMlk7zZG5WreEL5: [{ id: CAVA, fields: { fldg3OXbdsSUUX7BR: cava, fld21IIvt8fvxpIe4: [SOCIO] } }],
    tblrs54qDQH1JAHRW: [{ id: SOCIO, fields: { fldCyrZEH75CRuq6x: 'Socio Apellido', fldp0uizp9t8JvXCS: 'socio@example.com' } }],
  };
  mails = [];
  await VE.mandarVerticales({});
  const m = mails[0];
  const marcadas = DB.tblZIXNa2Ck3DNCwS.filter(b => b.fields[F.mail]).map(b => b.fields[F.anada]);
  const enviados = mails.length;
  await VE.mandarVerticales({});   // otra corrida: no repite
  return {
    enviados, repetidos: mails.length - enviados, asunto: m?.subject, marcadas,
    // las añadas con "nueva", en el HTML y en el texto plano
    html: [...(m?.html ?? '').matchAll(/>(\d{4})<\/span><span[^>]*>(nueva|&nbsp;)</g)].filter(x => x[2] === 'nueva').map(x => Number(x[1])),
    texto: (m?.text ?? '').split('\n').find(l => /^\d{4}/.test(l)),
    pie: /\d+ añadas · \d+ botellas/.exec(m?.text ?? '')?.[0],
  };
}
const igual = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const resultados = [];
const cinco = await correr('Cava #005', [bot(2019, '2026-12', 'Aporte socio', 2), bot(2022, '2026-12'), bot(2023, '2026-12'), bot(2024, '2026-12')]);
resultados.push(check('1. #005: "Tu cava acaba de sumar una colección vertical", "nueva" sólo en 2022, 2023 y 2024, "4 añadas · 5 botellas", marcas sólo en esas 3, y no se repite',
  cinco.enviados === 1 && cinco.asunto === 'Tu cava acaba de sumar una colección vertical' && igual(cinco.html, [2022, 2023, 2024])
    && cinco.texto === '2019 · 2022 (nueva) · 2023 (nueva) · 2024 (nueva)' && cinco.pie === '4 añadas · 5 botellas' && igual(cinco.marcadas, [2022, 2023, 2024]) && cinco.repetidos === 0,
  JSON.stringify(cinco)));
const dos = await correr('Cava #002', [bot(2022, '2026-11'), bot(2023, '2026-11'), bot(2024, '2026-11')]);
resultados.push(check('2. #002: "Tu cava acaba de sumar una colección vertical", las tres "nueva", "3 añadas · 3 botellas"',
  dos.enviados === 1 && dos.asunto === 'Tu cava acaba de sumar una colección vertical' && igual(dos.html, [2022, 2023, 2024])
    && dos.texto === '2022 (nueva) · 2023 (nueva) · 2024 (nueva)' && dos.pie === '3 añadas · 3 botellas' && igual(dos.marcadas, [2022, 2023, 2024]) && dos.repetidos === 0,
  JSON.stringify(dos)));
const tres = await correr('Cava #001', [bot(2020, '2026-05'), bot(2021, '2026-05'), bot(2022, '2026-12')]);
resultados.push(check('3. 2 añadas previas + 1 nueva: "Tu cava acaba de sumar una colección vertical", "nueva" y marca sólo en la que entró',
  tres.enviados === 1 && tres.asunto === 'Tu cava acaba de sumar una colección vertical' && igual(tres.html, [2022])
    && tres.texto === '2020 · 2021 · 2022 (nueva)' && tres.pie === '3 añadas · 3 botellas' && igual(tres.marcadas, [2022]) && tres.repetidos === 0,
  JSON.stringify(tres)));
const cuatro = await correr('Cava #001', [bot(2019, '2026-05'), bot(2020, '2026-05'), bot(2021, '2026-05'), bot(2022, '2026-12')]);
resultados.push(check('4. 3 añadas previas + 1 nueva: "Tu colección vertical de El Enemigo Malbec suma una añada" y sólo la nueva dice "nueva"',
  cuatro.enviados === 1 && cuatro.asunto === 'Tu colección vertical de El Enemigo Malbec suma una añada' && igual(cuatro.html, [2022])
    && cuatro.texto === '2019 · 2020 · 2021 · 2022 (nueva)' && cuatro.pie === '4 añadas · 4 botellas' && igual(cuatro.marcadas, [2022]) && cuatro.repetidos === 0,
  JSON.stringify(cuatro)));
const ok = resultados.filter(Boolean).length;
console.log(`\n${ok}/4`);
process.exit(ok === 4 ? 0 : 1);
